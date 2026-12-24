// 題目的純函式：不碰網路也不碰畫面，方便測試

export const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F']

/** 清掉 PDF 轉出來的殘渣：頁尾符號、頁碼、代號 */
export const cleanText = (text) => String(text ?? '')
  .replace(/代號[:\uff1a]\s*\d+(?:[|\uff5c、\s]*\d+)*\s*頁次[:\uff1a]\s*\d+\s*[-\uff0d]\s*\d+/g, '')
  .replace(/[\u02c9\s]+$/, '')
  .trim()

/** 資料庫的一列 → 畫面用的題目。answers 是正確選項的索引 */
export function toQuestion(row) {
  const options = [...(row.options || [])].sort((a, b) => a.order - b.order)
  return {
    id: row.id,
    content: cleanText(row.content),
    explanation: row.explanation || '',
    options: options.map(o => cleanText(o.content)),
    answers: options.flatMap((o, i) => (o.is_correct ? [i] : [])),
    year: row.year ?? null,
    category: row.category || '',
    subject: row.subject || '',
    source: row.source || '',
    tags: row.tags || [],
    difficulty: row.difficulty || 'normal'
  }
}

/**
 * 判定作答：true 答對、false 答錯、null 不計分（這題還沒有標準答案）。
 * 有些題目考選部公布多個答案都給分，選到其中一個就算對。
 */
export const grade = (question, choice) =>
  question.answers.length ? question.answers.includes(choice) : null

export function summarize(questions, answers) {
  const sum = { correct: 0, wrong: 0, blank: 0, ungraded: 0, wrongIds: [] }
  for (const q of questions) {
    const choice = answers[q.id]
    if (!q.answers.length) sum.ungraded++
    else if (choice === undefined) sum.blank++
    else if (grade(q, choice)) sum.correct++
    else { sum.wrong++; sum.wrongIds.push(q.id) }
  }
  const graded = questions.length - sum.ungraded
  sum.total = graded
  sum.score = graded ? Math.round((sum.correct / graded) * 100) : 0
  return sum
}

export const paperKey = (q) => [q.year ?? '', q.category, q.subject].join('.')

/** 同年、同類科、同科目就是一份考卷；新的年份排前面 */
export function groupPapers(questions) {
  const papers = new Map()
  for (const q of questions) {
    const key = paperKey(q)
    if (!papers.has(key)) {
      papers.set(key, { key, year: q.year, category: q.category || '未分類', subject: q.subject || '未命名科目', questions: [] })
    }
    papers.get(key).questions.push(q)
  }
  return [...papers.values()].sort((a, b) => (b.year ?? 0) - (a.year ?? 0) || a.questions[0].id - b.questions[0].id)
}

export const paperTitle = (p) => [p.year && `${p.year} 年`, p.category, p.subject].filter(Boolean).join(' ')

const CIRCLED = '①②③④⑤⑥⑦⑧⑨⑩'

/**
 * 題幹裡的 ①…②…③… 敘述拆成一行一項。只有從 ① 開始、照順序、
 * 而且每一項都有內容時才拆，像「①②④何者正確」就保持原樣。
 */
export function splitStem(content) {
  const marks = [...content.matchAll(/[①-⑩]/g)]
  const ordered = marks.length >= 2 && marks.every((m, i) => m[0] === CIRCLED[i])
  if (!ordered) return { lead: content, items: [] }
  const items = marks.map((m, i) => content.slice(m.index, marks[i + 1]?.index).trim())
  if (items.some(item => item.length < 2)) return { lead: content, items: [] }
  return { lead: content.slice(0, marks[0].index).trim(), items }
}

/** 建議作答時間（分鐘）：每題 72 秒，取整到 10 分鐘 */
export const suggestedMinutes = (count) => Math.max(10, Math.round((count * 1.2) / 10) * 10)

export function formatClock(seconds) {
  const s = Math.max(0, Math.floor(seconds))
  const two = (n) => String(n).padStart(2, '0')
  const h = Math.floor(s / 3600)
  return `${h ? `${h}:` : ''}${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`
}

/** 標籤剛好蓋住整份整份的考卷（例如「114」「華語導遊人員」），跟考卷清單重複 */
export function coversWholePapers(tagId, papers) {
  return papers.every(p => {
    const n = p.questions.filter(q => q.tags.some(t => t.id === tagId)).length
    return n === 0 || n === p.questions.length
  })
}

export function shuffle(list) {
  const out = [...list]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]]
  }
  return out
}
