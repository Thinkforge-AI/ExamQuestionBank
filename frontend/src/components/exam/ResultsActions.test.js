import { describe, it, expect, vi, beforeEach } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import ResultsActions from './ResultsActions.vue'
import examService from '@/services/examService'
import flashcardService from '@/services/flashcardService'

vi.mock('@/services/examService')
vi.mock('@/services/flashcardService')

describe('ResultsActions', () => {
  let wrapper
  const mountWith = (wrongQuestionIds) => {
    wrapper = mount(ResultsActions, { props: { wrongQuestionIds } })
  }
  const button = (action) => wrapper.find(`[data-action="${action}"]`)
  const click = async (action) => {
    await button(action).trigger('click')
    await flushPromises()
  }

  beforeEach(() => {
    setActivePinia(createPinia())
    vi.resetAllMocks()
  })

  it('offers bookmarks and flashcards only when something was missed', () => {
    mountWith([2, 3, 5])
    expect(button('bookmark').text()).toContain('3 題')
    expect(button('flashcards').text()).toContain('3 張')

    mountWith([])
    expect(button('bookmark').exists()).toBe(false)
    expect(button('flashcards').exists()).toBe(false)
    expect(button('retake').exists()).toBe(true)
  })

  it('bookmarks the missed questions', async () => {
    examService.addBookmark.mockResolvedValue({ success: true })
    mountWith([2, 3])
    await click('bookmark')
    expect(examService.addBookmark).toHaveBeenCalledWith([2, 3])
    expect(wrapper.find('.success-message').text()).toBe('已收藏 2 題')
  })

  it('says so when bookmarking fails, and can be retried', async () => {
    examService.addBookmark.mockRejectedValueOnce(new Error('Network error')).mockResolvedValue({ success: true })
    mountWith([2])
    await click('bookmark')
    expect(wrapper.find('.error-message').text()).toContain('收藏失敗')
    await click('bookmark')
    expect(wrapper.find('.error-message').exists()).toBe(false)
    expect(wrapper.find('.success-message').exists()).toBe(true)
  })

  it('makes flashcards, passing over questions that already have one', async () => {
    flashcardService.createFlashcard
      .mockResolvedValueOnce({ id: 1 })
      .mockRejectedValueOnce(new Error('duplicate key value violates unique constraint'))
    mountWith([2, 3])
    await click('flashcards')
    expect(flashcardService.createFlashcard).toHaveBeenCalledWith({ question: 2 })
    expect(wrapper.find('.success-message').text()).toBe('已做成 1 張快閃卡')
  })

  it('says so when flashcards cannot be made', async () => {
    flashcardService.createFlashcard.mockRejectedValue(new Error('Service unavailable'))
    mountWith([2])
    await click('flashcards')
    expect(wrapper.find('.error-message').exists()).toBe(true)
  })

  it('disables the button while working', async () => {
    examService.addBookmark.mockReturnValue(new Promise(() => {}))
    mountWith([2])
    await button('bookmark').trigger('click')
    expect(button('bookmark').attributes('disabled')).toBeDefined()
  })

  it('asks the page to retake or go back', async () => {
    mountWith([])
    await click('retake')
    await click('list')
    expect(wrapper.emitted()).toMatchObject({ 'retake-exam': [[]], 'return-to-list': [[]] })
  })
})
