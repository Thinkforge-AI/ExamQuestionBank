import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import ExamMenu from './ExamMenu.vue'
import examService from '@/services/examService'

const push = vi.fn()
vi.mock('vue-router', () => ({ useRouter: () => ({ push }) }))
vi.mock('@/services/examService', () => ({ default: { deleteExam: vi.fn(), setCover: vi.fn() } }))

describe('ExamMenu', () => {
  let wrapper
  const item = (text) => wrapper.findAll('[role="menuitem"]').find((b) => b.text() === text)
  const inDialog = (text) => [...document.querySelectorAll('.app-dialog button')].find((b) => b.textContent.trim() === text)
  const choose = async (text) => {
    await wrapper.find('.trigger').trigger('click')
    await item(text).trigger('click')
    await flushPromises()
  }

  beforeEach(() => {
    vi.clearAllMocks()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    wrapper = mount(ExamMenu, { props: { exam: { id: 7, name: '我的考卷' }, cover: 'law-1' }, attachTo: document.body })
  })
  afterEach(() => wrapper.unmount())

  it('opens the editor', async () => {
    await choose('編輯')
    expect(push).toHaveBeenCalledWith('/exams/7/edit')
  })

  it('deletes only after confirming, and stays open when it fails', async () => {
    await choose('刪除')
    expect(document.querySelector('.app-dialog').textContent).toContain('我的考卷')
    expect(examService.deleteExam).not.toHaveBeenCalled()

    examService.deleteExam.mockRejectedValueOnce(new Error('offline'))
    inDialog('刪除考卷').click()
    await flushPromises()
    expect(document.querySelector('.app-dialog').textContent).toContain('刪除失敗')
    expect(wrapper.emitted('deleted')).toBeUndefined()

    examService.deleteExam.mockResolvedValueOnce()
    inDialog('刪除考卷').click()
    await flushPromises()
    expect(examService.deleteExam).toHaveBeenLastCalledWith(7)
    expect(wrapper.emitted('deleted')).toHaveLength(1)
    expect(document.querySelector('.app-dialog')).toBeNull()
  })

  it('changes the cover, or takes it off', async () => {
    examService.setCover.mockResolvedValue()
    await choose('換背景')
    expect(document.querySelector('.cover.on').getAttribute('aria-label')).toBe('圖片 1')
    document.querySelector('[aria-label="圖片 5"]').click()
    inDialog('儲存').click()
    await flushPromises()
    expect(examService.setCover).toHaveBeenCalledWith(7, 'guide-2')

    await choose('換背景')
    inDialog('不放圖片').click()
    inDialog('儲存').click()
    await flushPromises()
    expect(wrapper.emitted('cover')).toEqual([['guide-2'], [null]])
  })
})
