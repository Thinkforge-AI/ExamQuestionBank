<template>
    <div class="exam-design-page">
        <!-- Header -->
        <header class="page-header" :class="{ 'has-changes': hasChanges }">
            <div class="header-left">
                <span v-if="hasChanges" class="unsaved-icon">⚠</span>
                <h1 class="page-title">{{ examInfo?.id ? '編輯考卷' : '新增考卷' }}</h1>
                <template v-if="hasChanges">
                    <span class="unsaved-sep">·</span>
                    <span class="unsaved-detail">{{ unsavedSummary }}</span>
                </template>
            </div>
            <div class="header-right">
                <template v-if="hasChanges">
                    <button type="button" class="head-btn" :disabled="isSaving" @click="handleDiscard">捨棄</button>
                    <button type="button" class="head-btn" :class="{ main: !isCustom }" :disabled="isSaving" @click="handleSave()">
                        {{ isSaving ? '儲存中…' : '儲存' }}
                    </button>
                </template>
                <button v-if="isCustom && examQuestions.length" type="button" class="head-btn main" :disabled="isSaving"
                    @click="saveAndStart">{{ hasChanges ? '儲存並作答' : '開始作答' }}</button>
            </div>
        </header>

        <!-- Content Area -->
        <main class="content-area">
            <!-- Left Panel -->
            <aside class="left-panel">
                <!-- Exam Info Card -->
                <section class="card info-card">
                    <div class="card-header info-header">
                        <div class="info-icon"></div>
                        <h2 class="info-title">考卷資訊</h2>
                    </div>
                    <div v-if="examInfo" class="card-body form-body">
                        <div class="form-group name-group">
                            <label for="exam-name">名稱</label>
                            <input id="exam-name" type="text" v-model.trim="examInfo.name" maxlength="200" />
                        </div>
                        <div class="form-group desc-group">
                            <label for="exam-desc">說明</label>
                            <textarea id="exam-desc" v-model="examInfo.description" placeholder="可以不填"></textarea>
                        </div>
                        <div v-if="questionType !== 'essay'" class="form-group time-group">
                            <label for="exam-time">作答時間（分鐘，0 是不限時）</label>
                            <input id="exam-time" type="number" min="0" v-model.number="examInfo.time_limit" />
                        </div>
                    </div>
                </section>

                <!-- Stats Card -->
                <section class="card stats-card">
                    <div class="card-header stats-header">
                        <h2 class="stats-title">統計</h2>
                    </div>
                    <div class="card-body stats-body">
                        <div class="counters">
                            <div class="counter-item">
                                <span class="count">{{ statTotalQuestions }}</span>
                                <span class="label">題數</span>
                            </div>
                            <div v-if="questionType !== 'essay'" class="counter-item">
                                <span class="count">{{ statTotalScore }}</span>
                                <span class="label">總分</span>
                            </div>
                        </div>
                    </div>
                    <div v-if="examQuestions.length && questionType !== 'essay'" class="chart-container">
                        <Pie id="statsChart" :data="questionDifficultyChartData" :options="chartOptions"></Pie>
                    </div>
                </section>
            </aside>

            <!-- Right Panel -->
            <section class="right-panel">
                <div ref="tabBarSentinel" class="sentinel"></div>
                <!-- Tab Bar -->
                <div class="tab-bar" :class="{ 'is-sticky': isTabBarSticky }">
                    <div class="tab-group">
                        <button class="tab-item" :class="{ active: activeTab === 'questions' }"
                            @click="activeTab = 'questions'">
                            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24"
                                fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"
                                stroke-linejoin="round">
                                <path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" />
                                <path d="M14 2v4a2 2 0 0 0 2 2h4" />
                            </svg>
                            考卷題目
                            <span class="tab-badge">{{ examQuestions.length }}</span>
                        </button>
                        <button class="tab-item" :class="{ active: activeTab === 'search' }"
                            @click="activeTab = 'search'">
                            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24"
                                fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"
                                stroke-linejoin="round">
                                <circle cx="11" cy="11" r="8" />
                                <path d="m21 21-4.3-4.3" />
                            </svg>
                            搜尋題庫
                        </button>
                    </div>
                    <!-- 選擇題和申論題的作答方式、計分都不同，一份考卷只放一種 -->
                    <div v-if="activeTab === 'search'" class="tab-group types" role="group" aria-label="題型">
                        <button v-for="type in QUESTION_TYPES" :key="type.key" type="button" class="tab-item"
                            :class="{ on: type.key === questionType }" :aria-pressed="type.key === questionType"
                            :disabled="!!examType && type.key !== examType"
                            :title="examType && type.key !== examType ? '一份考卷只能放一種題型' : undefined"
                            @click="pickedType = type.key">{{ type.label }}</button>
                    </div>
                </div>

                <!-- 考卷題目 Tab -->
                <template v-if="activeTab === 'questions'">
                    <div class="toolbar">
                        <div class="filter-row">
                            <input type="text" class="search-box" placeholder="搜尋題目..." v-model="filterContent" />
                            <select v-if="questionType !== 'essay'" class="filter-select" aria-label="難度" v-model="filterDifficulty">
                                <option value="All Difficulty">所有難度</option>
                                <option v-for="difficulty in QuestionDifficultyList" :key="difficulty" :value="difficulty">{{ difficultyLabel(difficulty) }}
                                </option>
                            </select>
                        </div>
                    </div>

                    <TableList :showHeader="false" emptyText="還沒有題目" emptyHint="到「搜尋題庫」挑題目加進來" :itemUnit="'題'" :items="filterQuestions()"
                        :columns="tableColumns" :row-class="getRowClass" :draggable="!sortKey && !isFiltering"
                        :showPagination="examQuestions.length > 20"
                        :sort-key="sortKey" :sort-order="sortOrder" @sort-change="handleSortChange"
                        @reorder="handleReorder">
                        <template #cell-content="{ item }">
                            <div class="col-content">
                                <div class="q-text">{{ item.content }}</div>
                                <div class="q-meta" v-if="item.category && item.subject">{{ item.category }} •
                                    {{ item.subject }}</div>
                            </div>
                        </template>
                        <template #cell-difficulty="{ item }">
                            <div class="col-diff">
                                <span :class="'badge-' + item.difficulty">{{ difficultyLabel(item.difficulty) }}</span>
                            </div>
                        </template>
                        <template #cell-points="{ item }">
                            <input class="score-input" type="number" :value="item.points"
                                @change="handUpdateScore(item.id, $event)" @click.stop @mousedown.stop />
                        </template>
                        <template #cell-actions="{ item }">
                            <div class="col-actions">
                                <button class="action-btn danger" title="移除題目"
                                    @click.stop="handleToggleAddQuestion(item)">
                                    <i class="bi bi-trash3"></i>
                                </button>
                            </div>
                        </template>
                        <template #selection-actions="{ selectedIds, clearSelection }">
                            <button class="btn-warning btn-sm" @click="openBatchScore(selectedIds)">
                                批次修改分數
                            </button>
                            <button class="btn-danger btn-sm"
                                @click="handleBulkRemoveFromExam(selectedIds, clearSelection)">
                                刪除題目
                            </button>
                        </template>
                    </TableList>
                </template>

                <!-- 搜尋題庫 Tab -->
                <template v-if="activeTab === 'search'">
                    <QuestionFilterPanel v-model="searchFilters" :loading="searchLoading"
                        :total-count="searchTotalCount" :collapsible="true" :default-collapsed="narrow" title="篩選條件"
                        :facets="facets" :show-difficulty-filter="questionType !== 'essay'"
                        :show-question-type-filter="false" :show-tag-filter="!isCustom" @search="handleSearch" />

                    <ItemList :items="searchResults" :loading="searchLoading" :show-header="false" :selectable="true"
                        :show-select-all="true" item-unit="題" empty-text="找不到題目" empty-hint="換個篩選條件試試"
                        content-field="content" :show-pagination="true" :page-size="searchPageSize"
                        :current-page="searchCurrentPage" :paginationState="searchPaginationState"
                        @update:selected-ids="handleSearchSelectedIdsChange" @item-click="handleSearchItemClick"
                        @page-change="handleSearchPageChange" @size-change="handleSearchPageSizeChange">
                        <template #item-badges="{ item }">
                            <span class="badge badge-subject">{{ item.subject || '未分類' }}</span>
                            <span v-if="item.difficulty && item.type !== 'essay'" class="badge" :class="'badge-' + item.difficulty">
                                {{ difficultyLabel(item.difficulty) }}
                            </span>
                            <span v-for="tag in (item.tags || []).slice(0, 2)" :key="tag.id" class="badge badge-tag">
                                {{ tag.name }}
                            </span>
                            <span v-if="(item.tags || []).length > 2" class="badge badge-more">
                                +{{ item.tags.length - 2 }}
                            </span>
                        </template>
                        <template #item-actions="{ item }">
                            <button class="action-btn" title="檢視" @click.stop="handlePreviewQuestion(item)">
                                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24"
                                    fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"
                                    stroke-linejoin="round">
                                    <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" />
                                    <circle cx="12" cy="12" r="3" />
                                </svg>
                            </button>
                            <button class="action-btn action-btn-add" :class="{ added: isQuestionInExam(item) }"
                                :title="isQuestionInExam(item) ? '已加入' : '加入考卷'"
                                @click.stop="handleToggleAddQuestion(item)">
                                <svg v-if="!isQuestionInExam(item)" xmlns="http://www.w3.org/2000/svg" width="16"
                                    height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
                                    stroke-linecap="round" stroke-linejoin="round">
                                    <path d="M5 12h14" />
                                    <path d="M12 5v14" />
                                </svg>
                                <svg v-else xmlns="http://www.w3.org/2000/svg" width="16" height="16"
                                    viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
                                    stroke-linecap="round" stroke-linejoin="round">
                                    <polyline points="20 6 9 17 4 12" />
                                </svg>
                            </button>
                        </template>
                        <template #selection-actions="{ selectedIds, clearSelection }">
                            <button class="btn-primary btn-sm"
                                @click="handleBulkAddToExam(selectedIds, clearSelection)">
                                加入考卷
                            </button>
                        </template>
                    </ItemList>
                </template>
            </section>
        </main>
    </div>

    <!-- Question Preview Modal -->
    <Teleport to="body">
        <QuestionPreviewModal :visible="showPreviewModal" :question="previewQuestion"
            :is-in-exam="previewQuestion ? isQuestionInExam(previewQuestion) : false" @close="showPreviewModal = false"
            @add="handleAddPreviewedQuestion" />
    </Teleport>

    <!-- Batch Score Editor Modal -->
    <Teleport to="body">
        <BatchScoreEditor v-if="showBatchScore" :questions="batchScoreQuestions" :exam-total-score="statTotalScore"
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
import { computed, ref, watch, onMounted, onBeforeUnmount } from 'vue';
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router';
import { storeToRefs } from 'pinia';
import { useMediaQuery } from '@vueuse/core'
import { Pie } from "vue-chartjs"
import { Chart as ChartJS, Title, Tooltip, Legend, ArcElement } from 'chart.js';

import { useExamStore } from '@/stores/test/exam';
import { useQuestionStore } from '@/stores/test/question';
import { questionApi } from '@/api/test/question';
import questionService from '@/services/questionService'
import { QuestionDifficultyList } from '@/models/Question'

import TableList from '@/components/common/TableList.vue'
import ItemList from '@/components/common/ItemList.vue'
import QuestionFilterPanel from '@/components/common/QuestionFilterPanel.vue'
import QuestionPreviewModal from '@/components/QuestionPreviewModal.vue'
import BatchScoreEditor from '@/components/BatchScoreEditor.vue'

import { useSticky } from '@/composables/useSticky'

import "@/styles/main.scss";

// ChartJS
ChartJS.register(Title, Tooltip, Legend, ArcElement);

// Route
const route = useRoute();
const router = useRouter();

// Store
const examStore = useExamStore();
const questionStore = useQuestionStore();

const {
    examInfo, examQuestions,
    hasChanges, questionChanges, unsavedSummary
} = storeToRefs(examStore)

const questionDifficultyChartData = computed(() => {
    const qs = examQuestions.value || []
    const easyCount = qs.filter(q => q.difficulty === 'easy').length;
    const mediumCount = qs.filter(q => q.difficulty === 'normal').length;
    const hardCount = qs.filter(q => q.difficulty === 'hard').length;
    const insaneCount = qs.filter(q => q.difficulty === 'insane').length;

    if (!qs.length) {
        return {
            datasets: [
                {
                    label: '暫無題目',
                    data: [1],
                    backgroundColor: ['#e5e7eb'],
                    weight: 1,
                }
            ]
        }
    }

    return {
        labels: datasetLabels[0],
        datasets: [
            {
                label: '難度分佈',
                data: [easyCount, mediumCount, hardCount, insaneCount],
                backgroundColor: ['#dcfce7', '#dbeafe', '#ffedd5', '#fee2e2'],
                weight: 1,
            }
        ],
    };
});

const datasetLabels = [
    ['簡單', '普通', '困難', '地獄'],
]

const chartOptions = {
    responsive: true,
    plugins: {
        legend: {
            position: 'bottom',
            labels: {
                generateLabels: (chart) => {
                    const datasets = chart.data.datasets
                    if (!datasets.length) return []
                    if (!examQuestions.value.length) return []
                    const items = []
                    datasets.forEach((ds, di) => {
                        const labels = datasetLabels[di] || []
                        labels.forEach((label, i) => {
                            const meta = chart.getDatasetMeta(di)
                            const hidden = meta.data[i] ? meta.data[i].hidden : false
                            items.push({
                                text: label,
                                fillStyle: ds.backgroundColor[i],
                                strokeStyle: ds.backgroundColor[i],
                                hidden,
                                datasetIndex: di,
                                index: i,
                            })
                        })
                    })
                    return items
                },
            },
            onClick: (_e, legendItem, legend) => {
                const { datasetIndex, index } = legendItem
                const meta = legend.chart.getDatasetMeta(datasetIndex)
                const item = meta.data[index]
                if (item) {
                    item.hidden = !item.hidden
                    legend.chart.update()
                }
            },
        },
        tooltip: {
            callbacks: {
                title: (items) => {
                    if (!items.length) return ''
                    const { datasetIndex, dataIndex } = items[0]
                    return !examQuestions.value.length ? '' : datasetLabels[datasetIndex]?.[dataIndex] || ''
                },
                label: (ctx) => {
                    const label = datasetLabels[ctx.datasetIndex]?.[ctx.dataIndex] || ''
                    const value = ctx.raw || 0
                    return !examQuestions.value.length ? ' 暫無題目' : ` ${label}: ${value} 題`
                }
            }
        }
    },
    cutout: '30%',
}

// Tab - 題庫 / 搜尋
const activeTab = ref('questions')
const narrow = useMediaQuery('(max-width: 900px)')
const tabBarSentinel = ref(null)
const { isSticky: isTabBarSticky } = useSticky(tabBarSentinel)

// Filters
const filterContent = ref('');
const filterDifficulty = ref('All Difficulty');

// Search tab state
const searchFilters = ref({
    category: '',
    subject: '',
    difficulty: '',
    year: '',
    search: '',
    tags: [],
    tag_mode: 'or'
})
const {
    questions: searchResults,
    loading: searchLoading,
    totalCount: searchTotalCount,
    page: searchCurrentPage,
    pageSize: searchPageSize,
    paginationState: searchPaginationState
} = storeToRefs(questionStore)
const searchSelectedIds = ref([])

const difficultyLabel = (d) => {
    const map = { easy: '簡單', normal: '普通', hard: '困難', insane: '地獄' }
    return map[d] || d || '未知'
}

// ---- 題型 ----
// 管理員的考卷和使用者的自訂考卷共用這一頁，自訂考卷多一個直接作答的按鈕
const isCustom = computed(() => !route.path.startsWith('/admin'))
const QUESTION_TYPES = [{ key: 'multipleChoice', label: '選擇題' }, { key: 'essay', label: '申論題' }]
const pickedType = ref('multipleChoice')
// 已經放了題目，就只能再加同一種
const examType = computed(() => {
    const first = examQuestions.value?.[0]
    return first && (first.type === 'essay' ? 'essay' : 'multipleChoice')
})
const questionType = computed(() => examType.value || pickedType.value)
watch(examType, (type) => { if (type) pickedType.value = type })

const facets = ref(null)
const loadFacets = async () => {
    const type = questionType.value
    try {
        const result = await questionService.getFacets(type)
        if (type === questionType.value) facets.value = result
    } catch (err) {
        console.error('載入篩選選項失敗:', err)
    }
}

const handleSearch = async () => {
    const f = searchFilters.value
    questionStore.setFilters({
        subject: f.subject || null,
        difficulty: f.difficulty || null,
        type: questionType.value,
        year: f.year || null,
        keyword: f.search || null,
        category: f.category || null,
        tag_ids: f.tags?.length ? f.tags.map(t => t.id ?? t) : null,
        tag_mode: f.tag_mode || 'or',
    })
    await questionStore.goToPage(1).catch((err) => console.error('搜尋題目失敗:', err))
}

// 切到搜尋題庫就先列出題目，換題型要重選篩選；關鍵字等按下搜尋才找
watch([activeTab, questionType], ([tab, type], [, oldType]) => {
    if (type !== oldType) {
        facets.value = null
        searchFilters.value = { ...searchFilters.value, category: '', subject: '', difficulty: '', year: '' }
    }
    if (tab !== 'search') return
    if (!facets.value) loadFacets()
    handleSearch()
})
watch(() => {
    const { category, subject, difficulty, year, tags, tag_mode } = searchFilters.value
    return JSON.stringify([category, subject, difficulty, year, tags, tag_mode])
}, () => { if (activeTab.value === 'search') handleSearch() })
const handleSearchPageChange = (page) => questionStore.goToPage(page)
const handleSearchPageSizeChange = (size) => questionStore.setPageSize(size)
const handleSearchSelectedIdsChange = (ids) => { searchSelectedIds.value = ids }
const handleSearchItemClick = (item) => { handlePreviewQuestion(item) }

// --- Question Preview Modal ---
const showPreviewModal = ref(false)
const previewQuestion = ref(null)

const handlePreviewQuestion = (item) => {
    previewQuestion.value = item
    showPreviewModal.value = true
}

const handleAddPreviewedQuestion = (question) => {
    if (!isQuestionInExam(question)) {
        examStore.addQuestion(question)
    }
}
const isQuestionInExam = (item) => {
    return (examQuestions.value || []).some(q => q.id == item.id)
}
const handleToggleAddQuestion = (item) => {
    if (isQuestionInExam(item)) {
        examStore.removeQuestion(item.id)
    } else {
        examStore.addQuestion(item)
    }
}
const handleBulkAddToExam = (selectedIds, clearSelection) => {
    selectedIds.forEach(id => {
        const question = searchResults.value.find(q => q.id === id)
        if (question && !isQuestionInExam(question)) {
            examStore.addQuestion(question)
        }
    })
    clearSelection()
}
const handleBulkRemoveFromExam = (selectedIds, clearSelection) => {
    selectedIds.forEach(id => {
        const question = examQuestions.value.find(q => q.id === id)
        if (question) {
            examStore.removeQuestion(question.id)
        }
    })
    clearSelection()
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

function filterQuestions() {
    let questions = sortedQuestions.value;
    if (filterContent.value) {
        questions = questions.filter(question => question.content.toLowerCase().includes(filterContent.value.toLowerCase()));
    }
    if (filterDifficulty.value != "All Difficulty") {
        questions = questions.filter(question => question.difficulty == filterDifficulty.value);
    }
    return questions;
}

// Sorting
const sortKey = ref('');
const sortOrder = ref('');

const handleSortChange = ({ key, order }) => {
    sortKey.value = key
    sortOrder.value = order
}

const isFiltering = computed(() => !!filterContent.value || filterDifficulty.value !== 'All Difficulty')

const sortedQuestions = computed(() => {
    if (!sortKey.value) return examQuestions.value
    return [...examQuestions.value].sort((a, b) => {
        const aVal = a[sortKey.value]
        const bVal = b[sortKey.value]
        if (aVal == null || bVal == null) return 0
        const cmp = typeof aVal === 'string' ? aVal.localeCompare(bVal) : aVal - bVal
        return sortOrder.value === 'asc' ? cmp : -cmp
    })
});

// Reorder
const handleReorder = (change) => {
    examStore.reorderQuestions(change.fromIndex, change.toIndex)
}

// Table Columns
const tableColumns = computed(() => [
    { key: 'order', label: '#', width: '44px', align: 'center', sortable: true },
    { key: 'content', label: '題目', width: 'minmax(0, 1fr)', sortable: true },
    ...(questionType.value === 'essay' ? [] : [
        { key: 'difficulty', label: '難度', width: '64px', align: 'center', sortable: true },
        { key: 'points', label: '分數', width: '72px', align: 'center', sortable: true }
    ]),
    { key: 'actions', label: '移除', width: '48px', align: 'center' }
]);

// Stats
const statTotalQuestions = computed(() => (examQuestions.value || []).length);
const statTotalScore = computed(() => (examQuestions.value || []).reduce((total, q) => total + q.points, 0));

// Methods
onMounted(async () => {
    const examId = route.params.id ? Number(route.params.id) : null;
    if (examId) {
        try {
            await examStore.loadExam(examId);
        } catch (error) {
            console.log("Error fetching exam:", error);
        }
    } else {
        const today = new Date()
        examStore.initNewExam(isCustom.value
            ? { name: `自訂考卷 ${today.getMonth() + 1}/${today.getDate()}`, time_limit: 0 }
            : { time_limit: 60 });
        await preloadQuestions(route.query.preload_questions);
        // 空的考卷直接從挑題目開始
        if (!examQuestions.value.length) activeTab.value = 'search'
    }
});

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

const handUpdateScore = (id, event) => {
    const points = Number(event.target.value)
    if (points >= 0) {
        examStore.updateQuestionPoints(id, points)
    } else {
        const q = (examQuestions.value || []).find(q => q.id === id)
        if (q) event.target.value = q.points
    }
}

const handleDiscard = () => {
    examStore.discardChanges()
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
onMounted(() => window.addEventListener('beforeunload', beforeUnloadHandler))
onBeforeUnmount(() => window.removeEventListener('beforeunload', beforeUnloadHandler))

const getRowClass = (item) => {
    const c = questionChanges.value
    if (c.addedQuestions.some(q => q.id === item.id)) return 'row-added'
    if (c.removedQuestions.some(q => q.id === item.id)) return 'row-removed'
    if (c.orderChanged.some(q => q.id === item.id)) return 'row-modified'
    if (c.scoreChanged.some(q => q.id === item.id)) return 'row-modified'
    return ''
}
</script>

<style scoped>
/* Reset & Base */
* {
    box-sizing: border-box;
}

.exam-design-page {
    width: 100%;
    min-height: 100vh;
    background-color: var(--bg-page);
    font-family: 'Inter', sans-serif;
    display: flex;
    flex-direction: column;
}

/* Header */
.page-header {
    min-height: 56px;
    background-color: var(--surface);
    border-bottom: 1px solid var(--border);
    display: flex;
    gap: 12px;
    position: sticky;
    top: var(--header-height);
    z-index: 100;
    align-items: center;
    justify-content: space-between;
    padding: 0 24px;
    transition: background-color 0.3s, border-color 0.3s;
}

.page-header.has-changes {
    background-color: var(--warning-soft);
    border-bottom: 2px solid var(--warning);
}

.header-left {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
}

.page-header.has-changes .page-title {
    font-size: 16px;
    color: var(--warning);
}

.unsaved-icon {
    font-size: 16px;
    flex-shrink: 0;
}

.unsaved-sep {
    font-size: 16px;
    color: var(--warning);
}

.unsaved-detail {
    font-size: 13px;
    color: var(--warning);
    white-space: nowrap;
}

.header-right {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-shrink: 0;
}

.head-btn {
    min-height: 36px;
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

.breadcrumb {
    font-size: 14px;
    color: var(--text-secondary);
    margin-bottom: 2px;
}

.page-title {
    font-size: 18px;
    font-weight: 600;
    color: var(--text-primary);
    margin: 0;
}

/* Content Area */
.content-area {
    flex: 1;
    padding: 24px;
    display: flex;
    gap: 24px;
}

/* Left Panel */
.left-panel {
    flex-shrink: 0;
    width: 340px;
    display: flex;
    flex-direction: column;
    gap: 24px;
}

.card {
    background-color: var(--surface);
    border: 1px solid var(--border);
    border-radius: 12px;
    overflow: hidden;
    /* For rounded corners with header */
    display: flex;
    flex-direction: column;
}

/* Info Card */
.info-header {
    height: 50px;
    background-color: var(--surface);
    padding: 0 20px;
    display: flex;
    align-items: center;
    border-bottom: 1px solid var(--border);
}

.info-icon {
    display: none;
}

.info-title {
    font-size: 16px;
    font-weight: 600;
    color: var(--text-primary);
    margin: 0;
}

.form-body {
    padding: 24px;
    display: flex;
    flex-direction: column;
    gap: 20px;
}

.form-group {
    display: flex;
    flex-direction: column;
    gap: 8px;
}

.form-group label {
    font-size: 14px;
    font-weight: 500;
    color: var(--text-secondary);
}

.form-group input,
.form-group textarea {
    padding: 8px 12px;
    border: 1px solid var(--border-strong);
    border-radius: 6px;
    font-size: 14px;
    color: var(--text-primary);
}

.form-group textarea {
    resize: vertical;
    min-height: 80px;
}

.form-actions {
    display: flex;
    gap: 12px;
    margin-top: 12px;
}

.btn-primary {
    background-color: var(--primary);
    color: var(--on-primary);
    border: none;
    padding: 8px 16px;
    border-radius: 6px;
    cursor: pointer;
    font-weight: 500;
}

.btn-secondary {
    background-color: var(--surface);
    color: var(--text-secondary);
    border: 1px solid var(--border-strong);
    padding: 8px 16px;
    border-radius: 6px;
    cursor: pointer;
    font-weight: 500;
}

/* Stats Card */
.stats-header {
    height: 50px;
    background-color: var(--surface);
    padding: 0 20px;
    display: flex;
    align-items: center;
    border-bottom: 1px solid var(--border);
}

.stats-title {
    font-size: 16px;
    font-weight: 600;
    color: var(--text-primary);
    margin: 0;
}

.stats-body {
    padding: 20px;
    display: flex;
    flex-direction: column;
    gap: 16px;
}

.counters {
    display: flex;
    justify-content: space-between;
    gap: 12px;
}

.counter-item {
    flex: 1;
    background-color: var(--bg-page);
    border-radius: 8px;
    padding: 12px;
    display: flex;
    flex-direction: column;
    align-items: center;
}

.count {
    font-size: 20px;
    font-weight: 700;
    color: var(--primary-text);
}

.label {
    font-size: 12px;
    color: var(--text-secondary);
}

/* Right Panel */
.right-panel {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 16px;
}

/* Sentinel */
.sentinel {
    height: 1px;
    margin-bottom: -17px; /* 不佔位置，左右兩邊的上緣才會對齊 */
}

/* Tab Bar */
.tab-bar {
    position: sticky;
    top: calc(var(--header-height) + 56px);
    z-index: 100;
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 12px;
    padding: 4px 6px;
    display: flex;
    align-items: center;
    transition: box-shadow 0.2s ease, border-radius 0.2s ease;
}

.tab-bar.is-sticky {
    border-radius: 0 0 12px 12px;
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.12);
}


.tab-group {
    display: flex;
    align-items: center;
    gap: 4px;
}

.tab-item {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px 16px;
    border: none;
    border-radius: 8px;
    background: transparent;
    color: var(--text-secondary);
    font-size: 14px;
    font-weight: 500;
    cursor: pointer;
    transition: all 0.2s;
}

.tab-item:hover {
    background: var(--surface-muted);
    color: var(--text-primary);
}

.tab-item.active {
    background: var(--primary);
    color: var(--on-primary);
    font-weight: 600;
}

.tab-item.active svg {
    color: white;
}

.tab-badge {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 20px;
    height: 20px;
    padding: 0 6px;
    border-radius: 10px;
    background: var(--surface-muted);
    color: var(--text-secondary);
    font-size: 12px;
    font-weight: 600;
}

.tab-item.active .tab-badge {
    background: rgba(255, 255, 255, 0.2);
    color: white;
}

.types {
    margin-left: auto;
}

.types .tab-item.on {
    background: var(--primary-soft);
    color: var(--primary-text);
    font-weight: 600;
}

.types .tab-item:disabled {
    opacity: 0.45;
    cursor: not-allowed;
}

/* Toolbar */
.toolbar {
    background-color: var(--surface);
    border: 1px solid var(--border);
    border-radius: 12px;
    padding: 16px 20px;
    display: flex;
    flex-direction: column;
    gap: 16px;
}

.filter-row {
    display: flex;
    gap: 12px;
}

.search-box {
    flex: 2;
    height: 40px;
    padding: 0 12px;
    background-color: var(--bg-page);
    border: 1px solid var(--border-strong);
    border-radius: 8px;
}

.filter-select {
    flex: 1;
    height: 40px;
    padding: 0 12px;
    background-color: var(--surface);
    border: 1px solid var(--border-strong);
    border-radius: 8px;
}

/* Search Results Badges */
.badge {
    display: inline-flex;
    align-items: center;
    padding: 2px 8px;
    border-radius: 6px;
    font-size: 12px;
    font-weight: 600;
    line-height: 1.5;
}

.badge-subject {
    background: var(--primary);
    color: var(--on-primary);
}

.badge-tag {
    background: var(--surface-muted);
    color: var(--text-secondary);
    border: 1px solid var(--border);
}

.badge-more {
    background: var(--bg-page);
    color: var(--text-muted);
    border: 1px solid var(--border);
}

.badge-easy {
    background: var(--success-soft);
    color: var(--success);
}

.badge-normal {
    background: var(--primary-soft);
    color: var(--primary-text);
}

.badge-hard {
    background: var(--danger-soft);
    color: var(--danger);
}

.badge-insane {
    background: var(--icon-purple-bg);
    color: #86198f;
}

/* Action Buttons in Search Results */
.action-btn-add {
    background: var(--primary);
    color: var(--on-primary);
    border-color: var(--primary);
}

.action-btn-add:hover {
    background: var(--primary-hover) !important;
    color: var(--on-primary) !important;
    border-color: #35527a !important;
}

.action-btn-add.added {
    background: var(--primary);
    color: var(--on-primary);
    border-color: var(--primary);
    opacity: 0.6;
}

.btn-sm {
    padding: 6px 14px;
    font-size: 13px;
    border-radius: 8px;
}

/* Question List */
.question-list {
    background-color: var(--surface);
    border: 1px solid var(--border);
    border-radius: 12px;
    flex: 1;
    display: flex;
    flex-direction: column;
    overflow: hidden;
}

.list-header {
    height: 44px;
    background-color: var(--bg-page);
    border-bottom: 1px solid var(--border);
    display: flex;
    align-items: center;
    padding: 0 16px;
    font-size: 14px;
    font-weight: 500;
    color: var(--text-secondary);
}

.list-row {
    height: 64px;
    background-color: var(--surface);
    border-bottom: 1px solid var(--border);
    display: flex;
    align-items: center;
    padding: 0 16px;
    color: var(--text-primary);
}

/* Columns */
.col-checkbox {
    width: 40px;
    display: flex;
    justify-content: center;
}

.col-content {
    flex: 1;
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 4px;
}

.q-text {
    display: -webkit-box;
    overflow: hidden;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 3;
    font-size: 14px;
    color: var(--text-primary);
    font-weight: 500;
}

.q-meta {
    font-size: 12px;
    color: var(--text-muted);
}

.col-type {
    width: 80px;
    text-align: center;
}

.col-diff {
    width: 80px;
    text-align: center;
}

.score-input {
    width: 56px;
    text-align: center;
    border: 1px solid var(--border);
    border-radius: 6px;
    padding: 4px 0;
    font-size: 14px;
    font-weight: 500;
    color: var(--text-primary);
    background: var(--bg-page);
    outline: none;
    transition: all 0.2s;
    -moz-appearance: textfield;
}

.score-input::-webkit-outer-spin-button,
.score-input::-webkit-inner-spin-button {
    -webkit-appearance: none;
    margin: 0;
}

.score-input:hover {
    border-color: var(--border-strong);
    background: var(--surface);
}

.score-input:focus {
    border-color: var(--primary);
    background: var(--surface);
    box-shadow: 0 0 0 2px rgba(71, 105, 150, 0.15);
}

.col-actions {
    display: flex;
    align-items: center;
    justify-content: center;
}

/* Change Indicators */
:deep(.table-row.row-added) {
    background: var(--success-soft);
    border-left: 3px solid var(--success);
}

:deep(.table-row.row-added) .td-cell {
    color: var(--success);
}

:deep(.table-row.row-added) .grip-cell {
    color: var(--success);
}

:deep(.table-row.row-added:hover) {
    background: var(--success-soft);
}

:deep(.table-row.row-modified) {
    background: var(--warning-soft);
    border-left: 3px solid var(--warning);
}

:deep(.table-row.row-modified) .td-cell {
    color: var(--warning);
}

:deep(.table-row.row-modified) .grip-cell {
    color: var(--warning);
}

:deep(.table-row.row-modified:hover) {
    background: var(--warning-soft);
}

:deep(.table-row.row-removed) {
    background: var(--danger-soft);
    border-left: 3px solid var(--danger);
}

:deep(.table-row.row-removed) .td-cell {
    color: var(--danger);
}

:deep(.table-row.row-removed) .grip-cell {
    color: var(--danger);
}

:deep(.table-row.row-removed:hover) {
    background: var(--danger-soft);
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

.btn-warning {
    background: #D97706;
    color: white;
    border: none;
    padding: 6px 14px;
    border-radius: 8px;
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
    transition: all 0.2s;
}

.btn-warning:hover {
    background: #B45309;
}

.btn-danger {
    background: var(--danger);
    color: var(--on-primary);
    border: none;
    padding: 6px 14px;
    border-radius: 8px;
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
    transition: all 0.2s;
}

.btn-danger:hover {
    background: #B91C1C;
}

.btn-sm {
    padding: 6px 14px;
    font-size: 13px;
}

@media (max-width: 900px) {
    .page-header {
        padding: 8px 16px;
    }

    .page-header.has-changes .page-title,
    .unsaved-sep,
    .unsaved-icon {
        display: none;
    }

    .unsaved-detail {
        white-space: normal;
    }

    .content-area {
        flex-direction: column;
        gap: 16px;
        padding: 16px;
    }

    .left-panel {
        width: 100%;
    }

    /* 手機先看題目，統計不佔位置 */
    .stats-card,
    .desc-group {
        display: none;
    }

    .form-body {
        gap: 12px;
        padding: 16px;
    }

    :deep(.pagination-wrapper) {
        position: static;
    }

    :deep(.page-jumper),
    :deep(.page-size-select) {
        display: none;
    }

    .search-box {
        min-width: 0;
    }

    .tab-bar {
        position: static;
        flex-wrap: wrap;
        gap: 4px;
    }

    .tab-group {
        flex: 1;
    }

    .tab-item {
        flex: 1;
        justify-content: center;
        min-height: 40px;
        padding: 8px;
        white-space: nowrap;
    }
}
</style>
