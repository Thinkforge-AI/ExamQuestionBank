<template>
    <div class="split-view-container">
        <!-- Main Content Panel -->
        <div class="main-panel">
            <div class="container">
                <div class="page-top">
                    <nav class="tabs" aria-label="練習內容">
                        <button v-for="tab in TABS" :key="tab.key" :class="{ active: currentTab === tab.key }"
                            :aria-current="currentTab === tab.key ? 'page' : undefined" @click="setTab(tab.key)">
                            {{ tab.name }}
                            <span v-if="tabCounts[tab.key]" class="tab-count">{{ tabCounts[tab.key] }}</span>
                        </button>
                    </nav>
                    <button class="mock-exam-button" @click="openMockExamDialog">
                        <i class="bi bi-stopwatch" aria-hidden="true"></i> 模擬考
                    </button>
                </div>

                <!-- Question List Tab Content -->
                <div v-if="currentTab === 'questions'">
                    <QuestionList ref="questionListRef" mode="practice" :show-header="false" :show-mode-toggle="false"
                        :show-source-filter="true" :tags="tagOptions" :facets="facets" :search-results="questionsForList"
                        :search-loading="isSearching" :total-search-count="searchTotalCount"
                        :external-filters="searchFilters" :search-page="searchPage"
                        :search-page-size-value="searchPageSize" @search-questions="handleQuestionListSearch"
                        @load-tags="loadTags" @update:selected-ids="handleSelectedIdsChange"
                        start-label=""
                        @item-action="handleQuestionItemAction" @start="startFromList">
                        <!-- Custom toolbar buttons for practice mode -->
                        <template #toolbar-buttons="{ selectedIds, clearSelection }">
                            <button class="toolbar-btn" title="加入收藏" aria-label="加入收藏" @click="batchAddToBookmark">
                                <i class="bi bi-bookmark" aria-hidden="true"></i> <span>加入收藏</span>
                            </button>
                            <button class="toolbar-btn" title="存成快閃卡" aria-label="存成快閃卡" @click="batchAddToFlashcard">
                                <i class="bi bi-card-text" aria-hidden="true"></i> <span>存成快閃卡</span>
                            </button>
                            <button class="toolbar-btn" title="加入考卷" aria-label="加入考卷" @click="openAddToExamModal">
                                <i class="bi bi-file-earmark-plus" aria-hidden="true"></i> <span>加入考卷</span>
                            </button>
                            <button v-if="searchFilters.source === 'wrong'" class="toolbar-btn" title="標記為已複習" aria-label="標記為已複習" @click="batchMarkReviewed">
                                <i class="bi bi-check2" aria-hidden="true"></i> <span>標記為已複習</span>
                            </button>
                            <button class="toolbar-btn toolbar-btn-main" @click="batchPractice">
                                <i class="bi bi-play-fill" aria-hidden="true"></i> 開始練習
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
                </div>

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
                                </div>
                                <button class="btn btn-primary" @click="viewExam(exam.id)">開始測驗</button>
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

        <!-- Add to Exam Dialog -->
        <div v-if="showAddToExamModal" class="mock-exam-overlay" @click.self="closeAddToExamModal">
            <div class="mock-exam-dialog">
                <div class="dialog-header">
                    <h3>加入考卷</h3>
                    <button class="btn-close" @click="closeAddToExamModal" aria-label="關閉">×</button>
                </div>
                <div class="dialog-body">
                    <p class="dialog-desc">選擇要加入的考卷（可多選），已選取 {{ selectedQuestionIds.length }} 題</p>

                    <div v-if="loadingUserExams" class="loading-exams">
                        <div class="spinner"></div>
                        載入考卷中...
                    </div>

                    <div v-else-if="userExamsForAdd.length === 0" class="no-exams-warning">
                        <p>您目前沒有可加入題目的考卷</p>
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
                        <button class="btn btn-outline" @click="goToCreateExamWithQuestions">
                            <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24"
                                fill="none" stroke="currentColor" stroke-width="2">
                                <line x1="12" y1="5" x2="12" y2="19"></line>
                                <line x1="5" y1="12" x2="19" y2="12"></line>
                            </svg>
                            建立新考卷
                        </button>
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
import questionService from '@/services/questionService'
import flashcardService from '@/services/flashcardService'
import { useTagStore } from '@/stores/tagStore'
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
// route-based tab, default to exams
const currentTab = computed(() => {
    const t = route.query.tab
    if (Array.isArray(t)) return t[0] || 'questions'
    return t || 'questions'
})

// Focus question ID from route query (used to highlight a specific question)
const focusQuestionId = computed(() => {
    const f = route.query.focus
    if (Array.isArray(f)) return parseInt(f[0]) || null
    return parseInt(f) || null
})

const TABS = [
    { key: 'questions', name: '題目' },
    { key: 'exams', name: '歷屆考卷' },
    { key: 'wrong', name: '錯題本' },
    { key: 'bookmarks', name: '收藏' }
]
const tabCounts = computed(() => ({ wrong: wrongQuestions.value.length, bookmarks: bookmarks.value.length }))

const setTab = (tab) => {
    router.push({ path: '/practice', query: { ...route.query, tab } })
}
const stats = reactive({ total_bank: 0, total_answered: 0, accuracy: 0, exam_count: 0, wrong_count: 0 })

// Data
const practiceExams = ref([])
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
const showSearchResults = ref(false)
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
const examGroups = computed(() => {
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
            meta: [subject && category, `${exam.question_count || 0} 題`].filter(Boolean).join('，')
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
        alert(`成功標記 ${selectedIds.length} 題已複習！`)
    } catch (e) {
        console.error('Batch mark reviewed failed:', e)
        alert('標記失敗')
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
    if (!confirm(`確定要移除 ${selectedIds.length} 個收藏嗎？`)) return
    try {
        // Get question IDs from bookmark IDs
        const questionIds = bookmarks.value
            .filter(bm => selectedIds.includes(bm.id))
            .map(bm => bm.question)
        
        const promises = questionIds.map(qid => examStore.removeBookmark(qid))
        await Promise.all(promises)
        bookmarks.value = bookmarks.value.filter(bm => !selectedIds.includes(bm.id))
        alert(`成功移除 ${questionIds.length} 個收藏！`)
    } catch (e) {
        console.error('Batch remove bookmarks failed:', e)
        alert('移除失敗')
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
        const [statsRes, examsRes, wrongRes, bookmarkRes] = await Promise.all([
            examStore.getExamStats().catch(() => ({ data: {} })),
            examStore.getPracticeExams({ page_size: 100 }).catch(() => ({ data: [] })),
            examStore.getWrongQuestions().catch(() => ({ data: [] })),
            examStore.getBookmarks().catch(() => ({ data: [] }))
        ])
        Object.assign(stats, statsRes.data || {})
        practiceExams.value = Array.isArray(examsRes.data) ? examsRes.data : examsRes.data?.results || []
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
const RETURN_KEY = 'practice:return-to'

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
    router.push({ path: '/practice', query })
}

// Remember which question the user opened so returning lands on it again.
const rememberReturnPosition = (questionId) => {
    try {
        sessionStorage.setItem(RETURN_KEY, JSON.stringify({ path: route.fullPath, id: questionId }))
    } catch {
        // Storage unavailable: the page still restores via the URL, just not the scroll position.
    }
}

const restoreReturnPosition = async () => {
    let saved = null
    try {
        saved = JSON.parse(sessionStorage.getItem(RETURN_KEY) || 'null')
    } catch {
        return
    }
    if (!saved || saved.path !== route.fullPath) return
    sessionStorage.removeItem(RETURN_KEY)
    await nextTick()
    const el = document.querySelector(`.search-question-item[data-question-id="${CSS.escape(String(saved.id))}"]`)
    if (!el) return
    el.scrollIntoView({ block: 'center' })
    el.querySelector('.question-open')?.focus({ preventScroll: true })
}

// Search functions
let searchRequestId = 0
const searchQuestions = async (page = 1) => {
    const requestId = ++searchRequestId
    isSearching.value = true
    showSearchResults.value = true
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

        // Reset selection on new search
        if (page === 1) selectedQuestionIds.value = []

        // A stale link (e.g. ?page=40 after questions were removed): go to the last real page,
        // which is page 1 when nothing matches.
        const lastPage = Math.max(1, Math.ceil(searchTotalCount.value / searchPageSize.value))
        if (page > lastPage) {
            router.replace({ path: '/practice', query: { ...route.query, page: lastPage > 1 ? String(lastPage) : undefined } })
            return
        }

        restoreReturnPosition()
    } catch (e) {
        if (requestId !== searchRequestId) return
        console.error('搜尋題目失敗:', e)
        searchResults.value = []
        searchTotalCount.value = 0
    } finally {
        if (requestId === searchRequestId) isSearching.value = false
    }
}

const resetSearch = () => {
    searchFilters.value = {
        subject: '',
        difficulty: '',
        search: '',
        tags: [],
        tag_mode: 'or',
        source: 'all'
    }
    selectedQuestionIds.value = []
    searchResults.value = []
    showSearchResults.value = false
    searchPage.value = 1
    searchTotalCount.value = 0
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

const handleQuestionItemAction = (action, item) => {
    if (action === 'practice') {
        startSingleQuizFromSearch(item)
    } else if (action === 'flashcard') {
        addToFlashcard(item.id)
        // Refresh search results to update flashcard status
        searchQuestions(searchPage.value)
    }
}

const toggleCheck = (id) => {
    const idx = selectedQuestionIds.value.indexOf(id)
    if (idx === -1) {
        selectedQuestionIds.value.push(id)
    } else {
        selectedQuestionIds.value.splice(idx, 1)
    }
}

const isAllSelected = computed(() => {
    if (searchResults.value.length === 0) return false
    return searchResults.value.every(q => selectedQuestionIds.value.includes(q.id))
})

const toggleSelectAll = () => {
    if (isAllSelected.value) {
        // Deselect all visible
        const visibleIds = searchResults.value.map(q => q.id)
        selectedQuestionIds.value = selectedQuestionIds.value.filter(id => !visibleIds.includes(id))
    } else {
        // Select all visible
        const visibleIds = searchResults.value.map(q => q.id)
        const newIds = new Set([...selectedQuestionIds.value, ...visibleIds])
        selectedQuestionIds.value = Array.from(newIds)
    }
}

const clearSelection = () => {
    selectedQuestionIds.value = []
}

// Batch practice selected questions
const batchPractice = () => {
    if (selectedQuestionIds.value.length === 0) {
        alert('請先選擇題目')
        return
    }

    // Navigate to the question practice page with all selected question IDs
    router.push({
        name: 'QuestionPractice',
        query: { ids: selectedQuestionIds.value.join(',') }
    })
}

const batchAddToFlashcard = async () => {
    if (selectedQuestionIds.value.length === 0) return

    try {
        // Filter out questions that are already in flashcard
        const questionsToAdd = selectedQuestionIds.value.filter(id => !flashcardIds.value.has(id))

        if (questionsToAdd.length === 0) {
            alert('選取的題目已全部在快閃卡中！')
            return
        }

        const promises = questionsToAdd.map(id => flashcardService.createFlashcard({ question: id }))
        await Promise.all(promises)

        const skipped = selectedQuestionIds.value.length - questionsToAdd.length
        let message = `成功加入 ${questionsToAdd.length} 題到快閃卡！`
        if (skipped > 0) {
            message += `（${skipped} 題已在快閃卡中，已略過）`
        }
        alert(message)
        clearSelection()
        loadFlashcardIds()
    } catch (e) {
        console.error('Batch add to flashcard failed:', e)
        alert('加入快閃卡失敗')
    }
}

const batchAddToBookmark = async () => {
    if (selectedQuestionIds.value.length === 0) return

    try {
        // Filter out questions that are already bookmarked
        const questionsToAdd = selectedQuestionIds.value.filter(id => !bookmarkedIds.value.has(id))

        if (questionsToAdd.length === 0) {
            alert('選取的題目已全部在收藏中！')
            return
        }

        await examStore.addBookmark(questionsToAdd)

        // Refresh bookmarks list
        const bookmarkRes = await examStore.getBookmarks().catch(() => ({ data: [] }))
        bookmarks.value = bookmarkRes.data || []

        const skipped = selectedQuestionIds.value.length - questionsToAdd.length
        let message = `成功加入 ${questionsToAdd.length} 題到收藏！`
        if (skipped > 0) {
            message += `（${skipped} 題已在收藏中，已略過）`
        }
        alert(message)
        clearSelection()
    } catch (e) {
        console.error('Batch add to bookmark failed:', e)
        alert('加入收藏失敗')
    }
}

const batchMarkReviewed = async () => {
    if (selectedQuestionIds.value.length === 0) return

    try {
        // Assuming we have wrong question IDs relative to questions
        // This part is tricky because we might have question IDs but need wrong_question IDs
        // If the source is 'wrong', likely the API returns wrong question objects or we need to find them
        // Assuming the search returns Question objects, we need to find corresponding WrongQuestion ID if possible
        // OR calling an API that accepts question ID for "mark reviewed" on current user

        // Since existing markReviewed takes wrongQuestionId, and search returns Questions...
        // We might need an endpoint to mark reviewed by question ID for current user
        // For now, let's try to pass question IDs and hope the backend logic handles it or we iterate

        // Let's iterate available wrongQuestions in memory to find matches?
        // Not reliable if paginated.

        // Better strategy: Call an endpoint "mark_reviewed_by_question_id"? 
        // Or assume the search result in "source=wrong" mode returns an ID we can use? 
        // Usually standard search returns Question. 
        // Let's just try loop calling existing service method properly if we have the ID.
        // However, existing markReviewed(wq.id) uses the ID of the WrongQuestion entry, NOT the Question ID.

        // If we are searching questions with source=wrong, backend ensures we get questions that are wrong.
        // But we need the WrongQuestion ID to mark it reviewed? 
        // Alternative: bulk-update wrong questions status by question_id list.

        // For this implementation, I will assume we can't easily get the WrongQuestion ID from a generic Question search result without extra data.
        // If the API allows passing question_id to "mark reviewed", that's best.
        // If not, I'll log a warning or try to match with `wrongQuestions.value` which is loaded in memory (if it contains all of them).

        // Let's try matching with loaded `wrongQuestions` for now.
        const promises = []
        const wrongQsInMem = wrongQuestions.value

        for (const qId of selectedQuestionIds.value) {
            const wq = wrongQsInMem.find(w => w.question === qId || w.id === qId) // handle both cases just in case
            if (wq) {
                promises.push(examStore.markWrongQuestionReviewed(wq.id))
            }
        }

        if (promises.length > 0) {
            await Promise.all(promises)

            // Refresh wrong questions list
            const wrongRes = await examStore.getWrongQuestions().catch(() => ({ data: [] }))
            wrongQuestions.value = wrongRes.data || []

            // Also refresh search results to remove Reviewed ones if in wrong mode
            searchQuestions(searchPage.value)

            alert(`成功標記 ${promises.length} 題已複習！`)
            clearSelection()
        } else {
            alert('無法找到對應的錯題紀錄')
        }
    } catch (e) {
        console.error('Batch mark reviewed failed:', e)
        alert('標記失敗')
    }
}

// Add to Exam modal functions
const openAddToExamModal = async () => {
    if (selectedQuestionIds.value.length === 0) {
        alert('請先選擇題目')
        return
    }

    showAddToExamModal.value = true
    loadingUserExams.value = true
    selectedExamIds.value = []

    try {
        // Load user's exams
        const res = await examStore.getExams({ page_size: 100 })
        const exams = res.data?.results || res.data || []
        console.log('Loaded exams for add modal:', exams)
        // Show all exams the user has access to
        userExamsForAdd.value = exams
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

const goToCreateExam = () => {
    closeAddToExamModal()
    router.push('/exams/create')
}

const goToCreateExamWithQuestions = () => {
    // Get question details to pass to create exam page
    const questionIds = selectedQuestionIds.value
    closeAddToExamModal()

    // Navigate to create exam page with question IDs in query params
    router.push({
        path: '/exams/create',
        query: { preload_questions: questionIds.join(',') }
    })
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
            alert(`成功將 ${totalAdded} 題加入 ${examCount} 張考卷！`)
        } else if (totalAdded > 0 && totalSkipped > 0) {
            alert(`成功加入 ${totalAdded} 筆（${totalSkipped} 筆已存在於考卷中，已略過）`)
        } else if (totalSkipped > 0) {
            alert('選取的題目已全部存在於選擇的考卷中！')
        } else {
            alert('加入考卷失敗')
        }

        closeAddToExamModal()
        clearSelection()

        // Refresh exam list
        loadData()
    } catch (e) {
        console.error('Batch add to exams failed:', e)
        alert('加入考卷失敗')
    } finally {
        isAddingToExam.value = false
    }
}

const closeSearchResults = () => {
    showSearchResults.value = false
}

const getDifficultyLabel = (difficulty) => {
    const labels = { easy: '簡單', medium: '中等', hard: '困難' }
    return labels[difficulty] || difficulty
}

// 從列表開始練習，回來時停在點的那一題
const startFromList = (questions) => {
    rememberReturnPosition(questions[0].id)
    startQuiz(questions, 'practice')
}

const startSingleQuizFromSearch = (question) => {
    rememberReturnPosition(question.id)
    // Navigate to the question practice page
    router.push({
        name: 'QuestionPractice',
        query: { ids: question.id.toString() }
    })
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
        alert('無可用題目')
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
            alert('此題目已在快閃卡中')
        } else {
            console.error('Failed to add to flashcard:', e)
            alert('加入快閃卡失敗')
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
            alert('找不到對應的快閃卡')
        }
    } catch (e) {
        console.error('Failed to remove from flashcard:', e)
        alert('從快閃卡移除失敗')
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

const toggleBookmark = async (item) => {
    const questionId = item.question || item.id
    try {
        if (item.is_bookmarked) {
            await examStore.removeBookmark(questionId)
            bookmarks.value = bookmarks.value.filter(bm => bm.question !== questionId)
        } else {
            await examStore.addBookmark(questionId)
            bookmarks.value = (await examStore.getBookmarks()).data
        }
    } catch (e) {
        console.error('Failed to update bookmark:', e)
        alert(item.is_bookmarked ? '取消收藏失敗' : '加入收藏失敗')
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

.mock-exam-button {
    flex-shrink: 0;
    display: inline-flex;
    align-items: center;
    gap: 8px;
    min-height: 44px;
    padding: 0 18px;
    border: 0;
    border-radius: 10px;
    background: var(--primary);
    color: var(--on-primary);
    font-size: 15px;
    font-weight: 600;
    cursor: pointer;
}

.mock-exam-button:hover {
    background: var(--primary-hover);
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
    margin-bottom: 28px;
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

    .mock-exam-button {
        width: 100%;
        justify-content: center;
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
