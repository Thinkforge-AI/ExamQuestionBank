<template>
    <div class="split-view-container">
        <!-- Main Content Panel -->
        <div class="main-panel">
            <div class="container">
                <header v-if="isBuilding" class="build-head">
                    <button type="button" class="back-button" aria-label="回到考卷" title="回到考卷" @click="setTab('exams')">
                        <i class="bi bi-arrow-left" aria-hidden="true"></i>
                    </button>
                    <div>
                        <h1>自訂考卷</h1>
                        <p>勾選要放進考卷的題目，換篩選或換頁都會保留</p>
                    </div>
                </header>
                <div v-else class="page-top">
                    <nav class="tabs" aria-label="練習內容">
                        <button v-for="tab in TABS" :key="tab.key" :class="{ active: currentTab === tab.key }"
                            :aria-current="currentTab === tab.key ? 'page' : undefined" @click="setTab(tab.key)">
                            {{ tab.name }}
                            <span v-if="tabCounts[tab.key]" class="tab-count">{{ tabCounts[tab.key] }}</span>
                        </button>
                    </nav>
                    <div class="page-actions">
                        <button class="page-action" @click="setTab('questions')">
                            <i class="bi bi-plus-lg" aria-hidden="true"></i> 自訂考卷
                        </button>
                        <button class="page-action page-action-main" @click="openMockExamDialog">
                            <i class="bi bi-stopwatch" aria-hidden="true"></i> 模擬考
                        </button>
                    </div>
                </div>

                <!-- 自訂考卷：挑題目。KeepAlive 讓切走再回來時，勾選的題目還在 -->
                <KeepAlive>
                    <QuestionList v-if="isBuilding" ref="questionListRef" mode="practice" click-to-select
                        :show-header="false" :show-mode-toggle="false" :tags="tagOptions" :facets="facets"
                        :search-results="questionsForList" :search-loading="isSearching"
                        :total-search-count="searchTotalCount" :external-filters="searchFilters"
                        :search-page="searchPage" :search-page-size-value="searchPageSize"
                        @search-questions="handleQuestionListSearch" @load-tags="loadTags"
                        @update:selected-ids="handleSelectedIdsChange">
                        <template #toolbar-buttons>
                            <button class="toolbar-btn" title="加入現有考卷" aria-label="加入現有考卷" @click="openAddToExamModal">
                                <i class="bi bi-file-earmark-plus" aria-hidden="true"></i> <span>加入現有考卷</span>
                            </button>
                            <button class="toolbar-btn toolbar-btn-main" @click="openCreateExam">
                                <i class="bi bi-check2" aria-hidden="true"></i> 建立考卷
                            </button>
                        </template>
                        <template #item-actions="{ item }">
                            <button class="btn btn-icon bookmark-button" :class="{ on: item.is_bookmarked }"
                                :title="item.is_bookmarked ? '取消收藏' : '加入收藏'"
                                :aria-label="item.is_bookmarked ? '取消收藏' : '加入收藏'"
                                @click="toggleBookmark(item)">
                                <i :class="item.is_bookmarked ? 'bi bi-bookmark-fill' : 'bi bi-bookmark'"></i>
                            </button>
                        </template>
                    </QuestionList>
                </KeepAlive>

                <!-- Quiz Mode -->
                <div v-if="quizMode" class="quiz-panel">
                    <div class="quiz-header">
                        <span>第 {{ currentIndex + 1 }} / {{ quizQuestions.length }} 題</span>
                        <div class="quiz-tools">
                            <!-- Flag button to mark for later review -->
                            <button 
                                class="btn btn-icon" 
                                :class="{ 'flagged': isFlagged(currentQuestion?.id) }"
                                @click="toggleFlag(currentQuestion?.id)"
                                :title="isFlagged(currentQuestion?.id) ? '取消標記' : '標記待複習'"
                            >
                                <i :class="isFlagged(currentQuestion?.id) ? 'bi bi-flag-fill' : 'bi bi-flag'"></i>
                            </button>
                            <button class="btn btn-secondary" @click="exitQuiz">結束練習</button>
                        </div>
                    </div>
                    <div class="quiz-question">
                        <p class="question-content">{{ currentQuestion?.content || currentQuestion?.question_content }}
                        </p>
                        <div class="quiz-options">
                            <div v-for="[index, opt] in currentOptions.entries()" :key="opt.id" class="option-item"
                                :class="{
                                    selected: selectedAnswer === opt.id,
                                    correct: showAnswer && opt.is_correct,
                                    wrong: showAnswer && selectedAnswer === opt.id && !opt.is_correct
                                }" @click="!showAnswer && selectAnswer(opt.id)">
                                <span class="option-label">{{ getLabel(index + 1) }}.</span>
                                <span>{{ opt.content }}</span>
                            </div>
                        </div>
                        <div v-if="showAnswer" class="answer-feedback">
                            <p v-if="isCorrect" class="correct-msg">✓ 正確！</p>
                            <p v-else class="wrong-msg">✗ 錯誤，正確答案是：{{ correctAnswerLabel }}</p>
                        </div>
                    </div>
                    <div class="quiz-actions">
                        <button v-if="!showAnswer" class="btn btn-primary" :disabled="!selectedAnswer"
                            @click="checkAnswer">確認答案</button>
                        <button v-else class="btn btn-primary" @click="nextQuestion">{{ currentIndex <
                            quizQuestions.length - 1 ? '下一題' : '完成' }}</button>
                                <button class="btn" @click="addCurrentToFlashcard">加入快閃卡</button>
                    </div>
                </div>

                <!-- Exams Tab -->
                <section v-if="currentTab === 'exams' && !quizMode">
                    <div v-if="loadingExams" class="loading">載入中...</div>
                    <div v-else-if="!practiceExams.length" class="empty">目前尚無考卷</div>
                    <div v-for="group in examGroups" v-else :key="group.title" class="exam-section">
                        <h2>{{ group.title }}</h2>
                        <div class="exam-list">
                            <div v-for="exam in group.exams" :key="exam.id" class="exam-item">
                                <div class="exam-info">
                                    <div class="exam-name">{{ exam.title }}</div>
                                    <div class="exam-meta">{{ exam.meta }}</div>
                                    <div v-if="exam.progress" class="exam-progress" :class="{ open: exam.open }">
                                        <span class="exam-bar" aria-hidden="true"><span :style="{ width: exam.percent + '%' }"></span></span>
                                        {{ exam.progress }}
                                    </div>
                                </div>
                                <button class="exam-button" :class="{ main: exam.open }"
                                    :aria-label="`${exam.action}：${exam.title}`" @click="viewExam(exam.id)">{{ exam.action }}</button>
                            </div>
                        </div>
                    </div>
                </section>

                <!-- Wrong Questions Tab -->
                <section v-if="currentTab === 'wrong' && !quizMode">
                    <QuestionList 
                        mode="practice" 
                        list-mode="wrong"
                        :show-header="false" 
                        :show-mode-toggle="false"
                        :show-source-filter="false"
                        :loading="loadingWrong"
                        :search-results="wrongQuestionsForList"
                        :total-search-count="wrongQuestions.length"
                        @update:selected-ids="handleWrongSelectedIds"
                        start-label="全部重測"
                        @start="startQuiz($event, 'wrong')"
                        @item-action="handleWrongItemAction">
                        <!-- Extra badges slot for wrong count -->
                        <template #item-extra-badges="{ item }">
                            <span v-if="item.wrong_count" class="search-badge search-badge-wrong">
                                錯 {{ item.wrong_count }} 次
                            </span>
                        </template>
                        <!-- Custom toolbar buttons -->
                        <template #toolbar-buttons="{ selectedIds, clearSelection }">
                            <button class="toolbar-btn" title="標記為已複習" aria-label="標記為已複習" @click="batchMarkReviewedFromWrong(selectedIds); clearSelection()">
                                <i class="bi bi-check2" aria-hidden="true"></i> <span>標記為已複習</span>
                            </button>
                            <button class="toolbar-btn toolbar-btn-main" @click="batchWrongQuiz(selectedIds); clearSelection()">
                                <i class="bi bi-play-fill" aria-hidden="true"></i> 開始重測
                            </button>
                        </template>
                        <!-- Custom item actions -->
                        <template #item-actions="{ item }">
                            <button class="btn btn-icon" :class="{ on: item.is_in_flashcard }"
                                :title="item.is_in_flashcard ? '從快閃卡移除' : '加入快閃卡'"
                                :aria-label="item.is_in_flashcard ? '從快閃卡移除' : '加入快閃卡'"
                                @click="toggleFlashcard(item)">
                                <i :class="item.is_in_flashcard ? 'bi bi-journal-minus' : 'bi bi-journal-plus'"></i>
                            </button>
                            <button class="btn btn-icon" title="標記為已複習" aria-label="標記為已複習" @click="markReviewed(item.id)"><i class="bi bi-check2"></i></button>
                            <button class="btn btn-icon bookmark-button" :class="{ on: item.is_bookmarked }"
                                :title="item.is_bookmarked ? '取消收藏' : '加入收藏'"
                                :aria-label="item.is_bookmarked ? '取消收藏' : '加入收藏'"
                                @click="toggleBookmark(item)">
                                <i :class="item.is_bookmarked ? 'bi bi-bookmark-fill' : 'bi bi-bookmark'"></i>
                            </button>
                        </template>
                    </QuestionList>
                </section>

                <!-- Bookmarks Tab -->
                <section v-if="currentTab === 'bookmarks' && !quizMode">
                    <QuestionList 
                        mode="practice" 
                        list-mode="bookmark"
                        :show-header="false" 
                        :show-mode-toggle="false"
                        :show-source-filter="false"
                        :loading="loadingBookmarks"
                        :search-results="bookmarksForList"
                        :total-search-count="bookmarks.length"
                        @update:selected-ids="handleBookmarkSelectedIds"
                        start-label="全部練習"
                        @start="startQuiz($event, 'bookmark')"
                        @item-action="handleBookmarkItemAction">
                        <!-- Custom toolbar buttons -->
                        <template #toolbar-buttons="{ selectedIds, clearSelection }">
                            <button class="toolbar-btn" title="取消收藏" aria-label="取消收藏" @click="batchRemoveBookmarks(selectedIds); clearSelection()">
                                <i class="bi bi-bookmark-x" aria-hidden="true"></i> <span>取消收藏</span>
                            </button>
                            <button class="toolbar-btn toolbar-btn-main" @click="batchBookmarkQuiz(selectedIds); clearSelection()">
                                <i class="bi bi-play-fill" aria-hidden="true"></i> 開始練習
                            </button>
                        </template>
                        <!-- Custom item actions -->
                        <template #item-actions="{ item }">
                            <button class="btn btn-icon" :class="{ on: item.is_in_flashcard }"
                                :title="item.is_in_flashcard ? '從快閃卡移除' : '加入快閃卡'"
                                :aria-label="item.is_in_flashcard ? '從快閃卡移除' : '加入快閃卡'"
                                @click="toggleFlashcard(item)">
                                <i :class="item.is_in_flashcard ? 'bi bi-journal-minus' : 'bi bi-journal-plus'"></i>
                            </button>
                            <button class="btn btn-icon bookmark-button" :class="{ on: item.is_bookmarked }"
                                :title="item.is_bookmarked ? '取消收藏' : '加入收藏'"
                                :aria-label="item.is_bookmarked ? '取消收藏' : '加入收藏'"
                                @click="toggleBookmark(item)">
                                <i :class="item.is_bookmarked ? 'bi bi-bookmark-fill' : 'bi bi-bookmark'"></i>
                            </button>
                        </template>
                    </QuestionList>
                </section>
            </div>
        </div>

        <!-- Mock Exam Dialog -->
        <div v-if="showMockExamDialog" class="mock-exam-overlay" @click.self="closeMockExamDialog">
            <div class="mock-exam-dialog">
                <div class="dialog-header">
                    <h3>建立模擬考題</h3>
                    <button class="btn-close" @click="closeMockExamDialog" aria-label="關閉">×</button>
                </div>
                <div class="dialog-body">
                    <p class="dialog-desc">選擇題目來源並設定題數，系統將隨機抽取題目組成模擬測驗。</p>

                    <div class="source-options">
                        <h4>選擇題目來源</h4>
                        <label class="source-checkbox">
                            <input type="checkbox" v-model="mockExamSources.wrong"
                                :disabled="wrongQuestions.length === 0">
                            <span>錯題 ({{ wrongQuestions.length }} 題)</span>
                        </label>
                        <label class="source-checkbox">
                            <input type="checkbox" v-model="mockExamSources.bookmarks"
                                :disabled="bookmarks.length === 0">
                            <span>收藏 ({{ bookmarks.length }} 題)</span>
                        </label>
                        <label class="source-checkbox">
                            <input type="checkbox" v-model="mockExamSources.all">
                            <span>全部題庫</span>
                        </label>
                    </div>

                    <div class="question-count-setting">
                        <h4>設定題數</h4>
                        <div class="count-options">
                            <button v-for="count in [10, 20, 30, 50]" :key="count" class="count-btn"
                                :class="{ active: mockExamQuestionCount === count }"
                                @click="mockExamQuestionCount = count">
                                {{ count }} 題
                            </button>
                        </div>
                        <div class="custom-count">
                            <span>或自訂：</span>
                            <input type="number" v-model.number="mockExamQuestionCount" min="1" max="100"
                                class="count-input">
                            <span>題</span>
                        </div>
                    </div>

                    <div v-if="availableMockExamCount > 0" class="available-count">
                        可用題數：{{ availableMockExamCount }} 題
                    </div>
                    <div v-else class="no-questions-warning">
                        請至少選擇一個題目來源
                    </div>
                </div>
                <div class="dialog-footer">
                    <button class="btn btn-secondary" @click="closeMockExamDialog">取消</button>
                    <button class="btn btn-primary" @click="startMockExam"
                        :disabled="availableMockExamCount === 0 || mockExamQuestionCount < 1">
                        開始模擬考 ({{ Math.min(mockExamQuestionCount, availableMockExamCount) }} 題)
                    </button>
                </div>
            </div>
        </div>

        <ToastMessage ref="toast" />

        <!-- 替挑好的題目取名，建立考卷 -->
        <div v-if="showCreateExam" class="mock-exam-overlay" @click.self="showCreateExam = false" @keydown.esc="showCreateExam = false">
            <form class="mock-exam-dialog" role="dialog" aria-modal="true" aria-labelledby="create-exam-title" @submit.prevent="createExam">
                <div class="dialog-header">
                    <h3 id="create-exam-title">建立考卷</h3>
                    <button type="button" class="btn-close" aria-label="關閉" @click="showCreateExam = false">×</button>
                </div>
                <div class="dialog-body">
                    <label class="create-field">
                        名稱
                        <input ref="examNameInput" v-model.trim="newExam.name" type="text" maxlength="200" required>
                    </label>
                    <fieldset class="create-field">
                        <legend>作答時間</legend>
                        <div class="count-options">
                            <button v-for="minutes in TIME_LIMITS" :key="minutes" type="button" class="count-btn"
                                :class="{ active: newExam.timeLimit === minutes }" :aria-pressed="newExam.timeLimit === minutes"
                                @click="newExam.timeLimit = minutes">{{ minutes ? `${minutes} 分鐘` : '不限時' }}</button>
                        </div>
                    </fieldset>
                    <p v-if="createError" class="no-questions-warning" role="alert">{{ createError }}</p>
                </div>
                <div class="dialog-footer">
                    <button type="button" class="btn btn-secondary" @click="showCreateExam = false">取消</button>
                    <button type="submit" class="btn btn-primary" :disabled="isCreatingExam || !newExam.name">
                        {{ isCreatingExam ? '建立中…' : `建立考卷（${selectedQuestionIds.length} 題）` }}
                    </button>
                </div>
            </form>
        </div>

        <!-- Add to Exam Dialog -->
        <div v-if="showAddToExamModal" class="mock-exam-overlay" @click.self="closeAddToExamModal">
            <div class="mock-exam-dialog">
                <div class="dialog-header">
                    <h3>加入現有考卷</h3>
                    <button class="btn-close" @click="closeAddToExamModal" aria-label="關閉">×</button>
                </div>
                <div class="dialog-body">
                    <p class="dialog-desc">選擇要加入的考卷（可多選），已選取 {{ selectedQuestionIds.length }} 題</p>

                    <div v-if="loadingUserExams" class="loading-exams">
                        <div class="spinner"></div>
                        載入考卷中...
                    </div>

                    <div v-else-if="userExamsForAdd.length === 0" class="no-exams-warning">
                        <p>你還沒有自己的考卷，關掉這裡後按「建立考卷」就能新增一份</p>
                    </div>

                    <div v-else class="exam-select-list">
                        <label v-for="exam in userExamsForAdd" :key="exam.id" class="exam-select-item"
                            :class="{ selected: selectedExamIds.includes(exam.id) }">
                            <input type="checkbox" :value="exam.id" v-model="selectedExamIds">
                            <div class="exam-select-info">
                                <span class="exam-select-name">{{ exam.name }}</span>
                                <span class="exam-select-meta">{{ exam.question_count || 0 }} 題</span>
                            </div>
                        </label>
                    </div>
                </div>
                <div class="dialog-footer">
                    <button class="btn btn-secondary" @click="closeAddToExamModal">取消</button>
                    <div class="dialog-footer-right">
                        <button class="btn btn-primary" @click="batchAddToExams"
                            :disabled="selectedExamIds.length === 0 || isAddingToExam">
                            <span v-if="isAddingToExam">加入中...</span>
                            <span v-else>加入 {{ selectedExamIds.length }} 張考卷</span>
                        </button>
                    </div>
                </div>
            </div>
        </div>
    </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted, watch, nextTick } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useExamStore } from '@/stores/examStore'
import examService from '@/services/examService'
import questionService from '@/services/questionService'
import flashcardService from '@/services/flashcardService'
import { useTagStore } from '@/stores/tagStore'
import ToastMessage from '@/components/common/ToastMessage.vue'
import QuestionList from '@/components/QuestionList.vue'
import QuestionFilterPanel from '@/components/common/QuestionFilterPanel.vue'
import PaginationControl from '@/components/common/PaginationControl.vue'
import SelectionToolbar from '@/components/common/SelectionToolbar.vue'
import Multiselect from 'vue-multiselect'
import 'vue-multiselect/dist/vue-multiselect.min.css'

const router = useRouter()
const route = useRoute()
const examStore = useExamStore()
const tagStore = useTagStore()
// 分頁寫在網址裡，預設是考卷。tab=questions 是自訂考卷的挑題畫面
const currentTab = computed(() => {
    const t = Array.isArray(route.query.tab) ? route.query.tab[0] : route.query.tab
    return ['questions', 'wrong', 'bookmarks'].includes(t) ? t : 'exams'
})
const isBuilding = computed(() => currentTab.value === 'questions')

// Focus question ID from route query (used to highlight a specific question)
const focusQuestionId = computed(() => {
    const f = route.query.focus
    if (Array.isArray(f)) return parseInt(f[0]) || null
    return parseInt(f) || null
})

const TABS = [
    { key: 'exams', name: '考卷' },
    { key: 'wrong', name: '錯題本' },
    { key: 'bookmarks', name: '收藏' }
]
const tabCounts = computed(() => ({ wrong: wrongQuestions.value.length, bookmarks: bookmarks.value.length }))

const setTab = (tab) => {
    router.push({ path: '/practice', query: tab === 'exams' ? {} : { tab } })
}
const toast = ref(null)
const notify = (text, options) => toast.value?.show(text, options)
const notifyError = (text) => notify(text, { error: true })

const stats = reactive({ total_bank: 0, total_answered: 0, accuracy: 0, exam_count: 0, wrong_count: 0 })

// Data
const practiceExams = ref([])
const myExams = ref([]) // 自己建立或寫過的考卷，帶著成績和未寫完的進度
const wrongQuestions = ref([])
const bookmarks = ref([])
const loadingExams = ref(false)
const loadingWrong = ref(false)
const loadingBookmarks = ref(false)

// QuestionList component ref
const questionListRef = ref(null)

// Focus question element ref (for scrolling into view)
const focusedQuestionEl = ref(null)

// Search state
const searchFilters = ref({
    subject: '',
    difficulty: '',
    search: '',
    tags: [],
    tag_mode: 'or',
    source: 'all'
})
const selectedQuestionIds = ref([])
const tagOptions = ref([])
const facets = ref(undefined)
const searchResults = ref([])
const isSearching = ref(false)
const searchPage = ref(1)
const searchPageSize = ref(20)
const searchTotalCount = ref(0)
const searchHasNext = ref(false)
const searchHasPrev = ref(false)

// Quiz state
const quizMode = ref(false)
const quizQuestions = ref([])
const currentIndex = ref(0)
const currentOptions = ref([])
const selectedAnswer = ref(null)
const showAnswer = ref(false)
const isCorrect = ref(false)
const flaggedQuestions = ref([]) // Client-side only: track flagged question IDs for "come back later"

// Flag helper functions
const isFlagged = (questionId) => {
    return flaggedQuestions.value.includes(questionId)
}

const toggleFlag = (questionId) => {
    if (!questionId) return
    const idx = flaggedQuestions.value.indexOf(questionId)
    if (idx === -1) {
        flaggedQuestions.value.push(questionId)
    } else {
        flaggedQuestions.value.splice(idx, 1)
    }
}

// Mock Exam state
const showMockExamDialog = ref(false)
const mockExamSources = reactive({
    wrong: false,
    bookmarks: false,
    all: false
})
const mockExamQuestionCount = ref(20)
const allQuestionsPool = ref([])  // For "all questions" source

// Add to Exam modal state
const showAddToExamModal = ref(false)
const userExamsForAdd = ref([])
const loadingUserExams = ref(false)
const selectedExamIds = ref([])
const isAddingToExam = ref(false)

const currentQuestion = computed(() => quizQuestions.value[currentIndex.value])
const correctAnswerLabel = computed(() => {
    return currentOptions.value.filter(o => o.is_correct).map(o => `${getLabel(o.order)}. ${o.content}`).join('、')
})

// 考卷依年度分組，新的在前。年度、類科和科目都寫在名稱裡，例如「114年 華語領隊人員-觀光資源概要」。
// 沒公開的是自己組的考卷，另外放最後
// 沒寫完的優先顯示進度，寫過的顯示上次成績
const examStatus = (exam) => {
    const { open_attempt: attempt, last_result: result } = exam || {}
    const percent = (part, whole) => (whole ? Math.round((part / whole) * 100) : 0)
    if (attempt) {
        const { answered_count: done, question_count: total } = attempt
        return { open: true, action: '繼續作答', percent: percent(done, total), progress: `已寫 ${done} / ${total} 題` }
    }
    if (result) {
        const { correct_count: correct, total_count: total } = result
        return { action: '再做一次', percent: percent(correct, total), progress: `上次 ${correct} / ${total} 題（${percent(correct, total)}%）` }
    }
    return { action: '開始作答' }
}

const examGroups = computed(() => {
    const mine = new Map(myExams.value.map(exam => [exam.id, exam]))
    const groups = new Map()
    for (const exam of practiceExams.value) {
        const [, year, rest] = exam.name.match(/^\s*(\d{2,3})\s*年\s*(.+)$/) || []
        const order = exam.publish === false ? -1 : Number(year) || 0
        const title = order === -1 ? '我的考卷' : order ? `${order} 年` : '其他考卷'
        const [category, subject] = order > 0 ? rest.split(/\s*[-－]\s*/, 2) : []
        if (!groups.has(order)) groups.set(order, { title, order, exams: [] })
        groups.get(order).exams.push({
            id: exam.id,
            title: subject || (order > 0 ? rest : exam.name),
            meta: [subject && category, `${exam.question_count || 0} 題`, exam.time_limit ? `${exam.time_limit} 分鐘` : '不限時'].filter(Boolean).join('，'),
            ...examStatus(mine.get(exam.id))
        })
    }
    const list = [...groups.values()].sort((a, b) => b.order - a.order)
    for (const group of list) group.exams.sort((a, b) => a.meta.localeCompare(b.meta, 'zh-Hant') || a.title.localeCompare(b.title, 'zh-Hant'))
    return list
})

// Computed: how many questions available for mock exam based on selected sources
const availableMockExamCount = computed(() => {
    let count = 0
    const questionIds = new Set()

    if (mockExamSources.wrong) {
        wrongQuestions.value.forEach(wq => questionIds.add(wq.question || wq.id))
    }
    if (mockExamSources.bookmarks) {
        bookmarks.value.forEach(bm => questionIds.add(bm.question || bm.id))
    }
    if (mockExamSources.all) {
        // When "all" is selected, we fetch from the entire question bank
        // For now we'll show stats.total_bank as a rough estimate
        return stats.total_bank || 100
    }

    return questionIds.size
})

// 題目本身不帶個人狀態，收藏和快閃卡要自己對
const bookmarkedIds = computed(() => new Set(bookmarks.value.map(bm => bm.question)))
const flashcardIds = ref(new Set())
const withStatus = (item, questionId) => ({
    ...item,
    is_bookmarked: bookmarkedIds.value.has(questionId),
    is_in_flashcard: flashcardIds.value.has(questionId)
})
const questionsForList = computed(() => searchResults.value.map(q => withStatus(q, q.id)))

// Computed: transform wrongQuestions for QuestionList component
const wrongQuestionsForList = computed(() => wrongQuestions.value.map(wq => withStatus(wq, wq.question)))

// Computed: transform bookmarks for QuestionList component
const bookmarksForList = computed(() => bookmarks.value.map(bm => withStatus(bm, bm.question)))

// Handler for wrong questions list selected IDs
const handleWrongSelectedIds = (ids) => {
    // Store selected wrong question IDs if needed
    console.log('Selected wrong question IDs:', ids)
}

// Handler for bookmark list selected IDs
const handleBookmarkSelectedIds = (ids) => {
    // Store selected bookmark IDs if needed
    console.log('Selected bookmark IDs:', ids)
}

// Handler for wrong questions item actions
const handleWrongItemAction = (action, item) => {
    if (action === 'practice') {
        startSingleQuiz(item)
    } else if (action === 'flashcard') {
        toggleFlashcard(item)
    }
}

// Handler for bookmark item actions
const handleBookmarkItemAction = (action, item) => {
    if (action === 'practice') {
        startSingleQuiz(item)
    } else if (action === 'flashcard') {
        toggleFlashcard(item)
    }
}

// Batch quiz for wrong questions
const batchWrongQuiz = (selectedIds) => {
    if (!selectedIds || selectedIds.length === 0) return
    const selected = wrongQuestions.value.filter(wq => selectedIds.includes(wq.id))
    if (selected.length > 0) {
        startQuiz(selected, 'wrong')
    }
}

// Batch mark reviewed from wrong questions
const batchMarkReviewedFromWrong = async (selectedIds) => {
    if (!selectedIds || selectedIds.length === 0) return
    try {
        const promises = selectedIds.map(id => examStore.markWrongQuestionReviewed(id))
        await Promise.all(promises)
        wrongQuestions.value = wrongQuestions.value.filter(wq => !selectedIds.includes(wq.id))
        notify(`已標記 ${selectedIds.length} 題為已複習`)
    } catch (e) {
        console.error('Batch mark reviewed failed:', e)
        notifyError('標記失敗，請再試一次')
    }
}

// Batch quiz for bookmarks
const batchBookmarkQuiz = (selectedIds) => {
    if (!selectedIds || selectedIds.length === 0) return
    const selected = bookmarks.value.filter(bm => selectedIds.includes(bm.id))
    if (selected.length > 0) {
        startQuiz(selected, 'bookmark')
    }
}

// Batch remove bookmarks
const batchRemoveBookmarks = async (selectedIds) => {
    if (!selectedIds || selectedIds.length === 0) return
    try {
        const questionIds = bookmarks.value.filter(bm => selectedIds.includes(bm.id)).map(bm => bm.question)
        await Promise.all(questionIds.map(qid => examStore.removeBookmark(qid)))
        bookmarks.value = bookmarks.value.filter(bm => !selectedIds.includes(bm.id))
        notifyUnbookmarked(questionIds)
    } catch (e) {
        console.error('Batch remove bookmarks failed:', e)
        notifyError('取消收藏失敗，請再試一次')
    }
}

const getLabel = (order) => String.fromCharCode(64 + (order || 1))

const loadFlashcardIds = async () => {
    try {
        flashcardIds.value = new Set((await flashcardService.getFlashcards()).map(card => card.question))
    } catch (err) {
        console.error('載入快閃卡狀態失敗:', err)
    }
}

const loadData = async () => {
    loadingExams.value = true
    loadingWrong.value = true
    loadingBookmarks.value = true

    try {
        const [statsRes, examsRes, wrongRes, bookmarkRes, myExamsRes] = await Promise.all([
            examStore.getExamStats().catch(() => ({ data: {} })),
            examStore.getPracticeExams({ page_size: 100 }).catch(() => ({ data: [] })),
            examStore.getWrongQuestions().catch(() => ({ data: [] })),
            examStore.getBookmarks().catch(() => ({ data: [] })),
            examService.getMyExams().catch(() => ({ data: [] }))
        ])
        Object.assign(stats, statsRes.data || {})
        practiceExams.value = Array.isArray(examsRes.data) ? examsRes.data : examsRes.data?.results || []
        myExams.value = myExamsRes.data
        wrongQuestions.value = wrongRes.data || []
        bookmarks.value = bookmarkRes.data || []
    } catch (e) {
        console.error(e)
    } finally {
        loadingExams.value = false
        loadingWrong.value = false
        loadingBookmarks.value = false
    }
}

// Load tags for search filter
const loadTags = async () => {
    try {
        const res = await tagStore.getTags()
        let items = res.data?.results || res.data
        if (!Array.isArray(items)) items = []
        tagOptions.value = items.filter(t => t != null)
    } catch (err) {
        console.error('載入標籤失敗:', err)
    }
}

const loadFacets = async () => {
    try {
        facets.value = await questionService.getFacets()
    } catch (err) {
        console.error('載入篩選選項失敗:', err)
    }
}

// ---- Search state <-> URL ------------------------------------------------
// The question search lives in the URL (?tab=questions&page=3&size=50&q=…),
// so refresh, a copied link, and browser Back/Forward all reopen the same page.
const PAGE_SIZES = [10, 20, 50, 100]
const DEFAULT_PAGE_SIZE = 20
const SOURCES = ['all', 'wrong', 'bookmark']

const firstQuery = (value) => (Array.isArray(value) ? value[0] : value) ?? ''

const parseSearchQuery = (query) => {
    const page = parseInt(firstQuery(query.page), 10)
    const size = parseInt(firstQuery(query.size), 10)
    const source = firstQuery(query.source)
    return {
        page: Number.isInteger(page) && page > 0 ? page : 1,
        size: PAGE_SIZES.includes(size) ? size : DEFAULT_PAGE_SIZE,
        search: String(firstQuery(query.q)),
        subject: String(firstQuery(query.subject)),
        difficulty: String(firstQuery(query.difficulty)),
        year: String(firstQuery(query.year)),
        category: String(firstQuery(query.category)),
        question_type: String(firstQuery(query.type)),
        source: SOURCES.includes(source) ? source : 'all'
    }
}

// Only non-default values are written, so a plain /practice URL stays clean.
const buildSearchQuery = ({ page, size, search, subject, difficulty, year, category, question_type, source }) => {
    const query = { ...route.query }
    for (const key of ['page', 'size', 'q', 'subject', 'difficulty', 'year', 'category', 'type', 'source']) delete query[key]
    if (page > 1) query.page = String(page)
    if (size !== DEFAULT_PAGE_SIZE) query.size = String(size)
    if (search) query.q = search
    if (subject) query.subject = subject
    if (difficulty) query.difficulty = difficulty
    if (year) query.year = year
    if (category) query.category = category
    if (question_type) query.type = question_type
    if (source && source !== 'all') query.source = source
    return query
}

const searchStateKey = (state) => JSON.stringify(state)

// Push a history entry for a meaningful change (new page, new filters).
const navigateSearch = (state) => {
    const query = buildSearchQuery(state)
    const current = parseSearchQuery(route.query)
    if (searchStateKey(current) === searchStateKey(parseSearchQuery(query))) {
        // Same URL (e.g. pressing Search again): just refresh the results.
        searchQuestions(state.page)
        return
    }
    // 邊打字邊搜尋時不要每次都留一筆上一頁紀錄
    const onlyKeyword = searchStateKey({ ...current, page: 1 }) === searchStateKey({ ...parseSearchQuery(query), page: 1, search: current.search })
    router[onlyKeyword && current.search !== state.search ? 'replace' : 'push']({ path: '/practice', query })
}

// Search functions
let searchRequestId = 0
const searchQuestions = async (page = 1) => {
    const requestId = ++searchRequestId
    isSearching.value = true
    searchPage.value = page

    try {
        const params = {
            page: page,
            page_size: searchPageSize.value
        }

        // Add all filters
        if (searchFilters.value.search) params.keyword = searchFilters.value.search
        if (searchFilters.value.subject) params.subject = searchFilters.value.subject
        if (searchFilters.value.difficulty) params.difficulty = searchFilters.value.difficulty
        if (searchFilters.value.year) params.year = searchFilters.value.year
        if (searchFilters.value.category) params.category = searchFilters.value.category
        if (searchFilters.value.question_type) params.type = searchFilters.value.question_type
        if (searchFilters.value.source && searchFilters.value.source !== 'all') {
            params.source = searchFilters.value.source
        }
        if (searchFilters.value.tags && searchFilters.value.tags.length > 0) {
            params.tags = searchFilters.value.tags.map(t => t.id).join(',')
            params.tag_mode = searchFilters.value.tag_mode
        }

        const res = await questionService.getQuestions(params)
        // A newer search started while this one was in flight: drop the stale result.
        if (requestId !== searchRequestId) return

        if (res.data?.results) {
            searchResults.value = res.data.results
            searchTotalCount.value = res.data.count || 0
            searchHasNext.value = !!res.data.next
            searchHasPrev.value = !!res.data.previous
        } else {
            searchResults.value = Array.isArray(res.data) ? res.data : []
            searchTotalCount.value = searchResults.value.length
            searchHasNext.value = false
            searchHasPrev.value = false
        }

        // A stale link (e.g. ?page=40 after questions were removed): go to the last real page,
        // which is page 1 when nothing matches.
        const lastPage = Math.max(1, Math.ceil(searchTotalCount.value / searchPageSize.value))
        if (page > lastPage) {
            router.replace({ path: '/practice', query: { ...route.query, page: lastPage > 1 ? String(lastPage) : undefined } })
            return
        }
    } catch (e) {
        if (requestId !== searchRequestId) return
        console.error('搜尋題目失敗:', e)
        searchResults.value = []
        searchTotalCount.value = 0
    } finally {
        if (requestId === searchRequestId) isSearching.value = false
    }
}

// Handler functions for QuestionList component
const handleQuestionListSearch = (filters, page, pageSize) => {
    // Tags aren't in the URL yet, so keep them in local state.
    searchFilters.value = { ...searchFilters.value, ...filters }
    const next = {
        page,
        size: pageSize,
        search: filters.search ?? searchFilters.value.search,
        subject: filters.subject ?? searchFilters.value.subject,
        difficulty: filters.difficulty ?? searchFilters.value.difficulty,
        year: filters.year ?? searchFilters.value.year,
        category: filters.category ?? searchFilters.value.category,
        question_type: filters.question_type ?? searchFilters.value.question_type,
        source: filters.source ?? searchFilters.value.source
    }
    // New filters or page size make the old page meaningless: start from page 1.
    const current = parseSearchQuery(route.query)
    const filtersChanged = ['search', 'subject', 'difficulty', 'year', 'category', 'question_type', 'source'].some((k) => (next[k] || '') !== (current[k] || ''))
    if (filtersChanged || next.size !== current.size) next.page = 1
    navigateSearch(next)
}

// Apply the URL to the search whenever it changes (first load, Back/Forward, links).
let loadedSearchKey = null
watch(
    () => [currentTab.value, route.path, route.query],
    () => {
        if (route.path !== '/practice' || currentTab.value !== 'questions') return
        const state = parseSearchQuery(route.query)
        const key = searchStateKey(state)
        if (key === loadedSearchKey) return
        loadedSearchKey = key
        searchFilters.value = {
            ...searchFilters.value,
            search: state.search,
            subject: state.subject,
            difficulty: state.difficulty,
            year: state.year,
            category: state.category,
            question_type: state.question_type,
            source: state.source
        }
        searchPageSize.value = state.size
        searchQuestions(state.page)
    },
    { immediate: true }
)

const handleSelectedIdsChange = (ids) => {
    selectedQuestionIds.value = ids
}

const clearSelection = () => questionListRef.value?.clearSelection()

// 用挑好的題目建立考卷，建好直接到作答頁
const TIME_LIMITS = [0, 30, 60, 90, 120]
const showCreateExam = ref(false)
const isCreatingExam = ref(false)
const createError = ref('')
const newExam = reactive({ name: '', timeLimit: 0 })
const examNameInput = ref(null)

const openCreateExam = async () => {
    const today = new Date()
    Object.assign(newExam, { name: `自訂考卷 ${today.getMonth() + 1}/${today.getDate()}`, timeLimit: 0 })
    createError.value = ''
    showCreateExam.value = true
    await nextTick()
    examNameInput.value?.select()
}

const createExam = async () => {
    if (isCreatingExam.value) return
    isCreatingExam.value = true
    createError.value = ''
    try {
        const { data } = await examStore.createCustomExam({
            name: newExam.name,
            timeLimit: newExam.timeLimit,
            questionIds: selectedQuestionIds.value
        })
        viewExam(data.id)
    } catch (e) {
        console.error('建立考卷失敗:', e)
        createError.value = '考卷沒有建立成功，題目都還留著，請再試一次。'
    } finally {
        isCreatingExam.value = false
    }
}

// Add to Exam modal functions
const openAddToExamModal = async () => {
    if (selectedQuestionIds.value.length === 0) {
        notify('請先選擇題目')
        return
    }

    showAddToExamModal.value = true
    loadingUserExams.value = true
    selectedExamIds.value = []

    try {
        userExamsForAdd.value = (await examService.getMyExams()).data.filter(exam => exam.is_owner)
    } catch (e) {
        console.error('Failed to load exams:', e)
        userExamsForAdd.value = []
    } finally {
        loadingUserExams.value = false
    }
}

const closeAddToExamModal = () => {
    showAddToExamModal.value = false
    selectedExamIds.value = []
}

const batchAddToExams = async () => {
    if (selectedExamIds.value.length === 0 || selectedQuestionIds.value.length === 0) return

    isAddingToExam.value = true

    try {
        // First, fetch details of each selected exam to get existing question IDs
        const examDetailsPromises = selectedExamIds.value.map(id => examStore.getExam(id))
        const examDetailsResponses = await Promise.all(examDetailsPromises)

        // Build a map of examId -> Set of existing question IDs
        const existingQuestionsMap = {}
        for (const res of examDetailsResponses) {
            const exam = res.data
            const existingIds = new Set()
            if (exam.exam_questions) {
                exam.exam_questions.forEach(eq => {
                    existingIds.add(eq.question)
                })
            }
            existingQuestionsMap[exam.id] = existingIds
        }

        let totalAdded = 0
        let totalSkipped = 0
        let errors = []

        for (const examId of selectedExamIds.value) {
            const existingQuestions = existingQuestionsMap[examId] || new Set()

            for (const questionId of selectedQuestionIds.value) {
                // Skip if question already exists in this exam
                if (existingQuestions.has(questionId)) {
                    totalSkipped++
                    continue
                }

                try {
                    await examStore.addQuestionToExam(examId, { question: questionId })
                    totalAdded++
                } catch (e) {
                    // May fail for other reasons
                    errors.push(`題目 ${questionId} 加入考卷失敗`)
                }
            }
        }

        const examCount = selectedExamIds.value.length
        const questionCount = selectedQuestionIds.value.length

        if (totalAdded > 0 && totalSkipped === 0) {
            notify(examCount > 1 ? `已把選取的題目加入 ${examCount} 份考卷` : `已加入 ${totalAdded} 題到考卷`)
        } else if (totalAdded > 0 && totalSkipped > 0) {
            notify(`已加入 ${totalAdded} 題，${totalSkipped} 題原本就在考卷裡`)
        } else if (totalSkipped > 0) {
            notify('選取的題目都已經在考卷裡')
        } else {
            notifyError('加入考卷失敗，請再試一次')
        }

        closeAddToExamModal()
        clearSelection()

        // Refresh exam list
        loadData()
    } catch (e) {
        console.error('Batch add to exams failed:', e)
        notifyError('加入考卷失敗，請再試一次')
    } finally {
        isAddingToExam.value = false
    }
}

// Mock Exam Functions
const openMockExamDialog = () => {
    // Reset sources
    mockExamSources.wrong = false
    mockExamSources.bookmarks = false
    mockExamSources.all = false
    mockExamQuestionCount.value = 20
    showMockExamDialog.value = true
}

const closeMockExamDialog = () => {
    showMockExamDialog.value = false
}

const startMockExam = async () => {
    const questionPool = []
    const seenIds = new Set()

    // Helper to add questions without duplicates
    const addQuestion = (q) => {
        const id = q.question || q.id
        if (!seenIds.has(id)) {
            seenIds.add(id)
            questionPool.push({
                id,
                content: q.question_content || q.content,
                subject: q.question_subject || q.subject
            })
        }
    }

    // Collect from wrong questions
    if (mockExamSources.wrong) {
        wrongQuestions.value.forEach(addQuestion)
    }

    // Collect from bookmarks
    if (mockExamSources.bookmarks) {
        bookmarks.value.forEach(addQuestion)
    }

    // Collect from all questions (shuffled below)
    if (mockExamSources.all) {
        try {
            const ids = await questionService.getAllQuestionIds()
            ids.forEach(id => addQuestion({ id }))
        } catch (e) {
            console.error('Failed to fetch all questions:', e)
        }
    }

    if (questionPool.length === 0) {
        notify('沒有可以抽的題目')
        return
    }

    // Shuffle and pick the requested number
    const shuffled = questionPool.sort(() => Math.random() - 0.5)
    const selectedQuestions = shuffled.slice(0, Math.min(mockExamQuestionCount.value, shuffled.length))

    closeMockExamDialog()
    await startQuiz(selectedQuestions, 'mock')
}

const viewExam = (examId) => router.push({ name: 'ExamPreview', params: { id: examId } })

const startQuiz = (questions, type) => {
    // Navigate to the question practice page with all question IDs
    const questionIds = questions.map(q => q.question || q.id).join(',')
    router.push({
        name: 'QuestionPractice',
        query: { ids: questionIds }
    })
}

const loadQuestionOptions = async (questionId) => {
    try {
        const res = await questionService.getQuestionOptions(questionId)
        currentOptions.value = res.data || []
    } catch (e) {
        console.error('Failed to load options:', e)
        currentOptions.value = []
    }
}

const selectAnswer = (optionId) => {
    selectedAnswer.value = optionId
}

const checkAnswer = async () => {
    const selected = currentOptions.value.find(o => o.id === selectedAnswer.value)
    isCorrect.value = selected?.is_correct || false
    showAnswer.value = true

    // Record answer
    try {
        await examStore.recordAnswer({
            question: currentQuestion.value.id,
            selected_option: selectedAnswer.value,
            is_correct: isCorrect.value
        })
        // Refresh wrong questions if answer was wrong
        if (!isCorrect.value) {
            const wrongRes = await examStore.getWrongQuestions().catch(() => ({ data: [] }))
            wrongQuestions.value = wrongRes.data || []
        }
    } catch (e) {
        console.error('Failed to record answer:', e)
    }
}

const nextQuestion = async () => {
    if (currentIndex.value < quizQuestions.value.length - 1) {
        currentIndex.value++
        selectedAnswer.value = null
        showAnswer.value = false
        await loadQuestionOptions(quizQuestions.value[currentIndex.value].id)
    } else {
        exitQuiz()
    }
}

const exitQuiz = () => {
    quizMode.value = false
    quizQuestions.value = []
    currentIndex.value = 0
    selectedAnswer.value = null
    showAnswer.value = false
    currentOptions.value = []
    loadData() // Refresh stats
}

const startSingleQuiz = (question) => {
    // Navigate to the question practice page
    const questionId = question.question || question.id
    router.push({
        name: 'QuestionPractice',
        query: { ids: questionId.toString() }
    })
}

const addToFlashcard = async (questionId) => {
    try {
        await flashcardService.createFlashcard({ question: questionId })
        await loadFlashcardIds()
    } catch (e) {
        const errorMsg = e.message || ''
        if (errorMsg.includes('已') || errorMsg.includes('already')) {
            notify('這題已經在快閃卡裡')
        } else {
            console.error('Failed to add to flashcard:', e)
            notifyError('加入快閃卡失敗，請再試一次')
        }
    }
}

const removeFromFlashcard = async (questionId) => {
    try {
        // First, find the flashcard ID for this question
        const flashcards = await flashcardService.getFlashcards()
        const flashcard = flashcards.find(fc => fc.question === questionId)
        if (flashcard) {
            await flashcardService.deleteFlashcard(flashcard.id)
            await loadFlashcardIds()
        } else {
            notifyError('找不到這題的快閃卡')
        }
    } catch (e) {
        console.error('Failed to remove from flashcard:', e)
        notifyError('從快閃卡移除失敗，請再試一次')
    }
}

const toggleFlashcard = async (item) => {
    const questionId = item.question || item.id
    if (item.is_in_flashcard) {
        // Only one confirmation is needed
        if (confirm('確定要從快閃卡移除此題目嗎？')) {
            await removeFromFlashcard(questionId)
        }
    } else {
        await addToFlashcard(questionId)
    }
}

const addCurrentToFlashcard = () => {
    if (currentQuestion.value?.id) {
        addToFlashcard(currentQuestion.value.id)
    }
}

const markReviewed = async (wrongQuestionId) => {
    try {
        await examStore.markWrongQuestionReviewed(wrongQuestionId)
        wrongQuestions.value = wrongQuestions.value.filter(wq => wq.id !== wrongQuestionId)
    } catch (e) {
        console.error('Failed to mark as reviewed:', e)
    }
}

const reloadBookmarks = async () => {
    bookmarks.value = (await examStore.getBookmarks()).data
}

const notifyUnbookmarked = (questionIds) => notify(`已取消收藏 ${questionIds.length} 題`, {
    undo: async () => {
        try {
            await examStore.addBookmark(questionIds)
            await reloadBookmarks()
        } catch (e) {
            console.error('復原收藏失敗:', e)
            notifyError('復原失敗，請再試一次')
        }
    }
})

const toggleBookmark = async (item) => {
    const questionId = item.question || item.id
    try {
        if (item.is_bookmarked) {
            await examStore.removeBookmark(questionId)
            bookmarks.value = bookmarks.value.filter(bm => bm.question !== questionId)
            notifyUnbookmarked([questionId])
        } else {
            await examStore.addBookmark(questionId)
            await reloadBookmarks()
        }
    } catch (e) {
        console.error('Failed to update bookmark:', e)
        notifyError(item.is_bookmarked ? '取消收藏失敗，請再試一次' : '加入收藏失敗，請再試一次')
    }
}

// Watch for focused question and scroll to it when loaded
watch([focusedQuestionEl, () => loadingWrong.value], async ([el, loading]) => {
    if (el && !loading) {
        await nextTick()
        // Scroll to the focused question with some offset
        el.scrollIntoView({ behavior: 'smooth', block: 'center' })

        // Clear the focus query param after a delay to prevent re-triggering
        setTimeout(() => {
            const newQuery = { ...route.query }
            delete newQuery.focus
            router.replace({ query: newQuery })
        }, 2000)
    }
}, { immediate: true })

onMounted(() => {
    loadData()
    loadTags()
    loadFacets()
    loadFlashcardIds()
    // The initial question search is driven by the route watcher above.
})
</script>

<style scoped>
.split-view-container {
    display: flex;
    width: 100%;
    height: calc(100vh - var(--header-height));
    overflow: hidden;
    background: var(--bg-soft);
}

/* Main Content Panel */
.main-panel {
    width: 100%;
    height: 100%;
    overflow-y: auto;
    background: var(--bg-soft);
    transition: width 0.1s ease;
}

.container {
    max-width: 1180px;
    padding: 20px;
    margin: 0 auto;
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

/* Search Section */
.search-section {
    background: var(--surface);
    margin-top: 20px;
    padding: 20px;
    border-radius: 12px;
    margin-bottom: 20px;
    box-shadow: 0 12px 28px rgba(15, 23, 42, 0.05);
    border: 1px solid var(--border);
}

.search-title {
    font-size: 16px;
    font-weight: 700;
    color: var(--text-primary);
    margin: 0 0 14px 0;
}

.search-filters {
    display: flex;
    flex-direction: column;
    gap: 12px;
}

.filter-row {
    display: flex;
    gap: 10px;
    flex-wrap: wrap;
    align-items: center;
}

.search-input {
    flex: 1;
    min-width: 200px;
    padding: 10px 14px;
    border: 1px solid var(--border);
    border-radius: 10px;
    font-size: 14px;
    background: var(--primary-soft);
    transition: border-color 0.2s, box-shadow 0.2s;
}

.search-input:focus {
    outline: none;
    border-color: var(--primary);
    box-shadow: 0 0 0 3px rgba(47, 95, 144, 0.1);
}

.tag-filter {
    flex: 1;
    min-width: 250px;
}

.tag-multiselect {
    font-size: 14px;
}

/* Multiselect customization */
:deep(.multiselect) {
    min-height: 42px;
}

:deep(.multiselect__tags) {
    min-height: 42px;
    padding: 6px 40px 0 10px;
    border: 1px solid var(--border);
    border-radius: 10px;
    background: var(--primary-soft);
}

:deep(.multiselect__tags:focus-within) {
    border-color: var(--primary);
    box-shadow: 0 0 0 3px rgba(47, 95, 144, 0.1);
}

:deep(.multiselect__tag) {
    background: var(--primary);
    border-radius: 6px;
    padding: 4px 26px 4px 10px;
    margin-bottom: 4px;
}

:deep(.multiselect__tag-icon) {
    border-radius: 0 6px 6px 0;
}

:deep(.multiselect__tag-icon:after) {
    color: rgba(255, 255, 255, 0.7);
}

:deep(.multiselect__tag-icon:hover) {
    background: rgba(0, 0, 0, 0.1);
}

:deep(.multiselect__option--highlight) {
    background: var(--primary);
}

:deep(.multiselect__placeholder) {
    color: var(--text-muted);
    padding-top: 2px;
}

/* Search Results */
.search-results {
    margin-top: 16px;
    padding-top: 16px;
    border-top: 1px solid var(--border);
}

.results-header {
    display: flex;
    align-items: center;
    gap: 12px;
    margin-bottom: 14px;
    font-size: 14px;
    color: var(--text-secondary);
}

.results-header span:first-child {
    flex: 1;
    font-weight: 600;
    color: var(--text-primary);
}

.question-meta {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-bottom: 8px;
}

.meta-badge {
    display: inline-block;
    padding: 2px 8px;
    border-radius: 6px;
    font-size: 11px;
    font-weight: 600;
}

.subject-badge {
    background: var(--primary-soft);
    color: #1a5490;
    border: 1px solid #c8e1f5;
}

.difficulty-badge {
    border: 1px solid;
}

.difficulty-badge.easy {
    background: var(--success-soft);
    color: #1f6a3b;
    border-color: #c8ecd8;
}

.difficulty-badge.medium {
    background: var(--warning-soft);
    color: #9a7b1b;
    border-color: #f5e6b3;
}

.difficulty-badge.hard {
    background: var(--danger-soft);
    color: #9a1b1b;
    border-color: #f3d6d6;
}

.tag-badge {
    background: var(--surface-muted);
    color: var(--text-secondary);
    border: 1px solid var(--border);
}

/* Search Pagination */
.search-pagination {
    display: flex;
    justify-content: center;
    align-items: center;
    gap: 12px;
    margin-top: 16px;
    padding-top: 16px;
    border-top: 1px solid var(--border);
}

.search-pagination .page-info {
    font-size: 14px;
    color: var(--text-secondary);
    min-width: 100px;
    text-align: center;
}

.search-pagination .btn {
    min-width: 80px;
}

.search-pagination .btn:disabled {
    opacity: 0.5;
    cursor: not-allowed;
}

/* Practice Mode Cards */

/* Historical Exam Card - Blue theme */

/* Mock Exam Card - Purple theme */

/* Wrong Questions Card - Red/Orange theme */

/* Bookmark Card - Amber/Gold theme */

/* Mock Exam Dialog */
.mock-exam-overlay {
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background: rgba(15, 23, 42, 0.5);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 1000;
    backdrop-filter: blur(4px);
}

.mock-exam-dialog {
    background: var(--surface);
    border-radius: 16px;
    width: 90%;
    max-width: 480px;
    box-shadow: 0 24px 60px rgba(15, 23, 42, 0.25);
    overflow: hidden;
}

.dialog-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 20px 24px;
    border-bottom: 1px solid var(--border);
    background: var(--bg-page);
}

.dialog-header h3 {
    margin: 0;
    font-size: 18px;
    font-weight: 700;
    color: var(--text-primary);
}

.dialog-body {
    padding: 24px;
}

.dialog-desc {
    font-size: 14px;
    color: var(--text-secondary);
    margin: 0 0 20px;
    line-height: 1.6;
}

.source-options {
    margin-bottom: 24px;
}

.source-options h4 {
    font-size: 14px;
    font-weight: 600;
    color: var(--text-primary);
    margin: 0 0 12px;
}

.source-checkbox {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 10px 14px;
    margin-bottom: 8px;
    background: var(--bg-page);
    border-radius: 10px;
    cursor: pointer;
    transition: background 0.2s;
}

.source-checkbox:hover {
    background: var(--surface-muted);
}

.source-checkbox input[type="checkbox"] {
    width: 18px;
    height: 18px;
    cursor: pointer;
    accent-color: var(--primary);
}

.source-checkbox input:disabled {
    opacity: 0.5;
    cursor: not-allowed;
}

.source-checkbox input:disabled+span {
    opacity: 0.5;
}

.source-checkbox span {
    font-size: 14px;
    color: var(--text-primary);
}

.question-count-setting h4 {
    font-size: 14px;
    font-weight: 600;
    color: var(--text-primary);
    margin: 0 0 12px;
}

.count-options {
    display: flex;
    gap: 8px;
    margin-bottom: 12px;
}

.count-btn {
    padding: 8px 16px;
    background: var(--surface-muted);
    border: 1px solid var(--border);
    border-radius: 8px;
    font-size: 13px;
    font-weight: 600;
    color: var(--text-primary);
    cursor: pointer;
    transition: all 0.2s;
}

.count-btn:hover {
    background: var(--surface-hover);
}

.count-btn.active {
    background: var(--primary);
    color: var(--on-primary);
    border-color: var(--primary);
}

.custom-count {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 14px;
    color: var(--text-secondary);
}

.count-input {
    width: 70px;
    padding: 8px 12px;
    border: 1px solid var(--border);
    border-radius: 8px;
    font-size: 14px;
    text-align: center;
}

.count-input:focus {
    outline: none;
    border-color: var(--primary);
}

.available-count {
    margin-top: 16px;
    padding: 12px 16px;
    background: var(--success-soft);
    color: var(--success);
    border-radius: 10px;
    font-size: 14px;
    font-weight: 600;
    text-align: center;
}

.no-questions-warning {
    margin-top: 16px;
    padding: 12px 16px;
    background: var(--danger-soft);
    color: var(--danger);
    border-radius: 10px;
    font-size: 14px;
    font-weight: 500;
    text-align: center;
}

.dialog-footer {
    display: flex;
    justify-content: flex-end;
    gap: 12px;
    padding: 16px 24px;
    background: var(--bg-page);
    border-top: 1px solid var(--border);
}

/* 分頁和模擬考 */
.page-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    margin-bottom: 16px;
}

.tabs {
    display: flex;
    gap: 4px;
    min-width: 0;
    overflow-x: auto;
    scrollbar-width: none;
}

.tabs button {
    display: flex;
    align-items: center;
    gap: 6px;
    min-height: 44px;
    padding: 0 16px;
    border: 0;
    border-radius: 10px;
    background: transparent;
    color: var(--text-secondary);
    font-size: 17px;
    font-weight: 600;
    white-space: nowrap;
    cursor: pointer;
}

.tabs button:hover {
    color: var(--text-primary);
}

.tabs button.active {
    background: var(--primary-soft);
    color: var(--primary-text);
}

.tab-count {
    font-size: 13px;
    font-variant-numeric: tabular-nums;
}

.page-actions {
    display: flex;
    flex-shrink: 0;
    gap: 8px;
}

.page-action {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    min-height: 44px;
    padding: 0 18px;
    border: 1px solid var(--border);
    border-radius: 10px;
    background: var(--surface);
    color: var(--primary-text);
    font-size: 15px;
    font-weight: 600;
    white-space: nowrap;
    cursor: pointer;
}

.page-action:hover {
    background: var(--primary-soft);
}

.page-action-main {
    border-color: transparent;
    background: var(--primary);
    color: var(--on-primary);
}

.page-action-main:hover {
    background: var(--primary-hover);
}

/* 自訂考卷 */
.build-head {
    display: flex;
    align-items: center;
    gap: 12px;
    margin-bottom: 16px;
}

.build-head h1 {
    margin: 0;
    color: var(--text-primary);
    font-size: 22px;
    font-weight: 700;
}

.build-head p {
    margin: 2px 0 0;
    color: var(--text-secondary);
    font-size: 14px;
}

.back-button {
    display: grid;
    place-items: center;
    flex-shrink: 0;
    width: 44px;
    height: 44px;
    border: 1px solid var(--border);
    border-radius: 10px;
    background: var(--surface);
    color: var(--text-primary);
    font-size: 18px;
    cursor: pointer;
}

.back-button:hover {
    background: var(--primary-soft);
}

.create-field {
    display: block;
    margin: 0 0 20px;
    padding: 0;
    border: 0;
    color: var(--text-primary);
    font-size: 14px;
    font-weight: 600;
}

.create-field legend {
    margin-bottom: 8px;
    font-size: 14px;
}

.create-field input {
    width: 100%;
    min-height: 44px;
    margin-top: 8px;
    padding: 0 12px;
    border: 1px solid var(--border);
    border-radius: 10px;
    background: var(--surface);
    color: var(--text-primary);
    font-size: 16px;
}

.create-field .count-options {
    flex-wrap: wrap;
    margin: 0;
}

/* Content Section */
.content-section {
    background: var(--surface);
    padding: 22px;
    border-radius: 12px;
    box-shadow: 0 12px 28px rgba(15, 23, 42, 0.05);
    border: 1px solid var(--border);
}

.section-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 18px;
}

.section-header h3 {
    margin: 0;
    font-size: 17px;
    color: var(--text-primary);
    font-weight: 700;
}

.loading,
.empty {
    text-align: center;
    padding: 36px;
    color: var(--text-secondary);
}

.exam-section {
    margin: 8px 0 28px;
}

.exam-section h2 {
    margin: 0 0 12px;
    color: var(--text-primary);
    font-size: 20px;
    font-weight: 700;
}

.exam-list {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 420px), 1fr));
    gap: 12px;
}

.question-list {
    display: flex;
    flex-direction: column;
    gap: 10px;
}

.exam-item {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 16px;
    padding: 16px 18px;
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 12px;
}

.question-item {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 14px 16px;
    background: var(--primary-soft);
    border-radius: 10px;
    border: 1px solid var(--border);
    transition: all 0.3s ease;
}

/* Highlight flash animation for focused question */
.question-item.highlight-flash {
    animation: highlight-flash 2s ease-out;
    border-color: var(--primary);
    box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.2);
}

@keyframes highlight-flash {
    0% {
        background: rgba(37, 99, 235, 0.2);
        box-shadow: 0 0 0 6px rgba(37, 99, 235, 0.3);
        transform: scale(1.01);
    }
    50% {
        background: rgba(37, 99, 235, 0.1);
        box-shadow: 0 0 0 4px rgba(37, 99, 235, 0.2);
        transform: scale(1.005);
    }
    100% {
        background: #f7f9fb;
        box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.2);
        transform: scale(1);
    }
}

.exam-info,
.question-info {
    flex: 1;
}

.exam-name {
    color: var(--text-primary);
    font-size: 16px;
    font-weight: 600;
}

.exam-meta {
    margin-top: 2px;
    color: var(--text-secondary);
    font-size: 13px;
}

.exam-progress {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-top: 8px;
    color: var(--text-secondary);
    font-size: 13px;
}

.exam-progress.open {
    color: var(--primary-text);
    font-weight: 600;
}

.exam-bar {
    width: 72px;
    height: 4px;
    overflow: hidden;
    border-radius: 2px;
    background: var(--border);
}

.exam-bar span {
    display: block;
    height: 100%;
    background: var(--primary);
}

.exam-button {
    flex-shrink: 0;
    min-height: 40px;
    padding: 0 16px;
    border: 1px solid var(--border);
    border-radius: 10px;
    background: transparent;
    color: var(--primary-text);
    font-size: 15px;
    font-weight: 600;
    cursor: pointer;
}

.exam-button:hover {
    background: var(--primary-soft);
}

.exam-button.main {
    border-color: transparent;
    background: var(--primary);
    color: var(--on-primary);
}

.exam-button.main:hover {
    background: var(--primary-hover);
}

.question-text {
    margin: 6px 0;
    color: var(--text-primary);
    font-size: 15px;
    line-height: 1.5;
}

.question-subject {
    font-size: 13px;
    color: var(--text-secondary);
}

.wrong-badge {
    display: inline-block;
    background: var(--danger-soft);
    color: #9a1b1b;
    padding: 2px 8px;
    border-radius: 6px;
    font-size: 12px;
    border: 1px solid #f3d6d6;
}

.question-actions {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
}

/* Buttons */
.btn {
    padding: 8px 14px;
    border: 1px solid transparent;
    border-radius: 10px;
    cursor: pointer;
    font-weight: 600;
    background: var(--primary);
    color: #f7f9fc;
    transition: all 0.2s;
}

.btn:hover {
    box-shadow: 0 10px 22px rgba(47, 95, 144, 0.18);
    transform: translateY(-1px);
}

.btn-sm {
    padding: 7px 12px;
    font-size: 13px;
}

.btn-secondary {
    background: var(--primary-soft);
    color: var(--text-primary);
    border-color: var(--border);
}

.btn-secondary:hover {
    background: var(--primary-soft);
}

.btn-flashcard-added {
    background: var(--primary-soft) !important;
    color: var(--primary-text) !important;
    border: 1px solid #C7D2FE !important;
    cursor: default;
}

.btn-flashcard-added:hover {
    transform: none;
    box-shadow: none;
}

.btn-danger {
    background: #c0392b;
}

.btn-danger:hover {
    background: #a83226;
}

.btn-primary {
    background: var(--primary);
}

.btn-outline {
    background: transparent;
    border: 1px solid var(--primary);
    color: var(--primary);
}

.btn-outline:hover {
    background: var(--primary);
    color: #f7f9fc;
}

.btn-ghost {
    background: transparent;
    color: var(--primary);
}

.btn-ghost:hover {
    background: var(--primary-soft);
}

/* Quiz Panel */
.quiz-panel {
    background: var(--surface);
    padding: 22px;
    border-radius: 12px;
    box-shadow: 0 12px 28px rgba(15, 23, 42, 0.05);
    border: 1px solid var(--border);
}

.quiz-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 18px;
    padding-bottom: 14px;
    border-bottom: 1px solid var(--border);
}

.quiz-tools {
    display: flex;
    gap: 8px;
}

.quiz-question {
    margin-bottom: 18px;
}

.question-content {
    font-size: 17px;
    color: var(--text-primary);
    margin-bottom: 18px;
    line-height: 1.6;
}

.quiz-options {
    display: flex;
    flex-direction: column;
    gap: 10px;
}

.option-item {
    display: flex;
    gap: 12px;
    padding: 16px; /* Larger tap area */
    border: 1.5px solid var(--border);
    border-radius: 12px;
    cursor: pointer;
    transition: all 0.2s ease;
    background: var(--surface);
    font-size: 16px;
    line-height: 1.5;
    min-height: 52px; /* Ensure sufficient height */
}

.option-item:hover {
    border-color: rgba(47, 95, 144, 0.4);
    background: var(--primary-soft);
}

.option-item.selected {
    border-color: var(--primary);
    background: var(--primary-soft);
}

.option-item.correct {
    border-color: #3b8c5a;
    background: var(--success-soft);
}

.option-item.wrong {
    border-color: #c0392b;
    background: var(--danger-soft);
}

.option-label {
    font-weight: 700;
    min-width: 24px;
    color: var(--text-secondary);
}

.answer-feedback {
    margin-top: 14px;
    padding: 12px;
    border-radius: 10px;
}

.correct-msg {
    color: #1f6a3b;
    background: var(--success-soft);
    padding: 12px;
    border-radius: 10px;
    margin: 0;
}

.wrong-msg {
    color: #a83226;
    background: var(--danger-soft);
    padding: 12px;
    border-radius: 10px;
    margin: 0;
}

.quiz-actions {
    display: flex;
    gap: 10px;
    margin-top: 16px;
    flex-wrap: wrap;
}

/* ========== RESPONSIVE DESIGN ========== */

/* Tablet 平板 */
@media (max-width: 1024px) {

    .stats-section,

    .container {
        padding: 16px;
    }

    .quiz-header {
        flex-wrap: wrap;
        gap: 10px;
    }

    .quiz-tools {
        width: 100%;
        justify-content: flex-end;
    }

    /* Search responsive */
    .filter-row {
        flex-wrap: wrap;
    }

    .search-input {
        min-width: 150px;
    }

    .tag-filter {
        min-width: 200px;
        flex-basis: 100%;
    }
}

/* Mobile 手機 */
@media (max-width: 768px) {
    .split-view-container {
        flex-direction: column; /* Stack vertically on mobile */
        height: auto;
        min-height: calc(100vh - var(--header-height));
        position: relative;
        overflow-y: auto; /* Allow scrolling */
    }

    .main-panel {
        width: 100% !important;
        height: auto;
        overflow: visible; /* Let content determine height */
    }

    @keyframes fadeIn {
        from {
            opacity: 0;
        }

        to {
            opacity: 1;
        }
    }

    .btn-close {
        font-size: 18px;
    }

    .container {
        padding: 14px 10px;
    }

    .stats-section,

    /* Search responsive for mobile */
    .search-section {
        padding: 14px;
    }

    .search-title {
        font-size: 15px;
        margin-bottom: 12px;
    }

    .filter-row {
        flex-direction: column;
        gap: 8px;
    }

    .search-input,
    .tag-filter {
        width: 100%;
        min-width: unset;
    }

    .filter-row .btn {
        flex: 1;
    }

    .results-header {
        flex-wrap: wrap;
        gap: 8px;
    }

    .question-meta {
        gap: 4px;
    }

    .meta-badge {
        font-size: 10px;
        padding: 2px 6px;
    }

    .content-section {
        padding: 16px;
    }

    .section-header {
        flex-direction: column;
        align-items: flex-start;
        gap: 10px;
    }

    .section-header h3 {
        font-size: 15px;
    }

    .section-actions {
        width: 100%;
    }

    .section-actions .btn {
        width: 100%;
    }

    .exam-item,
    .question-item {
        flex-direction: column;
        align-items: flex-start;
        gap: 12px;
        padding: 12px;
    }

    .question-info {
        width: 100%;
    }

    .question-text {
        font-size: 14px;
        margin: 4px 0;
    }

    .question-subject {
        font-size: 12px;
    }

    .wrong-badge {
        font-size: 11px;
        padding: 2px 6px;
    }

    .question-actions {
        width: 100%;
        justify-content: flex-start;
    }

    .question-actions .btn-sm {
        flex: 1;
        font-size: 12px;
        padding: 6px 10px;
    }

    /* Quiz Panel */
    .quiz-panel {
        padding: 16px;
    }

    .quiz-header {
        flex-direction: column;
        align-items: flex-start;
        gap: 10px;
        font-size: 14px;
    }

    .quiz-tools {
        width: 100%;
        gap: 6px;
    }

    .quiz-tools .btn {
        flex: 1;
        padding: 6px 10px;
        font-size: 13px;
    }

    .question-content {
        font-size: 15px;
        margin-bottom: 14px;
    }

    .quiz-options {
        gap: 12px;
    }

    .option-item {
        padding: 16px;
        font-size: 15px;
        min-height: 52px;
    }

    .option-label {
        min-width: 24px;
        font-weight: 600;
    }

    .answer-feedback {
        margin-top: 12px;
        padding: 10px;
        font-size: 14px;
    }

    .quiz-actions {
        flex-direction: column;
        gap: 8px;
    }

    .quiz-actions .btn {
        width: 100%;
    }
}

/* Small Mobile 小螢幕手機 */
@media (max-width: 480px) {
    .container {
        padding: 10px 8px;
    }

    .content-section {
        padding: 12px;
    }

    .exam-item,
    .question-item {
        padding: 10px;
    }

    .question-text {
        font-size: 13px;
    }

    .question-actions {
        flex-direction: column;
    }

    .question-actions .btn-sm {
        width: 100%;
    }

    .quiz-panel {
        padding: 12px;
    }

    .question-content {
        font-size: 14px;
    }

    .option-item {
        padding: 10px;
        font-size: 13px;
    }

}

/* Landscape Mobile 橫向手機 */
@media (max-width: 768px) and (orientation: landscape) {
    .split-view-container {
        flex-direction: row;
    }

    .main-panel {
        width: 50% !important;
        height: 100%;
    }

}

/* List Header Actions */
.list-header-actions {
    display: flex;
    align-items: center;
    padding: 0 4px 12px 4px;
    /* Space before proper list */
}

.select-all-label {
    display: flex;
    align-items: center;
    gap: 8px;
    cursor: pointer;
    font-size: 14px;
    font-weight: 600;
    color: var(--text-primary);
    user-select: none;
}

.select-all-label input {
    width: 18px;
    height: 18px;
    cursor: pointer;
    accent-color: var(--primary);
}

/* Search Results & Filter Styles */
.search-results-container {
    display: flex;
    flex-direction: column;
    gap: 16px;
    min-height: 200px;
}

.search-item {
    cursor: pointer;
    transition: all 0.2s ease;
    flex-direction: row !important;
    /* Force row layout even on mobile for checkbox alignment */
    align-items: flex-start;
    gap: 12px;
}

.search-item:hover {
    background: var(--surface-muted);
    border-color: var(--primary);
}

.search-item.selected {
    background: var(--primary-soft, var(--primary-soft));
    border-color: var(--primary);
}

.item-checkbox {
    padding-top: 4px;
    flex-shrink: 0;
}

.item-checkbox input {
    width: 18px;
    height: 18px;
    cursor: pointer;
    accent-color: var(--primary);
}

.meta-badge {
    display: inline-flex;
    align-items: center;
    padding: 2px 8px;
    border-radius: 6px;
    font-size: 11px;
    font-weight: 500;
    white-space: nowrap;
}

.subject-badge {
    background: var(--primary-soft);
    color: #0369a1;
}

.difficulty-badge.easy {
    background: var(--success-soft);
    color: var(--success);
}

.difficulty-badge.medium {
    background: var(--warning-soft);
    color: #a16207;
}

.difficulty-badge.hard {
    background: var(--danger-soft);
    color: var(--danger);
}

.tag-badge {
    background: var(--surface-muted);
    color: var(--text-secondary);
}

.status-badge {
    gap: 4px;
}

.status-badge svg {
    flex-shrink: 0;
}

.bookmark-status {
    background: var(--warning-soft);
    color: var(--warning);
}

.flashcard-status {
    background: var(--primary-soft);
    color: var(--primary-text);
}

.empty-search,
.loading-search {
    text-align: center;
    padding: 40px;
    color: var(--text-secondary);
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 12px;
    background: var(--surface);
    border-radius: 12px;
    border: 1px dashed var(--border);
}

.spinner {
    width: 24px;
    height: 24px;
    border: 3px solid var(--border);
    border-top-color: var(--primary);
    border-radius: 50%;
    animation: spin 0.8s linear infinite;
}

@keyframes spin {
    to {
        transform: rotate(360deg);
    }
}

/* Mobile adjustments for search item */
@media (max-width: 480px) {
    .search-item {
        flex-wrap: nowrap;
    }
}

/* Add to Exam Modal Styles */
.exam-select-list {
    display: flex;
    flex-direction: column;
    gap: 8px;
    max-height: 300px;
    overflow-y: auto;
    padding: 4px;
}

.exam-select-item {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 12px 14px;
    border: 1.5px solid var(--border);
    border-radius: 10px;
    cursor: pointer;
    transition: all 0.2s;
    background: var(--primary-soft);
}

.exam-select-item:hover {
    border-color: var(--primary);
    background: var(--primary-soft);
}

.exam-select-item.selected {
    border-color: var(--primary);
    background: var(--primary-soft, var(--primary-soft));
}

.exam-select-item input[type="checkbox"] {
    width: 18px;
    height: 18px;
    cursor: pointer;
    accent-color: var(--primary);
    flex-shrink: 0;
}

.exam-select-info {
    display: flex;
    flex-direction: column;
    gap: 2px;
    flex: 1;
    min-width: 0;
}

.exam-select-name {
    font-weight: 600;
    color: var(--text-primary);
    font-size: 14px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}

.exam-select-meta {
    font-size: 12px;
    color: var(--text-secondary);
}

.loading-exams {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 12px;
    padding: 40px;
    color: var(--text-secondary);
}

.no-exams-warning {
    text-align: center;
    padding: 30px;
    color: var(--text-secondary);
}

.no-exams-warning p {
    margin: 0 0 16px 0;
}

.dialog-footer-right {
    display: flex;
    align-items: center;
    gap: 8px;
}

.dialog-footer-right .btn {
    display: inline-flex;
    align-items: center;
    gap: 6px;
}

/* Flag button styles */
.btn-icon {
    width: 36px;
    height: 36px;
    padding: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 8px;
    background: var(--surface-muted);
    border: 1px solid var(--border);
    color: var(--text-secondary);
    cursor: pointer;
    transition: all 0.2s ease;
}

.btn-icon:hover {
    background: var(--primary-soft);
    color: var(--primary);
    border-color: var(--primary);
}

.btn-icon.flagged {
    background: var(--warning-soft, var(--warning-soft));
    color: var(--warning, var(--warning));
    border-color: var(--warning, var(--warning));
}

.btn-icon.flagged:hover {
    background: var(--warning, var(--warning));
    color: var(--on-primary);
}

.btn-icon i {
    font-size: 16px;
}

/* Dark Mode Overrides */

/* ============================================
   RESPONSIVE BREAKPOINTS
   ============================================ */

/* Tablet/Medium screens (768px and below) */
@media (max-width: 768px) {
    /* Switch mode cards to 2-column layout */
    
    /* Reduce mode card padding */

    /* Adjust container padding and OVERRIDE global max-width constraint */
    .container {
        padding: 16px;
        max-width: 100% !important;
        width: 100% !important;
    }
    
    /* Add bottom padding for mobile nav bar */
    .main-panel {
        padding-bottom: 80px;
        width: 100% !important;
    }

    /* Adjust filter section for smaller screens */
    .filter-row {
        flex-direction: column;
    }
    
    .search-input,
    .tag-filter {
        width: 100%;
        min-width: unset;
    }
}

/* Small screens (480px and below) */
@media (max-width: 480px) {
    /* Stack mode cards to single column on very small screens */

}

@media (max-width: 640px) {
    .page-top {
        flex-wrap: wrap;
        gap: 8px;
    }

    .tabs {
        flex-basis: 100%;
    }

    .tabs button {
        flex: 1 0 auto;
        justify-content: center;
        padding: 0 10px;
        font-size: 16px;
    }

    .page-actions {
        flex-basis: 100%;
    }

    .page-action {
        flex: 1;
        padding: 0 8px;
    }

    .exam-item {
        flex-direction: row;
        align-items: center;
    }

    .exam-item .btn {
        flex-shrink: 0;
        width: auto;
    }
}
</style>
