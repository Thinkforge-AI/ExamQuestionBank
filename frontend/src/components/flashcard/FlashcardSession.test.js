import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import FlashcardSession from './FlashcardSession.vue'
import flashcardService from '@/services/flashcardService'

vi.mock('@/services/flashcardService', () => ({ default: { reviewFlashcard: vi.fn() } }))

const card = (id) => ({
  id, repetition: 1, interval_days: 1, ease_factor: 2.5,
  question: { content: `題目 ${id}`, subject: '民法', explanation: '看第 87 條', options: [{ id: id * 10, content: '甲', is_correct: true }, { id: id * 10 + 1, content: '乙', is_correct: false }] }
})

describe('FlashcardSession', () => {
  let wrapper
  const open = (props) => {
    wrapper = mount(FlashcardSession, { props: { cards: [card(1), card(2)], ...props }, attachTo: document.body, global: { stubs: { transition: true } } })
  }
  const button = (text) => wrapper.findAll('button').find((b) => b.text().includes(text))
  const press = async (key) => {
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
    await flushPromises()
  }

  beforeEach(() => {
    window.scrollTo = vi.fn()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    flashcardService.reviewFlashcard.mockReset().mockResolvedValue({})
  })
  afterEach(() => {
    wrapper.unmount()
    vi.restoreAllMocks()
  })

  it('hides the answer until it is asked for', async () => {
    open()
    expect(wrapper.find('.right').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('看第 87 條')
    expect(button('記得')).toBeUndefined()
    await button('看答案').trigger('click')
    expect(wrapper.find('.right').text()).toContain('甲')
    expect(wrapper.text()).toContain('看第 87 條')
    expect(button('記得').text()).toContain('6 天後')
  })

  it('suggests 忘記了 after a wrong pick', async () => {
    open()
    await wrapper.findAll('.options button')[1].trigger('click')
    expect(wrapper.text()).toContain('答錯了')
    expect(button('忘記了').classes()).toContain('main')
  })

  it('records each rating and offers the forgotten cards at the end', async () => {
    open()
    await press(' ')
    await press('1')
    await press(' ')
    await press('2')
    expect(flashcardService.reviewFlashcard.mock.calls).toEqual([[1, 1], [2, 3]])
    expect(wrapper.text()).toContain('2 張裡記得 1 張')
    await button('再看忘記的').trigger('click')
    expect(wrapper.emitted('practice')[0][0].map(({ id }) => id)).toEqual([1])
  })

  it('stays on the card when saving fails', async () => {
    flashcardService.reviewFlashcard.mockRejectedValue(new Error('offline'))
    open()
    await button('看答案').trigger('click')
    await button('記得').trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('沒有存到')
    expect(wrapper.text()).toContain('題目 1')
  })

  it('never records anything while practising', async () => {
    open({ practice: true })
    await press('ArrowRight')
    await press('ArrowLeft')
    expect(wrapper.text()).toContain('題目 1')
    await press('ArrowRight')
    await press('ArrowRight')
    expect(wrapper.text()).toContain('練習完了')
    expect(flashcardService.reviewFlashcard).not.toHaveBeenCalled()
  })
})
