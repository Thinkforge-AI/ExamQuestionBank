import { reactive } from 'vue'
import { rpc } from './supabase'
import { bank } from './bank'

// 考卷：自己組的、已公開的；管理員看得到全部
export const exams = reactive({ list: [], loaded: false, error: null })

export async function loadExams() {
  try {
    exams.list = (await rpc('get_exams')).map(e => ({ ...e, description: e.description || '' }))
    exams.loaded = true
    exams.error = null
  } catch (error) {
    exams.error = error
  }
}

export const questionsOf = (exam) => exam.question_ids.map(id => bank.byId.get(id)).filter(Boolean)

/** 題目和某份歷屆考卷完全一樣時，回傳那份考卷 */
export function sameAsPaper(exam) {
  if (!exam.question_ids.length) return null
  const ids = new Set(exam.question_ids)
  return bank.papers.find(p => p.questions.length === ids.size && p.questions.every(q => ids.has(q.id))) || null
}

export const saveExam = (e) => rpc('save_exam', {
  p_id: e.id, p_name: e.name, p_description: e.description, p_time_limit: e.time_limit, p_publish: e.publish, p_question_ids: e.question_ids
})
export const deleteExam = (id) => rpc('delete_exam', { p_id: id })
