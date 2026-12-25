import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import EssayGrade from './EssayGrade.vue'

const point = (status) => ({ title: status, status, comment: '' })
const part = (label) => ({ label, score: 10, max: 25, direction: '', points: ['hit', 'missed', 'partial', 'missed'].map(point) })
const render = (parts) => mount(EssayGrade, {
  props: { grade: { score: '20.0', max_score: '50.0', feedback: { summary: '', improve: [], parts, laws: [] } } }
})

describe('EssayGrade', () => {
  it('沒寫到的排最前面，收合時看得到各有幾點', () => {
    const wrapper = render([part('(一)'), part('(二)')])
    const [first] = wrapper.findAll('.part')
    expect(first.findAll('.status').map((item) => item.text())).toEqual(['沒寫到', '沒寫到', '不完整', '有寫到'])
    expect(first.findAll('.tally span').map((item) => item.text())).toEqual(['沒寫到 2', '不完整 1', '有寫到 1'])
    expect(first.attributes('open')).toBeUndefined()
  })

  it('只有一個小題就直接打開', () => {
    expect(render([part('本題')]).find('.part').attributes('open')).toBeDefined()
  })
})
