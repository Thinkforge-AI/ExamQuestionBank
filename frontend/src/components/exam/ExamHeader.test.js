import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import ExamHeader from './ExamHeader.vue'

describe('ExamHeader', () => {
  it('displays exam metadata when exam data is provided', () => {
    const exam = {
      name: 'Sample Exam',
      description: 'This is a test exam',
      questions: [{ id: 1 }, { id: 2 }, { id: 3 }],
      timeLimit: 60
    }

    const wrapper = mount(ExamHeader, {
      props: { exam }
    })

    expect(wrapper.find('.exam-title').text()).toBe('Sample Exam')
    expect(wrapper.find('.exam-description').text()).toBe('This is a test exam')
    expect(wrapper.find('.question-count').text()).toBe('3 題')
    expect(wrapper.find('.time-limit').text()).toBe('60 分鐘')
  })

  it('displays appropriate placeholders when exam data is missing', () => {
    const wrapper = mount(ExamHeader, {
      props: { exam: null }
    })

    expect(wrapper.find('.exam-title').text()).toBe('載入考卷中…')
    expect(wrapper.find('.exam-description').exists()).toBe(false)
    expect(wrapper.find('.question-count').text()).toBe('0 題')
    expect(wrapper.find('.time-limit').exists()).toBe(false)
  })

  it('handles partial exam data gracefully', () => {
    const exam = {
      name: 'Partial Exam',
      questions: [{ id: 1 }, { id: 2 }]
      // missing description and timeLimit
    }

    const wrapper = mount(ExamHeader, {
      props: { exam }
    })

    expect(wrapper.find('.exam-title').text()).toBe('Partial Exam')
    expect(wrapper.find('.exam-description').exists()).toBe(false)
    expect(wrapper.find('.question-count').text()).toBe('2 題')
    expect(wrapper.find('.time-limit').exists()).toBe(false)
  })

  it('hides time limit when not provided', () => {
    const exam = {
      name: 'No Time Limit Exam',
      description: 'This exam has no time limit',
      questions: [{ id: 1 }]
      // no timeLimit property
    }

    const wrapper = mount(ExamHeader, {
      props: { exam }
    })

    expect(wrapper.find('.time-limit').exists()).toBe(false)
  })

  it('uses the subject as the title when given, and can go back', async () => {
    const wrapper = mount(ExamHeader, {
      props: { exam: { name: '114年 華語領隊人員-領隊執業法規', questions: [] }, title: '領隊執業法規', label: '華語領隊人員 114 年' }
    })

    expect(wrapper.find('.exam-title').text()).toBe('領隊執業法規')
    expect(wrapper.find('.exam-label').text()).toBe('華語領隊人員 114 年')
    await wrapper.find('.back').trigger('click')
    expect(wrapper.emitted('back')).toHaveLength(1)
  })

  it('applies responsive design classes', () => {
    const exam = {
      name: 'Test Exam',
      questions: [{ id: 1 }]
    }

    const wrapper = mount(ExamHeader, {
      props: { exam }
    })

    expect(wrapper.find('.exam-header').exists()).toBe(true)
    expect(wrapper.find('.exam-info').exists()).toBe(true)
    expect(wrapper.find('.exam-meta').exists()).toBe(true)
  })
})