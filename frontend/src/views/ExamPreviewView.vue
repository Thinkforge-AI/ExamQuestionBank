<template>
  <div class="exam-preview-container">
    <!-- Error Boundary Wrapper -->
    <ErrorBoundary
      ref="errorBoundaryRef"
      :recoverable="true"
      @retry="handleRetry"
      @error-captured="handleErrorCaptured"
    >
      <!-- Loading State -->
      <ExamPreloader
        v-if="isLoading && !exam"
        :is-loading="true"
        loading-text="載入考卷中…"
        :on-retry="handleRetry"
      />

      <!-- Error State -->
      <ExamPreloader
        v-else-if="error && !exam"
        :is-loading="false"
        :error="error"
        :on-retry="handleRetry"
      />

      <!-- Exam Content -->
      <div v-else-if="exam" class="exam-preview" :class="{ wide: essays.length }">
        <!-- Exam Header (Preview Mode) -->
        <div v-if="!isQuizActive && !showResults" class="start">
          <ExamHeader :exam="normalizedExam" v-bind="headerText" :count="countText" @back="goBack">
            <!-- 沒公開的是自己組的考卷 -->
            <ExamMenu
              v-if="exam.publish === false"
              :exam="exam"
              :cover="cover"
              @cover="cover = $event"
              @deleted="router.replace('/practice')"
            />
          </ExamHeader>
          <div class="modes">
            <button
              v-for="item in modeChoices"
              :key="item.mode"
              type="button"
              class="mode"
              :data-mode="item.mode"
              :disabled="starting"
              @click="chooseMode(item.mode)"
            >
              <i class="bi" :class="item.icon" aria-hidden="true"></i>
              <span class="mode-text">
                <span class="mode-name">{{ item.name }}</span>
                <span>{{ item.desc }}</span>
              </span>
              <i class="bi bi-arrow-right mode-go" aria-hidden="true"></i>
            </button>
          </div>
        </div>

        <!-- Quiz Message -->
        <div v-if="quizMessage" class="quiz-message" :class="{ narrow: !isQuizActive }" role="alert" aria-live="polite">
          {{ quizMessage }}
        </div>

        <!-- Testing Interface (Active Quiz) -->
        <section
          v-if="isQuizActive"
          class="testing-interface"
          role="main"
          :aria-label="MODE_NAMES[mode]"
          @keydown="handleKeyboardNavigation"
        >
          <div class="testing-header">
            <div class="testing-info">
              <strong>{{ MODE_NAMES[mode] }}</strong>
              <span>{{ positionText }}</span>
              <span v-if="lastSavedAt && syncState === 'local'" class="save-status" aria-live="polite">
                <i class="bi bi-cloud-slash" aria-hidden="true"></i>
                <span>進度先存在這台裝置，連上網路後會同步</span>
              </span>
              <span v-else-if="lastSavedAt" class="save-status" aria-live="polite">
                <i class="bi bi-cloud-check" aria-hidden="true"></i>
                <span>進度已自動儲存</span>
              </span>
            </div>
            <TimerComponent
              v-if="timeLimitSeconds"
              :time-limit="timeLimitSeconds"
              :elapsed="elapsedSeconds"
              @time-warning="handleTimeWarning"
              @time-critical="handleTimeCritical"
              @time-expired="handleTimeExpired"
            />
            <button type="button" class="btn btn-outline submit" data-action="submit" @click="handleSubmitExam">
              {{ submitLabel }}
            </button>
          </div>

          <div class="testing-content">
            <div class="testing-main">
              <EssayWorkspace
                v-if="currentEssay"
                class="essay"
                :item="currentEssay"
                :aids="mode === 'practice'"
                @edit="editEssay"
              />
              <QuestionDisplay
                v-else-if="currentQuestion"
                :question="normalizedCurrentQuestion"
                :question-number="currentQuestionIndex + 1"
                :selected-answer="userAnswers[currentQuestionIndex]"
                :reveal="mode === 'practice'"
                @select-answer="selectAnswer"
              />

              <!-- 手機和平板固定在畫面底部 -->
              <div class="quiz-actions" role="group" aria-label="換題">
                <button type="button" class="btn btn-outline" aria-label="上一題" :disabled="currentQuestionIndex === 0" @click="prevQuestion">
                  <i class="bi bi-chevron-left" aria-hidden="true"></i><span class="wide">上一題</span>
                </button>
                <button type="button" class="btn btn-outline open-sheet" aria-haspopup="dialog" :aria-expanded="sheetOpen" @click="sheetOpen = true">
                  <i class="bi bi-grid-3x3-gap" aria-hidden="true"></i>已作答 {{ answeredQuestionsSet.size }} / {{ totalQuestions }}
                </button>
                <button
                  type="button"
                  class="btn btn-outline"
                  :class="{ 'btn-flagged': isCurrentQuestionFlagged }"
                  :aria-label="isCurrentQuestionFlagged ? '取消標記' : '標記這題'"
                  :aria-pressed="isCurrentQuestionFlagged"
                  @click="toggleFlag"
                >
                  <i class="bi" :class="isCurrentQuestionFlagged ? 'bi-flag-fill' : 'bi-flag'" aria-hidden="true"></i>
                  <span class="wide">{{ isCurrentQuestionFlagged ? '取消標記' : '標記' }}</span>
                </button>
                <button v-if="currentQuestionIndex < totalQuestions - 1" type="button" class="btn btn-primary next" aria-label="下一題" @click="nextQuestion">
                  下一題<i class="bi bi-chevron-right" aria-hidden="true"></i>
                </button>
                <button v-else type="button" class="btn btn-primary next" @click="handleSubmitExam">{{ submitLabel }}</button>
              </div>
            </div>

            <!-- 電腦在右側，手機和平板從底部拉出來 -->
            <div v-if="sheetOpen" class="sheet-backdrop" @click="sheetOpen = false"></div>
            <aside class="testing-sidebar" :class="{ open: sheetOpen }" @keydown.esc="sheetOpen = false">
              <button type="button" class="sheet-close" aria-label="關閉" @click="sheetOpen = false">
                <i class="bi bi-x-lg" aria-hidden="true"></i>
              </button>
              <ProgressTracker
                :answered-questions="answeredQuestionsSet"
                :total-questions="totalQuestions"
              />
              <QuestionNavigator
                :questions="normalizedQuestions"
                :current-index="currentQuestionIndex"
                :answered-questions="answeredQuestionsSet"
                :flagged-questions="flaggedQuestions"
                :right-questions="mode === 'practice' ? rightQuestionsSet : null"
                @navigate-to="goToQuestion"
              />
            </aside>
          </div>
        </section>

        <!-- Results Panel -->
        <section v-if="showResults && examResults" class="results-panel" role="main" aria-label="成績">
          <ScoreDisplay
            :results="normalizedResults"
            :title="mode === 'practice' ? '練習結果' : '模擬考成績'"
            :exam-name="exam.name"
            :essays="essays.length ? { written: writtenEssays.length, total: essays.length, note: essayNote } : null"
          >
            <ResultsActions
              :wrong-question-ids="normalizedResults.wrongQuestionIds"
              @retake-exam="handleRetakeExam"
              @return-to-list="goBack"
            />
          </ScoreDisplay>
          <EssayResults v-if="resultEssays.length" :items="resultEssays" />
          <ResultsBreakdown
            v-if="normalizedResults.details.length"
            :results="normalizedResults"
            :title="essays.length ? '選擇題檢討' : undefined"
          />
        </section>
      </div>

      <!-- Empty State -->
      <div v-else class="empty-state" role="status" aria-live="polite">
        <p>{{ errorMessage || '載入考卷中...' }}</p>
      </div>
    </ErrorBoundary>

    <!-- Navigation Warning Modal -->
    <div
      v-if="showNavigationWarning"
      class="modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="warning-title"
    >
      <div class="modal-content">
        <h3 id="warning-title">離開{{ MODE_NAMES[mode] }}？</h3>
        <p>作答進度會保存{{ mode === 'mock' ? '，離開期間不計時' : '' }}。回到這份考卷時可以接著寫。</p>
        <div class="modal-actions">
          <button class="btn btn-secondary" @click="cancelNavigation">取消</button>
          <button class="btn btn-primary" @click="confirmNavigation">確定離開</button>
        </div>
      </div>
    </div>

    <!-- Resume Prompt: an unfinished attempt exists for this exam -->
    <div
      v-if="showResumePrompt && savedAttempt"
      class="modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="resume-title"
      aria-describedby="resume-desc"
    >
      <div class="modal-content resume-modal">
        <template v-if="!confirmingRestart">
          <h3 id="resume-title">{{ savedAttemptTimeUp ? '上次模擬考的時間已經用完' : `上次的${MODE_NAMES[savedAttempt.mode]}還沒寫完` }}</h3>
          <p id="resume-desc">{{ savedAttemptWhen }} 離開，進度都有保存。</p>
          <dl class="resume-facts">
            <div>
              <dt>已作答</dt>
              <dd>{{ savedAttempt.answeredCount }} / {{ totalQuestions }} 題</dd>
            </div>
            <div>
              <dt>還剩時間</dt>
              <dd>{{ savedAttemptTimeLeft }}</dd>
            </div>
            <div>
              <dt>標記待複查</dt>
              <dd>{{ savedAttempt.flagged.size }} 題</dd>
            </div>
            <div>
              <dt>停在</dt>
              <dd>{{ positionOf(savedAttempt.currentIndex) }}</dd>
            </div>
          </dl>
          <p class="resume-note">{{ savedAttempt.mode === 'mock' ? '離開期間不計時。' : '' }}換一台裝置登入，也能接著寫。</p>
          <div class="resume-actions">
            <button v-if="savedAttemptTimeUp" class="btn btn-primary" @click="submitSavedAttempt">
              交卷，看這次的成績
            </button>
            <button v-else class="btn btn-primary" @click="resumeAttempt">
              繼續作答，從{{ positionOf(savedAttempt.currentIndex) }}開始
            </button>
            <button class="btn btn-secondary" @click="nextMode = savedAttempt.mode; confirmingRestart = true">重新開始</button>
            <button class="btn btn-link" @click="showResumePrompt = false">先不要</button>
          </div>
        </template>
        <template v-else>
          <h3 id="resume-title">{{ nextMode === savedAttempt.mode ? '清除進度並重新開始？' : `清除${MODE_NAMES[savedAttempt.mode]}的進度，改成${MODE_NAMES[nextMode]}？` }}</h3>
          <p id="resume-desc">
            已作答的 {{ savedAttempt.answeredCount }} 題和 {{ savedAttempt.flagged.size }} 個標記都會清除<template v-if="nextMode === 'mock' && exam.time_limit">，時間從 {{ exam.time_limit }} 分鐘重新計算</template>。
          </p>
          <p v-if="restartError" class="resume-error" role="alert">{{ restartError }}</p>
          <div class="modal-actions">
            <button class="btn btn-secondary" @click="confirmingRestart = false; restartError = ''">返回</button>
            <button class="btn btn-danger" @click="restartAttempt">清除並開始</button>
          </div>
        </template>
      </div>
    </div>

    <!-- Another tab or device continued this attempt: stop here rather than overwrite it -->
    <div
      v-if="takenOver"
      class="modal-overlay"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="taken-over-title"
      aria-describedby="taken-over-desc"
    >
      <div class="modal-content resume-modal">
        <h3 id="taken-over-title">這次作答在別的地方接著寫了</h3>
        <p id="taken-over-desc">
          另一個分頁或裝置繼續了這次作答，這裡的進度可能比較舊。為了不蓋掉那邊的答案，這裡先停下來，也暫停計時。
        </p>
        <div class="resume-actions">
          <button class="btn btn-primary" @click="loadLatestAttempt">載入最新的進度</button>
          <button class="btn btn-secondary" @click="keepThisAttempt">改用這裡的進度繼續</button>
        </div>
      </div>
    </div>

    <!-- Submission Error Modal -->
    <div
      v-if="showSubmissionError"
      class="modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="submission-error-title"
    >
      <div class="modal-content error-modal">
        <h3 id="submission-error-title">提交失敗</h3>
        <p>{{ submissionErrorMessage }}</p>
        <p class="error-hint">成績還在這個頁面上，可以重新提交；離開頁面前請先提交成功。</p>
        <div class="modal-actions">
          <button class="btn btn-secondary" @click="dismissSubmissionError">稍後再試</button>
          <button class="btn btn-primary" @click="retrySubmission">重新提交</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter, onBeforeRouteLeave } from 'vue-router'
import { useExamStore } from '@/stores/examStore'
import questionService from '@/services/questionService'
import examService from '@/services/examService'
import essayService from '@/services/essayService'
import { useExamClock } from '@/composables/useExamClock'
import { loadAttempt, saveAttempt, clearAttempt, fromServerAttempt, toServerProgress } from '@/lib/examAttemptStorage'
import { formatWhen, formatSecondsLeft } from '@/lib/attemptFormat'
import { coverSrc } from '@/lib/examCover'
import { examPhoto, parseExamName } from '@/lib/examName'
import { MIN_ANSWER, newEssayItem } from '@/lib/essay'

// Import components
import ExamHeader from '@/components/exam/ExamHeader.vue'
import ExamMenu from '@/components/exam/ExamMenu.vue'
import ExamPreloader from '@/components/exam/ExamPreloader.vue'
import TimerComponent from '@/components/exam/TimerComponent.vue'
import QuestionNavigator from '@/components/exam/QuestionNavigator.vue'
import ProgressTracker from '@/components/exam/ProgressTracker.vue'
import QuestionDisplay from '@/components/exam/QuestionDisplay.vue'
import ScoreDisplay from '@/components/exam/ScoreDisplay.vue'
import ResultsBreakdown from '@/components/exam/ResultsBreakdown.vue'
import ResultsActions from '@/components/exam/ResultsActions.vue'
import EssayResults from '@/components/exam/EssayResults.vue'
import EssayWorkspace from '@/components/practice/EssayWorkspace.vue'
import ErrorBoundary from '@/components/exam/ErrorBoundary.vue'

const route = useRoute()
const router = useRouter()
const examStore = useExamStore()

// 練習：不限時，每題答完就看答案，不留成績。模擬考：照考卷限時，交卷後才看答案，成績會存起來。
const MODE_NAMES = { practice: '練習', mock: '模擬考' }

// Local state
const exam = ref(null)
const mode = ref('mock')
const nextMode = ref('mock') // the mode to start in after clearing the saved progress
const cover = ref(null) // 自訂考卷的背景
const errorMessage = ref('')
const error = ref(null)
const starting = ref(false)
const isQuizActive = ref(false)
const currentQuestionIndex = ref(0)
const quizMessage = ref('')
const userAnswers = ref({})
const questionDetails = ref({})
const showResults = ref(false)
const examResults = ref(null)
const isLoading = ref(false)
const showNavigationWarning = ref(false)
const errorBoundaryRef = ref(null)
const showSubmissionError = ref(false)
const submissionErrorMessage = ref('')
const flaggedQuestions = ref(new Set())
const sheetOpen = ref(false) // 手機的題號面板

// Unfinished attempt saved for this exam (see examAttemptStorage), and the resume prompt
const savedAttempt = ref(null)
const showResumePrompt = ref(false)
const confirmingRestart = ref(false)
const lastSavedAt = ref(null)

// Server-side attempt (exam_attempt). null while offline: progress then stays on this device.
const attemptId = ref(null)
const submittedAttemptId = ref(null)
const currentUserId = ref(null)
const syncState = ref(null) // 'synced' | 'local'
let serverSaveTimer = null

// This page, as a writer of the attempt. Continuing an attempt from the resume prompt
// claims it; once another tab or device claims it, this page's saves are refused.
const writerId = crypto.randomUUID()
let claimOnNextSave = false
const takenOver = ref(false)

// Time actually spent answering; pauses while the page is hidden or left
const { elapsedSeconds, start: startClock, pause: pauseClock, sync: syncClock } = useExamClock()

// Computed properties
const totalQuestions = computed(() => exam.value?.exam_questions?.length || 0)

const questionIds = computed(() => (exam.value?.exam_questions || []).map((eq) => eq.question))

// The limit the server attempt started with (null: none), so editing the exam doesn't
// change the time of a sitting already under way. undefined: no server attempt.
const attemptTimeLimitSeconds = ref(undefined)

// null when there is no time limit
const timeLimitSeconds = computed(() => {
  if ((savedAttempt.value?.mode ?? mode.value) === 'practice') return null
  const snapshot = savedAttempt.value ? savedAttempt.value.timeLimitSeconds : attemptTimeLimitSeconds.value
  if (snapshot !== undefined) return snapshot
  const minutes = Number(exam.value?.time_limit)
  return Number.isFinite(minutes) && minutes > 0 ? minutes * 60 : null
})

const savedAttemptTimeUp = computed(() =>
  !!(savedAttempt.value && timeLimitSeconds.value && savedAttempt.value.elapsedSeconds >= timeLimitSeconds.value)
)

const savedAttemptTimeLeft = computed(() => {
  if (!savedAttempt.value) return ''
  if (!timeLimitSeconds.value) return '不限時'
  return formatSecondsLeft(Math.max(0, timeLimitSeconds.value - savedAttempt.value.elapsedSeconds))
})

const savedAttemptWhen = computed(() => formatWhen(savedAttempt.value?.updatedAt))

const currentQuestion = computed(() => {
  if (!exam.value) return null
  return exam.value.exam_questions[currentQuestionIndex.value] || null
})

const currentQuestionOptions = computed(() => {
  if (!currentQuestion.value) return []
  const qId = currentQuestion.value.question
  return questionDetails.value[qId]?.options || []
})

// ---- 申論題，排在選擇題後面，題號自己從 1 開始 ----------------------------
// 作答的文字和選擇題一樣放在 userAnswers，跟著進度一起保存
const essays = ref([])
const essayDrafts = new Map() // 申論作答頁存的草稿，題目 id 對到文字
const choiceCount = computed(() => totalQuestions.value - essays.value.length)
const currentEssay = computed(() => essays.value[currentQuestionIndex.value - choiceCount.value] || null)
const writtenEssays = computed(() => essays.value.filter((item) => item.text.trim()))
// 練習只看有寫的
const resultEssays = computed(() => (mode.value === 'practice' ? writtenEssays.value : essays.value))

// 成績頁上的閱卷進度，都好了就顯示總分
const essayNote = computed(() => {
  if (resultEssays.value.some(({ grading }) => grading)) return '閱卷中'
  const latest = resultEssays.value.map(({ grades }) => grades[0]).filter(Boolean)
  const sum = (key) => latest.reduce((total, grade) => total + Number(grade[key]), 0)
  return latest.length ? `AI 評 ${sum('score')} / ${sum('max_score')} 分` : ''
})

const positionText = computed(() => {
  if (!essays.value.length) return `第 ${currentQuestionIndex.value + 1} / ${totalQuestions.value} 題`
  return currentEssay.value
    ? `申論題 ${currentEssay.value.number} / ${essays.value.length}`
    : `選擇題 ${currentQuestionIndex.value + 1} / ${choiceCount.value}`
})
const positionOf = (index) => {
  if (!essays.value.length) return `第 ${index + 1} 題`
  return index < choiceCount.value ? `選擇題第 ${index + 1} 題` : `申論題第 ${index - choiceCount.value + 1} 題`
}
const countText = computed(() => essays.value.length
  ? [choiceCount.value && `${choiceCount.value} 題選擇`, `${essays.value.length} 題申論`].filter(Boolean).join('、')
  : '')

const loadEssays = async () => {
  const ids = exam.value.exam_questions.filter(isEssay).map((eq) => eq.question)
  if (!ids.length) return
  const paper = await essayService.getQuestions(ids)
  essays.value = paper.questions.map((question) => {
    const item = newEssayItem(question, paper)
    return reactive({ ...item, pastGrades: item.grades }) // 每一次的閱卷紀錄，新的在前
  })
  paper.answers.forEach(({ question_id: id, content }) => essayDrafts.set(id, content))
}

const setEssayAnswer = (index, text) => {
  if (text.trim()) userAnswers.value[index] = text
  else delete userAnswers.value[index]
}

const editEssay = (text) => {
  currentEssay.value.text = text
  setEssayAnswer(currentQuestionIndex.value, text)
  persistExamState()
}

// 開始或接著寫時，把作答放進申論題。練習從之前的草稿接著寫，模擬考從空白開始
const fillEssays = ({ fresh = false } = {}) => {
  // 換成新的一份：上一次還在閱卷的，結果不會跑進這一次
  essays.value = essays.value.map((item) => reactive({ ...item, grading: false, explaining: false }))
  essays.value.forEach((item, i) => {
    const index = choiceCount.value + i
    const past = new Set(item.pastGrades.map(({ id }) => id))
    item.pastGrades = [...item.grades.filter(({ id }) => !past.has(id)), ...item.pastGrades]
    if (fresh) setEssayAnswer(index, mode.value === 'practice' ? essayDrafts.get(item.id) || '' : '')
    Object.assign(item, { text: userAnswers.value[index] || '', grades: item.pastGrades, shown: 0, tab: 'question', error: '' })
  })
}

// 交卷後存成那一題的草稿，之後在申論題那邊也找得到
const sentAnswers = new Set() // 這次打開頁面後送過閱卷的作答
const gradeEssays = () => writtenEssays.value.filter(({ text, grades }) => text.trim().length >= MIN_ANSWER && !grades.length)
  .forEach((item) => {
    sentAnswers.add(item.text.trim())
    essayService.grade(item)
  })

const saveEssayDrafts = async () => {
  const saves = writtenEssays.value.map(async (item) => {
    const draft = essayDrafts.get(item.id) || ''
    if (draft === item.text) return
    // 模擬考從空白開始寫，之前還沒閱卷的草稿接在後面，不要蓋掉
    const keep = mode.value === 'mock' && draft.trim() && !sentAnswers.has(draft.trim()) && !item.pastGrades.some(({ answer }) => answer === draft.trim())
    const content = keep ? `${item.text}\n\n（以下是之前的草稿）\n${draft}` : item.text
    await essayService.saveAnswer(item.id, content)
    essayDrafts.set(item.id, content)
  })
  const failed = (await Promise.allSettled(saves)).find(({ status }) => status === 'rejected')
  if (failed) {
    console.error('Could not save the essay drafts:', failed.reason)
    quizMessage.value = '申論題的作答沒有存成草稿，離開前請先複製下來'
  }
}

const answeredQuestionsSet = computed(() => {
  return new Set(Object.keys(userAnswers.value).map(Number))
})

// Positions answered correctly, shown in the navigator while practising
const rightQuestionsSet = computed(() => new Set([...answeredQuestionsSet.value].filter((index) =>
  questionDetails.value[questionIds.value[index]]?.options.some((opt) => opt.is_correct && opt.id === userAnswers.value[index])
)))

const submitLabel = computed(() => (mode.value === 'practice' ? '結束練習' : '交卷'))

const isCurrentQuestionFlagged = computed(() => {
  return flaggedQuestions.value.has(currentQuestionIndex.value)
})

// 名稱拆得出類科和科目的，科目當標題，配那個類科的照片
const headerText = computed(() => {
  const { year, category, title } = parseExamName(exam.value?.name)
  const own = coverSrc(cover.value)
  return category ? { title, label: `${category} ${year} 年`, photo: own || examPhoto(category, year) } : { photo: own }
})

const modeChoices = computed(() => {
  const minutes = Number(exam.value?.time_limit)
  return [
    { mode: 'practice', icon: 'bi-pencil', desc: ['不限時', choiceCount.value && `${essays.value.length ? '選擇題' : '每題'}答完馬上看答案`, essays.value.length && '申論題可以 AI 閱卷和看解析'].filter(Boolean).join('，') },
    { mode: 'mock', icon: 'bi-stopwatch', desc: [minutes > 0 ? `限時 ${minutes} 分鐘` : '不限時', choiceCount.value && `交卷後才看答案，會記下${essays.value.length ? '選擇題' : ''}成績`, essays.value.length && '申論題交卷後自動 AI 閱卷'].filter(Boolean).join('，') }
  ].map((item) => {
    const saved = savedAttempt.value?.mode === item.mode && savedAttempt.value
    return saved
      ? { ...item, name: `繼續${MODE_NAMES[item.mode]}`, desc: `上次寫到${positionOf(saved.currentIndex)}，已作答 ${saved.answeredCount} / ${totalQuestions.value} 題` }
      : { ...item, name: MODE_NAMES[item.mode] }
  })
})

// Normalize exam data for ExamHeader component
const normalizedExam = computed(() => {
  if (!exam.value) return null
  return {
    name: exam.value.name,
    description: exam.value.description,
    timeLimit: exam.value.time_limit,
    questions: exam.value.exam_questions || []
  }
})

// Normalize questions for QuestionNavigator
const normalizedQuestions = computed(() => {
  if (!exam.value?.exam_questions) return []
  return exam.value.exam_questions.map((eq, index) => ({
    id: eq.id || eq.question,
    essay: isEssay(eq),
    order: eq.order || index + 1,
    content: eq.question_content,
    subject: eq.question_subject,
    category: eq.question_category
  }))
})

// Normalize current question for QuestionDisplay
const normalizedCurrentQuestion = computed(() => {
  if (!currentQuestion.value) return null
  const qId = currentQuestion.value.question
  const details = questionDetails.value[qId]
  
  return {
    id: currentQuestion.value.id || qId,
    order: currentQuestion.value.order,
    content: currentQuestion.value.question_content,
    options: details?.options?.map(opt => ({
      id: opt.id,
      content: opt.content,
      isCorrect: opt.is_correct
    })) || [],
    subject: currentQuestion.value.question_subject,
    category: currentQuestion.value.question_category
  }
})

// Normalize results for ScoreDisplay, ResultsBreakdown and ResultsActions
const normalizedResults = computed(() => {
  if (!examResults.value) return null
  return {
    examId: exam.value?.id?.toString() || '',
    score: examResults.value.score,
    correctCount: examResults.value.correct,
    totalCount: examResults.value.total,
    percentage: Math.round((examResults.value.correct / (examResults.value.total || 1)) * 100),
    duration: examResults.value.duration || 0,
    details: examResults.value.details || [],
    wrongQuestionIds: examResults.value.wrongQuestionIds || []
  }
})

// Methods
const isEssay = ({ question_type: type }) => type === 'essay'

const loadExam = async () => {
  isLoading.value = true
  error.value = null
  errorMessage.value = ''
  
  try {
    const { data } = await examStore.getExam(route.params.id)
    // 選擇題在前，申論題在後，各自照考卷的順序
    const questions = data?.exam_questions || []
    exam.value = data && { ...data, exam_questions: [...questions.filter((eq) => !isEssay(eq)), ...questions.filter(isEssay)] }
    if (exam.value?.publish === false) {
      examService.getCover(exam.value.id).then((value) => { cover.value = value }).catch((err) => console.warn('Could not load the cover', err))
    }
    await Promise.all([loadAllQuestionDetails(), exam.value && loadEssays()])
    
    // An unfinished attempt? Ask whether to continue instead of resuming silently.
    savedAttempt.value = await loadSavedAttempt()
    showResumePrompt.value = !!savedAttempt.value
  } catch (err) {
    exam.value = null
    const friendlyError = createUserFriendlyError(err)
    error.value = friendlyError.message
    errorMessage.value = friendlyError.message
  } finally {
    isLoading.value = false
  }
}

// The unfinished attempt to offer: the server's, merged with this device's copy.
const loadSavedAttempt = async () => {
  const examId = exam.value.id
  try {
    currentUserId.value = await examService.getCurrentUserId()
  } catch {
    currentUserId.value = null
  }

  let local = loadAttempt(examId, questionIds.value)
  // Progress left on this browser by a different account (or with no one signed in) is not this user's
  if (local?.userId && local.userId !== currentUserId.value) local = null

  let server = null
  let serverReachable = true
  try {
    server = fromServerAttempt((await examService.getExamAttempt(examId)).data, questionIds.value)
  } catch (err) {
    serverReachable = false
    console.warn('Could not load the saved attempt from the server; using this device only', err)
  }

  if (server) {
    // Answers made on this device that never reached the server (e.g. offline) win when
    // newer, but time used only moves forward. That includes a sitting started offline,
    // before this device had a server attempt: it carries on as the server's attempt.
    const unsynced = local && local.mode === server.mode && (local.attemptId === server.attemptId || !local.attemptId)
    if (unsynced && new Date(local.updatedAt) > new Date(server.updatedAt)) {
      return {
        ...local,
        attemptId: server.attemptId,
        elapsedSeconds: Math.max(local.elapsedSeconds, server.elapsedSeconds),
        timeLimitSeconds: server.timeLimitSeconds
      }
    }
    return server
  }
  // No open attempt on the server, but this copy belonged to one: it was submitted
  // or abandoned elsewhere, so it is stale.
  if (local?.attemptId && serverReachable) {
    clearAttempt(examId)
    return null
  }
  return local
}

// Start (or get the already open) attempt on the server. Failing leaves progress on this device.
const openServerAttempt = async () => {
  try {
    const { data } = await examService.startExamAttempt(exam.value.id, mode.value)
    // An attempt opened meanwhile on another device keeps its own mode
    if (data?.mode) mode.value = data.mode
    attemptId.value = data?.id || null
    attemptTimeLimitSeconds.value = data?.id ? (data.time_limit_seconds ?? null) : undefined
  } catch (err) {
    attemptId.value = null
    attemptTimeLimitSeconds.value = undefined
    console.warn('Could not start the attempt on the server; progress stays on this device', err)
  }
  syncState.value = attemptId.value ? 'synced' : 'local'
}

const loadAllQuestionDetails = async () => {
  if (!exam.value) return
  
  const loadPromises = exam.value.exam_questions.map(async (eq) => {
    if (!eq.question || isEssay(eq)) return
    try {
      const { data } = await questionService.getQuestion(eq.question)
      questionDetails.value[eq.question] = data
    } catch (err) {
      console.error(`Failed to load question ${eq.question}`, err)
    }
  })
  
  await Promise.all(loadPromises)
}

// Never start over on top of saved progress without asking
const chooseMode = (picked) => {
  if (!savedAttempt.value) return handleStartExam(picked)
  nextMode.value = picked
  restartError.value = ''
  confirmingRestart.value = picked !== savedAttempt.value.mode
  showResumePrompt.value = true
}

const handleStartExam = async (picked) => {
  if (!exam.value || starting.value) return

  mode.value = picked

  starting.value = true
  quizMessage.value = ''
  userAnswers.value = {}
  showResults.value = false
  
  try {
    await examStore.startExam(exam.value.id)
    await openServerAttempt()
    launchQuiz()
  } catch (err) {
    const friendlyError = createUserFriendlyError(err)
    errorMessage.value = friendlyError.message
    quizMessage.value = friendlyError.message
  } finally {
    starting.value = false
  }
}

const launchQuiz = () => {
  isQuizActive.value = true
  currentQuestionIndex.value = 0
  flaggedQuestions.value = new Set()
  fillEssays({ fresh: true })
  window.scrollTo({ top: 0, behavior: 'instant' })
  startClock(0)
  persistExamState()
}

// Restore the saved attempt's answers, position, attempt id and time used
const applySavedAttempt = () => {
  const saved = savedAttempt.value
  mode.value = saved.mode
  userAnswers.value = { ...saved.answers }
  flaggedQuestions.value = new Set(saved.flagged)
  currentQuestionIndex.value = saved.currentIndex
  fillEssays()
  attemptId.value = saved.attemptId
  attemptTimeLimitSeconds.value = saved.timeLimitSeconds
  startClock(saved.elapsedSeconds)
  savedAttempt.value = null
  showResumePrompt.value = false
  return saved
}

const resumeAttempt = async () => {
  const saved = applySavedAttempt()
  showResults.value = false
  isQuizActive.value = true
  window.scrollTo({ top: 0, behavior: 'instant' })
  quizMessage.value = `已接著上次的進度，從${positionOf(saved.currentIndex)}開始`
  syncState.value = saved.attemptId ? 'synced' : 'local'
  claimOnNextSave = true // continuing here takes the attempt over from any other tab or device
  persistExamState()
  // Progress that only existed on this device gets an attempt on the server now
  if (!attemptId.value) await openServerAttempt()
  await flushServerSave()
}

// The saved attempt has no time left: grade what was answered.
const submitSavedAttempt = () => {
  applySavedAttempt()
  submitExam(true)
}

const restartError = ref('')

const restartAttempt = async () => {
  const previousAttemptId = savedAttempt.value?.attemptId
  restartError.value = ''
  // The server must close the old attempt first; otherwise starting again would
  // hand back that same attempt with its time already used.
  if (previousAttemptId) {
    try {
      await examService.abandonExamAttempt(previousAttemptId)
    } catch (err) {
      console.warn('Could not abandon the previous attempt on the server', err)
      restartError.value = '現在連不上伺服器，進度沒有清除。請確認網路後再試一次。'
      return
    }
  }
  clearAttempt(exam.value.id)
  savedAttempt.value = null
  showResumePrompt.value = false
  confirmingRestart.value = false
  userAnswers.value = {}
  await handleStartExam(nextMode.value)
}

const selectAnswer = (optionId) => {
  if (!isQuizActive.value) return
  if (mode.value === 'practice') {
    // The answer is shown at once, so the first choice stands
    if (userAnswers.value[currentQuestionIndex.value] != null) return
    if (!currentQuestionOptions.value.find((opt) => opt.id === optionId)?.is_correct) {
      examService.recordAnswer({ question: currentQuestion.value.question, is_correct: false })
        .catch((err) => console.warn('Could not add the question to 錯題本', err))
    }
  }
  userAnswers.value[currentQuestionIndex.value] = optionId
  persistExamState()
}

const goToQuestion = (index) => {
  sheetOpen.value = false
  if (index < 0 || index >= totalQuestions.value || index === currentQuestionIndex.value) return
  currentQuestionIndex.value = index
  quizMessage.value = ''
  // The next question starts at the top, also when the last one was scrolled down
  window.scrollTo({ top: 0, behavior: 'instant' })
  persistExamState()
}

const nextQuestion = () => goToQuestion(currentQuestionIndex.value + 1)
const prevQuestion = () => goToQuestion(currentQuestionIndex.value - 1)

const toggleFlag = () => {
  const index = currentQuestionIndex.value
  const newFlagged = new Set(flaggedQuestions.value)
  if (newFlagged.has(index)) {
    newFlagged.delete(index)
  } else {
    newFlagged.add(index)
  }
  flaggedQuestions.value = newFlagged
  persistExamState()
}

const handleSubmitExam = async () => {
  const left = totalQuestions.value - answeredQuestionsSet.value.size
  const message = left ? `還有 ${left} 題沒寫，` : ''
  if (mode.value === 'practice') {
    if (left && !confirm(`${message}要結束練習嗎？`)) return
  } else if (!confirm(`${message}確定要交卷嗎？`)) return
  await submitExam(false)
}

const submitExam = async (autoSubmit = false) => {
  const isPractice = mode.value === 'practice'
  pauseClock()
  isQuizActive.value = false
  sheetOpen.value = false
  // Graded from here on: no longer an unfinished attempt, even if saving the result fails.
  // The server closes it together with saving the result (save_exam_result + attempt id).
  clearTimeout(serverSaveTimer)
  submittedAttemptId.value = attemptId.value
  attemptId.value = null
  if (exam.value) clearAttempt(exam.value.id)
  lastSavedAt.value = null

  let correct = 0
  // Practice can stop anywhere: only the questions answered count. Essays are graded separately.
  const total = isPractice ? answeredQuestionsSet.value.size - writtenEssays.value.length : choiceCount.value
  const results = []
  const wrongQuestionIds = []
  
  exam.value.exam_questions.forEach((eq, index) => {
    if (isEssay(eq) || (isPractice && userAnswers.value[index] == null)) return
    const qId = eq.question
    const questionData = questionDetails.value[qId]
    
    if (!questionData) {
      results.push({
        questionId: qId,
        number: index + 1,
        question: eq.question_content,
        isCorrect: false,
        userAnswer: null,
        correctAnswer: null
      })
      wrongQuestionIds.push(qId)
      return
    }
    
    const userAnswerId = userAnswers.value[index]
    // 更正答案的題目可能有多個選項都給分，選到其中一個就算對
    const correctOptions = questionData.options.filter(opt => opt.is_correct)
    const userOption = questionData.options.find(opt => opt.id === userAnswerId)
    
    const isCorrect = Boolean(userOption?.is_correct)
    if (isCorrect) {
      correct++
    } else {
      wrongQuestionIds.push(qId)
    }
    
    results.push({
      questionId: qId,
      number: index + 1,
      question: eq.question_content,
      isCorrect,
      userAnswer: userOption?.content || null,
      correctAnswer: correctOptions.map(opt => opt.content).join('、') || '無正確答案'
    })
  })
  
  const score = total ? Math.round((correct / total) * 100) : 0
  // Time actually spent answering (pauses while away are excluded)
  const durationSeconds = elapsedSeconds.value
  
  examResults.value = {
    correct,
    total,
    score,
    details: results,
    wrongQuestionIds,
    duration: durationSeconds
  }
  
  // Show results immediately (don't wait for backend)
  showResults.value = total > 0 || resultEssays.value.length > 0 // nothing answered in practice: back to the start
  window.scrollTo({ top: 0, behavior: 'instant' })

  // 之前的閱卷結果是別次寫的，模擬考只看這一次
  if (!isPractice) essays.value.forEach((item) => { item.grades = item.pastGrades.filter(({ answer }) => answer === item.text.trim()) })
  essays.value.forEach((item) => { item.tab = isPractice ? 'answer' : 'result' })
  saveEssayDrafts()
  if (!isPractice) gradeEssays()

  // Practice leaves no result, nor does a mock exam with only essays: close the attempt so
  // it is no longer offered as unfinished
  if (isPractice || !total) {
    quizMessage.value = !isPractice
      ? (autoSubmit ? '時間到，已自動交卷' : '已交卷')
      : showResults.value ? '練習結束，這次不會記成績' : ''
    if (submittedAttemptId.value) {
      examService.abandonExamAttempt(submittedAttemptId.value)
        .catch((err) => console.warn('Could not close the practice attempt', err))
    }
    return
  }
  quizMessage.value = autoSubmit ? '時間到，已自動交卷' : '已交卷'
  
  // Save results to backend in background (non-blocking)
  saveResultsToBackend()
}

// An attempt started offline has no server attempt yet: open one before saving the
// result, so a retry after a lost response returns the first result instead of adding
// another. Still unreachable: the result is saved without one.
const ensureSubmittedAttempt = async () => {
  if (submittedAttemptId.value) return
  try {
    const { data } = await examService.startExamAttempt(exam.value.id, 'mock')
    submittedAttemptId.value = data?.id || null
  } catch (err) {
    console.warn('Could not open a server attempt for the result', err)
  }
}

// Save the graded examResults. On failure the results stay on screen and the
// submission error modal offers a retry. Returns whether the save succeeded.
const saveResultsToBackend = async () => {
  const results = examResults.value
  if (!results) return false
  try {
    await ensureSubmittedAttempt()
    await examStore.saveExamResult({
      exam_id: exam.value.id,
      score: results.score,
      correct_count: results.correct,
      total_count: results.total,
      duration_seconds: results.duration,
      wrong_question_ids: results.wrongQuestionIds,
      // Same attempt on every retry: a retry after a lost response doesn't create a second result
      attempt_id: submittedAttemptId.value
    })
    return true
  } catch (err) {
    console.error('Failed to save exam result:', err)
    submissionErrorMessage.value = createUserFriendlyError(err).message
    showSubmissionError.value = true
    return false
  }
}

const retrySubmission = async () => {
  showSubmissionError.value = false
  if (await saveResultsToBackend()) quizMessage.value = '成績已成功保存'
}

const dismissSubmissionError = () => {
  showSubmissionError.value = false
}

// Timer event handlers
const handleTimeWarning = (timeLeft) => {
  console.log('Time warning:', timeLeft, 'seconds remaining')
}

const handleTimeCritical = (timeLeft) => {
  console.log('Time critical:', timeLeft, 'seconds remaining')
}

const handleTimeExpired = () => {
  submitExam(true)
}

// Results actions handlers
const handleRetakeExam = () => {
  showResults.value = false
  examResults.value = null
  userAnswers.value = {}
  quizMessage.value = ''
  handleStartExam(mode.value)
}

const goBack = () => {
  router.back()
}

// Keyboard navigation
const handleKeyboardNavigation = (event) => {
  // 在申論題打字、移動游標時不換題
  if (!isQuizActive.value || event.target.closest('textarea, select, [role="tablist"]')) return
  
  switch (event.key) {
    case 'ArrowLeft':
      if (!event.target.closest('button')) {
        prevQuestion()
      }
      break
    case 'ArrowRight':
      if (!event.target.closest('button')) {
        nextQuestion()
      }
      break
    case '1':
    case '2':
    case '3':
    case '4':
    case '5': {
      const option = currentQuestionOptions.value[Number(event.key) - 1]
      if (option) selectAnswer(option.id)
      break
    }
  }
}

// State persistence: the unfinished attempt is saved on this device at once
// (see examAttemptStorage) and sent to the server shortly after.
const currentProgress = () => ({
  questionIds: questionIds.value,
  answers: userAnswers.value,
  flagged: flaggedQuestions.value,
  currentIndex: currentQuestionIndex.value,
  elapsedSeconds: elapsedSeconds.value
})

const persistExamState = () => {
  if (!exam.value || !isQuizActive.value || takenOver.value) return
  syncClock()
  const savedAt = saveAttempt(exam.value.id, {
    ...currentProgress(),
    attemptId: attemptId.value,
    userId: currentUserId.value,
    writerId,
    mode: mode.value,
    timeLimitSeconds: attemptTimeLimitSeconds.value
  })
  if (savedAt) lastSavedAt.value = savedAt
  scheduleServerSave()
}

const scheduleServerSave = () => {
  clearTimeout(serverSaveTimer)
  serverSaveTimer = setTimeout(() => flushServerSave(), 2000)
}

// Send the progress to the server now. `keepalive` is for the page being hidden or closed.
const flushServerSave = async ({ keepalive = false } = {}) => {
  clearTimeout(serverSaveTimer)
  serverSaveTimer = null
  if (!exam.value || !isQuizActive.value || takenOver.value) return
  if (!attemptId.value) {
    if (keepalive) return
    await openServerAttempt() // e.g. it failed while offline; try again
    if (!attemptId.value) return
  }
  const progress = toServerProgress(currentProgress())
  const claim = claimOnNextSave
  try {
    await examService.saveAttemptProgress(attemptId.value, progress, { writerId, claim, keepalive })
    if (claim) claimOnNextSave = false
    syncState.value = 'synced'
  } catch (err) {
    if (err.conflict) {
      stopForTakeover()
      return
    }
    syncState.value = 'local'
    console.warn('Could not save progress to the server; it is kept on this device', err)
  }
}

// Another tab or device continued the attempt. Stop answering and counting time here
// until the user picks which progress to keep.
const stopForTakeover = () => {
  if (takenOver.value) return
  clearTimeout(serverSaveTimer)
  pauseClock()
  takenOver.value = true
}

// Discard this page's (older) progress and offer the attempt as saved elsewhere.
const loadLatestAttempt = async () => {
  isQuizActive.value = false
  takenOver.value = false
  // This page's own copy on this device would otherwise look newer than the server's
  if (loadAttempt(exam.value.id, questionIds.value)?.writerId === writerId) clearAttempt(exam.value.id)
  savedAttempt.value = await loadSavedAttempt()
  showResumePrompt.value = !!savedAttempt.value
}

// Keep going with this page's progress: take the attempt back, overwriting the other.
const keepThisAttempt = async () => {
  takenOver.value = false
  claimOnNextSave = true
  startClock(elapsedSeconds.value)
  persistExamState()
  await flushServerSave()
}

// Save the time used every 10 seconds, and whenever the page is hidden or closed
watch(elapsedSeconds, (seconds) => {
  if (isQuizActive.value && seconds > 0 && seconds % 10 === 0) persistExamState()
})

const saveBeforeLeaving = () => {
  persistExamState()
  flushServerSave({ keepalive: true })
}

const persistOnHide = () => {
  if (document.visibilityState === 'hidden') saveBeforeLeaving()
}

// Save and stop the clock when leaving within the app; the attempt stays unfinished
// and can be resumed. flushServerSave reads the progress before its first await.
const suspendAttempt = () => {
  persistExamState()
  flushServerSave()
  pauseClock()
}

// Error handling
const createUserFriendlyError = (err) => {
  let message = '發生未預期的錯誤，請稍後再試。'
  let recoverable = true
  
  if (err.name === 'NetworkError' || !navigator.onLine) {
    message = '無法連接到伺服器，請檢查您的網路連線後再試。'
    recoverable = true
  } else if (err.response?.status === 404) {
    message = '找不到此考卷，請確認考卷編號是否正確。'
    recoverable = false
  } else if (err.response?.status === 403) {
    message = '您沒有權限存取此考卷，請聯繫管理員。'
    recoverable = false
  } else if (err.response?.status >= 500) {
    message = '伺服器目前發生問題，請稍後再試。'
    recoverable = true
  }
  
  return { message, recoverable }
}

const handleRetry = () => {
  // Reset error boundary if it exists
  if (errorBoundaryRef.value) {
    errorBoundaryRef.value.reset()
  }
  loadExam()
}

const handleErrorCaptured = ({ error, errorInfo }) => {
  console.error('Error captured by boundary:', error, errorInfo)
}

// Navigation guard
const pendingNavigationTo = ref(null)

const cancelNavigation = () => {
  showNavigationWarning.value = false
  pendingNavigationTo.value = null
}

const confirmNavigation = () => {
  showNavigationWarning.value = false
  // Save the destination before clearing
  const destination = pendingNavigationTo.value
  pendingNavigationTo.value = null
  
  // Navigate to the saved destination
  if (destination) {
    suspendAttempt()
    isQuizActive.value = false
    router.push(destination)
  }
}

// Route leave guard
onBeforeRouteLeave((to, from, next) => {
  if (isQuizActive.value && !pendingNavigationTo.value) {
    showNavigationWarning.value = true
    pendingNavigationTo.value = to.fullPath
    next(false)
  } else {
    next()
  }
})

// Lifecycle hooks
onMounted(() => {
  window.scrollTo({ top: 0, behavior: 'instant' }) // 從捲到下面的頁面過來時
  loadExam()

  // Handle browser refresh/close warning, and save progress whenever the page goes away
  window.addEventListener('beforeunload', handleBeforeUnload)
  window.addEventListener('pagehide', saveBeforeLeaving)
  document.addEventListener('visibilitychange', persistOnHide)
})

onBeforeUnmount(() => {
  suspendAttempt()
  window.removeEventListener('beforeunload', handleBeforeUnload)
  window.removeEventListener('pagehide', saveBeforeLeaving)
  document.removeEventListener('visibilitychange', persistOnHide)
})

const handleBeforeUnload = (event) => {
  if (isQuizActive.value) {
    persistExamState()
    event.preventDefault()
    event.returnValue = ''
  }
}

// Expose for testing
defineExpose({
  exam,
  isQuizActive,
  userAnswers,
  examResults,
  loadExam,
  submitExam,
  examStore
})
</script>

<style scoped>
.exam-preview-container {
  min-height: 100vh;
  background: var(--bg-page);
}

.exam-preview {
  max-width: 1200px;
  margin: 0 auto;
  padding: 24px;
}

.start {
  display: grid;
  gap: 16px;
  max-width: 880px;
  margin: 0 auto;
}

.quiz-message {
  margin: 0 0 16px;
  padding: 12px 16px;
  border-radius: 10px;
  background: var(--primary-soft);
  color: var(--primary-text);
  font-weight: 600;
}

.quiz-message.narrow {
  max-width: 880px;
  margin-right: auto;
  margin-left: auto;
}

.modes {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
  gap: 16px;
}

.mode {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 20px 24px;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--surface);
  color: var(--text-secondary);
  font: inherit;
  font-size: 15px;
  text-align: left;
  cursor: pointer;
  transition: border-color 0.15s, background 0.15s;
}

.mode:hover:not(:disabled) {
  border-color: var(--primary);
  background: var(--primary-soft);
}

.mode:focus-visible {
  outline: 2px solid var(--primary);
  outline-offset: 2px;
}

.mode:disabled {
  opacity: 0.6;
  cursor: default;
}

.mode > .bi {
  color: var(--primary-text);
  font-size: 22px;
}

.mode-text {
  display: grid;
  flex: 1;
  gap: 4px;
}

.mode-name {
  color: var(--text-primary);
  font-size: 18px;
  font-weight: 700;
}

.exam-preview.wide {
  max-width: 1400px;
}

/* 上面有考卷資訊列、下面有換題按鈕，兩塊剛好放滿剩下的高度 */
.essay {
  --pane-top: calc(var(--header-height, 64px) + 64px);
  --pane-gap: 218px;
  margin-bottom: 12px;
}

.wide .testing-content {
  grid-template-columns: minmax(0, 1fr) 240px;
}

.wide .results-panel,
.wide .quiz-message.narrow {
  max-width: 1200px;
}

/* Testing Interface */
.testing-header {
  position: sticky;
  z-index: 5;
  top: var(--header-height, 64px);
  display: flex;
  align-items: center;
  gap: 12px;
  margin-top: -24px;
  padding: 14px 0;
  background: var(--bg-page);
}

.testing-info {
  display: flex;
  flex: 1;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 2px 14px;
  min-width: 0;
  color: var(--text-secondary);
  font-size: 15px;
}

.testing-info strong {
  color: var(--text-primary);
  font-size: 20px;
}

.save-status {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: var(--text-muted);
  font-size: 14px;
}

.testing-content {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 288px;
  align-items: start;
  gap: 20px;
}

.testing-sidebar {
  position: sticky;
  top: calc(var(--header-height, 64px) + 76px);
  overflow-y: auto;
  max-height: calc(100vh - var(--header-height, 64px) - 100px);
  padding: 20px;
  border: 1px solid var(--border);
  border-radius: 14px;
  background: var(--surface);
}

.quiz-actions {
  display: flex;
  gap: 10px;
}

.quiz-actions .next {
  min-width: 140px;
  margin-left: auto;
}

.btn.open-sheet,
.sheet-close,
.sheet-backdrop {
  display: none;
}

/* Results Panel */
.results-panel {
  display: grid;
  gap: 28px;
  max-width: 880px;
  margin: 0 auto;
}

/* Buttons */
.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 44px;
  padding: 0 18px;
  border: 1px solid transparent;
  border-radius: 10px;
  font-size: 15px;
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
}

.btn:disabled {
  opacity: 0.45;
  cursor: default;
}

.btn:focus-visible {
  outline: 2px solid var(--primary);
  outline-offset: 2px;
}

.btn-primary {
  background: var(--primary);
  color: var(--on-primary);
}

.btn-primary:hover:not(:disabled) {
  background: var(--primary-hover);
}

.btn-secondary,
.btn-outline {
  border-color: var(--border);
  background: var(--surface);
  color: var(--primary-text);
}

.btn-secondary:hover:not(:disabled),
.btn-outline:hover:not(:disabled) {
  background: var(--primary-soft);
}

.btn-flagged {
  border-color: #f97316;
  color: var(--warning);
}

/* Empty State */
.empty-state {
  text-align: center;
  padding: 60px;
  color: var(--text-secondary);
}

/* Modal */
.modal-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
}

.modal-content {
  background: var(--surface);
  padding: 24px;
  border-radius: 12px;
  max-width: 400px;
  width: 90%;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.2);
}

.modal-content h3 {
  margin: 0 0 12px 0;
  color: var(--text-primary);
}

.modal-content p {
  color: var(--text-secondary);
  margin: 0 0 20px 0;
  line-height: 1.5;
}

.modal-actions {
  display: flex;
  gap: 12px;
  justify-content: flex-end;
}

.btn-danger {
  background: var(--danger);
  color: var(--on-primary);
}

.btn-link {
  background: transparent;
  color: var(--text-secondary);
}

.btn-link:hover:not(:disabled) {
  color: var(--text-primary);
}

/* Resume Prompt */
.modal-content.resume-modal {
  max-width: 480px;
  padding: 28px;
  background: var(--surface-raised);
  border: 1px solid var(--border);
}

.resume-modal h3 {
  font-size: 21px;
}

.resume-facts {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 1px;
  margin: 16px 0 12px;
  background: var(--border);
  border: 1px solid var(--border);
  border-radius: 12px;
  overflow: hidden;
  font-variant-numeric: tabular-nums;
}

.resume-facts div {
  padding: 12px 14px;
  background: var(--surface-raised);
}

.resume-facts dt {
  font-size: 13px;
  font-weight: 400;
  color: var(--text-secondary);
}

.resume-facts dd {
  margin: 4px 0 0;
  font-size: 19px;
  font-weight: 700;
  color: var(--text-primary);
}

.modal-content p.resume-note {
  font-size: 14px;
  color: var(--text-muted);
}

.modal-content p.resume-error {
  padding: 8px 12px;
  border-radius: 8px;
  background: var(--danger-soft);
  color: var(--danger);
  font-size: 14px;
}

.resume-actions {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.resume-actions .btn {
  width: 100%;
  min-height: 44px;
  justify-content: center;
}

/* Error Modal */
.error-modal h3 {
  color: var(--danger);
}

.error-hint {
  font-size: 14px;
  color: var(--success);
  background: var(--success-soft);
  padding: 8px 12px;
  border-radius: 6px;
  margin-bottom: 16px;
}

/* 手機和平板：題目在最上面，換題的按鈕固定在底部，題號從底部拉出來 */
@media (max-width: 1024px) {
  .testing-content,
  .wide .testing-content {
    grid-template-columns: minmax(0, 1fr);
  }

  .testing-interface {
    padding-bottom: calc(72px + env(safe-area-inset-bottom));
  }

  .quiz-actions {
    position: fixed;
    z-index: 900;
    right: 0;
    bottom: 0;
    left: 0;
    gap: 8px;
    padding: 10px 16px calc(10px + env(safe-area-inset-bottom));
    border-top: 1px solid var(--border);
    background: var(--surface);
  }

  .btn.open-sheet {
    display: inline-flex;
    flex: 1;
  }

  .quiz-actions .next {
    margin-left: 0;
  }

  .testing-sidebar {
    position: fixed;
    z-index: 902;
    top: auto;
    right: 0;
    bottom: 0;
    left: 0;
    display: none;
    max-height: 75vh;
    padding: 20px 20px calc(24px + env(safe-area-inset-bottom));
    border: 0;
    border-radius: 20px 20px 0 0;
  }

  .testing-sidebar.open,
  .sheet-backdrop {
    display: block;
  }

  .sheet-backdrop {
    position: fixed;
    z-index: 901;
    inset: 0;
    background: rgba(0, 0, 0, 0.5);
  }

  .sheet-close {
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    margin: -10px -10px 0 auto;
    border: 0;
    background: none;
    color: var(--text-secondary);
    font-size: 18px;
  }
}

@media (max-width: 640px) {
  .essay {
    --pane-top: calc(var(--header-height, 64px) + 60px);
  }

  .exam-preview {
    padding: 16px;
  }

  .testing-header {
    gap: 8px;
    margin-top: -16px;
    padding: 10px 0;
  }

  .testing-info strong {
    font-size: 17px;
  }

  .save-status span,
  .quiz-actions .wide {
    display: none;
  }

  .quiz-actions .btn,
  .submit {
    padding: 0 14px;
  }

  .quiz-actions .next {
    min-width: 104px;
  }

  .modal-content {
    padding: 20px;
  }
}
</style>
