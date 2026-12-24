import { describe, expect, it } from 'vitest'
import { needsLook, parseAnswers, parseQuestions } from '@/lib/pdf'

/** 一行文字：[x, 文字] 的清單，行距 20 */
const page = (...lines) => lines.flatMap((line, i) => line.map(([x, text]) => ({ x, y: 800 - i * 20, text })))

describe('試題', () => {
  const pages = [
    page(
      [[60, '114年專門職業及技術人員普通考試導遊人員、領隊人員考試試題']],
      [[40, '類'], [80, '科：華語導遊人員']],
      [[40, '科'], [80, '目：觀光資源概要']],
      [[40, '考試時間：1小時'], [400, '座號：']],
      [[40, '1'], [70, '甲題第一行，提到 3 件事']],
      [[70, '甲題第二行']],
      [[70, '\ue18c一'], [150, '\ue18d二'], [230, '\ue18e三'], [310, '\ue18f四']],
      [[40, '25'], [70, '這個 25 只是靠左的數字']]
    ),
    page(
      [[40, '代號：3301'], [400, '頁次：4－2']],
      [[40, '2'], [70, '乙題']],
      [[70, '\ue18c甲\ue18d乙\ue18e丙\ue18f丁\u02c9']]
    )
  ]
  const got = parseQuestions(pages)

  it('讀出考卷資訊', () => expect(got).toMatchObject({ year: 114, category: '華語導遊人員', subject: '觀光資源概要' }))
  it('題目跨行、選項同行或連在一起都能拆開', () => {
    expect(got.questions).toHaveLength(2)
    expect(got.questions[0].content).toBe('甲題第一行，提到 3 件事甲題第二行')
    expect(got.questions[1]).toMatchObject({ content: '乙題', options: ['甲', '乙', '丙', '丁'] })
  })
})

describe('答案', () => {
  const table = (cells, ...notes) => [page(
    cells.map((_, i) => [60 + i * 40, `第${i + 1}題`]),
    cells.map((c, i) => [60 + i * 40, c]),
    ...notes.map(n => [[60, n]])
  )]

  it('全形、半形都認得', () => expect(parseAnswers(table(['Ａ', 'B', 'Ｄ'])).answers).toEqual([[0], [1], [3]]))

  it('更正的「#」佔一格，後面的答案不會往前錯位', () => {
    const got = parseAnswers(table(['#', 'C', 'C', 'B', '＃', 'A'], '備註：第1題一律給分。第5題答Ａ或Ｃ或ＡＣ者均給分。'))
    expect(got.answers).toEqual([[0, 1, 2, 3], [2], [2], [1], [0, 2], [0]])
    expect(got.corrected).toEqual([1, 5])
  })

  it('一次更正好幾題', () => {
    expect(parseAnswers(table(['#', 'B', '#'], '備註：第1、3題一律給分。')).answers).toEqual([[0, 1, 2, 3], [1], [0, 1, 2, 3]])
  })

  it('官方表頭也提到備註，不會被當成備註讀', () => {
    const pages = table(['Ｃ', '#', 'Ａ', '#'], '備註：第2題答Ａ或Ｃ者均給分，第4題一律給分。')
    pages[0].push({ x: 60, y: 820, text: '標準答案：答案標註#者，表該題有更正答案，其更正內容詳見備註。' })
    expect(parseAnswers(pages)).toEqual({ answers: [[2], [0, 2], [0], [0, 1, 2, 3]], corrected: [2, 4] })
  })

  it('觀光署的檔案把說明裡的「#」和備註裡的選項拆成單獨片段，也不會多算', () => {
    const pages = table(['Ｃ', '#', 'Ａ'])
    pages[0].push(
      { x: 60, y: 820, text: '答案標註' }, { x: 120, y: 820, text: '#' }, { x: 140, y: 820, text: '者，表該題有更正答案，其更正內容詳見備註。' },
      { x: 60, y: 700, text: '備註：第2題答' }, { x: 140, y: 700, text: 'Ａ' }, { x: 155, y: 700, text: '或' }, { x: 170, y: 700, text: 'Ｂ' }, { x: 185, y: 700, text: '者均給分' }
    )
    expect(parseAnswers(pages)).toEqual({ answers: [[2], [0, 1], [0]], corrected: [2] })
  })

  it('備註看不懂時留空，讓人自己填', () => {
    const { answers } = parseAnswers(table(['A', '#', 'B']))
    expect(answers).toEqual([[0], [], [1]])
    expect(needsLook({ content: '題', options: ['a', 'b', 'c', 'd'], answers: answers[1] })).toBe('沒有答案')
  })
})
