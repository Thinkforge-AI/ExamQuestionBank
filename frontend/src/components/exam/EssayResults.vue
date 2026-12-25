<template>
  <section class="essay-results" aria-labelledby="essay-results-title">
    <header>
      <div class="names">
        <h2 id="essay-results-title">申論題</h2>
        <p>{{ items.some(({ grading }) => grading) ? '閱卷中，分數和選擇題分開算。' : 'AI 評的分數，和選擇題分開算。' }}</p>
      </div>
      <nav v-if="items.length > 1" aria-label="申論題">
        <button v-for="item in items" :key="item.id" type="button" :class="{ on: item === current }"
          :aria-current="item === current ? 'true' : undefined" @click="currentId = item.id">
          第 {{ item.number }} 題
          <span>{{ statusOf(item) }}</span>
        </button>
      </nav>
    </header>
    <EssayWorkspace :item="current" readonly />
  </section>
</template>

<script setup>
import { computed, ref } from 'vue'
import { MIN_ANSWER } from '@/lib/essay'
import EssayWorkspace from '@/components/practice/EssayWorkspace.vue'

const props = defineProps({
  // lib/essay 的 newEssayItem
  items: { type: Array, required: true }
})

const currentId = ref(null)
const current = computed(() => props.items.find(({ id }) => id === currentId.value) || props.items[0])

const statusOf = ({ grading, grades, points, text, error }) => {
  if (grading) return '閱卷中…'
  if (grades.length) return `${Number(grades[0].score)} / ${Number(grades[0].max_score ?? points)} 分`
  if (error) return '閱卷沒有完成'
  if (!text.trim()) return '沒有作答'
  return text.trim().length < MIN_ANSWER ? `不到 ${MIN_ANSWER} 字` : '還沒閱卷'
}
</script>

<style scoped>
header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px 16px;
  margin-bottom: 12px;
}

h2 {
  margin: 0;
  color: var(--text-primary);
  font-size: 20px;
  font-weight: 700;
}

.names p {
  margin: 0;
  color: var(--text-secondary);
  font-size: 15px;
}

nav {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

nav button {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  justify-content: center;
  min-height: 48px;
  padding: 4px 16px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--surface);
  color: var(--text-primary);
  font: inherit;
  font-size: 15px;
  font-weight: 600;
  line-height: 1.35;
  cursor: pointer;
}

nav button span {
  color: var(--text-secondary);
  font-size: 13px;
  font-weight: 400;
}

nav button:hover,
nav button.on {
  background: var(--primary-soft);
}

nav button.on {
  border-color: var(--primary);
  color: var(--primary-text);
}
</style>
