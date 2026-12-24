<template>
  <div class="split-view-container">
    <!-- Main Content Panel -->
    <div class="main-panel">
    <!-- Loading State -->
    <div v-if="isLoading" class="loading-state">
      <div class="spinner"></div>
      <p>載入題目中...</p>
    </div>

    <!-- Error State -->
    <div v-else-if="error" class="error-state">
      <i class="bi bi-exclamation-triangle"></i>
      <p>{{ error }}</p>
      <button class="btn btn-primary" @click="loadQuestions">重試</button>
    </div>

    <!-- Quiz Content -->
    <div v-else-if="questions.length > 0" class="quiz-content">
      <!-- Quiz Header -->
      <div class="quiz-header">
        <div class="quiz-info">
          <button class="btn-back" @click="goBack" title="返回">
            <i class="bi bi-arrow-left"></i>
          </button>
          <div class="quiz-title">
            <h2>題目練習</h2>
            <span class="quiz-progress">第 {{ currentIndex + 1 }} / {{ questions.length }} 題</span>
          </div>
        </div>
        <div class="quiz-tools">
          <button class="btn btn-secondary" @click="confirmExit">結束練習</button>
        </div>
      </div>

      <!-- Progress Bar -->
      <div class="progress-bar-container">
        <div class="progress-bar" :style="{ width: progressPercent + '%' }"></div>
      </div>

      <!-- Question Navigator with Left/Right Arrows -->
      <div v-if="questions.length > 1" class="navigation-section">
        <!-- Left/Right Navigation -->
        <div class="nav-arrows">
          <button 
            class="arrow-btn prev" 
            @click="goToQuestion(currentIndex - 1)"
            :disabled="currentIndex === 0"
            title="上一題"
          >
            <i class="bi bi-chevron-left"></i>
          </button>
          
          <div class="question-navigator">
            <button
              v-for="(q, idx) in questions"
              :key="q.id"
              class="nav-btn"
              :class="{
                active: idx === currentIndex,
                answered: answeredQuestions.has(idx),
                correct: results[idx]?.correct,
                wrong: results[idx]?.correct === false
              }"
              @click="goToQuestion(idx)"
            >
              {{ idx + 1 }}
            </button>
          </div>
          
          <button 
            class="arrow-btn next" 
            @click="goToQuestion(currentIndex + 1)"
            :disabled="currentIndex === questions.length - 1"
            title="下一題"
          >
            <i class="bi bi-chevron-right"></i>
          </button>
        </div>
        
        <!-- Answer Record Summary -->
        <div class="answer-record">
          <span class="record-label">作答紀錄：</span>
          <span class="record-stat correct">
            <i class="bi bi-check-circle-fill"></i> {{ correctCount }}
          </span>
          <span class="record-stat wrong">
            <i class="bi bi-x-circle-fill"></i> {{ totalCount - correctCount - unansweredCount }}
          </span>
          <span class="record-stat unanswered">
            <i class="bi bi-circle"></i> {{ unansweredCount }}
          </span>
        </div>
      </div>

      <!-- Question Display -->
      <div class="question-panel">
        <div class="question-meta">
          <span v-if="currentQuestion?.subject" class="meta-tag subject">
            {{ currentQuestion.subject }}
          </span>
          <span v-if="currentQuestion?.category" class="meta-tag category">
            {{ currentQuestion.category }}
          </span>
          <span v-if="currentQuestion?.difficulty" class="meta-tag difficulty" :class="currentQuestion.difficulty">
            {{ getDifficultyLabel(currentQuestion.difficulty) }}
          </span>
        </div>

        <div class="question-content">
          <p>{{ currentQuestion?.content }}</p>
        </div>

        <!-- Options -->
        <div class="options-list">
          <div
            v-for="(opt, idx) in currentOptions"
            :key="opt.id"
            class="option-item"
            :class="{
              selected: selectedAnswer === opt.id,
              correct: showAnswer && opt.is_correct,
              wrong: showAnswer && selectedAnswer === opt.id && !opt.is_correct,
              disabled: showAnswer
            }"
            @click="!showAnswer && selectAnswer(opt.id)"
          >
            <span class="option-label">{{ getOptionLabel(idx) }}</span>
            <span class="option-text">{{ opt.content }}</span>
            <span v-if="showAnswer && opt.is_correct" class="option-indicator correct">
              <i class="bi bi-check-circle-fill"></i>
            </span>
            <span v-else-if="showAnswer && selectedAnswer === opt.id && !opt.is_correct" class="option-indicator wrong">
              <i class="bi bi-x-circle-fill"></i>
            </span>
          </div>
        </div>

        <!-- Answer Feedback -->
        <div v-if="showAnswer" class="answer-feedback" :class="isCorrect ? 'correct' : 'wrong'">
          <div class="feedback-header">
            <i :class="isCorrect ? 'bi bi-check-circle-fill' : 'bi bi-x-circle-fill'"></i>
            <span>{{ isCorrect ? '答對了！' : '答錯了' }}</span>
          </div>
          <p v-if="!isCorrect" class="correct-answer">
            正確答案：{{ correctAnswerText }}
          </p>
          <div v-if="currentQuestion?.explanation" class="explanation">
            <strong>解析：</strong>
            <p>{{ currentQuestion.explanation }}</p>
          </div>
        </div>
      </div>

      <!-- Action Buttons -->
      <div class="quiz-actions">
        <button
          v-if="!showAnswer"
          class="btn btn-primary btn-lg"
          :disabled="!selectedAnswer"
          @click="checkAnswer"
        >
          確認答案
        </button>
        <template v-else>
          <button 
            class="btn btn-secondary" 
            :class="{ 'btn-flashcard-added': currentInFlashcard }"
            @click="addToFlashcard"
            :disabled="currentInFlashcard"
          >
            <i :class="currentInFlashcard ? 'bi bi-bookmark-check-fill' : 'bi bi-bookmark-plus'"></i>
            {{ currentInFlashcard ? '已加入快閃卡' : '加入快閃卡' }}
          </button>
          <button class="btn btn-primary btn-lg" @click="currentIndex < questions.length - 1 ? nextQuestion() : goBack()">
            {{ currentIndex < questions.length - 1 ? '下一題' : '完成' }}
          </button>
        </template>
      </div>
    </div>

    <!-- Empty State -->
    <div v-else class="empty-state">
      <i class="bi bi-question-circle"></i>
      <p>沒有選擇題目進行練習</p>
      <button class="btn btn-primary" @click="goBack">返回選擇題目</button>
    </div>

    <!-- Exit Confirmation Modal -->
    <div v-if="showExitModal" class="modal-overlay" @click.self="showExitModal = false">
      <div class="modal-content">
        <h3>確定要離開嗎？</h3>
        <p>您的練習進度將不會被保存。</p>
        <div class="modal-actions">
          <button class="btn btn-secondary" @click="showExitModal = false">繼續練習</button>
          <button class="btn btn-primary" @click="exitPractice">確定離開</button>
        </div>
      </div>
    </div>
    </div>

  </div>
</template>

<script setup>
import { ref, computed, onMounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import questionService from '@/services/questionService'
import flashcardService from '@/services/flashcardService'
import { useExamStore } from '@/stores/examStore'

const route = useRoute()
const router = useRouter()
const examStore = useExamStore()

// State
const isLoading = ref(true)
const error = ref(null)
const questions = ref([])
const currentIndex = ref(0)
const currentOptions = ref([])
const selectedAnswer = ref(null)
const showAnswer = ref(false)
const isCorrect = ref(false)
const showResults = ref(false)
const showExitModal = ref(false)
const results = ref({}) // { index: { correct: boolean, selectedAnswer, correctAnswer } }
const answeredQuestions = ref(new Set())
const flashcardStatus = ref(new Set()) // Track which question IDs are in flashcard

// Computed
const currentQuestion = computed(() => questions.value[currentIndex.value])

const progressPercent = computed(() => {
  if (questions.value.length === 0) return 0
  return Math.round((answeredQuestions.value.size / questions.value.length) * 100)
})

const correctCount = computed(() => {
  return Object.values(results.value).filter(r => r.correct).length
})

const totalCount = computed(() => questions.value.length)

const unansweredCount = computed(() => {
  return totalCount.value - answeredQuestions.value.size
})

const scoreClass = computed(() => {
  const percent = (correctCount.value / totalCount.value) * 100
  if (percent >= 80) return 'high'
  if (percent >= 60) return 'medium'
  return 'low'
})

const correctAnswerText = computed(() => {
  const correct = currentOptions.value.find(o => o.is_correct)
  if (!correct) return ''
  const idx = currentOptions.value.indexOf(correct)
  return `${getOptionLabel(idx)}. ${correct.content}`
})

const currentInFlashcard = computed(() => {
  if (!currentQuestion.value?.id) return false
  return flashcardStatus.value.has(currentQuestion.value.id) || currentQuestion.value.is_in_flashcard
})

// Methods
const getOptionLabel = (idx) => String.fromCharCode(65 + idx) // A, B, C, D...

const getDifficultyLabel = (difficulty) => {
  const labels = { easy: '簡單', normal: '普通', medium: '中等', hard: '困難', insane: '地獄' }
  return labels[difficulty] || difficulty
}

const loadQuestions = async () => {
  isLoading.value = true
  error.value = null

  try {
    // Get question IDs from route query
    const idsParam = route.query.ids
    if (!idsParam) {
      error.value = '未指定題目'
      isLoading.value = false
      return
    }

    const questionIds = idsParam.split(',').map(id => parseInt(id.trim())).filter(id => !isNaN(id))

    if (questionIds.length === 0) {
      error.value = '無效的題目 ID'
      isLoading.value = false
      return
    }

    // Load all questions
    const loadPromises = questionIds.map(async (id) => {
      try {
        const [questionRes, optionsRes] = await Promise.all([
          questionService.getQuestion(id),
          questionService.getQuestionOptions(id)
        ])
        return {
          ...questionRes.data,
          options: optionsRes.data || []
        }
      } catch (e) {
        console.error(`Failed to load question ${id}:`, e)
        return null
      }
    })

    const loadedQuestions = await Promise.all(loadPromises)
    questions.value = loadedQuestions.filter(q => q !== null)

    if (questions.value.length === 0) {
      error.value = '無法載入題目'
      return
    }

    // Load first question options
    currentOptions.value = questions.value[0].options || []

  } catch (e) {
    console.error('Failed to load questions:', e)
    error.value = '載入題目失敗，請稍後再試'
  } finally {
    isLoading.value = false
  }
}

const selectAnswer = (optionId) => {
  selectedAnswer.value = optionId
}

const checkAnswer = async () => {
  if (!selectedAnswer.value) return

  const selected = currentOptions.value.find(o => o.id === selectedAnswer.value)
  isCorrect.value = selected?.is_correct || false
  showAnswer.value = true

  // Store result
  results.value[currentIndex.value] = {
    correct: isCorrect.value,
    selectedAnswer: selectedAnswer.value,
    correctAnswer: currentOptions.value.find(o => o.is_correct)?.id
  }
  answeredQuestions.value.add(currentIndex.value)

  // Record answer to backend (for wrong question tracking)
  try {
    if (!isCorrect.value && currentQuestion.value?.id) {
      // This will add to wrong questions if answer is wrong
        await examStore.saveExamResult({
          exam_id: null, // Single question practice, no exam
          score: 0,
          correct_count: 0,
          total_count: 1,
          wrong_question_ids: [currentQuestion.value.id]
        }).catch(() => {}) // Silent fail for practice mode
    }
  } catch (e) {
    // Silent fail, don't interrupt the practice flow
  }
}

const nextQuestion = () => {
  if (currentIndex.value < questions.value.length - 1) {
    currentIndex.value++
    resetQuestionState()
    currentOptions.value = questions.value[currentIndex.value].options || []
  } else {
    // Show results
    showResults.value = true
  }
}

const goToQuestion = (idx) => {
  if (idx >= 0 && idx < questions.value.length) {
    currentIndex.value = idx

    // Restore state for this question if already answered
    if (results.value[idx]) {
      selectedAnswer.value = results.value[idx].selectedAnswer
      showAnswer.value = true
      isCorrect.value = results.value[idx].correct
    } else {
      resetQuestionState()
    }

    currentOptions.value = questions.value[idx].options || []
  }
}

const resetQuestionState = () => {
  selectedAnswer.value = null
  showAnswer.value = false
  isCorrect.value = false
}

const addToFlashcard = async () => {
  if (!currentQuestion.value?.id) return
  if (currentInFlashcard.value) return // Already in flashcard

  try {
    await flashcardService.createFlashcard({ question: currentQuestion.value.id })
    flashcardStatus.value.add(currentQuestion.value.id)
    alert('已加入快閃卡！')
  } catch (e) {
    const errorMsg = e.message || ''
    // Check if error indicates already exists (message contains "已" meaning already)
    if (errorMsg.includes('已') || errorMsg.includes('already') || e.response?.status === 400) {
      // Mark as already in flashcard
      flashcardStatus.value.add(currentQuestion.value.id)
      alert('此題目已在快閃卡中')
    } else {
      console.error('Failed to add to flashcard:', e)
      alert('加入快閃卡失敗')
    }
  }
}

const confirmExit = () => {
  if (answeredQuestions.value.size > 0 && !showResults.value) {
    showExitModal.value = true
  } else {
    exitPractice()
  }
}

const exitPractice = () => {
  showExitModal.value = false
  goBack()
}

const goBack = () => {
  // Check if we came from a specific page
  if (window.history.length > 1) {
    router.back()
  } else {
    router.push('/practice')
  }
}

const reviewQuestions = () => {
  showResults.value = false
  currentIndex.value = 0
  goToQuestion(0)
}

const retryPractice = () => {
  showResults.value = false
  currentIndex.value = 0
  results.value = {}
  answeredQuestions.value.clear()
  resetQuestionState()
  currentOptions.value = questions.value[0]?.options || []
}

// Lifecycle
onMounted(() => {
  loadQuestions()
})
</script>

<style scoped>
/* Split View Container */
.split-view-container {
  display: flex;
  width: 100%;
  min-height: 100vh;
  overflow: hidden;
  background: var(--bg-page);
}

/* Main Content Panel */
.main-panel {
  width: 100%;
  height: 100vh;
  overflow-y: auto;
  background: var(--bg-page);
  transition: width 0.1s ease;
}

.btn-close {
  background: none;
  border: none;
  font-size: 20px;
  color: var(--text-muted);
  cursor: pointer;
  padding: 4px 8px;
  border-radius: 6px;
  line-height: 1;
  transition: all 0.2s;
}

.btn-close:hover {
  background: var(--primary-soft);
  color: var(--text-primary);
}

/* Mobile Styles */
@media (max-width: 768px) {
  .split-view-container {
    display: block;
  }

  .main-panel {
    width: 100% !important;
    height: auto;
    min-height: 100vh;
  }

}

.loading-state,
.error-state,
.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 60vh;
  gap: 16px;
  color: var(--text-secondary);
}

.loading-state .spinner {
  width: 40px;
  height: 40px;
  border: 3px solid var(--border);
  border-top-color: var(--primary);
  border-radius: 50%;
  animation: spin 1s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

.error-state i,
.empty-state i {
  font-size: 48px;
  color: var(--text-muted);
}

.quiz-content {
  max-width: 800px;
  margin: 0 auto;
  padding: 24px;
}

/* Quiz Header */
.quiz-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 16px;
}

.quiz-info {
  display: flex;
  align-items: center;
  gap: 16px;
}

.btn-back {
  width: 40px;
  height: 40px;
  border: 1px solid var(--border);
  background: var(--surface);
  border-radius: 10px;
  cursor: pointer;
  display: grid;
  place-items: center;
  color: var(--text-secondary);
  transition: all 0.2s;
}

.btn-back:hover {
  background: var(--surface-muted);
  color: var(--text-primary);
}

.quiz-title h2 {
  font-size: 20px;
  font-weight: 700;
  color: var(--text-primary);
  margin: 0;
}

.quiz-progress {
  font-size: 14px;
  color: var(--text-secondary);
}

.quiz-tools {
  display: flex;
  gap: 8px;
}

/* Progress Bar */
.progress-bar-container {
  height: 4px;
  background: var(--surface-hover);
  border-radius: 2px;
  margin-bottom: 20px;
  overflow: hidden;
}

.progress-bar {
  height: 100%;
  background: linear-gradient(90deg, var(--primary), var(--primary));
  border-radius: 2px;
  transition: width 0.3s;
}

/* Question Navigator */
/* Navigation Section */
.navigation-section {
  margin-bottom: 20px;
  padding: 16px;
  background: var(--surface);
  border-radius: 12px;
  box-shadow: 0 1px 4px rgba(0,0,0,0.05);
}

.nav-arrows {
  display: flex;
  align-items: center;
  gap: 12px;
  justify-content: center;
}

.arrow-btn {
  width: 44px;
  height: 44px;
  border: 2px solid var(--border);
  background: var(--surface);
  border-radius: 10px;
  font-size: 20px;
  color: var(--primary, var(--primary-text));
  cursor: pointer;
  transition: all 0.2s;
  display: grid;
  place-items: center;
}

.arrow-btn:hover:not(:disabled) {
  background: var(--primary, var(--primary));
  border-color: var(--primary, var(--primary));
  color: var(--on-primary);
}

.arrow-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.question-navigator {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  justify-content: center;
  max-width: 400px;
}

/* Answer Record Summary */
.answer-record {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 16px;
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px solid var(--border);
  font-size: 14px;
}

.record-label {
  color: var(--text-secondary);
  font-weight: 500;
}

.record-stat {
  display: flex;
  align-items: center;
  gap: 4px;
  font-weight: 600;
}

.record-stat.correct {
  color: var(--success);
}

.record-stat.wrong {
  color: var(--danger);
}

.record-stat.unanswered {
  color: var(--text-muted);
}

.nav-btn {
  width: 36px;
  height: 36px;
  border: 2px solid var(--border);
  background: var(--surface);
  border-radius: 8px;
  font-weight: 600;
  font-size: 14px;
  color: var(--text-secondary);
  cursor: pointer;
  transition: all 0.2s;
}

.nav-btn:hover {
  border-color: var(--primary, var(--primary));
  color: var(--primary, var(--primary-text));
}

.nav-btn.active {
  background: var(--primary, var(--primary));
  border-color: var(--primary, var(--primary));
  color: var(--on-primary);
}

.nav-btn.answered {
  background: var(--surface-muted);
  border-color: var(--border-strong);
}

.nav-btn.correct {
  background: var(--success-soft);
  border-color: var(--success);
  color: var(--success);
}

.nav-btn.wrong {
  background: var(--danger-soft);
  border-color: var(--danger);
  color: var(--danger);
}

/* Question Panel */
.question-panel {
  background: var(--surface);
  border-radius: 16px;
  padding: 24px;
  box-shadow: 0 4px 20px rgba(0,0,0,0.06);
  margin-bottom: 20px;
}

.question-meta {
  display: flex;
  gap: 8px;
  margin-bottom: 16px;
  flex-wrap: wrap;
}

.meta-tag {
  padding: 4px 12px;
  border-radius: 20px;
  font-size: 12px;
  font-weight: 600;
}

.meta-tag.subject {
  background: var(--primary-soft);
  color: var(--primary-text);
}

.meta-tag.category {
  background: var(--success-soft);
  color: var(--success);
}

.meta-tag.difficulty {
  background: var(--warning-soft);
  color: var(--warning);
}

.meta-tag.difficulty.easy {
  background: var(--success-soft);
  color: var(--success);
}

.meta-tag.difficulty.hard {
  background: var(--danger-soft);
  color: var(--danger);
}

.question-content {
  font-size: 18px;
  line-height: 1.7;
  color: var(--text-primary);
  margin-bottom: 24px;
}

/* Options */
.options-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.option-item {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 16px;
  border: 2px solid var(--border);
  border-radius: 12px;
  cursor: pointer;
  transition: all 0.2s;
  background: var(--surface);
}

.option-item:hover:not(.disabled) {
  border-color: var(--primary, var(--primary));
  background: var(--bg-page);
}

.option-item.selected {
  border-color: var(--primary, var(--primary));
  background: var(--primary-soft);
}

.option-item.correct {
  border-color: var(--success);
  background: var(--success-soft);
}

.option-item.wrong {
  border-color: var(--danger);
  background: var(--danger-soft);
}

.option-item.disabled {
  cursor: default;
}

.option-label {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background: var(--surface-muted);
  display: grid;
  place-items: center;
  font-weight: 700;
  font-size: 14px;
  color: var(--text-secondary);
  flex-shrink: 0;
}

.option-item.selected .option-label {
  background: var(--primary, var(--primary));
  color: var(--on-primary);
}

.option-item.correct .option-label {
  background: var(--success);
  color: var(--on-primary);
}

.option-item.wrong .option-label {
  background: var(--danger);
  color: var(--on-primary);
}

.option-text {
  flex: 1;
  line-height: 1.5;
  color: var(--text-primary);
}

.option-indicator {
  font-size: 20px;
}

.option-indicator.correct {
  color: var(--success);
}

.option-indicator.wrong {
  color: var(--danger);
}

/* Answer Feedback */
.answer-feedback {
  margin-top: 20px;
  padding: 16px;
  border-radius: 12px;
}

.answer-feedback.correct {
  background: var(--success-soft);
  border: 1px solid #bbf7d0;
}

.answer-feedback.wrong {
  background: var(--danger-soft);
  border: 1px solid var(--danger);
}

.feedback-header {
  display: flex;
  align-items: center;
  gap: 8px;
  font-weight: 700;
  font-size: 16px;
  margin-bottom: 8px;
}

.answer-feedback.correct .feedback-header {
  color: var(--success);
}

.answer-feedback.wrong .feedback-header {
  color: var(--danger);
}

.correct-answer {
  color: var(--text-secondary);
  margin: 8px 0;
}

.explanation {
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px solid rgba(0,0,0,0.1);
  color: var(--text-secondary);
  line-height: 1.6;
}

/* Quiz Actions */
.quiz-actions {
  display: flex;
  justify-content: center;
  gap: 12px;
  flex-wrap: wrap;
}

/* Results Panel */
.results-panel {
  max-width: 500px;
  margin: 60px auto;
  padding: 40px;
  background: var(--surface);
  border-radius: 20px;
  box-shadow: 0 8px 30px rgba(0,0,0,0.08);
  text-align: center;
}

.results-header {
  margin-bottom: 24px;
}

.results-header i {
  font-size: 48px;
  color: var(--warning);
  margin-bottom: 12px;
}

.results-header h2 {
  font-size: 24px;
  color: var(--text-primary);
  margin: 0;
}

.results-score {
  margin-bottom: 24px;
}

.score-circle {
  width: 120px;
  height: 120px;
  border-radius: 50%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  margin: 0 auto 12px;
  border: 4px solid;
}

.score-circle.high {
  background: var(--success-soft);
  border-color: var(--success);
  color: var(--success);
}

.score-circle.medium {
  background: var(--warning-soft);
  border-color: var(--warning);
  color: var(--warning);
}

.score-circle.low {
  background: var(--danger-soft);
  border-color: var(--danger);
  color: var(--danger);
}

.score-value {
  font-size: 36px;
  font-weight: 800;
}

.score-total {
  font-size: 18px;
  opacity: 0.7;
}

.score-label {
  color: var(--text-secondary);
  font-size: 16px;
}

.results-breakdown {
  display: flex;
  justify-content: center;
  gap: 32px;
  margin-bottom: 32px;
}

.breakdown-item {
  display: flex;
  align-items: center;
  gap: 8px;
  font-weight: 600;
}

.breakdown-item.correct {
  color: var(--success);
}

.breakdown-item.wrong {
  color: var(--danger);
}

.results-actions {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

/* Buttons */
.btn {
  padding: 12px 24px;
  border-radius: 10px;
  border: none;
  cursor: pointer;
  font-weight: 600;
  font-size: 14px;
  transition: all 0.2s;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
}

.btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.btn-primary {
  background: linear-gradient(135deg, var(--primary, var(--primary)), var(--primary-hover));
  color: var(--on-primary);
  box-shadow: 0 4px 12px rgba(71, 105, 150, 0.25);
}

.btn-primary:hover:not(:disabled) {
  transform: translateY(-1px);
  box-shadow: 0 6px 20px rgba(71, 105, 150, 0.35);
}

.btn-secondary {
  background: #64748b;
  color: #fff;
}

.btn-secondary:hover:not(:disabled) {
  background: #475569;
}

.btn-flashcard-added {
  background: var(--primary-soft);
  color: var(--primary-text);
  border: 1px solid #C7D2FE;
  cursor: default;
}

.btn-flashcard-added:hover:not(:disabled) {
  background: var(--primary-soft);
  transform: none;
}

.btn-ghost {
  background: transparent;
  color: var(--primary, var(--primary-text));
  border: 1px solid var(--border);
}

.btn-ghost:hover {
  background: var(--surface-muted);
}

.btn-lg {
  padding: 14px 32px;
  font-size: 16px;
}

/* Modal */
.modal-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0,0,0,0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
}

.modal-content {
  background: var(--surface);
  padding: 24px;
  border-radius: 16px;
  max-width: 400px;
  width: 90%;
  text-align: center;
}

.modal-content h3 {
  margin: 0 0 12px;
  color: var(--text-primary);
}

.modal-content p {
  color: var(--text-secondary);
  margin: 0 0 24px;
}

.modal-actions {
  display: flex;
  gap: 12px;
  justify-content: center;
}

/* Responsive */
@media (max-width: 640px) {
  .quiz-content {
    padding: 16px;
  }

  .quiz-header {
    flex-direction: column;
    align-items: flex-start;
    gap: 12px;
  }

  .quiz-tools {
    width: 100%;
    justify-content: flex-end;
  }

  .question-panel {
    padding: 16px;
  }

  .question-content {
    font-size: 16px;
  }

  .option-item {
    padding: 12px;
  }

  .results-panel {
    margin: 24px 16px;
    padding: 24px;
  }

  .results-breakdown {
    flex-direction: column;
    gap: 12px;
  }
}
</style>
