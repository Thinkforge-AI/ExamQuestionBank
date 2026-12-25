// Edge Function: essay-grade
// 替登入使用者的申論作答評分，結果存進 essay_grade；action 是 explain 時改成寫這一題的解析
// @ts-ignore - Deno imports
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { corsHeaders } from '../_shared/cors.ts'
import {
  buildExplainMessages, buildLookupMessages, buildMessages, gradeFormat, isComposition, lookupFormat, partPoints, toGrade, toLawRefs, type Law
} from './grading.ts'

const OPENAI_API_URL = 'https://api.openai.com/v1/chat/completions'
// 帳號不能用第一個模型時（403、404），改用其他功能本來就在用的那個
const MODELS = [
  { model: Deno.env.get('ESSAY_GRADE_MODEL') || 'gpt-6.1-terra', reasoning: true },
  { model: 'gpt-4o-mini', reasoning: false }
]
const DAILY_LIMIT = 20
const MIN_LENGTH = 30
const MAX_LENGTH = 10000

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

const askAI = async (messages: unknown, effort: string, response_format?: unknown) => {
  let detail = ''
  for (const { model, reasoning } of MODELS) {
    const response = await fetch(OPENAI_API_URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${Deno.env.get('OPENAI_API_KEY')}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, messages, response_format, ...(reasoning && { reasoning_effort: effort }) }),
      signal: AbortSignal.timeout(effort === 'low' ? 30_000 : 100_000)
    })
    if (response.ok) return { model, content: (await response.json()).choices[0].message.content }
    detail = `${model} ${response.status} ${await response.text()}`
    if (![403, 404].includes(response.status)) break
  }
  throw new Error(`OpenAI: ${detail}`)
}

// 先請 AI 列出要對照的條文，再從資料庫拿原文。查不到就照樣閱卷，只是沒有條文可以對照
// deno-lint-ignore no-explicit-any
const findLaws = async (admin: any, question: { content: string; subject: string | null }, answer: string) => {
  if (isComposition(question)) return { laws: [], missing: [] }
  try {
    const { content } = await askAI(buildLookupMessages(question, answer), 'low', lookupFormat)
    const refs = toLawRefs(content)
    const { data, error } = await admin.rpc('get_law_articles', {
      p_laws: refs.map((ref) => ref.law), p_articles: refs.map((ref) => ref.article)
    })
    if (error) throw error
    const found = new Map((data as Law[]).map((row) => [row.law + row.article, row]))
    return {
      laws: refs.flatMap((ref) => found.get(ref.law + ref.article) ?? []),
      missing: refs.filter((ref) => !found.has(ref.law + ref.article))
    }
  } catch (error) {
    console.error('[essay-grade] laws:', (error as Error)?.message)
    return { laws: [], missing: [] }
  }
}

// 每題只寫一次，寫好後大家都看同一份。先佔住這一題，同時按的人不會重複花錢；
// 寫到一半斷掉的，過三分鐘可以重來
const EXPLAIN_COLUMNS = 'question_id, content, laws'
// deno-lint-ignore no-explicit-any
const explain = async (admin: any, question: { id: number; content: string; subject: string | null }) => {
  const table = () => admin.from('essay_explanation')
  const { data: saved } = await table().select(EXPLAIN_COLUMNS).eq('question_id', question.id).maybeSingle()
  if (saved?.content) return json(saved)

  await table().delete().eq('question_id', question.id).is('content', null)
    .lt('created_at', new Date(Date.now() - 180_000).toISOString())
  const { error: busy } = await table().insert({ question_id: question.id })
  if (busy) return json({ error: '這題的解析正在產生，請過一分鐘再看' }, 409)

  try {
    const { laws } = await findLaws(admin, question, '')
    const { model, content } = await askAI(buildExplainMessages(question, laws), 'medium')
    const { data, error } = await table().update({ content, laws, model }).eq('question_id', question.id)
      .select(EXPLAIN_COLUMNS).single()
    if (error) throw error
    return json(data)
  } catch (error) {
    console.error('[essay-grade] explain:', (error as Error)?.message)
    await table().delete().eq('question_id', question.id).is('content', null)
    return json({ error: '解析沒有產生成功，請再試一次' }, 502)
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: '不支援的請求方式' }, 405)

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const token = (req.headers.get('Authorization') || '').replace('Bearer ', '')
  const { data: { user } } = await admin.auth.getUser(token)
  if (!user) return json({ error: '請先登入' }, 401)

  const body = await req.json().catch(() => ({}))
  const { data: question } = await admin.from('question')
    .select('id, content, subject').eq('id', Number(body?.question_id) || 0).eq('type', 'essay').maybeSingle()
  if (!question) return json({ error: '找不到這一題' }, 404)
  if (body.action === 'explain') return explain(admin, question)

  const answer = typeof body.answer === 'string' ? body.answer.trim() : ''
  if (answer.length < MIN_LENGTH) return json({ error: `至少要寫 ${MIN_LENGTH} 個字才能閱卷` }, 400)
  if (answer.length > MAX_LENGTH) return json({ error: `作答最多 ${MAX_LENGTH} 個字` }, 400)

  const maxScore = partPoints(question.content).reduce((sum, points) => sum + points, 0)
  if (!maxScore) return json({ error: '這一題沒有標配分，不能閱卷' }, 400)

  // 先佔一筆再數，同時送很多次也不會超過上限
  const { data: row, error: insertError } = await admin.from('essay_grade')
    .insert({ user_id: user.id, question_id: question.id, answer, max_score: maxScore }).select('id').single()
  if (insertError) {
    console.error('[essay-grade] insert:', insertError.message)
    return json({ error: '閱卷沒有完成，請再試一次' }, 500)
  }
  const giveUp = () => admin.from('essay_grade').delete().eq('id', row.id)

  try {
    const { count, error: countError } = await admin.from('essay_grade').select('id', { count: 'exact', head: true })
      .eq('user_id', user.id).gte('created_at', new Date(Date.now() - 86_400_000).toISOString())
    if (countError) throw countError
    if (count! > DAILY_LIMIT) {
      await giveUp()
      return json({ error: `24 小時內最多閱卷 ${DAILY_LIMIT} 次，請晚點再試` }, 429)
    }

    const { laws, missing } = await findLaws(admin, question, answer)
    const { model, content } = await askAI(buildMessages(question, answer, laws, missing), 'medium', gradeFormat)
    const { data: grade, error } = await admin.from('essay_grade')
      .update({ ...toGrade(content, question.content, laws), model }).eq('id', row.id)
      .select('id, question_id, answer, score, max_score, feedback, created_at').single()
    if (error) throw error
    return json(grade)
  } catch (error) {
    console.error('[essay-grade]', (error as Error)?.message)
    await giveUp()
    return json({ error: '閱卷沒有完成，請再試一次' }, 502)
  }
})
