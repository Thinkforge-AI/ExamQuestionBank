/**
 * Integration tests for ExamPreviewView complete exam flow
 * Tests full exam taking workflow from start to results
 * Tests error scenarios and recovery
 * Tests state persistence and restoration
 * 
 * Requirements: All requirements from exam-preview-redesign spec
 */

import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'
import { createRouter, createWebHistory } from 'vue-router'
import { useExamStore } from '@/stores/examStore'

// Mock services
vi.mock('@/services/examService', () => ({
  default: {
    getExam: vi.fn(),
    startExam: vi.fn(),
    saveExamResult: vi.fn(),
    addBookmark: vi.fn(),
    getExamAttempt: vi.fn(),
    startExamAttempt: vi.fn(),
    saveAttemptProgress: vi.fn(),
    abandonExamAttempt: vi.fn(),
    recordAnswer: vi.fn(),
    getCurrentUserId: vi.fn()
  }
}))

vi.mock('@/services/questionService', () => ({
  default: {
    getQuestion: vi.fn()
  }
}))

vi.mock('@/services/essayService', () => ({
  default: { getQuestions: vi.fn(), saveAnswer: vi.fn(), grade: vi.fn(), explain: vi.fn() }
}))

vi.mock('@/services/flashcardService', () => ({
  default: {
    createFlashcard: vi.fn()
  }
}))

import examService from '@/services/examService'
import essayService from '@/services/essayService'
import questionService from '@/services/questionService'
import ExamPreviewView from '@/views/ExamPreviewView.vue'

// Mock exam data
const mockExam = {
  id: 1,
  name: 'Test Exam',
  description: 'A test exam for integration testing',
  time_limit: 30,
  exam_questions: [
    {
      id: 1,
      question: 101,
      order: 1,
      question_content: 'What is 2 + 2?',
      question_subject: 'Math',
      question_category: 'Basic'
    },
    {
      id: 2,
      question: 102,
      order: 2,
      question_content: 'What is the capital of France?',
      question_subject: 'Geography',
      question_category: 'Capitals'
    },
    {
      id: 3,
      question: 103,
      order: 3,
      question_content: 'What color is the sky?',
      question_subject: 'Science',
      question_category: 'Nature'
    }
  ]
}

const mockQuestionDetails = {
  101: {
    id: 101,
    content: 'What is 2 + 2?',
    options: [
      { id: 1, content: '3', is_correct: false },
      { id: 2, content: '4', is_correct: true },
      { id: 3, content: '5', is_correct: false }
    ]
  },
  102: {
    id: 102,
    content: 'What is the capital of France?',
    options: [
      { id: 4, content: 'London', is_correct: false },
      { id: 5, content: 'Paris', is_correct: true },
      { id: 6, content: 'Berlin', is_correct: false }
    ]
  },
  103: {
    id: 103,
    content: 'What color is the sky?',
    options: [
      { id: 7, content: 'Green', is_correct: false },
      { id: 8, content: 'Blue', is_correct: true },
      { id: 9, content: 'Red', is_correct: false }
    ]
  }
}

// Create router
const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/exam/:id', name: 'exam-preview', component: ExamPreviewView }
  ]
})

describe('ExamPreviewView Integration Tests', () => {
  let wrapper
  let pinia

  beforeEach(async () => {
    // Reset mocks
    vi.clearAllMocks()
    
    // Setup localStorage mock
    const localStorageMock = {
      store: {},
      getItem: vi.fn((key) => localStorageMock.store[key] || null),
      setItem: vi.fn((key, value) => { localStorageMock.store[key] = value }),
      removeItem: vi.fn((key) => { delete localStorageMock.store[key] }),
      clear: vi.fn(() => { localStorageMock.store = {} })
    }
    global.localStorage = localStorageMock
    
    // Setup navigator mock
    global.navigator = { onLine: true }
    
    // Setup Pinia
    pinia = createPinia()
    setActivePinia(pinia)
    
    // Setup default mock responses
    examService.getExam.mockResolvedValue({ data: mockExam })
    examService.startExam.mockResolvedValue({ data: { success: true } })
    examService.saveExamResult.mockResolvedValue({ data: { success: true } })
    examService.getExamAttempt.mockResolvedValue({ data: null })
    examService.startExamAttempt.mockResolvedValue({ data: { id: 'att-new' } })
    examService.saveAttemptProgress.mockResolvedValue({ data: {} })
    examService.abandonExamAttempt.mockResolvedValue({ data: null })
    examService.getCurrentUserId.mockResolvedValue('user-1')
    examService.recordAnswer.mockResolvedValue({ success: true })

    questionService.getQuestion.mockImplementation((id) => {
      return Promise.resolve({ data: mockQuestionDetails[id] })
    })
    
    // Navigate to exam route
    router.push('/exam/1')
    await router.isReady()
  })

  afterEach(() => {
    if (wrapper) {
      wrapper.unmount()
    }
  })

  const mountComponent = async () => {
    wrapper = mount(ExamPreviewView, {
      global: {
        plugins: [pinia, router],
        stubs: {
          ErrorBoundary: {
            template: '<div><slot /></div>',
            methods: { reset: vi.fn() }
          }
        }
      }
    })
    await flushPromises()
    return wrapper
  }

  describe('Practice Mode', () => {
    const button = (text) => wrapper.findAll('button').find((b) => b.text().includes(text))
    const startPractice = async () => {
      await mountComponent()
      await wrapper.find('button[data-mode="practice"]').trigger('click')
      await flushPromises()
    }

    it('has no timer and shows the answer once an option is picked', async () => {
      await startPractice()
      expect(examService.startExamAttempt).toHaveBeenCalledWith(1, 'practice')
      expect(wrapper.findComponent({ name: 'TimerComponent' }).exists()).toBe(false)
      expect(wrapper.find('.feedback').exists()).toBe(false)

      const options = mockQuestionDetails[101].options
      const wrong = options.findIndex((o) => !o.is_correct)
      const right = options.findIndex((o) => o.is_correct)
      await wrapper.findAll('.option-item')[wrong].trigger('click')
      expect(wrapper.find('.feedback').text()).toContain('答錯了')
      expect(examService.recordAnswer).toHaveBeenCalledWith({ question: 101, is_correct: false })

      // The first choice stands
      await wrapper.findAll('.option-item')[right].trigger('click')
      expect(wrapper.vm.userAnswers[0]).toBe(options[wrong].id)
      expect(examService.recordAnswer).toHaveBeenCalledTimes(1)
    })

    it('saves no result when it ends, and closes the attempt', async () => {
      global.confirm = vi.fn(() => true)
      await startPractice()
      await wrapper.findAll('.option-item')[0].trigger('click')
      await button('結束練習').trigger('click')
      await flushPromises()
      expect(wrapper.vm.examResults.total).toBe(1) // only the answered question
      expect(examService.saveExamResult).not.toHaveBeenCalled()
      expect(examService.abandonExamAttempt).toHaveBeenCalledWith('att-new')
    })

    it('resumes as practice, and asks before switching to a mock exam', async () => {
      examService.getExamAttempt.mockResolvedValue({ data: {
        id: 'att-p', mode: 'practice', answers: { 101: 2 }, flagged: [], current_question_id: 102,
        elapsed_seconds: 9999, time_limit_seconds: null, updated_at: new Date().toISOString()
      } })
      await mountComponent()
      expect(wrapper.find('.resume-modal').text()).toContain('上次的練習還沒寫完')
      await button('先不要').trigger('click')
      await wrapper.find('button[data-mode="mock"]').trigger('click')
      expect(wrapper.find('.resume-modal').text()).toContain('改成模擬考')
      expect(examService.startExamAttempt).not.toHaveBeenCalled()

      await button('清除並開始').trigger('click')
      await flushPromises()
      expect(examService.abandonExamAttempt).toHaveBeenCalledWith('att-p')
      expect(examService.startExamAttempt).toHaveBeenCalledWith(1, 'mock')
    })

    it('does not reveal answers in a mock exam', async () => {
      await mountComponent()
      await wrapper.find('button[data-mode="mock"]').trigger('click')
      await flushPromises()
      await wrapper.findAll('.option-item')[0].trigger('click')
      expect(wrapper.find('.feedback').exists()).toBe(false)
      expect(examService.recordAnswer).not.toHaveBeenCalled()
    })
  })

  describe('Exams with essay questions', () => {
    const TEXT = '甲的行為成立竊盜罪，理由是他未經同意移轉了他人動產的持有，主觀上也有不法所有意圖。'
    const button = (text) => wrapper.findAll('button').find((b) => b.text().includes(text))
    const essay = (id, order) => ({ id: order, question: id, order, question_type: 'essay' })
    const open = async (mode, exam_questions) => {
      examService.getExam.mockResolvedValue({ data: { ...mockExam, exam_questions } })
      await mountComponent()
      await wrapper.find(`button[data-mode="${mode}"]`).trigger('click')
      await flushPromises()
    }
    const mixed = [essay(1877, 1), ...mockExam.exam_questions.slice(0, 2).map((q) => ({ ...q, order: q.order + 1 })), essay(1880, 4)]
    const grade = (id, answer) => ({ id, question_id: 1877, answer, score: 60, max_score: 100, created_at: new Date().toISOString(), feedback: { parts: [] } })
    let answers, grades

    beforeEach(() => {
      global.confirm = vi.fn(() => true)
      answers = []
      grades = []
      essayService.saveAnswer.mockResolvedValue()
      essayService.getQuestions.mockImplementation(async (ids) => ({
        questions: ids.map((id, i) => ({ id, number: i + 1, points: 100, content: `申論 ${id}`, origin: '' })), answers, grades, explanations: []
      }))
    })

    it('puts the essays after the choice questions, each numbered from 1', async () => {
      await open('mock', mixed)
      expect(essayService.getQuestions).toHaveBeenCalledWith([1877, 1880])
      expect(questionService.getQuestion).not.toHaveBeenCalledWith(1877)
      expect(wrapper.findAll('.question-group').map((g) => g.findAll('button').map((b) => b.text()).join())).toEqual(['1,2', '1,2'])
      await wrapper.findAll('.question-button')[2].trigger('click')
      expect(wrapper.find('.testing-info').text()).toContain('申論題 1 / 2')
      expect(button('AI 閱卷')).toBeUndefined()
      expect(wrapper.find('.essay').text()).not.toContain('解析')
    })

    it('keeps the essay with the attempt, and scores only the choice questions', async () => {
      await open('mock', mixed)
      await wrapper.findAll('.option-item')[1].trigger('click')
      await wrapper.findAll('.question-button')[2].trigger('click')
      await wrapper.find('textarea').setValue(TEXT)
      await wrapper.find('textarea').trigger('keydown', { key: 'ArrowRight' })
      expect(wrapper.find('textarea').exists()).toBe(true)
      expect(JSON.parse(localStorage.store['exam-attempt:1']).answers).toEqual({ 101: 2, 1877: TEXT })

      await button('交卷').trigger('click')
      await flushPromises()
      expect(wrapper.vm.examResults).toMatchObject({ correct: 1, total: 2, score: 50, wrongQuestionIds: [102] })
      expect(examService.saveExamResult).toHaveBeenCalledWith(expect.objectContaining({ total_count: 2, wrong_question_ids: [102] }))
      expect(essayService.saveAnswer).toHaveBeenCalledTimes(1)
      expect(essayService.saveAnswer).toHaveBeenCalledWith(1877, TEXT)
      expect(wrapper.find('.score-display').text()).toContain('申論題寫了 1 / 2 題')

      // Handing in sends the written essay for grading, once
      expect(essayService.grade).toHaveBeenCalledTimes(1)
      const [item] = essayService.grade.mock.calls[0]
      expect(item).toMatchObject({ id: 1877, text: TEXT })
      item.grading = true
      await flushPromises()
      expect(wrapper.find('.essay-results').text()).toContain('閱卷中')
      expect(wrapper.find('.score-display').text()).toContain('閱卷中')
      Object.assign(item, { grading: false, grades: [grade('g', TEXT)] })
      await flushPromises()
      expect(wrapper.find('.essay-results nav').text()).toContain('60 / 100 分')
    })

    it('starts a mock exam blank and keeps an ungraded draft after the new answer', async () => {
      answers = [{ question_id: 1877, content: '之前的草稿' }]
      grades = [grade('old', '更早的作答')]
      await open('mock', [essay(1877, 1)])
      expect(wrapper.find('textarea').element.value).toBe('')
      await wrapper.find('textarea').setValue(TEXT)
      await button('交卷').trigger('click')
      await flushPromises()
      const [, saved] = essayService.saveAnswer.mock.calls[0]
      expect(saved.startsWith(TEXT)).toBe(true)
      expect(saved).toContain('之前的草稿')
      expect(wrapper.find('.essay-results').text()).not.toContain('60 / 100') // an earlier sitting's grade
      // Nothing to score: no result, and the attempt is closed
      expect(examService.saveExamResult).not.toHaveBeenCalled()
      expect(examService.abandonExamAttempt).toHaveBeenCalledWith('att-new')
    })

    it('practises from the earlier draft, with grading at hand', async () => {
      answers = [{ question_id: 1877, content: TEXT }]
      await open('practice', [essay(1877, 1)])
      expect(wrapper.find('textarea').element.value).toBe(TEXT)
      expect(button('AI 閱卷').attributes('disabled')).toBeUndefined()
      expect(button('解析')).toBeDefined()
    })

    it('does not carry grading over to the next sitting', async () => {
      essayService.grade.mockImplementation(async (item) => { item.grading = true })
      await open('mock', [essay(1877, 1)])
      await wrapper.find('textarea').setValue(TEXT)
      await button('交卷').trigger('click')
      await flushPromises()
      await button('再寫一次').trigger('click')
      await flushPromises()
      expect(wrapper.find('textarea').element.value).toBe('')
      expect(wrapper.find('textarea').attributes('disabled')).toBeUndefined()
    })

    it('resumes the essay text', async () => {
      examService.getExamAttempt.mockResolvedValue({ data: {
        id: 'att-m', mode: 'mock', answers: { 1880: TEXT }, flagged: [], current_question_id: 1880,
        elapsed_seconds: 5, time_limit_seconds: null, updated_at: new Date().toISOString()
      } })
      examService.getExam.mockResolvedValue({ data: { ...mockExam, exam_questions: mixed } })
      await mountComponent()
      await button('繼續作答').trigger('click')
      await flushPromises()
      expect(wrapper.find('textarea').element.value).toBe(TEXT)
    })

    it('does not open the exam without its essays', async () => {
      essayService.getQuestions.mockRejectedValue(new Error('offline'))
      examService.getExam.mockResolvedValue({ data: { ...mockExam, exam_questions: mixed } })
      await mountComponent()
      expect(wrapper.find('button[data-mode]').exists()).toBe(false)
    })
  })

  describe('Exam Loading', () => {
    it('should load exam data on mount', async () => {
      await mountComponent()
      
      expect(examService.getExam).toHaveBeenCalledWith('1')
      expect(wrapper.text()).toContain('Test Exam')
    })

    it('should display exam metadata correctly', async () => {
      await mountComponent()
      
      expect(wrapper.text()).toContain('Test Exam')
      expect(wrapper.text()).toContain('A test exam for integration testing')
    })

    it('should show loading state while fetching exam', async () => {
      examService.getExam.mockImplementation(() => new Promise(() => {}))
      
      wrapper = mount(ExamPreviewView, {
        global: {
          plugins: [pinia, router],
          stubs: {
            ErrorBoundary: {
              template: '<div><slot /></div>'
            }
          }
        }
      })
      
      // Component shows Chinese loading text
      expect(wrapper.text()).toContain('載入考卷中')
    })

    it('should display error message on load failure', async () => {
      examService.getExam.mockRejectedValue({ 
        response: { status: 404 } 
      })
      
      await mountComponent()
      
      expect(wrapper.text()).toContain('找不到此考卷')
    })

    it('should display network error message when offline', async () => {
      global.navigator = { onLine: false }
      examService.getExam.mockRejectedValue(new Error('Network Error'))
      
      await mountComponent()
      
      expect(wrapper.text()).toContain('無法連接到伺服器')
    })
  })

  describe('Exam Start Flow', () => {
    it('should start exam when start button is clicked', async () => {
      await mountComponent()
      
      const startButton = wrapper.find('button[data-mode="mock"]')
      expect(startButton.exists()).toBe(true)
      
      await startButton.trigger('click')
      await flushPromises()
      
      expect(examService.startExam).toHaveBeenCalledWith(1)
    })

    it('should show testing interface after starting exam', async () => {
      await mountComponent()
      
      const startButton = wrapper.find('button[data-mode="mock"]')
      await startButton.trigger('click')
      await flushPromises()
      
      expect(wrapper.find('.testing-interface').exists()).toBe(true)
    })

    it('should display first question after starting', async () => {
      await mountComponent()
      
      const startButton = wrapper.find('button[data-mode="mock"]')
      await startButton.trigger('click')
      await flushPromises()
      
      expect(wrapper.text()).toContain('第 1 / 3 題')
    })
  })

  describe('Question Navigation', () => {
    beforeEach(async () => {
      await mountComponent()
      const startButton = wrapper.find('button[data-mode="mock"]')
      await startButton.trigger('click')
      await flushPromises()
    })

    it('should navigate to next question', async () => {
      const nextButton = wrapper.find('button[aria-label="下一題"]')
      await nextButton.trigger('click')
      
      expect(wrapper.text()).toContain('第 2 / 3 題')
    })

    it('should navigate to previous question', async () => {
      // Go to question 2
      const nextButton = wrapper.find('button[aria-label="下一題"]')
      await nextButton.trigger('click')
      
      // Go back to question 1
      const prevButton = wrapper.find('button[aria-label="上一題"]')
      await prevButton.trigger('click')
      
      expect(wrapper.text()).toContain('第 1 / 3 題')
    })

    it('should disable previous button on first question', async () => {
      const prevButton = wrapper.find('button[aria-label="上一題"]')
      expect(prevButton.attributes('disabled')).toBeDefined()
    })

    it('offers to submit instead of a next question on the last one', async () => {
      const next = () => wrapper.find('button[aria-label="下一題"]')
      await next().trigger('click')
      await next().trigger('click')

      expect(next().exists()).toBe(false)
      expect(wrapper.find('.quiz-actions .next').text()).toBe('交卷')
    })
  })

  describe('Answer Selection', () => {
    beforeEach(async () => {
      await mountComponent()
      const startButton = wrapper.find('button[data-mode="mock"]')
      await startButton.trigger('click')
      await flushPromises()
    })

    it('should allow selecting an answer', async () => {
      const options = wrapper.findAll('.option-item')
      if (options.length > 0) {
        await options[0].trigger('click')
        expect(options[0].classes()).toContain('selected')
      }
    })

    it('should preserve answers when navigating between questions', async () => {
      // Select answer on question 1
      const options = wrapper.findAll('.option-item')
      if (options.length > 0) {
        await options[0].trigger('click')
      }
      
      // Navigate to question 2 and back
      const nextButton = wrapper.find('button[aria-label="下一題"]')
      await nextButton.trigger('click')
      
      const prevButton = wrapper.find('button[aria-label="上一題"]')
      await prevButton.trigger('click')
      
      // Check answer is still selected
      const optionsAfter = wrapper.findAll('.option-item')
      if (optionsAfter.length > 0) {
        expect(optionsAfter[0].classes()).toContain('selected')
      }
    })
  })

  describe('Exam Submission', () => {
    beforeEach(async () => {
      await mountComponent()
      const startButton = wrapper.find('button[data-mode="mock"]')
      await startButton.trigger('click')
      await flushPromises()
      
      // Mock confirm dialog
      global.confirm = vi.fn(() => true)
    })

    it('should submit exam when submit button is clicked', async () => {
      const submitButton = wrapper.find('button[data-action="submit"]')
      await submitButton.trigger('click')
      await flushPromises()
      
      expect(examService.saveExamResult).toHaveBeenCalled()
    })

    it('should show results after submission', async () => {
      const submitButton = wrapper.find('button[data-action="submit"]')
      await submitButton.trigger('click')
      await flushPromises()
      
      expect(wrapper.find('.results-panel').exists()).toBe(true)
    })

    it('should display quiz message after submission', async () => {
      const submitButton = wrapper.find('button[data-action="submit"]')
      await submitButton.trigger('click')
      await flushPromises()
      
      expect(wrapper.text()).toContain('已交卷')
    })

    it('should handle submission failure gracefully', async () => {
      examService.saveExamResult.mockRejectedValue(new Error('Server error'))
      
      const submitButton = wrapper.find('button[data-action="submit"]')
      await submitButton.trigger('click')
      await flushPromises()
      
      // Should still show results even if save fails
      expect(wrapper.find('.results-panel').exists()).toBe(true)
    })
  })

  describe('State Persistence', () => {
    // An unfinished attempt on question 2 (id 102), with question 1 answered and 10 minutes used
    const saveUnfinishedAttempt = (overrides = {}) => {
      localStorage.store['exam-attempt:1'] = JSON.stringify({
        v: 1,
        examId: 1,
        answers: { 101: 2 },
        flagged: [102],
        currentQuestionId: 102,
        elapsedSeconds: 600,
        updatedAt: new Date().toISOString(),
        ...overrides
      })
    }

    const findButton = (text) => wrapper.findAll('button').find((b) => b.text().includes(text))

    it('should persist the attempt per exam', async () => {
      await mountComponent()
      const startButton = wrapper.find('button[data-mode="mock"]')
      await startButton.trigger('click')
      await flushPromises()

      expect(localStorage.setItem).toHaveBeenCalledWith('exam-attempt:1', expect.any(String))
      const saved = JSON.parse(localStorage.store['exam-attempt:1'])
      expect(saved.elapsedSeconds).toBe(0)
      expect(saved.currentQuestionId).toBe(101)
    })

    it('should save answers by question id', async () => {
      await mountComponent()
      await wrapper.find('button[data-mode="mock"]').trigger('click')
      await flushPromises()
      wrapper.vm.userAnswers[0] = 2
      await wrapper.find('button[aria-label="下一題"]').trigger('click')

      const saved = JSON.parse(localStorage.store['exam-attempt:1'])
      expect(saved.answers).toEqual({ 101: 2 })
      expect(saved.currentQuestionId).toBe(102)
    })

    it('should ask before resuming instead of resuming silently', async () => {
      saveUnfinishedAttempt()
      await mountComponent()

      expect(wrapper.find('.testing-interface').exists()).toBe(false)
      expect(wrapper.text()).toContain('上次的模擬考還沒寫完')
      expect(wrapper.text()).toContain('1 / 3 題')
      expect(wrapper.text()).toContain('20 分鐘') // 30 min limit − 10 min used
      expect(wrapper.text()).toContain('第 2 題')
    })

    it('should continue from the saved question with the saved answers', async () => {
      saveUnfinishedAttempt()
      await mountComponent()

      await findButton('繼續作答').trigger('click')
      await flushPromises()

      expect(wrapper.find('.testing-interface').exists()).toBe(true)
      expect(wrapper.text()).toContain('第 2 / 3 題')
      expect(wrapper.vm.userAnswers).toEqual({ 0: 2 })
      expect(examService.startExam).not.toHaveBeenCalled()
    })

    it('should reopen the prompt from the start button after dismissing it', async () => {
      saveUnfinishedAttempt()
      await mountComponent()

      await findButton('先不要').trigger('click')
      expect(wrapper.text()).not.toContain('上次的模擬考還沒寫完')

      const startButton = wrapper.find('button[data-mode="mock"]')
      expect(startButton.text()).toContain('繼續模擬考')
      await startButton.trigger('click')
      expect(wrapper.text()).toContain('上次的模擬考還沒寫完')
    })

    it('should confirm before clearing progress to start over', async () => {
      saveUnfinishedAttempt()
      await mountComponent()

      await findButton('重新開始').trigger('click')
      expect(wrapper.text()).toContain('清除進度並重新開始？')
      expect(localStorage.removeItem).not.toHaveBeenCalledWith('exam-attempt:1')

      await findButton('清除並開始').trigger('click')
      await flushPromises()

      expect(localStorage.removeItem).toHaveBeenCalledWith('exam-attempt:1')
      expect(wrapper.text()).toContain('第 1 / 3 題')
      expect(wrapper.vm.userAnswers).toEqual({})
    })

    it('should offer to grade an attempt whose time is used up', async () => {
      global.confirm = vi.fn(() => true)
      saveUnfinishedAttempt({ elapsedSeconds: 30 * 60 })
      await mountComponent()

      expect(wrapper.text()).toContain('上次模擬考的時間已經用完')
      expect(findButton('繼續作答')).toBeUndefined()

      await findButton('交卷').trigger('click')
      await flushPromises()

      expect(wrapper.find('.results-panel').exists()).toBe(true)
      expect(examService.saveExamResult).toHaveBeenCalled()
    })

    it('should clear the saved attempt on submission', async () => {
      await mountComponent()
      const startButton = wrapper.find('button[data-mode="mock"]')
      await startButton.trigger('click')
      await flushPromises()

      global.confirm = vi.fn(() => true)
      const submitButton = wrapper.find('button[data-action="submit"]')
      await submitButton.trigger('click')
      await flushPromises()

      expect(localStorage.removeItem).toHaveBeenCalledWith('exam-attempt:1')
      expect(localStorage.store['exam-attempt:1']).toBeUndefined()
    })
  })

  describe('Server Sync', () => {
    const findButton = (text) => wrapper.findAll('button').find((b) => b.text().includes(text))
    const minutesAgo = (m) => new Date(Date.now() - m * 60_000).toISOString()

    // On question 3 with questions 1–2 answered and 5 minutes used, saved on another device
    const serverAttempt = (overrides = {}) => ({
      id: 'att-9',
      exam_id: 1,
      status: 'in_progress',
      answers: { 101: 2, 102: 5 },
      flagged: [],
      current_question_id: 103,
      elapsed_seconds: 300,
      time_limit_seconds: 1800,
      updated_at: minutesAgo(10),
      ...overrides
    })

    const hideTab = () => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' })
      document.dispatchEvent(new Event('visibilitychange'))
    }

    afterEach(() => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' })
    })

    it('offers an attempt saved on another device', async () => {
      examService.getExamAttempt.mockResolvedValue({ data: serverAttempt() })
      await mountComponent()

      const prompt = wrapper.find('.resume-modal').text()
      expect(prompt).toContain('2 / 3 題')
      expect(prompt).toContain('25 分鐘')
      expect(prompt).toContain('第 3 題')

      await findButton('繼續作答').trigger('click')
      await flushPromises()

      expect(wrapper.text()).toContain('第 3 / 3 題')
      expect(examService.startExamAttempt).not.toHaveBeenCalled()
      expect(examService.saveAttemptProgress).toHaveBeenCalledWith('att-9', expect.objectContaining({
        answers: { 101: 2, 102: 5 }, currentQuestionId: 103
      }), expect.objectContaining({ claim: true, keepalive: false, writerId: expect.any(String) }))
    })

    it('drops this device\'s copy of an attempt that was finished elsewhere', async () => {
      localStorage.store['exam-attempt:1'] = JSON.stringify({
        v: 1, examId: 1, attemptId: 'att-old', userId: 'user-1', answers: { 101: 2 }, flagged: [],
        currentQuestionId: 102, elapsedSeconds: 60, updatedAt: minutesAgo(1)
      })
      await mountComponent()

      expect(wrapper.find('.resume-modal').exists()).toBe(false)
      expect(localStorage.store['exam-attempt:1']).toBeUndefined()
      expect(wrapper.find('button[data-mode="mock"]').text()).toContain('模擬考')
    })

    it('prefers newer answers from this device but keeps the larger time used', async () => {
      examService.getExamAttempt.mockResolvedValue({ data: serverAttempt({ elapsed_seconds: 600, updated_at: minutesAgo(30) }) })
      localStorage.store['exam-attempt:1'] = JSON.stringify({
        v: 1, examId: 1, attemptId: 'att-9', userId: 'user-1', answers: { 101: 2, 102: 5, 103: 8 }, flagged: [],
        currentQuestionId: 103, elapsedSeconds: 120, updatedAt: minutesAgo(1)
      })
      await mountComponent()

      const prompt = wrapper.find('.resume-modal').text()
      expect(prompt).toContain('3 / 3 題')
      expect(prompt).toContain('20 分鐘') // 30 − max(10, 2)
    })

    it('ignores progress another account left on this browser', async () => {
      localStorage.store['exam-attempt:1'] = JSON.stringify({
        v: 1, examId: 1, attemptId: null, userId: 'someone-else', answers: { 101: 2 }, flagged: [],
        currentQuestionId: 101, elapsedSeconds: 60, updatedAt: minutesAgo(1)
      })
      await mountComponent()

      expect(wrapper.find('.resume-modal').exists()).toBe(false)
    })

    it('ignores progress an account left on this browser once no one is signed in', async () => {
      examService.getCurrentUserId.mockResolvedValue(null)
      localStorage.store['exam-attempt:1'] = JSON.stringify({
        v: 1, examId: 1, attemptId: null, userId: 'user-1', answers: { 101: 2 }, flagged: [],
        currentQuestionId: 101, elapsedSeconds: 60, updatedAt: minutesAgo(1)
      })
      await mountComponent()

      expect(wrapper.find('.resume-modal').exists()).toBe(false)
    })

    it('keeps the time limit the attempt started with after the exam is edited', async () => {
      examService.getExam.mockResolvedValue({ data: { ...mockExam, time_limit: 60 } })
      examService.getExamAttempt.mockResolvedValue({ data: serverAttempt() }) // started with 30 minutes
      await mountComponent()

      expect(wrapper.find('.resume-modal').text()).toContain('25 分鐘') // 30 − 5, not 60 − 5
      await findButton('繼續作答').trigger('click')
      await flushPromises()
      expect(JSON.parse(localStorage.store['exam-attempt:1']).timeLimitSeconds).toBe(1800)
    })

    it('links a result to a server attempt even when the sitting started offline', async () => {
      global.confirm = vi.fn(() => true)
      examService.startExamAttempt.mockRejectedValueOnce(new Error('Network Error'))
      await mountComponent()
      await wrapper.find('button[data-mode="mock"]').trigger('click')
      await flushPromises()
      expect(wrapper.text()).toContain('進度先存在這台裝置')

      await wrapper.find('button[data-action="submit"]').trigger('click')
      await flushPromises()

      // Back online: the attempt is opened now, so a retried submission can't save twice
      expect(examService.saveExamResult).toHaveBeenCalledWith(expect.objectContaining({ attempt_id: 'att-new' }))
    })

    it('starts the attempt on the server and links the result on submit', async () => {
      global.confirm = vi.fn(() => true)
      await mountComponent()
      await wrapper.find('button[data-mode="mock"]').trigger('click')
      await flushPromises()

      expect(examService.startExamAttempt).toHaveBeenCalledWith(1, 'mock')
      expect(JSON.parse(localStorage.store['exam-attempt:1']).attemptId).toBe('att-new')

      await wrapper.find('button[data-action="submit"]').trigger('click')
      await flushPromises()

      expect(examService.saveExamResult).toHaveBeenCalledWith(expect.objectContaining({ attempt_id: 'att-new' }))
    })

    it('sends progress right away when the tab is hidden', async () => {
      await mountComponent()
      await wrapper.find('button[data-mode="mock"]').trigger('click')
      await flushPromises()
      examService.saveAttemptProgress.mockClear()

      hideTab()
      await flushPromises()

      expect(examService.saveAttemptProgress).toHaveBeenCalledWith('att-new', expect.any(Object), expect.objectContaining({ keepalive: true }))
    })

    it('keeps progress on this device and says so when the server is unreachable', async () => {
      examService.startExamAttempt.mockRejectedValue(new Error('Network Error'))
      await mountComponent()
      await wrapper.find('button[data-mode="mock"]').trigger('click')
      await flushPromises()

      expect(wrapper.find('.testing-interface').exists()).toBe(true)
      expect(wrapper.text()).toContain('進度先存在這台裝置')
      expect(localStorage.store['exam-attempt:1']).toBeDefined()
    })

    it("continues a sitting started offline as the server's attempt when it is newer", async () => {
      examService.getExamAttempt.mockResolvedValue({ data: serverAttempt({ updated_at: minutesAgo(30) }) })
      localStorage.store['exam-attempt:1'] = JSON.stringify({
        v: 1, examId: 1, attemptId: null, userId: 'user-1', answers: { 101: 2, 102: 5, 103: 8 }, flagged: [],
        currentQuestionId: 103, elapsedSeconds: 120, updatedAt: minutesAgo(1)
      })
      await mountComponent()

      expect(wrapper.find('.resume-modal').text()).toContain('3 / 3 題')
      await findButton('繼續作答').trigger('click')
      await flushPromises()

      expect(examService.startExamAttempt).not.toHaveBeenCalled()
      expect(examService.saveAttemptProgress).toHaveBeenCalledWith('att-9', expect.objectContaining({
        answers: { 101: 2, 102: 5, 103: 8 }, elapsedSeconds: 300
      }), expect.objectContaining({ claim: true }))
    })

    describe('when another tab or device continues the attempt', () => {
      const conflict = () => Object.assign(new Error('Attempt is being continued elsewhere'), { conflict: true })

      const startThenLoseIt = async () => {
        await mountComponent()
        await wrapper.find('button[data-mode="mock"]').trigger('click')
        await flushPromises()
        examService.saveAttemptProgress.mockRejectedValue(conflict())
        hideTab() // sends progress now
        await flushPromises()
      }

      it('stops here instead of overwriting the newer answers', async () => {
        await startThenLoseIt()

        expect(wrapper.text()).toContain('這次作答在別的地方接著寫了')
        const saves = examService.saveAttemptProgress.mock.calls.length
        hideTab()
        await flushPromises()
        expect(examService.saveAttemptProgress.mock.calls.length).toBe(saves)
      })

      it('can load the progress saved elsewhere', async () => {
        await startThenLoseIt()
        examService.getExamAttempt.mockResolvedValue({ data: serverAttempt({ id: 'att-new' }) })

        await findButton('載入最新的進度').trigger('click')
        await flushPromises()

        expect(wrapper.find('.testing-interface').exists()).toBe(false)
        const prompt = wrapper.find('.resume-modal').text()
        expect(prompt).toContain('2 / 3 題') // the other device's answers, not this page's
        expect(prompt).toContain('第 3 題')
      })

      it("can keep this page's progress by taking the attempt back", async () => {
        await startThenLoseIt()
        examService.saveAttemptProgress.mockReset().mockResolvedValue({ data: {} })

        await findButton('改用這裡的進度繼續').trigger('click')
        await flushPromises()

        expect(wrapper.text()).not.toContain('這次作答在別的地方接著寫了')
        expect(examService.saveAttemptProgress).toHaveBeenCalledWith('att-new', expect.any(Object), expect.objectContaining({ claim: true }))
      })
    })

    it('closes the old attempt on the server before starting over', async () => {
      examService.getExamAttempt.mockResolvedValue({ data: serverAttempt() })
      await mountComponent()

      await findButton('重新開始').trigger('click')
      await findButton('清除並開始').trigger('click')
      await flushPromises()

      expect(examService.abandonExamAttempt).toHaveBeenCalledWith('att-9')
      expect(examService.startExamAttempt).toHaveBeenCalled()
      expect(examService.abandonExamAttempt.mock.invocationCallOrder[0])
        .toBeLessThan(examService.startExamAttempt.mock.invocationCallOrder[0])
      expect(wrapper.text()).toContain('第 1 / 3 題')
    })

    it('does not start over when the old attempt cannot be closed', async () => {
      examService.getExamAttempt.mockResolvedValue({ data: serverAttempt() })
      examService.abandonExamAttempt.mockRejectedValue(new Error('Network Error'))
      await mountComponent()

      await findButton('重新開始').trigger('click')
      await findButton('清除並開始').trigger('click')
      await flushPromises()

      expect(wrapper.text()).toContain('連不上伺服器，進度沒有清除')
      expect(wrapper.find('.testing-interface').exists()).toBe(false)
      expect(examService.startExamAttempt).not.toHaveBeenCalled()
    })
  })

  describe('Error Recovery', () => {
    it('should provide retry option on network error', async () => {
      examService.getExam.mockRejectedValue({ 
        response: { status: 500 } 
      })
      
      await mountComponent()
      
      const retryButton = wrapper.find('button[aria-label="重新載入"]')
      expect(retryButton.exists()).toBe(true)
    })

    it('should retry loading exam when retry button is clicked', async () => {
      examService.getExam
        .mockRejectedValueOnce({ response: { status: 500 } })
        .mockResolvedValueOnce({ data: mockExam })
      
      await mountComponent()
      
      const retryButton = wrapper.find('button[aria-label="重新載入"]')
      if (retryButton.exists()) {
        await retryButton.trigger('click')
        await flushPromises()
        
        expect(examService.getExam).toHaveBeenCalledTimes(2)
      }
    })
  })

  describe('Accessibility', () => {
    it('should have proper ARIA labels on interactive elements', async () => {
      await mountComponent()
      
      const startButton = wrapper.find('button[data-mode="mock"]')
      expect(startButton.exists()).toBe(true)
      
      const backButton = wrapper.find('button[aria-label="返回"]')
      expect(backButton.exists()).toBe(true)
    })

    it('should have proper role attributes on sections', async () => {
      await mountComponent()
      const startButton = wrapper.find('button[data-mode="mock"]')
      await startButton.trigger('click')
      await flushPromises()
      
      const testingInterface = wrapper.find('[role="main"]')
      expect(testingInterface.exists()).toBe(true)
    })
  })
})

describe('ExamStore Integration', () => {
  let store

  beforeEach(() => {
    setActivePinia(createPinia())
    store = useExamStore()
  })

  it('should calculate results correctly', () => {
    // Setup exam with questions
    store.exam = {
      id: '1',
      name: 'Test Exam',
      questions: [
        {
          id: '1',
          content: 'Question 1',
          options: [
            { id: 1, content: 'A', isCorrect: false },
            { id: 2, content: 'B', isCorrect: true }
          ]
        },
        {
          id: '2',
          content: 'Question 2',
          options: [
            { id: 3, content: 'C', isCorrect: true },
            { id: 4, content: 'D', isCorrect: false }
          ]
        }
      ]
    }
    
    store.startExam()
    
    // Answer first question correctly, second incorrectly
    store.selectAnswer(0, 2) // Correct
    store.selectAnswer(1, 4) // Incorrect
    
    const results = store.calculateExamResults()
    
    expect(results.correctCount).toBe(1)
    expect(results.totalCount).toBe(2)
    expect(results.percentage).toBe(50)
    expect(results.wrongQuestionIds).toContain('2')
  })

  it('should handle all correct answers', () => {
    store.exam = {
      id: '1',
      name: 'Test Exam',
      questions: [
        {
          id: '1',
          content: 'Question 1',
          options: [{ id: 1, content: 'A', isCorrect: true }]
        },
        {
          id: '2',
          content: 'Question 2',
          options: [{ id: 2, content: 'B', isCorrect: true }]
        }
      ]
    }
    
    store.startExam()
    store.selectAnswer(0, 1)
    store.selectAnswer(1, 2)
    
    const results = store.calculateExamResults()
    
    expect(results.correctCount).toBe(2)
    expect(results.percentage).toBe(100)
    expect(results.wrongQuestionIds).toHaveLength(0)
  })

  it('should handle no answers', () => {
    store.exam = {
      id: '1',
      name: 'Test Exam',
      questions: [
        {
          id: '1',
          content: 'Question 1',
          options: [{ id: 1, content: 'A', isCorrect: true }]
        }
      ]
    }
    
    store.startExam()
    // Don't answer any questions
    
    const results = store.calculateExamResults()
    
    expect(results.correctCount).toBe(0)
    expect(results.percentage).toBe(0)
    expect(results.wrongQuestionIds).toContain('1')
  })
})
