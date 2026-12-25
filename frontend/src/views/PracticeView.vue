<template>
    <div class="split-view-container">
        <!-- Main Content Panel -->
        <div class="main-panel">
            <div class="container">
                <div v-if="!openedDeck" class="page-top">
                    <h1>{{ PAGE_TITLES[currentTab] }}</h1>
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
                    <ExamBoard v-else :exams="practiceExams" :my-exams="myExams" :essays="essays" :essay-counts="essayCounts" :covers="covers" :deck="openedDeck"
                        :year="Number(route.query.year) || 0" @open="viewExam" @select="openDeck"
                        @open-essay="(id) => router.push({ name: 'Essay', params: { id } })"
                        @create="router.push('/exams/create')"
                        @deleted="onExamDeleted" @cover="({ id, cover }) => covers.set(id, cover)" />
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

        <ToastMessage ref="toast" />

    </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted, watch, nextTick } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useExamStore } from '@/stores/examStore'
import examService from '@/services/examService'
import questionService from '@/services/questionService'
import essayService from '@/services/essayService'
import flashcardService from '@/services/flashcardService'
import ExamBoard from '@/components/practice/ExamBoard.vue'
import ToastMessage from '@/components/common/ToastMessage.vue'
import QuestionList from '@/components/QuestionList.vue'

const router = useRouter()
const route = useRoute()
const examStore = useExamStore()
// 分頁寫在網址裡，預設是考卷
const currentTab = computed(() => {
    const t = Array.isArray(route.query.tab) ? route.query.tab[0] : route.query.tab
    return ['wrong', 'bookmarks'].includes(t) ? t : 'exams'
})
// 打開的是哪個類科的卡片，寫在網址裡，上一頁才回得去
const openedDeck = computed(() => (currentTab.value === 'exams' && String(route.query.deck || '')) || '')
const openDeck = (target) => router.push({
    path: '/practice',
    query: target ? { deck: target.deck, year: target.year || undefined } : {}
})

// Focus question ID from route query (used to highlight a specific question)
const focusQuestionId = computed(() => {
    const f = route.query.focus
    if (Array.isArray(f)) return parseInt(f[0]) || null
    return parseInt(f) || null
})

// 錯題本和收藏從頭像選單進來
const PAGE_TITLES = { exams: '練習模式', wrong: '錯題本', bookmarks: '收藏' }

const toast = ref(null)
const notify = (text, options) => toast.value?.show(text, options)
const notifyError = (text) => notify(text, { error: true })

const stats = reactive({ total_bank: 0, total_answered: 0, accuracy: 0, exam_count: 0, wrong_count: 0 })

// Data
const practiceExams = ref([])
const myExams = ref([]) // 自己建立或寫過的考卷，帶著成績和未寫完的進度
const essays = ref([])
const essayCounts = ref(new Map())
const covers = ref(new Map())
const wrongQuestions = ref([])
const bookmarks = ref([])
const loadingExams = ref(false)
const loadingWrong = ref(false)
const loadingBookmarks = ref(false)

// Focus question element ref (for scrolling into view)
const focusedQuestionEl = ref(null)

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

const currentQuestion = computed(() => quizQuestions.value[currentIndex.value])
const correctAnswerLabel = computed(() => {
    return currentOptions.value.filter(o => o.is_correct).map(o => `${getLabel(o.order)}. ${o.content}`).join('、')
})

// 題目本身不帶個人狀態，收藏和快閃卡要自己對
const bookmarkedIds = computed(() => new Set(bookmarks.value.map(bm => bm.question)))
const flashcardIds = ref(new Set())
const withStatus = (item, questionId) => ({
    ...item,
    is_bookmarked: bookmarkedIds.value.has(questionId),
    is_in_flashcard: flashcardIds.value.has(questionId)
})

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
        const [statsRes, examsRes, wrongRes, bookmarkRes, myExamsRes, papers, counts, coverMap] = await Promise.all([
            examStore.getExamStats().catch(() => ({ data: {} })),
            examStore.getPracticeExams({ page_size: 100 }).catch(() => ({ data: [] })),
            examStore.getWrongQuestions().catch(() => ({ data: [] })),
            examStore.getBookmarks().catch(() => ({ data: [] })),
            examService.getMyExams().catch(() => ({ data: [] })),
            essayService.getPapers().catch((e) => { console.error('載入申論題失敗:', e); return [] }),
            essayService.getExamCounts().catch((e) => { console.error('載入申論考卷失敗:', e); return new Map() }),
            examService.getCovers().catch((e) => { console.error('載入考卷背景失敗:', e); return new Map() })
        ])
        Object.assign(stats, statsRes.data || {})
        practiceExams.value = Array.isArray(examsRes.data) ? examsRes.data : examsRes.data?.results || []
        myExams.value = myExamsRes.data
        essays.value = papers
        essayCounts.value = counts
        covers.value = coverMap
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

const onExamDeleted = ({ id, title }) => {
    practiceExams.value = practiceExams.value.filter((exam) => exam.id !== id)
    myExams.value = myExams.value.filter((exam) => exam.id !== id)
    notify(`已刪除「${title}」`)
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
    loadFlashcardIds()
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

/* 頁面標題 */
.page-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    margin-bottom: 16px;
}

.page-top h1 {
    margin: 0;
    color: var(--text-primary);
    font-size: 24px;
    font-weight: 700;
}

/* 自訂考卷 */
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

.question-list {
    display: flex;
    flex-direction: column;
    gap: 10px;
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

.question-info {
    flex: 1;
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

</style>
