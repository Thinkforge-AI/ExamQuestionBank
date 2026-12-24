<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { bank } from '@/lib/bank'
import { paperTitle } from '@/lib/questions'
import LoadState from '@/components/LoadState.vue'
import QuestionRow from '@/components/QuestionRow.vue'

const STEP = 30
const route = useRoute()
const router = useRouter()
const text = ref(String(route.query.q || ''))
const paper = ref(String(route.query.paper || ''))
const shown = ref(STEP)

const found = computed(() => {
  const words = text.value.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const pool = bank.papers.find(p => p.key === paper.value)?.questions || bank.questions
  if (!words.length) return pool
  return pool.filter((q) => {
    const all = [q.content, ...q.options, q.explanation].join('\n').toLowerCase()
    return words.every(w => all.includes(w))
  })
})

watch([text, paper], () => {
  shown.value = STEP
  router.replace({ query: { ...(text.value.trim() && { q: text.value.trim() }), ...(paper.value && { paper: paper.value }) } })
})
</script>

<template>
  <div class="page">
    <h1>查題</h1>
    <LoadState>
      <div class="filters">
        <input v-model="text" class="input" type="search" placeholder="輸入關鍵字，用空白隔開多個字" aria-label="關鍵字">
        <select v-model="paper" class="input" aria-label="考卷">
          <option value="">所有考卷</option>
          <option v-for="p in bank.papers" :key="p.key" :value="p.key">{{ paperTitle(p) }}</option>
        </select>
      </div>
      <p class="muted small num count" role="status">{{ found.length ? `${found.length} 題，點開看選項和答案` : '找不到符合的題目，換個關鍵字試試。' }}</p>
      <ul v-if="found.length" class="sheet">
        <QuestionRow v-for="q in found.slice(0, shown)" :key="q.id" :question="q" />
      </ul>
      <p v-if="found.length > shown" class="more"><button class="btn" @click="shown += STEP">再顯示 {{ Math.min(STEP, found.length - shown) }} 題</button></p>
    </LoadState>
  </div>
</template>

<style scoped>
.filters { display: grid; grid-template-columns: 1fr 18rem; gap: .6rem; margin-top: 1.1rem; }
.count { margin: .8rem 0 .5rem; }
.more { margin-top: 1rem; text-align: center; }
@media (max-width: 40rem) { .filters { grid-template-columns: 1fr; } }
</style>
