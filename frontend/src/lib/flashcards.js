// 複習日期由資料庫的 CURRENT_DATE 決定（UTC），這裡用同一天來比
export const today = () => new Date().toISOString().slice(0, 10)

const DAY = 24 * 60 * 60 * 1000
export const daysUntil = (date, from = today()) => Math.round((Date.parse(date) - Date.parse(from)) / DAY)

export const isDue = (card, from = today()) => !card.next_review_date || card.next_review_date <= from

export const inDays = (days) => (days <= 0 ? '今天' : days === 1 ? '明天' : `${days} 天後`)

// 和資料庫的 review_flashcard 用同一套算法，按鈕上寫的天數才會準
export const FORGOT = 1
export const REMEMBERED = 3
export const nextInterval = (card, rating) => {
  if (rating < 2) return 1
  if (card.repetition === 0) return 1
  if (card.repetition === 1) return 6
  return Math.round(card.interval_days * card.ease_factor)
}

// 複習時打散順序，才不會靠前後的題目記答案
export const shuffled = (list) => {
  const result = [...list]
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]]
  }
  return result
}

export const STATUSES = [
  { key: 'learning', label: '學習中' },
  { key: 'review', label: '複習中' },
  { key: 'mastered', label: '已掌握' }
]
// 還沒複習過的 new 也算學習中
export const statusOf = (card) => (STATUSES.some(({ key }) => key === card.status) ? card.status : 'learning')
