<template>
  <div class="filter-bar">
    <form class="filter-row" role="search" @submit.prevent="searchKeyword">
      <div class="search-box">
        <i class="bi bi-search" aria-hidden="true"></i>
        <input v-model="keyword" type="search" placeholder="搜尋題目內容" aria-label="搜尋題目內容"
          enterkeyhint="search" />
      </div>

      <select v-if="facets.subjects.length" :value="modelValue.subject || ''" aria-label="科目"
        :class="{ on: modelValue.subject }" @change="apply({ subject: $event.target.value })">
        <option value="">全部科目</option>
        <option v-for="subject in facets.subjects" :key="subject" :value="subject">{{ subject }}</option>
      </select>

      <select :value="modelValue.difficulty || ''" aria-label="難度" :class="{ on: modelValue.difficulty }"
        @change="apply({ difficulty: $event.target.value })">
        <option value="">全部難度</option>
        <option v-for="(label, key) in DIFFICULTIES" :key="key" :value="key">{{ label }}</option>
      </select>

      <button type="button" class="more-button" :aria-expanded="showMore" aria-controls="more-filters"
        @click="showMore = !showMore">
        <i class="bi bi-sliders" aria-hidden="true"></i>
        更多篩選
        <span v-if="moreCount" class="more-count">{{ moreCount }}</span>
      </button>
    </form>

    <div v-if="showMore" id="more-filters" class="more-filters">
      <label v-if="facets.years.length > 1">
        年度
        <select :value="modelValue.year || ''" @change="apply({ year: $event.target.value })">
          <option value="">全部年度</option>
          <option v-for="year in facets.years" :key="year" :value="String(year)">{{ year }} 年</option>
        </select>
      </label>
      <label v-if="facets.categories.length">
        類科
        <select :value="modelValue.category || ''" @change="apply({ category: $event.target.value })">
          <option value="">全部類科</option>
          <option v-for="category in facets.categories" :key="category" :value="category">{{ category }}</option>
        </select>
      </label>
      <label>
        題型
        <select :value="modelValue.question_type || ''" @change="apply({ question_type: $event.target.value })">
          <option value="">全部題型</option>
          <option v-for="(label, key) in TYPES" :key="key" :value="key">{{ label }}</option>
        </select>
      </label>
      <div class="tag-field">
        <div class="tag-label">
          標籤
          <select v-if="modelValue.tags?.length > 1" :value="modelValue.tag_mode" aria-label="標籤比對方式"
            @change="apply({ tag_mode: $event.target.value })">
            <option value="or">符合任一個</option>
            <option value="and">全部都要符合</option>
          </select>
        </div>
        <TagFilter :model-value="modelValue.tags || []" :options="tags" placeholder="選擇標籤"
          @update:model-value="apply({ tags: $event })" />
      </div>
    </div>

    <div v-if="chips.length" class="chips">
      <button v-for="chip in chips" :key="chip.key" type="button" :aria-label="`移除篩選：${chip.label}`"
        @click="apply(chip.clear)">
        {{ chip.label }} <i class="bi bi-x" aria-hidden="true"></i>
      </button>
      <button type="button" class="clear-all" @click="emit('reset')">全部清除</button>
    </div>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import TagFilter from './TagFilter.vue'

const DIFFICULTIES = { easy: '簡單', normal: '普通', hard: '困難', insane: '地獄' }
const TYPES = { multipleChoice: '選擇題', essay: '問答題' }
const SOURCES = { wrong: '只看錯題', bookmark: '只看收藏' }

const props = defineProps({
  modelValue: { type: Object, required: true },
  tags: { type: Array, default: () => [] },
  // 題庫裡實際有的值；沒登入時讀不到，對應的選單就不顯示
  facets: { type: Object, default: () => ({ subjects: [], categories: [], years: [] }) }
})

const emit = defineEmits(['update:modelValue', 'search', 'reset'])

const keyword = ref('')
watch(() => props.modelValue.search, (value) => {
  // 正在輸入的字（例如結尾的空白）不要被查詢結果蓋掉
  if (keyword.value.trim() !== (value || '')) keyword.value = value || ''
}, { immediate: true })

const searchKeyword = () => {
  const search = keyword.value.trim()
  if (search !== (props.modelValue.search || '')) apply({ search })
}

// 停下來才查，不用按 Enter
let typingTimer = null
watch(keyword, () => {
  clearTimeout(typingTimer)
  typingTimer = setTimeout(searchKeyword, 350)
})
onBeforeUnmount(() => clearTimeout(typingTimer))

const moreCount = computed(() => {
  const { year, category, question_type: type, tags } = props.modelValue
  return [year, category, type].filter(Boolean).length + (tags?.length || 0)
})
const showMore = ref(false)

const chips = computed(() => {
  const f = props.modelValue
  const list = []
  if (f.search) list.push({ key: 'search', label: `「${f.search}」`, clear: { search: '' } })
  if (f.subject) list.push({ key: 'subject', label: f.subject, clear: { subject: '' } })
  if (f.difficulty) list.push({ key: 'difficulty', label: DIFFICULTIES[f.difficulty] || f.difficulty, clear: { difficulty: '' } })
  if (f.year) list.push({ key: 'year', label: `${f.year} 年`, clear: { year: '' } })
  if (f.category) list.push({ key: 'category', label: f.category, clear: { category: '' } })
  if (f.question_type) list.push({ key: 'type', label: TYPES[f.question_type] || f.question_type, clear: { question_type: '' } })
  if (SOURCES[f.source]) list.push({ key: 'source', label: SOURCES[f.source], clear: { source: 'all' } })
  for (const tag of f.tags || []) {
    list.push({ key: `tag-${tag.id}`, label: `#${tag.name}`, clear: { tags: f.tags.filter((t) => t.id !== tag.id) } })
  }
  return list
})

// 選了就直接查，不用再按一次搜尋
const apply = (change) => {
  emit('update:modelValue', { ...props.modelValue, ...change })
  emit('search')
}
</script>

<style scoped>
.filter-row {
  display: flex;
  gap: 10px;
}

.search-box {
  position: relative;
  flex: 1;
  min-width: 0;
}

.search-box i {
  position: absolute;
  left: 14px;
  top: 50%;
  transform: translateY(-50%);
  color: var(--text-muted);
  pointer-events: none;
}

input,
select,
.more-button {
  height: 44px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background-color: var(--surface);
  color: var(--text-primary);
  font-size: 15px;
}

input {
  width: 100%;
  padding: 0 14px 0 40px;
}

input::placeholder {
  color: var(--text-muted);
}

select {
  max-width: 200px;
  padding: 0 34px 0 12px;
  appearance: none;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='14' height='14' viewBox='0 0 24 24' fill='none' stroke='%237b8798' stroke-width='2'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E");
  background-repeat: no-repeat;
  background-position: right 12px center;
  text-overflow: ellipsis;
  cursor: pointer;
}

select.on,
.more-button[aria-expanded='true'] {
  border-color: var(--primary);
}

input:focus-visible,
select:focus-visible,
button:focus-visible {
  outline: 2px solid var(--primary);
  outline-offset: 1px;
}

.more-button {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 0 14px;
  white-space: nowrap;
  cursor: pointer;
}

.more-button:hover {
  background-color: var(--surface-muted);
}

.more-count {
  min-width: 20px;
  padding: 0 6px;
  border-radius: 10px;
  background: var(--primary);
  color: var(--on-primary);
  font-size: 12px;
  line-height: 20px;
  text-align: center;
}

.more-filters {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr)) minmax(0, 2fr);
  gap: 14px;
  margin-top: 12px;
  padding: 16px;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--surface);
}

.more-filters label,
.tag-label {
  color: var(--text-secondary);
  font-size: 13px;
}

.more-filters label select {
  display: block;
  width: 100%;
  max-width: none;
  margin-top: 6px;
}

.tag-label {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 20px;
  margin-bottom: 6px;
}

.tag-label select {
  height: 24px;
  padding: 0 28px 0 8px;
  background-position: right 8px center;
  font-size: 12px;
}

.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 12px;
}

.chips button {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-height: 32px;
  padding: 0 10px 0 12px;
  border: 0;
  border-radius: 16px;
  background: var(--primary-soft);
  color: var(--primary-text);
  font-size: 13px;
  cursor: pointer;
}

.chips .clear-all {
  background: transparent;
  color: var(--text-secondary);
  text-decoration: underline;
}

@media (max-width: 768px) {
  .filter-row {
    flex-wrap: wrap;
  }

  .search-box {
    flex-basis: 100%;
  }

  .filter-row select {
    flex: 1;
    min-width: 0;
  }

  .more-filters {
    grid-template-columns: 1fr;
  }
}
</style>
