import { reactive, watch } from 'vue'
import { auth } from './auth'

// 作答進度存在這台裝置，沒登入也能用。每個帳號分開放。
// session:{ mode, set, title, ids, answers, flagged, index, elapsed, limit, done, at }
const storageKey = () => `question-bank:${auth.user?.id || 'guest'}`
const marksKey = () => `question-bank-marks:${auth.user?.id || 'guest'}`

const read = (key) => {
  try { return JSON.parse(localStorage.getItem(key)) || {} } catch { return {} }
}

// marks：每一題最近一次的結果，1 答對、0 答錯。重新開始練習也不會清掉
export const progress = reactive({ sessions: read(storageKey()), marks: read(marksKey()) })

const writeMarks = () => {
  try { localStorage.setItem(marksKey(), JSON.stringify(progress.marks)) } catch { /* 同下 */ }
}

/** results：[題號, 答對與否]；沒有標準答案的（null）不記 */
export function markAnswers(results) {
  for (const [id, correct] of results) if (correct !== null) progress.marks[id] = correct ? 1 : 0
  writeMarks()
}

const write = () => {
  try { localStorage.setItem(storageKey(), JSON.stringify(progress.sessions)) } catch { /* 空間滿了或無痕模式：這次就不保存 */ }
}

watch(() => auth.user?.id, (id) => {
  const own = read(storageKey())
  if (id) {
    // 登入前練到一半的，帶進帳號裡
    const guest = read('question-bank:guest')
    for (const [key, session] of Object.entries(guest)) own[key] ??= session
    try { localStorage.removeItem('question-bank:guest') } catch { /* 同上 */ }
  }
  const marks = read(marksKey())
  if (id) {
    Object.assign(marks, read('question-bank-marks:guest'))
    try { localStorage.removeItem('question-bank-marks:guest') } catch { /* 同上 */ }
  }
  progress.sessions = own
  progress.marks = marks
  write()
  writeMarks()
})

export const sessionKey = (mode, set) => `${mode}:${set}`

export function saveSession(session) {
  session.at = Date.now()
  progress.sessions[sessionKey(session.mode, session.set)] = session
  write()
}

export function dropSession(mode, set) {
  delete progress.sessions[sessionKey(mode, set)]
  write()
}
