// 申論題的考卷、題號和配分都寫在 source 裡，例如「115年 司法官、律師第二試-刑法與刑事訴訟法 第2題（100分）」
export const parseEssaySource = (source = '') => {
  const [, exam, number, points] = (source || '').match(/^(.+?)\s*第\s*(\d+)\s*題（(\d+)\s*分）$/) || []
  return exam ? { exam, number: Number(number), points: Number(points) } : null
}

// 題目後面附的條文很長，拆開來才能收合
export const splitReference = (content = '') => {
  const at = content.search(/\n參考[法條][條文][：:]?\n/)
  return at < 0 ? { body: content, reference: '' } : { body: content.slice(0, at), reference: content.slice(at).trim().replace(/^.*\n/, '') }
}

// Markdown 認不出「**重點：**接著的字」這種粗體，因為結尾的 ** 夾在標點和中文字中間，所以先換成標籤
export const boldToHtml = (text = '') => text.replace(/\*\*(\S(?:[^*\n]*[^\s*])?)\*\*/g, '<strong>$1</strong>')

// 字數不算空白和換行
export const countWords = (text = '') => text.replace(/\s/g, '').length

// 太短的作答不送閱卷，和 edge function 的限制一樣
export const MIN_ANSWER = 30

// 作答區要用的一題，見 EssayWorkspace
export const newEssayItem = (question, { grades = [], explanations = [] } = {}) => ({
  id: question.id,
  number: question.number,
  points: question.points,
  origin: question.origin,
  ...splitReference(question.content),
  text: '',
  grades: grades.filter((item) => item.question_id === question.id),
  shown: 0, // 看第幾次的閱卷結果，新的在前
  tab: 'question',
  explanation: explanations.find((item) => item.question_id === question.id) || null,
  explaining: false,
  explainError: '',
  grading: false,
  error: ''
})

// 把題目組成考卷。answered 是寫過的題目 id；grades 新的在前，每題只看最近一次
export const groupPapers = (questions, answered = new Set(), grades = []) => {
  const latest = new Map()
  for (const grade of grades) if (!latest.has(grade.question_id)) latest.set(grade.question_id, grade)
  const papers = new Map()
  for (const question of questions) {
    const info = parseEssaySource(question.source)
    if (!info) continue
    if (!papers.has(info.exam)) papers.set(info.exam, { name: info.exam, questions: [] })
    papers.get(info.exam).questions.push({ id: question.id, ...info })
  }
  return [...papers.values()].map(({ name, questions: list }) => {
    list.sort((a, b) => a.number - b.number)
    const sum = (items, pick) => items.reduce((total, item) => total + pick(item), 0)
    const graded = list.filter(({ id }) => latest.has(id))
    const waiting = list.find(({ id }) => answered.has(id) && !latest.has(id))
    const next = waiting || list.find(({ id }) => !answered.has(id) && !latest.has(id)) || list[0]
    return {
      name,
      id: list[0].id,
      nextId: next.id,
      count: list.length,
      points: sum(list, ({ points }) => points),
      written: list.filter(({ id }) => answered.has(id)).length,
      waiting: !!waiting,
      graded: graded.length,
      score: sum(graded, ({ id }) => Number(latest.get(id).score)),
      gradedPoints: sum(graded, ({ id }) => Number(latest.get(id).max_score))
    }
  })
}
