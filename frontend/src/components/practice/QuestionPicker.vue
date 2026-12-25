<template>
  <section class="picker" aria-label="挑題目">
    <div class="filters">
      <!-- 選擇題和申論題的作答方式、計分都不同，一份考卷只放一種 -->
      <div class="segments" role="group" aria-label="題型">
        <button v-for="item in QUESTION_TYPES" :key="item.key" type="button" :class="{ on: item.key === type }"
          :aria-pressed="item.key === type" :disabled="!!lockedType && item.key !== lockedType"
          :title="lockedType && item.key !== lockedType ? '一份考卷只能放一種題型' : undefined"
          @click="type = item.key">{{ item.label }}</button>
      </div>
      <label class="search">
        <i class="bi bi-search" aria-hidden="true"></i>
        <input v-model="filters.search" type="search" placeholder="搜尋題目內容" aria-label="搜尋題目內容">
      </label>
      <select v-for="item in FACETS" :key="item.key" v-model="filters[item.key]" :aria-label="item.label"
        :class="{ on: filters[item.key] }">
        <option value="">全部{{ item.label }}</option>
        <option v-for="value in facets[item.key]" :key="value" :value="value">{{ value }}{{ item.unit }}</option>
      </select>
      <template v-if="admin">
        <select v-if="type !== 'essay'" v-model="filters.difficulty" aria-label="難度" :class="{ on: filters.difficulty }">
          <option value="">全部難度</option>
          <option v-for="(label, key) in DIFFICULTIES" :key="key" :value="key">{{ label }}</option>
        </select>
        <div class="tags">
          <TagFilter v-model="filters.tags" :options="tagOptions" placeholder="標籤" />
          <select v-if="filters.tags.length > 1" v-model="filters.tagMode" aria-label="標籤條件">
            <option value="or">符合任一標籤</option>
            <option value="and">符合全部標籤</option>
          </select>
        </div>
      </template>
    </div>

    <div class="results">
      <div class="results-head">
        <span aria-live="polite">{{ loading ? '載入中…' : `${papers.filter(({ key }) => key !== 'other').length} 份考卷，${questionCount} 題` }}</span>
        <button v-if="hasFilters" type="button" class="text-btn" @click="filters = emptyFilters()">清除篩選</button>
      </div>
      <p v-if="failed" class="empty" role="alert">題目載入失敗。<button type="button" class="text-btn" @click="retry">再試一次</button></p>
      <p v-else-if="!loading && !papers.length" class="empty">找不到題目，換個篩選條件試試。</p>

      <section v-for="paper in failed ? [] : papers" :key="paper.key" class="paper" :class="{ stale: loading }">
        <header :class="{ open: isOpen(paper) }">
          <button type="button" class="toggle" :aria-expanded="isOpen(paper)" @click="toggled.set(paper.key, !isOpen(paper))">
            <i class="bi bi-chevron-right" aria-hidden="true"></i>
            <span class="names">
              <span class="name">{{ paper.title }}</span>
              <span class="meta">{{ describe(paper) }}</span>
            </span>
          </button>
          <button type="button" class="text-btn" :disabled="adding === paper.key" @click="togglePaper(paper)">{{ actionOf(paper) }}</button>
        </header>
        <ul v-if="isOpen(paper)">
          <li v-for="item in paper.questions" :key="item.id" :class="{ added: addedIds.has(item.id) }">
            <button type="button" class="pick" :disabled="!contents.has(item.id)" :aria-pressed="addedIds.has(item.id)" @click="toggleQuestion(item)">
              <i class="tick bi" :class="addedIds.has(item.id) ? 'bi-check-lg' : 'bi-plus-lg'" aria-hidden="true"></i>
              <span class="text">
                <span class="content"><b v-if="item.number">{{ item.number }}.</b> {{ contents.get(item.id)?.content || '載入中…' }}</span>
                <span v-if="!item.number" class="meta">{{ [item.subject, item.year && `${item.year} 年`, item.category].filter(Boolean).join('　') }}</span>
              </span>
            </button>
            <button type="button" class="text-btn" :disabled="!contents.has(item.id)" @click="$emit('preview', contents.get(item.id))">看全文</button>
          </li>
        </ul>
      </section>
    </div>
  </section>
</template>

<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { refDebounced } from '@vueuse/core'
import TagFilter from '@/components/common/TagFilter.vue'
import questionService from '@/services/questionService'
import tagService from '@/services/tagService'
import { filterPapers } from '@/lib/questionPapers'

const QUESTION_TYPES = [{ key: 'multipleChoice', label: '選擇題' }, { key: 'essay', label: '申論題' }]
const DIFFICULTIES = { easy: '簡單', normal: '普通', hard: '困難', insane: '地獄' }
const FACETS = [{ key: 'category', label: '類科' }, { key: 'subject', label: '科目' }, { key: 'year', label: '年度', unit: ' 年' }]
// 搜尋時自動展開，但不要一次攤開太多題
const AUTO_OPEN_QUESTIONS = 60

const props = defineProps({
  // 已經放了題目，就只能再挑同一種
  lockedType: { type: String, default: undefined },
  addedIds: { type: Set, required: true },
  // 多了難度和標籤
  admin: { type: Boolean, default: false }
})
// add 帶著完整的題目，remove 只有 id
const emit = defineEmits(['add', 'remove', 'preview'])
const type = defineModel('type', { type: String, required: true })

// ---- 載入 -----------------------------------------------------------------
const allPapers = ref([])
const loadingPapers = ref(true)
const failed = ref(false)

const loadPapers = async () => {
  const wanted = type.value
  loadingPapers.value = true
  failed.value = false
  allPapers.value = []
  try {
    const result = await questionService.getPapers(wanted)
    if (wanted === type.value) allPapers.value = result
  } catch (error) {
    console.error('載入題目失敗:', error)
    if (wanted === type.value) failed.value = true
  } finally {
    if (wanted === type.value) loadingPapers.value = false
  }
}

const tagOptions = ref([])
if (props.admin) {
  tagService.getTags({ limit: 200 })
    .then(({ data }) => { tagOptions.value = Array.isArray(data) ? data : data?.results || [] })
    .catch((error) => console.error('載入標籤失敗:', error))
}

// ---- 篩選 -----------------------------------------------------------------
const emptyFilters = () => ({ category: '', subject: '', year: '', difficulty: '', search: '', tags: [], tagMode: 'or' })
const filters = ref(emptyFilters())
const hasFilters = computed(() => Object.entries(filters.value).some(([key, value]) => key !== 'tagMode' && value.length !== 0))

const matchesFacets = (question, except) => ['category', 'subject', 'year', 'difficulty']
  .every((key) => key === except || !filters.value[key] || question[key] === filters.value[key])

// 每個選單只列出配合其他條件還有題目的選項
const facets = computed(() => {
  const questions = allPapers.value.flatMap((paper) => paper.questions)
  return Object.fromEntries(FACETS.map(({ key }) => {
    const values = [...new Set(questions.filter((question) => matchesFacets(question, key)).map((question) => question[key]).filter(Boolean))]
    return [key, key === 'year' ? values.sort((a, b) => b - a) : values.sort((a, b) => a.localeCompare(b, 'zh-Hant'))]
  }))
})

// 關鍵字和標籤要問資料庫，foundIds 是符合的題目；沒在搜尋就是 null
const keyword = refDebounced(computed(() => filters.value.search.trim()), 300)
const foundIds = ref(null)
const searching = ref(false)
let latest = 0
const search = async () => {
  const request = ++latest
  const { tags, tagMode } = filters.value
  if (!keyword.value && !tags.length) {
    foundIds.value = null
    searching.value = false
    return
  }
  searching.value = true
  try {
    const ids = await questionService.findIds({ type: type.value, keyword: keyword.value, tagIds: tags.map((tag) => tag.id), tagMode })
    if (request === latest) foundIds.value = ids
  } catch (error) {
    console.error('搜尋題目失敗:', error)
    if (request === latest) failed.value = true
  } finally {
    if (request === latest) searching.value = false
  }
}

const retry = () => {
  loadPapers()
  search()
}

const loading = computed(() => loadingPapers.value || searching.value)
const papers = computed(() => filterPapers(allPapers.value, (question) =>
  matchesFacets(question) && (!foundIds.value || foundIds.value.has(question.id))))
const questionCount = computed(() => new Set(papers.value.flatMap((paper) => paper.questions.map(({ id }) => id))).size)

// ---- 展開 -----------------------------------------------------------------
const toggled = reactive(new Map()) // 使用者自己點開或收起的考卷
const autoOpen = computed(() => {
  if (papers.value.length === 1) return new Set([papers.value[0].key])
  const keys = new Set()
  if (!foundIds.value) return keys
  let count = 0
  for (const paper of papers.value) {
    count += paper.questions.length
    if (count > AUTO_OPEN_QUESTIONS) break
    keys.add(paper.key)
  }
  return keys
})
const isOpen = (paper) => toggled.get(paper.key) ?? autoOpen.value.has(paper.key)

watch(type, () => {
  filters.value = { ...emptyFilters(), search: filters.value.search }
  toggled.clear()
  retry()
}, { immediate: true })
watch(() => [keyword.value, filters.value.tags, filters.value.tagMode], () => {
  toggled.clear()
  failed.value = false
  search()
})

// 題目內容點開才載入
const contents = reactive(new Map())
const loadContents = async (ids) => {
  const missing = ids.filter((id) => !contents.has(id))
  if (!missing.length) return
  for (const question of await questionService.getContents(missing)) contents.set(question.id, question)
}
const openIds = computed(() => papers.value.filter(isOpen).flatMap((paper) => paper.questions.map(({ id }) => id)))
watch(openIds, (ids) => loadContents(ids).catch((error) => {
  console.error('載入題目內容失敗:', error)
  failed.value = true
}))

// ---- 加入和移除 -----------------------------------------------------------
const toggleQuestion = ({ id }) => (props.addedIds.has(id) ? emit('remove', [id]) : emit('add', [contents.get(id)]))

const addedIn = (paper) => paper.questions.filter(({ id }) => props.addedIds.has(id)).length
const adding = ref('')
const togglePaper = async (paper) => {
  const ids = paper.questions.map(({ id }) => id)
  if (addedIn(paper) === ids.length) {
    emit('remove', ids)
    return
  }
  adding.value = paper.key
  try {
    await loadContents(ids)
    emit('add', ids.filter((id) => !props.addedIds.has(id)).map((id) => contents.get(id)))
  } catch (error) {
    console.error('加入整份考卷失敗:', error)
    failed.value = true
  } finally {
    adding.value = ''
  }
}

const actionOf = (paper) => {
  const count = paper.questions.length
  if (adding.value === paper.key) return '加入中…'
  if (addedIn(paper) === count) return '全部移除'
  return count === paper.total && paper.key !== 'other' ? '整份加入' : `加入這 ${count} 題`
}
const describe = (paper) => {
  const count = paper.questions.length
  const added = addedIn(paper)
  return [
    [paper.year && `${paper.year} 年`, paper.category].filter(Boolean).join(' '),
    count === paper.total ? `${count} 題` : `符合 ${count} 題`,
    added && `已選 ${added} 題`
  ].filter(Boolean).join('　')
}
</script>

<style scoped>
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

input[type='search'],
select {
  width: 100%;
  min-height: 44px;
  padding: 0 12px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--surface);
  color: var(--text-primary);
  font: inherit;
  font-size: 15px;
}

.results {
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

.text-btn:disabled {
  opacity: 0.5;
  cursor: default;
}

ul {
  margin: 0;
  padding: 0;
  list-style: none;
}

.stale {
  opacity: 0.55;
}

.paper {
  border-top: 1px solid var(--border);
}

.paper:last-child,
.paper:last-child > :last-child,
.paper:last-child li:last-child {
  border-radius: 0 0 13px 13px;
}

/* 往下捲時留在上面，才知道在看哪一份 */
.paper header {
  position: sticky;
  z-index: 5;
  top: calc(var(--header-height, 64px) + 60px);
  display: flex;
  align-items: center;
  padding-right: 10px;
  background: var(--surface);
}

.paper header.open {
  border-bottom: 1px solid var(--border);
}

.paper header:hover {
  background: var(--bg-page);
}

.toggle {
  display: flex;
  flex: 1;
  align-items: center;
  gap: 14px;
  min-width: 0;
  min-height: 64px;
  padding: 10px 8px 10px 20px;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.toggle i {
  color: var(--text-secondary);
  font-size: 14px;
  transition: transform 0.15s;
}

.toggle[aria-expanded='true'] i {
  transform: rotate(90deg);
}

.names,
.name {
  display: block;
  min-width: 0;
}

.name {
  font-size: 16px;
  font-weight: 600;
  line-height: 1.5;
}

li {
  display: flex;
  align-items: center;
  padding-right: 10px;
}

li + li {
  border-top: 1px solid var(--border);
}

li:hover {
  background: var(--bg-page);
}

li.added {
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

.empty {
  margin: 0;
  padding: 40px 16px;
  border-top: 1px solid var(--border);
  color: var(--text-secondary);
  font-size: 15px;
  text-align: center;
}

@media (max-width: 900px) {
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
