import { describe, expect, it } from 'vitest'
import { marked } from 'marked'
import { boldToHtml, countWords, groupPapers, parseEssaySource, splitReference } from './essay'
import { buildMessages, partPoints, toGrade, toLawRefs } from '../../../supabase/functions/essay-grade/grading.ts'

const LAW = '115年 司法官、律師第二試-刑法與刑事訴訟法'
const Q = [2, 1].map((number) => ({ id: number, source: `${LAW} 第${number}題（100分）` }))

describe('申論題', () => {
  it('標點後面緊接中文字的粗體也會顯示', () => {
    expect(marked.parse(boldToHtml('**第一小題：**地價稅\n- **重點**與**結論：**合法'))).not.toContain('**')
    expect(boldToHtml('2 ** 3 ** 4')).toBe('2 ** 3 ** 4')
  })

  it('從 source 拆出考卷、題號和配分', () => {
    expect(parseEssaySource(Q[0].source)).toEqual({ exam: LAW, number: 2, points: 100 })
    expect(parseEssaySource(null)).toBeNull()
  })

  it('把後面附的條文拆開，沒附就全部是題目', () => {
    expect(splitReference('題目\n參考法條：\n第 1 條\n內容')).toEqual({ body: '題目', reference: '第 1 條\n內容' })
    expect(splitReference('題目參考法條')).toEqual({ body: '題目參考法條', reference: '' })
  })

  it('字數不算空白', () => expect(countWords('甲 乙\n丙')).toBe(3))

  it('組成考卷，寫了還沒閱卷的排在前面給人接著寫', () => {
    const [paper] = groupPapers(Q, new Set([1, 2]), [
      { question_id: 1, score: 60, max_score: 100 }, { question_id: 1, score: 40, max_score: 100 }
    ])
    expect(paper).toMatchObject({ name: LAW, id: 1, nextId: 2, count: 2, points: 200, written: 2, waiting: true, graded: 1, score: 60, gradedPoints: 100 })
  })
})

describe('閱卷', () => {
  const content = '試問：(一)甲（45 分）\n(二)乙？（20分）\n(三)丙（35 分）'
  const reply = (scores) => JSON.stringify({ summary: '', improve: [], parts: scores.map((score) => ({ label: '', score, points: [], direction: '' })) })

  it('讀出各小題配分，不把其他數字當成配分', () => {
    expect(partPoints(content + '，股份 30%，三分之一')).toEqual([45, 20, 35])
    expect(partPoints('沒有配分')).toEqual([])
  })

  it('總分自己加，超過配分就壓回上限', () => {
    const { score, feedback } = toGrade(reply([50, -3, 20]), content)
    expect(score).toBe(65)
    expect(feedback.parts.map((part) => part.max)).toEqual([45, 20, 35])
  })

  it('把 AI 列的條文整理成資料庫的寫法，簡稱換全名、去掉重複', () => {
    const articles = [['刑法', '320'], ['中華民國刑法', '第 320 條'], ['民法', '1030-1'], ['民法', '第 1030 條之 1'], ['公司法', '不確定']]
      .map(([law, article]) => ({ law, article }))
    expect(toLawRefs(JSON.stringify({ articles }))).toEqual([
      { law: '中華民國刑法', article: '第 320 條' }, { law: '民法', article: '第 1030-1 條' }
    ])
  })

  it('查到的條文和查不到的條號都交給 AI', () => {
    const [, { content: message }] = buildMessages({ content, subject: '刑法' }, '作答',
      [{ law: '民法', article: '第 767 條', content: '所有人對於無權占有' }], [{ law: '民法', article: '第 9999 條' }])
    expect(message).toContain('民法第 767 條\n所有人對於無權占有')
    expect(message).toContain('<unverified>民法第 9999 條</unverified>')
  })

  it('小題數量不對就不給分數', () => expect(() => toGrade(reply([10]), content)).toThrow())
})
