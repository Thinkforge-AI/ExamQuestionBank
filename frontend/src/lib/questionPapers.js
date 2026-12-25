import { parseEssaySource } from './essay'
import { parseExamName } from './examName'

const OTHER = '其他題目'

// 把題目依歷屆考卷分組，新的年度在前，沒有考卷的放最後。
// 選擇題照考卷裡的順序（links 是 exam_question）；申論題的考卷和題號寫在 source 裡
export const groupByPaper = (questions, exams = [], links = []) => {
  const papers = new Map()
  const placed = new Set()
  const add = (key, name, question, number) => {
    if (!papers.has(key)) papers.set(key, { key, name, ...parseExamName(name), questions: [] })
    papers.get(key).questions.push({ ...question, number })
    placed.add(question.id)
  }

  const byId = new Map(questions.map((question) => [question.id, question]))
  const names = new Map(exams.map((exam) => [exam.id, exam.name]))
  for (const link of links) {
    if (names.has(link.exam_id) && byId.has(link.question_id)) {
      add(`exam-${link.exam_id}`, names.get(link.exam_id), byId.get(link.question_id), link.order)
    }
  }
  for (const question of questions) {
    const essay = question.type === 'essay' && parseEssaySource(question.source)
    if (essay) add(essay.exam, essay.exam, question, essay.number)
  }

  const list = [...papers.values()].sort((a, b) =>
    b.year - a.year || a.category.localeCompare(b.category, 'zh-Hant') || a.title.localeCompare(b.title, 'zh-Hant'))
  list.forEach((paper) => paper.questions.sort((a, b) => a.number - b.number))
  const rest = questions.filter(({ id }) => !placed.has(id))
  if (rest.length) list.push({ key: 'other', name: OTHER, title: OTHER, year: 0, category: '', questions: rest })
  return list
}

// 只留有符合題目的考卷，和符合的那幾題
export const filterPapers = (papers, match) => papers
  .map((paper) => ({ ...paper, total: paper.questions.length, questions: paper.questions.filter(match) }))
  .filter((paper) => paper.questions.length)
