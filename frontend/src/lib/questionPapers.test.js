import { describe, expect, it } from 'vitest'
import { filterPapers, groupByPaper } from './questionPapers'

const mc = (id, subject = '民法') => ({ id, type: 'multipleChoice', subject })
const exams = [{ id: 1, name: '113年 律師-民法' }, { id: 2, name: '115年 律師-民法' }]
const links = [
  { exam_id: 1, question_id: 11, order: 2 }, { exam_id: 1, question_id: 12, order: 1 },
  { exam_id: 2, question_id: 11, order: 1 }, { exam_id: 9, question_id: 13, order: 1 }
]
const shape = (papers) => papers.map(({ name, questions }) => [name, questions.map(({ id, number }) => [id, number])])

describe('題目依考卷分組', () => {
  it('新的年度在前、題目照考卷順序，沒有公開考卷的放最後', () => {
    expect(shape(groupByPaper([mc(11), mc(12), mc(13)], exams, links))).toEqual([
      ['115年 律師-民法', [[11, 1]]],
      ['113年 律師-民法', [[12, 1], [11, 2]]],
      ['其他題目', [[13, undefined]]]
    ])
  })

  it('申論題從 source 分組', () => {
    const essay = (id, number) => ({ id, type: 'essay', source: `115年 律師第二試-刑法 第${number}題（50分）` })
    expect(shape(groupByPaper([essay(2, 2), essay(1, 1)]))).toEqual([['115年 律師第二試-刑法', [[1, 1], [2, 2]]]])
  })

  it('篩選後只留有符合題目的考卷，並記得原本幾題', () => {
    const papers = filterPapers(groupByPaper([mc(11), mc(12, '刑法')], exams, links), ({ subject }) => subject === '刑法')
    expect(shape(papers)).toEqual([['113年 律師-民法', [[12, 1]]]])
    expect(papers[0].total).toBe(2)
  })
})
