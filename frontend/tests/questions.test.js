import { describe, expect, it } from 'vitest'
import { cleanText, coversWholePapers, formatClock, grade, groupPapers, splitStem, suggestedMinutes, summarize, toQuestion } from '@/lib/questions'

const q = (id, answers, extra = {}) => ({ id, content: '題', options: ['a', 'b', 'c', 'd'], answers, year: 114, category: '甲', subject: '乙', ...extra })

describe('作答判定', () => {
  it('一般題', () => {
    expect(grade(q(1, [2]), 2)).toBe(true)
    expect(grade(q(1, [2]), 0)).toBe(false)
  })
  it('多個答案都給分時，選到其中一個就對', () => {
    expect(grade(q(1, [0, 2]), 2)).toBe(true)
    expect(grade(q(1, [0, 2]), 1)).toBe(false)
  })
  it('沒有標準答案的題目不計分', () => expect(grade(q(1, []), 0)).toBe(null))

  it('結算：沒寫的不進錯題，不計分的不列入總分', () => {
    const sum = summarize([q(1, [0]), q(2, [0]), q(3, [0]), q(4, [])], { 1: 0, 2: 3, 4: 1 })
    expect(sum).toMatchObject({ correct: 1, wrong: 1, blank: 1, ungraded: 1, total: 3, score: 33, wrongIds: [2] })
  })
})

describe('資料整理', () => {
  it('選項照 order 排，答案用索引表示', () => {
    const got = toQuestion({ id: 1, content: ' 題目 ', options: [{ content: 'B', order: 2, is_correct: true }, { content: 'A', order: 1, is_correct: false }] })
    expect(got).toMatchObject({ content: '題目', options: ['A', 'B'], answers: [1] })
  })
  it('清掉 PDF 殘渣', () => {
    expect(cleanText('觀光遊樂業\u02c9')).toBe('觀光遊樂業')
    expect(cleanText('西班牙、荷蘭、英國代號：3301頁次：4－2')).toBe('西班牙、荷蘭、英國')
  })
  it('同年同類科同科目是一份考卷，新的在前', () => {
    const papers = groupPapers([q(1, [0], { year: 104 }), q(2, [0]), q(3, [0]), q(4, [0], { subject: '丙' })])
    expect(papers.map(p => [p.year, p.subject, p.questions.length])).toEqual([[114, '乙', 2], [114, '丙', 1], [104, '乙', 1]])
  })
})

describe('題幹分項', () => {
  it('把依序的敘述拆開', () => {
    expect(splitStem('何者正確？①採伐竹木②使用農藥')).toEqual({ lead: '何者正確？', items: ['①採伐竹木', '②使用農藥'] })
  })
  it('只是提到編號時不拆', () => {
    for (const text of ['①②④何者正確', '關於②③的說明', '沒有編號']) expect(splitStem(text).items).toEqual([])
  })
})

it('時間', () => {
  expect(formatClock(3661)).toBe('1:01:01')
  expect(formatClock(59.9)).toBe('00:59')
  expect(formatClock(-3)).toBe('00:00')
  expect(suggestedMinutes(50)).toBe(60)
  expect(suggestedMinutes(75)).toBe(90)
  expect(suggestedMinutes(3)).toBe(10)
})

it('標籤和整份考卷重複', () => {
  const tag = (...ids) => ({ tags: ids.map(id => ({ id })) })
  const papers = groupPapers([q(1, [0], tag(1, 2)), q(2, [0], tag(1)), q(3, [0], { subject: '丙', ...tag() })])
  expect(coversWholePapers(1, papers)).toBe(true)
  expect(coversWholePapers(2, papers)).toBe(false)
})
