<template>
    <div class="exam-editor">
        <header class="page-header">
            <div class="head-text">
                <h1>{{ examInfo?.id ? '編輯考卷' : '新增考卷' }}</h1>
                <p v-if="hasChanges" class="unsaved" aria-live="polite">還沒儲存<span>：{{ unsavedSummary }}</span></p>
            </div>
            <button v-if="hasChanges" type="button" class="head-btn" :disabled="isSaving" @click="examStore.discardChanges()">捨棄</button>
            <button v-if="hasChanges" type="button" class="head-btn" :class="{ main: !isCustom }" :disabled="isSaving" @click="handleSave()">
                {{ isSaving ? '儲存中…' : '儲存' }}
            </button>
            <button v-if="isCustom && examQuestions.length" type="button" class="head-btn main" :disabled="isSaving"
                @click="saveAndStart">{{ hasChanges ? '儲存並作答' : '開始作答' }}</button>
        </header>

        <!-- 手機放不下兩欄，用分頁切換 -->
        <div v-if="narrow" class="segments panes" role="group" aria-label="內容">
            <button type="button" :class="{ on: pane === 'search' }" :aria-pressed="pane === 'search'" @click="pane = 'search'">挑題目</button>
            <button type="button" :class="{ on: pane === 'exam' }" :aria-pressed="pane === 'exam'" @click="pane = 'exam'">這份考卷（{{ examQuestions.length }} 題）</button>
        </div>

        <main class="columns">
            <!-- 挑題目 -->
            <section v-show="!narrow || pane === 'search'" class="picker" aria-label="挑題目">
                <div class="filters">
                    <!-- 選擇題和申論題的作答方式、計分都不同，一份考卷只放一種 -->
                    <div class="segments" role="group" aria-label="題型">
                        <button v-for="type in QUESTION_TYPES" :key="type.key" type="button" :class="{ on: type.key === questionType }"
                            :aria-pressed="type.key === questionType" :disabled="!!examType && type.key !== examType"
                            :title="examType && type.key !== examType ? '一份考卷只能放一種題型' : undefined"
                            @click="pickedType = type.key">{{ type.label }}</button>
                    </div>
                    <label class="search">
                        <i class="bi bi-search" aria-hidden="true"></i>
                        <input v-model="filters.search" type="search" placeholder="搜尋題目內容" aria-label="搜尋題目內容">
                    </label>
                    <select v-for="item in FACETS" :key="item.key" v-model="filters[item.key]" :aria-label="item.label"
                        :class="{ on: filters[item.key] }">
                        <option value="">全部{{ item.label }}</option>
                        <option v-for="value in facets?.[item.options]" :key="value" :value="value">{{ value }}{{ item.unit }}</option>
                    </select>
                    <template v-if="!isCustom">
                        <select v-if="questionType !== 'essay'" v-model="filters.difficulty" aria-label="難度" :class="{ on: filters.difficulty }">
                            <option value="">全部難度</option>
                            <option v-for="(label, key) in DIFFICULTIES" :key="key" :value="key">{{ label }}</option>
                        </select>
                        <div class="tags">
                            <TagFilter v-model="filters.tags" :options="tagOptions" placeholder="標籤" />
                            <select v-if="filters.tags.length > 1" v-model="filters.tag_mode" aria-label="標籤條件">
                                <option value="or">符合任一標籤</option>
                                <option value="and">符合全部標籤</option>
                            </select>
                        </div>
                    </template>
                </div>

                <div class="results">
                    <div class="results-head">
                        <span aria-live="polite">{{ searchLoading && !results.length ? '載入中…' : `${totalCount} 題` }}</span>
                        <button v-if="hasFilters" type="button" class="text-btn" @click="clearFilters">清除篩選</button>
                        <button v-if="results.length" type="button" class="text-btn add-page" @click="togglePage">
                            {{ pageAdded ? '移除本頁' : '加入本頁全部' }}
                        </button>
                    </div>
                    <p v-if="searchError" class="empty" role="alert">題目載入失敗。<button type="button" class="text-btn" @click="runSearch(page)">再試一次</button></p>
                    <p v-else-if="!searchLoading && !results.length" class="empty">找不到題目，換個篩選條件試試。</p>
                    <ul v-else :class="{ stale: searchLoading }">
                        <li v-for="item in results" :key="item.id" :class="{ added: addedIds.has(item.id) }">
                            <button type="button" class="pick" :aria-pressed="addedIds.has(item.id)" @click="toggleQuestion(item)">
                                <i class="tick bi" :class="addedIds.has(item.id) ? 'bi-check-lg' : 'bi-plus-lg'" aria-hidden="true"></i>
                                <span class="text">
                                    <span class="content">{{ item.content }}</span>
                                    <span class="meta">{{ metaOf(item) }}</span>
                                </span>
                            </button>
                            <button type="button" class="text-btn" @click="previewQuestion = item">看全文</button>
                        </li>
                    </ul>
                    <PaginationControl v-if="paginationState.totalPages > 1" compact :pagination-state="paginationState" :current-page="page"
                        :page-size="pageSize" :is-loading="searchLoading" @page-change="changePage" />
                </div>
            </section>

            <!-- 這份考卷 -->
            <section v-if="examInfo" v-show="!narrow || pane === 'exam'" class="exam" aria-label="這份考卷">
                <div class="fields">
                    <label>
                        名稱
                        <input v-model.trim="examInfo.name" type="text" maxlength="200" placeholder="幫考卷取個名字">
                    </label>
                    <label v-if="questionType !== 'essay'">
                        作答時間
                        <span class="minutes"><input v-model.number="examInfo.time_limit" type="number" min="0" aria-label="作答時間，幾分鐘，0 是不限時"> 分鐘，0 是不限時</span>
                    </label>
                    <label v-if="!isCustom">
                        說明
                        <textarea v-model="examInfo.description" rows="2" placeholder="可以不填"></textarea>
                    </label>
                </div>

                <div class="exam-head">
                    <h2>題目</h2>
                    <span>{{ examQuestions.length }} 題<template v-if="showPoints">，共 {{ totalScore }} 分</template></span>
                    <template v-if="checked.length">
                        <button v-if="showPoints" type="button" class="text-btn" @click="openBatchScore(checked)">改 {{ checked.length }} 題分數</button>
                        <button type="button" class="text-btn danger" @click="removeChecked">移除 {{ checked.length }} 題</button>
                    </template>
                    <button v-else-if="!isCustom && examQuestions.length" type="button" class="text-btn" @click="checked = examQuestions.map((q) => q.id)">全選</button>
                </div>

                <p v-if="!examQuestions.length" class="empty">點{{ narrow ? '「挑題目」裡' : '左邊' }}的題目，就會加到這裡。</p>
                <VueDraggable v-else :model-value="examQuestions" tag="ol" item-key="id" handle=".grip" :animation="150"
                    @update="(event) => examStore.reorderQuestions(event.oldIndex, event.newIndex)">
                    <template #item="{ element: item, index }">
                        <li>
                            <i class="grip bi bi-grip-vertical" title="拖曳排序" aria-hidden="true"></i>
                            <input v-if="!isCustom" v-model="checked" type="checkbox" :value="item.id" :aria-label="`選取第 ${index + 1} 題`">
                            <span class="number">{{ index + 1 }}</span>
                            <button type="button" class="content" title="看全文" @click="previewQuestion = item">{{ item.content }}</button>
                            <input v-if="showPoints" class="points" type="number" min="0" :value="item.points" :aria-label="`第 ${index + 1} 題分數`"
                                @change="updateScore(item, $event)">
                            <button type="button" class="remove" :aria-label="`移除第 ${index + 1} 題`" title="移除" @click="examStore.removeQuestion(item.id)">
                                <i class="bi bi-x-lg" aria-hidden="true"></i>
                            </button>
                        </li>
                    </template>
                </VueDraggable>

                <p v-if="showPoints && difficultySummary" class="stats">難度：{{ difficultySummary }}</p>
            </section>
        </main>
    </div>

    <!-- Question Preview Modal -->
    <Teleport to="body">
        <QuestionPreviewModal :visible="!!previewQuestion" :question="previewQuestion"
            :is-in-exam="previewQuestion ? addedIds.has(previewQuestion.id) : false" @close="previewQuestion = null"
            @add="examStore.addQuestion" />
    </Teleport>

    <!-- Batch Score Editor Modal -->
    <Teleport to="body">
        <BatchScoreEditor v-if="showBatchScore" :questions="batchScoreQuestions" :exam-total-score="totalScore"
            @close="showBatchScore = false" @applied="handleBatchScoreApplied" />
    </Teleport>

    <!-- Leave Page Modal -->
    <Teleport to="body">
        <div v-if="showLeaveModal" class="modal-overlay" @click.self="cancelLeave">
            <div class="modal-card">
                <!-- Header -->
                <div class="modal-header">
                    <div class="modal-icon">⚠</div>
                    <h3 class="modal-title">離開頁面？</h3>
                    <p class="modal-desc">您有未儲存的變更，離開後將會遺失。</p>
                </div>
                <!-- Body -->
                <div class="modal-body">
                    <div class="modal-summary">
                        <span class="summary-title">未儲存的變更：</span>
                        <div v-if="questionChanges.addedQuestions.length" class="summary-row">
                            <span class="summary-dot added"></span>
                            新增 {{ questionChanges.addedQuestions.length }} 題
                        </div>
                        <div v-if="questionChanges.removedQuestions.length" class="summary-row">
                            <span class="summary-dot removed"></span>
                            移除 {{ questionChanges.removedQuestions.length }} 題
                        </div>
                        <div v-if="questionChanges.orderChanged.length" class="summary-row">
                            <span class="summary-dot modified"></span>
                            {{ questionChanges.orderChanged.length }} 題順序變更
                        </div>
                    </div>
                </div>
                <!-- Footer -->
                <div class="modal-footer">
                    <button class="modal-btn-save" @click="saveAndLeave">儲存並離開</button>
                    <button class="modal-btn-discard" @click="discardAndLeave">不儲存，直接離開</button>
                    <button class="modal-btn-cancel" @click="cancelLeave">取消</button>
                </div>
            </div>
        </div>
    </Teleport>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import { storeToRefs } from 'pinia'
import { useMediaQuery, watchDebounced } from '@vueuse/core'
import VueDraggable from 'vuedraggable'

import { questionApi } from '@/api/test/question'
import { useExamStore } from '@/stores/test/exam'
import { useQuestionStore } from '@/stores/test/question'
import questionService from '@/services/questionService'
import tagService from '@/services/tagService'
import BatchScoreEditor from '@/components/BatchScoreEditor.vue'
import QuestionPreviewModal from '@/components/QuestionPreviewModal.vue'
import PaginationControl from '@/components/common/PaginationControl.vue'
import TagFilter from '@/components/common/TagFilter.vue'

const QUESTION_TYPES = [{ key: 'multipleChoice', label: '選擇題' }, { key: 'essay', label: '申論題' }]
const DIFFICULTIES = { easy: '簡單', normal: '普通', hard: '困難', insane: '地獄' }
const FACETS = [
    { key: 'category', label: '類科', options: 'categories' },
    { key: 'subject', label: '科目', options: 'subjects' },
    { key: 'year', label: '年度', options: 'years', unit: ' 年' }
]

const route = useRoute()
const router = useRouter()
const examStore = useExamStore()
const questionStore = useQuestionStore()
const { examInfo, examQuestions, hasChanges, questionChanges, unsavedSummary } = storeToRefs(examStore)
const {
    questions: results, loading: searchLoading, error: searchError, totalCount, page, pageSize, paginationState
} = storeToRefs(questionStore)

// 管理員的考卷和使用者的自訂考卷共用這一頁：管理員多了分數、標籤和統計，自訂考卷多了直接作答
const isCustom = computed(() => !route.path.startsWith('/admin'))
const narrow = useMediaQuery('(max-width: 900px)')
const pane = ref('search')

// ---- 題型 -----------------------------------------------------------------
const pickedType = ref('multipleChoice')
// 已經放了題目，就只能再加同一種
const examType = computed(() => {
    const first = examQuestions.value?.[0]
    return first && (first.type === 'essay' ? 'essay' : 'multipleChoice')
})
const questionType = computed(() => examType.value || pickedType.value)
watch(examType, (type) => { if (type) pickedType.value = type })

const showPoints = computed(() => !isCustom.value && questionType.value !== 'essay')

// ---- 挑題目 ---------------------------------------------------------------
const emptyFilters = () => ({ category: '', subject: '', year: '', difficulty: '', search: '', tags: [], tag_mode: 'or' })
const filters = ref(emptyFilters())
const hasFilters = computed(() => Object.entries(filters.value).some(([key, value]) => key !== 'tag_mode' && value.length !== 0))
const clearFilters = () => { filters.value = emptyFilters() }

const facets = ref(null)
const loadFacets = async (type) => {
    facets.value = null
    try {
        const result = await questionService.getFacets(type)
        if (type === questionType.value) facets.value = result
    } catch (err) {
        console.error('載入篩選選項失敗:', err)
    }
}

const tagOptions = ref([])
const loadTags = async () => {
    try {
        const { data } = await tagService.getTags({ limit: 200 })
        tagOptions.value = Array.isArray(data) ? data : data?.results || []
    } catch (err) {
        console.error('載入標籤失敗:', err)
    }
}

const runSearch = (target = 1) => {
    const { search, tags, ...rest } = filters.value
    questionStore.setFilters({
        category: rest.category || null,
        subject: rest.subject || null,
        year: rest.year || null,
        difficulty: rest.difficulty || null,
        tag_mode: rest.tag_mode,
        type: questionType.value,
        keyword: search.trim() || null,
        tag_ids: tags.length ? tags.map((tag) => tag.id) : null
    })
    return questionStore.goToPage(target).catch((err) => console.error('搜尋題目失敗:', err))
}
const changePage = async (target) => {
    await runSearch(target)
    window.scrollTo({ top: 0 })
}

// 換題型要重選篩選；選單一選就更新，打字停下來才找
watch(questionType, (type) => {
    filters.value = { ...emptyFilters(), search: filters.value.search }
    loadFacets(type)
})
const searchKey = computed(() => {
    const { search, ...rest } = filters.value
    return JSON.stringify([questionType.value, rest])
})
watch(searchKey, () => runSearch())
watchDebounced(() => filters.value.search.trim(), () => runSearch(), { debounce: 300 })

const metaOf = ({ subject, year, category }) => [subject, year && `${year} 年`, category].filter(Boolean).join('　')

const addedIds = computed(() => new Set(examQuestions.value.map((question) => question.id)))
const toggleQuestion = (item) => {
    if (addedIds.value.has(item.id)) examStore.removeQuestion(item.id)
    else examStore.addQuestion(item)
}
const pageAdded = computed(() => results.value.every((item) => addedIds.value.has(item.id)))
const togglePage = () => {
    const items = [...results.value]
    if (pageAdded.value) items.forEach((item) => examStore.removeQuestion(item.id))
    else items.forEach((item) => examStore.addQuestion(item))
}

const previewQuestion = ref(null)

// ---- 這份考卷 -------------------------------------------------------------
const checked = ref([]) // 管理員勾選的題目，用來一次改分數或移除
watch(addedIds, (ids) => { checked.value = checked.value.filter((id) => ids.has(id)) })
const removeChecked = () => [...checked.value].forEach((id) => examStore.removeQuestion(id))

const totalScore = computed(() => examQuestions.value.reduce((total, question) => total + question.points, 0))
const updateScore = (item, event) => {
    const points = Number(event.target.value)
    if (event.target.value !== '' && points >= 0) examStore.updateQuestionPoints(item.id, points)
    else event.target.value = item.points
}

// ---- Batch Score ----
const showBatchScore = ref(false)
const batchScoreQuestions = ref([])

const openBatchScore = (selectedIds) => {
    batchScoreQuestions.value = examQuestions.value.filter(q => selectedIds.includes(q.id))
    showBatchScore.value = true
}

const handleBatchScoreApplied = ({ points, questionIds }) => {
    questionIds.forEach(id => examStore.updateQuestionPoints(id, points))
    showBatchScore.value = false
}

const difficultySummary = computed(() => Object.entries(DIFFICULTIES)
    .map(([key, label]) => [label, examQuestions.value.filter((question) => question.difficulty === key).length])
    .filter(([, count]) => count)
    .map(([label, count]) => `${label} ${count} 題`)
    .join('　'))

// ---- 載入和儲存 -----------------------------------------------------------
onMounted(async () => {
    window.addEventListener('beforeunload', beforeUnloadHandler)
    if (!isCustom.value) loadTags()
    const examId = Number(route.params.id)
    if (examId) {
        try {
            await examStore.loadExam(examId)
            pane.value = 'exam'
        } catch (error) {
            console.error('載入考卷失敗:', error)
            alert('考卷載入失敗，請重新整理再試一次。')
        }
    } else {
        const today = new Date()
        examStore.initNewExam(isCustom.value
            ? { name: `自訂考卷 ${today.getMonth() + 1}/${today.getDate()}`, time_limit: 0 }
            : { time_limit: 60 })
        await preloadQuestions(route.query.preload_questions)
        if (examQuestions.value.length) pane.value = 'exam'
    }
    if (!facets.value) loadFacets(questionType.value)
    runSearch()
})
onBeforeUnmount(() => {
    window.removeEventListener('beforeunload', beforeUnloadHandler)
    questionStore.resetFilters()
})

// A new exam can open with questions already picked (隨機模擬考, 練習模式),
// passed as ?preload_questions=1,2,3. They count as unsaved additions.
const preloadQuestions = async (param) => {
    const ids = String(param || '').split(',').map(Number).filter(id => id > 0)
    if (!ids.length) return
    const loaded = await Promise.allSettled(ids.map(id => questionApi.getQuestionDetail(id)))
    let failed = 0
    loaded.forEach((res, i) => {
        if (res.status === 'fulfilled' && res.value) {
            examStore.addQuestion(res.value)
        } else {
            console.error(`Failed to preload question ${ids[i]}:`, res.reason)
            failed++
        }
    })
    if (failed) alert(`有 ${failed} 題載入失敗，沒有加入考卷。`)
}

const isSaving = ref(false)

// 有沒有存成功
const handleSave = async ({ redirect = true } = {}) => {
    if (isSaving.value) return false
    if (!hasChanges.value) return true
    if (!examInfo.value.name) {
        alert('請先填考卷名稱')
        return false
    }
    isSaving.value = true
    try {
        const isNew = !route.params.id
        const eid = await examStore.saveExam()
        if (isNew && eid && redirect) {
            await router.replace(`${isCustom.value ? '' : '/admin'}/exams/${eid}/edit`)
        }
        return true
    } catch (err) {
        console.error('Save failed:', err)
        alert('儲存失敗：' + (err.message || '未知錯誤'))
        return false
    } finally {
        isSaving.value = false
    }
}

const saveAndStart = async () => {
    if (await handleSave()) router.push(`/exams/${examInfo.value.id}/preview`)
}

// --- Leave Page Guard ---
const showLeaveModal = ref(false)
let resolveLeaveGuard = null

onBeforeRouteLeave((to, from, next) => {
    if (!hasChanges.value) {
        next()
        return
    }
    showLeaveModal.value = true
    resolveLeaveGuard = next
})

const saveAndLeave = async () => {
    const leave = resolveLeaveGuard
    showLeaveModal.value = false
    // 沒存成功就留在這一頁；存成功後才放行，所以不能先換網址
    leave?.(await handleSave({ redirect: false }))
}

const discardAndLeave = () => {
    showLeaveModal.value = false
    resolveLeaveGuard?.()
}

const cancelLeave = () => {
    showLeaveModal.value = false
    resolveLeaveGuard?.(false)
}

// Browser tab close / refresh
const beforeUnloadHandler = (e) => {
    if (hasChanges.value) {
        e.preventDefault()
        e.returnValue = ''
    }
}
</script>

<style scoped>
.exam-editor {
    --side-top: calc(var(--header-height, 64px) + 60px);
    min-height: calc(100vh - var(--header-height, 64px));
    background: var(--bg-page);
    color: var(--text-primary);
}

.page-header {
    position: sticky;
    z-index: 20;
    top: var(--header-height, 64px);
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 60px;
    padding: 8px 24px;
    border-bottom: 1px solid var(--border);
    background: var(--surface);
}

.head-text {
    display: flex;
    flex: 1;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0 12px;
    min-width: 0;
}

h1 {
    margin: 0;
    font-size: 20px;
    font-weight: 700;
}

.unsaved {
    margin: 0;
    color: var(--text-secondary);
    font-size: 14px;
}

.head-btn {
    min-height: 40px;
    padding: 0 16px;
    border: 1px solid var(--border-strong);
    border-radius: 8px;
    background: var(--surface);
    color: var(--text-primary);
    font-size: 14px;
    font-weight: 600;
    white-space: nowrap;
    cursor: pointer;
}

.head-btn:hover:not(:disabled) {
    background: var(--primary-soft);
}

.head-btn.main {
    border-color: var(--primary);
    background: var(--primary);
    color: var(--on-primary);
}

.head-btn.main:hover:not(:disabled) {
    background: var(--primary-hover);
}

.head-btn:disabled {
    opacity: 0.6;
    cursor: default;
}

.columns {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 380px;
    align-items: start;
    gap: 20px;
    max-width: 1400px;
    margin: 0 auto;
    padding: 20px 24px;
}

.segments {
    display: flex;
    gap: 4px;
    padding: 3px;
    border: 1px solid var(--border);
    border-radius: 10px;
    background: var(--surface);
}

.segments button {
    min-height: 36px;
    padding: 0 14px;
    border: 0;
    border-radius: 7px;
    background: transparent;
    color: var(--text-secondary);
    font-size: 15px;
    font-weight: 600;
    white-space: nowrap;
    cursor: pointer;
}

.segments button.on {
    background: var(--primary-soft);
    color: var(--primary-text);
}

.segments button:disabled {
    opacity: 0.45;
    cursor: not-allowed;
}

/* ---- 挑題目 ---- */
.filters {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-bottom: 12px;
}

.search {
    position: relative;
    flex: 1 1 180px;
}

.search i {
    position: absolute;
    top: 50%;
    left: 12px;
    transform: translateY(-50%);
    color: var(--text-secondary);
}

.search input[type='search'] {
    padding-left: 38px;
}

.filters select {
    flex: 0 1 132px;
    min-width: 0;
}

.filters select.on {
    border-color: var(--primary);
    color: var(--primary-text);
}

.tags :deep(.multiselect__tags) {
    border: 1px solid var(--border);
    border-radius: 10px;
    background: var(--surface);
}

.tags {
    display: flex;
    flex: 1 1 200px;
    gap: 8px;
}

input:not([type='checkbox']),
select,
textarea {
    width: 100%;
    min-height: 44px;
    padding: 0 12px;
    border: 1px solid var(--border);
    border-radius: 10px;
    background: var(--surface);
    color: var(--text-primary);
    font: inherit;
    font-size: 15px;
    font-weight: 400;
}

textarea {
    display: block;
    padding: 8px 12px;
    resize: vertical;
}

.results,
.exam {
    border: 1px solid var(--border);
    border-radius: 14px;
    background: var(--surface);
}

.results-head {
    display: flex;
    align-items: center;
    gap: 12px;
    min-height: 48px;
    padding: 0 16px;
    color: var(--text-secondary);
    font-size: 15px;
}

.add-page {
    margin-left: auto;
}

.text-btn {
    flex-shrink: 0;
    min-height: 36px;
    padding: 0 6px;
    border: 0;
    background: transparent;
    color: var(--primary-text);
    font-size: 14px;
    font-weight: 600;
    cursor: pointer;
}

.text-btn:hover {
    text-decoration: underline;
}

.text-btn.danger {
    color: var(--danger);
}

ul,
ol {
    margin: 0;
    padding: 0;
    list-style: none;
}

.stale {
    opacity: 0.55;
}

.results li {
    display: flex;
    align-items: center;
    padding-right: 10px;
    border-top: 1px solid var(--border);
}

.results li:hover {
    background: var(--bg-page);
}

.results li.added {
    background: var(--primary-soft);
}

.pick {
    display: flex;
    flex: 1;
    gap: 14px;
    min-width: 0;
    padding: 14px 8px 14px 16px;
    border: 0;
    background: transparent;
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;
}

.tick {
    display: grid;
    place-items: center;
    flex-shrink: 0;
    width: 26px;
    height: 26px;
    border: 1px solid var(--border-strong);
    border-radius: 8px;
    color: var(--text-secondary);
    font-size: 14px;
}

.added .tick {
    border-color: var(--primary);
    background: var(--primary);
    color: var(--on-primary);
}

.text {
    min-width: 0;
}

.content {
    display: -webkit-box;
    overflow: hidden;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    font-size: 16px;
    line-height: 1.6;
    overflow-wrap: anywhere;
}

.meta {
    display: block;
    margin-top: 4px;
    color: var(--text-secondary);
    font-size: 14px;
}

.results :deep(.pagination-wrapper) {
    margin: 0;
    padding: 12px;
    border-top: 1px solid var(--border);
}

.empty {
    margin: 0;
    padding: 40px 16px;
    border-top: 1px solid var(--border);
    color: var(--text-secondary);
    font-size: 15px;
    text-align: center;
}

/* ---- 這份考卷 ---- */
.exam {
    position: sticky;
    top: calc(var(--side-top) + 20px);
    display: flex;
    flex-direction: column;
    overflow: hidden;
    max-height: calc(100vh - var(--side-top) - 40px);
}

.fields {
    display: grid;
    gap: 12px;
    padding: 16px;
}

.fields label {
    color: var(--text-secondary);
    font-size: 14px;
    font-weight: 600;
}

.fields label > input,
.fields textarea {
    margin-top: 4px;
}

.minutes {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-top: 4px;
    font-weight: 400;
}

.minutes input {
    width: 84px;
}

.exam-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0 10px;
    min-height: 48px;
    padding: 0 16px;
    border-top: 1px solid var(--border);
    color: var(--text-secondary);
    font-size: 15px;
}

.exam-head .text-btn:first-of-type {
    margin-left: auto;
}

h2 {
    margin: 0;
    color: var(--text-primary);
    font-size: 16px;
    font-weight: 700;
}

ol {
    flex: 1;
    min-height: 120px;
    overflow-y: auto;
}

ol li {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 10px 8px 10px 6px;
    border-top: 1px solid var(--border);
    background: var(--surface);
}

.grip {
    padding: 8px 4px;
    color: var(--text-secondary);
    cursor: grab;
    touch-action: none;
}

.number {
    min-width: 20px;
    color: var(--text-secondary);
    font-size: 14px;
    font-variant-numeric: tabular-nums;
    text-align: right;
}

ol .content {
    flex: 1;
    min-width: 0;
    padding: 0;
    border: 0;
    background: transparent;
    color: inherit;
    font: inherit;
    font-size: 15px;
    line-height: 1.5;
    text-align: left;
    cursor: pointer;
}

ol .points {
    flex-shrink: 0;
    width: 60px;
    min-height: 36px;
    padding: 0 6px;
    text-align: center;
}

.remove {
    display: grid;
    place-items: center;
    flex-shrink: 0;
    width: 36px;
    height: 36px;
    border: 0;
    border-radius: 8px;
    background: transparent;
    color: var(--text-secondary);
    cursor: pointer;
}

.remove:hover {
    background: var(--danger-soft);
    color: var(--danger);
}

.stats {
    margin: 0;
    padding: 12px 16px;
    border-top: 1px solid var(--border);
    color: var(--text-secondary);
    font-size: 14px;
}

/* Leave Page Modal */
.modal-overlay {
    position: fixed;
    inset: 0;
    background: #1E293BB3;
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 1000;
}

.modal-card {
    background: var(--surface);
    border-radius: 16px;
    width: 440px;
    max-width: 90vw;
    box-shadow: 0 20px 60px rgba(0, 0, 0, 0.2), 0 0 0 1px rgba(0, 0, 0, 0.08);
    overflow: hidden;
}

.modal-header {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    padding: 28px 28px 0;
    text-align: center;
}

.modal-icon {
    width: 56px;
    height: 56px;
    border-radius: 28px;
    background: var(--warning-soft);
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 24px;
    margin-bottom: 8px;
}

.modal-title {
    margin: 0;
    font-size: 18px;
    font-weight: 700;
    color: var(--text-primary);
}

.modal-desc {
    margin: 0;
    font-size: 14px;
    color: var(--text-secondary);
}

.modal-body {
    padding: 20px 28px;
}

.modal-summary {
    display: flex;
    flex-direction: column;
    gap: 8px;
    background: var(--bg-page);
    border: 1px solid var(--border);
    border-radius: 10px;
    padding: 16px;
}

.summary-title {
    font-size: 13px;
    font-weight: 600;
    color: var(--text-secondary);
}

.summary-row {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 13px;
    color: var(--text-secondary);
}

.summary-dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    flex-shrink: 0;
}

.summary-dot.added {
    background: var(--success);
}

.summary-dot.removed {
    background: var(--danger);
}

.summary-dot.modified {
    background: var(--warning);
}

.modal-footer {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 0 28px 28px;
}

.modal-btn-save {
    width: 100%;
    padding: 12px;
    border-radius: 10px;
    border: none;
    background: var(--primary);
    color: var(--on-primary);
    font-size: 14px;
    font-weight: 700;
    cursor: pointer;
    transition: background 0.2s;
}

.modal-btn-save:hover {
    background: var(--primary-hover);
}

.modal-btn-discard {
    width: 100%;
    padding: 12px;
    border-radius: 10px;
    border: 1px solid var(--border);
    background: var(--surface);
    color: var(--text-secondary);
    font-size: 14px;
    font-weight: 600;
    cursor: pointer;
    transition: background 0.2s;
}

.modal-btn-discard:hover {
    background: var(--bg-page);
}

.modal-btn-cancel {
    width: 100%;
    padding: 12px;
    border-radius: 10px;
    border: none;
    background: transparent;
    color: var(--text-muted);
    font-size: 14px;
    font-weight: 600;
    cursor: pointer;
    transition: background 0.2s;
}

.modal-btn-cancel:hover {
    background: var(--surface-muted);
}

@media (max-width: 900px) {
    .page-header {
        padding: 8px 16px;
    }

    h1 {
        font-size: 17px;
    }

    /* 手機只留「還沒儲存」 */
    .unsaved span {
        display: none;
    }

    .head-btn {
        padding: 0 12px;
    }

    .panes {
        margin: 12px 16px 0;
    }

    .panes button {
        flex: 1;
        min-height: 42px;
    }

    .columns {
        grid-template-columns: minmax(0, 1fr);
        padding: 12px 16px;
    }

    .exam {
        position: static;
        max-height: none;
    }

    .filters .segments {
        flex: 1 1 100%;
    }

    .filters .segments button {
        flex: 1;
    }

    .search {
        flex-basis: 100%;
    }

    .filters > select {
        flex: 1 1 90px;
        padding: 0 8px;
    }
}
</style>
