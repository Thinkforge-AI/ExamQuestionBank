import { supabase } from '@/lib/supabase'
import { groupPapers, parseEssaySource } from '@/lib/essay'

const GRADE_COLUMNS = 'id, question_id, answer, score, max_score, feedback, created_at'

const read = async (query) => {
  const { data, error } = await query
  if (error) throw new Error(error.message)
  return data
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

  // 一題所在的整份考卷：題目、自己的作答和之前的閱卷結果
  async getPaper(questionId) {
    const { source } = await read(supabase.from('question').select('source').eq('id', questionId).eq('type', 'essay').single())
    const { exam } = parseEssaySource(source)
    const questions = (await read(supabase.from('question').select('id, content, source')
      .eq('type', 'essay').like('source', `${exam} 第%`)))
      .map((question) => ({ ...question, ...parseEssaySource(question.source) }))
      .sort((a, b) => a.number - b.number)
    const ids = questions.map((question) => question.id)
    const [answers, grades] = await Promise.all([
      read(supabase.from('essay_answer').select('question_id, content').in('question_id', ids)),
      read(supabase.from('essay_grade').select(GRADE_COLUMNS).in('question_id', ids).not('score', 'is', null)
        .order('created_at', { ascending: false }))
    ])
    return { exam, questions, answers, grades }
  },

  async saveAnswer(questionId, content) {
    const { error } = await supabase.from('essay_answer')
      .upsert({ question_id: questionId, content, updated_at: new Date().toISOString() }, { onConflict: 'user_id,question_id' })
    if (error) throw new Error(error.message)
  },

  async grade(questionId, answer) {
    const { data, error } = await supabase.functions.invoke('essay-grade', { body: { question_id: questionId, answer } })
    if (!error) return data
    // 閱卷功能自己的說明（例如超過次數）在回應內容裡
    const detail = await error.context?.json?.().catch(() => null)
    throw new Error(detail?.error || '閱卷沒有完成，請再試一次')
  }
}

export default essayService
