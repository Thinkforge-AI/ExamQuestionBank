import { today } from './flashcards'

const KEY = 'flashcards-moved'
// 今天被洗進牌堆的卡片，原本排在哪一天。只記在這個瀏覽器，隔天就沒用了
const read = () => {
  try {
    const { day, dates } = JSON.parse(localStorage.getItem(KEY)) || {}
    return day === today() ? dates : {}
  } catch {
    return {}
  }
}

export const rememberDates = (dates) => {
  try {
    localStorage.setItem(KEY, JSON.stringify({ day: today(), dates: { ...read(), ...Object.fromEntries(dates) } }))
  } catch {
    // 存不了就當作沒有，移出時改排明天
  }
}

// 移出今天之後排哪一天：洗進來的回到原本那天，本來就到期的改明天
export const dateAfterRemoval = (id) => {
  const original = read()[id]
  if (original > today()) return original
  return new Date(Date.parse(today()) + 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
}
