import { reactive, watch } from 'vue'
import { supabase, rpc, unwrap } from './supabase'
import { auth } from './auth'

// 跟著帳號走的紀錄：錯題、收藏、計時考成績
export const records = reactive({
  wrong: new Map(), // question_id → { id, count, reviewed, at }
  saved: new Set(), // question_id
  results: [],
  loaded: false,
  error: null
})

let loadingFor = null

export async function loadRecords() {
  const uid = auth.user?.id
  if (!uid) return
  loadingFor = uid
  try {
    const [wrong, saved, results] = await Promise.all([
      supabase.from('wrong_question').select('id, question_id, wrong_count, reviewed, last_wrong_at').then(unwrap),
      supabase.from('bookmark').select('question_id').then(unwrap),
      rpc('get_exam_results')
    ])
    if (loadingFor !== uid) return // 載入途中換了帳號
    records.wrong = new Map(wrong.map(w => [w.question_id, { id: w.id, count: w.wrong_count, reviewed: w.reviewed, at: w.last_wrong_at }]))
    records.saved = new Set(saved.map(b => b.question_id))
    records.results = results || []
    records.loaded = true
    records.error = null
  } catch (error) {
    if (loadingFor === uid) records.error = error
  }
}

watch(() => auth.user?.id, () => {
  loadingFor = null
  Object.assign(records, { wrong: new Map(), saved: new Set(), results: [], loaded: false, error: null })
  loadRecords()
}, { immediate: true })

/** 練習時每答一題記一次：答錯進錯題本，答對就把它劃掉 */
export async function recordAnswer(questionId, correct) {
  if (!auth.user || correct === null) return
  const known = records.wrong.get(questionId)
  const table = () => supabase.from('wrong_question')
  if (correct) {
    if (!known || known.reviewed) return
    unwrap(await table().update({ reviewed: true }).eq('id', known.id))
    known.reviewed = true
    return
  }
  const at = new Date().toISOString()
  const row = unwrap(await table().upsert({
    user_id: auth.user.id, question_id: questionId, wrong_count: (known?.count || 0) + 1, last_wrong_at: at, reviewed: false
  }, { onConflict: 'user_id,question_id' }).select('id').single())
  records.wrong.set(questionId, { id: row.id, count: (known?.count || 0) + 1, reviewed: false, at })
}

export async function toggleSaved(questionId) {
  const row = { user_id: auth.user.id, question_id: questionId }
  const table = supabase.from('bookmark')
  if (records.saved.has(questionId)) {
    unwrap(await table.delete().match(row))
    records.saved.delete(questionId)
  } else {
    unwrap(await table.upsert(row, { onConflict: 'user_id,question_id' }))
    records.saved.add(questionId)
  }
}

export async function saveResult({ examId = null, title, set, summary, seconds, answers }) {
  await rpc('save_exam_result', {
    p_exam_id: examId,
    p_exam_name: title,
    p_score: summary.score,
    p_correct_count: summary.correct,
    p_total_count: summary.total,
    p_duration_seconds: Math.round(seconds),
    p_answers_json: { set, answers },
    p_wrong_question_ids: summary.wrongIds
  })
  await loadRecords()
}
