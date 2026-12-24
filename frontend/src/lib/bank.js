import { reactive, computed } from 'vue'
import { rpc } from './supabase'
import { toQuestion, groupPapers } from './questions'

// 整個題庫一次載入（幾百題約 60 KB 壓縮後），之後篩選、搜尋、組卷都在本機完成。
// 題目上萬時才需要改回伺服器分頁。
const PAGE = 1000

export const bank = reactive({
  questions: [],
  loaded: false,
  error: null,
  papers: computed(() => groupPapers(bank.questions)),
  // 有題目的標籤，題數多的在前面
  tags: computed(() => {
    const found = new Map()
    for (const q of bank.questions) {
      for (const t of q.tags) {
        if (!found.has(t.id)) found.set(t.id, { ...t, count: 0 })
        found.get(t.id).count++
      }
    }
    return [...found.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'zh-TW'))
  }),
  byId: computed(() => new Map(bank.questions.map(q => [q.id, q])))
})

let pending = null

export function loadBank(force = false) {
  if (bank.loaded && !force) return Promise.resolve()
  pending ??= fetchAll()
    .then((rows) => {
      bank.questions = rows.map(toQuestion)
      bank.loaded = true
      bank.error = null
    })
    .catch((error) => {
      bank.error = error
      throw error
    })
    .finally(() => { pending = null })
  return pending
}

async function fetchAll() {
  const rows = []
  for (let page = 1; ; page++) {
    const { results, count } = await rpc('get_questions', { p_page: page, p_page_size: PAGE, p_ordering: 'id' })
    rows.push(...results)
    if (!results.length || rows.length >= count) return rows
  }
}

// ---- 管理員 ---------------------------------------------------------------

const payload = (q) => ({
  p_content: q.content.trim(),
  p_explanation: q.explanation?.trim() || null,
  p_question_type: 'multipleChoice',
  p_difficulty: q.difficulty || 'normal',
  p_subject: q.subject.trim() || null,
  p_category: q.category.trim() || null,
  p_year: q.year || null,
  p_source: q.source?.trim() || null,
  p_options: q.options.map((content, i) => ({ content: content.trim(), is_correct: q.answers.includes(i), order: i + 1 }))
})

export const addQuestion = (q) => rpc('add_question', payload(q))
export const updateQuestion = (q) => rpc('update_question', { p_id: q.id, ...payload(q) })
export const deleteQuestion = (id) => rpc('delete_question', { p_id: id })

/** 存檔前的檢查，回傳要給人看的問題；沒問題就是空字串 */
export function questionProblem(q) {
  if (!q.content.trim()) return '題目是空的'
  if (q.options.length < 2 || q.options.some(o => !o.trim())) return '有選項是空的'
  return ''
}
