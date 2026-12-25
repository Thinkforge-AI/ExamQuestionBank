import { supabase } from '@/lib/supabase'
import { groupPapers, parseEssaySource } from '@/lib/essay'

const GRADE_COLUMNS = 'id, question_id, answer, score, max_score, feedback, created_at'

const read = async (query) => {
  const { data, error } = await query
  if (error) throw new Error(error.message)
  return data
}

const callAI = async (body, fallback) => {
  const { data, error } = await supabase.functions.invoke('essay-grade', { body })
  if (!error) return data
  // 功能自己的說明（例如超過次數）在回應內容裡
  const detail = await error.context?.json?.().catch(() => null)
  throw new Error(detail?.error || fallback)
}

const readMine = async (ids) => {
  const [answers, grades, explanations] = await Promise.all([
    read(supabase.from('essay_answer').select('question_id, content').in('question_id', ids)),
    read(supabase.from('essay_grade').select(GRADE_COLUMNS).in('question_id', ids).not('score', 'is', null)
      .order('created_at', { ascending: false })),
    read(supabase.from('essay_explanation').select('question_id, content, laws').in('question_id', ids).not('content', 'is', null))
  ])
  return { answers, grades, explanations }
}

const essayService = {
  // 練習頁要列的申論考卷，帶著寫到哪裡和 AI 給的分數
  async getPapers() {
    const [questions, answers, grades] = await Promise.all([
      read(supabase.from('question').select('id, source').eq('type', 'essay').order('id')),
      read(supabase.from('essay_answer').select('question_id').neq('content', '')),
      read(supabase.from('essay_grade').select('question_id, score, max_score').not('score', 'is', null)
        .order('created_at', { ascending: false }))
    ])
    return groupPapers(questions, new Set(answers.map((answer) => answer.question_id)), grades)
  },

  // 放了申論題的考卷：考卷 id 對到有幾題申論
  async getExamCounts() {
    const rows = await read(supabase.from('exam_question').select('exam_id, question!inner(type)').eq('question.type', 'essay'))
    const counts = new Map()
    for (const { exam_id: id } of rows) counts.set(id, (counts.get(id) || 0) + 1)
    return counts
  },

  // 這題原本那份考卷的所有題目，帶著自己的作答和之前的閱卷結果
  async getPaper(questionId) {
    const { source } = await read(supabase.from('question').select('source').eq('id', questionId).eq('type', 'essay').single())
    const { exam } = parseEssaySource(source)
    const questions = (await read(supabase.from('question').select('id, content, source')
      .eq('type', 'essay').like('source', `${exam} 第%`)))
      .map((question) => ({ ...question, ...parseEssaySource(question.source) }))
      .sort((a, b) => a.number - b.number)
    return { exam, questions, ...await readMine(questions.map(({ id }) => id)) }
  },

  // 考卷裡的申論題，照 ids 的順序。number 是在這份考卷的第幾題，origin 是原本的出處
  async getQuestions(ids) {
    const [rows, mine] = await Promise.all([
      read(supabase.from('question').select('id, content, source').eq('type', 'essay').in('id', ids)),
      readMine(ids)
    ])
    const questions = rows
      .map((question) => ({ ...question, points: parseEssaySource(question.source)?.points, origin: question.source, number: ids.indexOf(question.id) + 1 }))
      .sort((a, b) => a.number - b.number)
    return { questions, ...mine }
  },

  async saveAnswer(questionId, content) {
    const { error } = await supabase.from('essay_answer')
      .upsert({ question_id: questionId, content, updated_at: new Date().toISOString() }, { onConflict: 'user_id,question_id' })
    if (error) throw new Error(error.message)
  },

  // 閱卷要等一陣子，進度和結果都寫在這一題（lib/essay 的 newEssayItem）上。回傳有沒有成功
  async grade(item, prepare = () => {}) {
    Object.assign(item, { grading: true, error: '' })
    try {
      await prepare(item)
      const result = await callAI({ question_id: item.id, answer: item.text.trim() }, '閱卷沒有完成，請再試一次')
      Object.assign(item, { grades: [result, ...item.grades], shown: 0 })
      return true
    } catch (error) {
      item.error = error.message
      return false
    } finally {
      item.grading = false
    }
  },

  // 還沒有人看過的題目會當場寫一份，之後大家共用
  explain: (questionId) => callAI({ action: 'explain', question_id: questionId }, '解析沒有產生成功，請再試一次')
}

export default essayService
