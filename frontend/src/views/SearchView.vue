<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { bank } from '@/lib/bank'
import { paperTitle } from '@/lib/questions'
import LoadState from '@/components/LoadState.vue'
import PageBand from '@/components/PageBand.vue'
import QuestionRow from '@/components/QuestionRow.vue'

const STEP = 30
const route = useRoute()
const router = useRouter()
const text = ref(String(route.query.q || ''))
const paper = ref(String(route.query.paper || ''))
const tag = ref(Number(route.query.tag) || 0)
const shown = ref(STEP)

const found = computed(() => {
  const words = text.value.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const pool = (bank.papers.find(p => p.key === paper.value)?.questions || bank.questions).filter(q => !tag.value || q.tags.some(t => t.id === tag.value))
  if (!words.length) return pool
  return pool.filter((q) => {
    const all = [q.content, ...q.options, q.explanation].join('\n').toLowerCase()
    return words.every(w => all.includes(w))
  })
})

watch([text, paper, tag], () => {
  shown.value = STEP
  router.replace({ query: { ...(text.value.trim() && { q: text.value.trim() }), ...(paper.value && { paper: paper.value }), ...(tag.value && { tag: tag.value }) } })
})
</script>

<template>
  <PageBand title="查題" :about="`在 ${bank.questions.length || ''} 題裡找關鍵字，點開就看得到答案。`" />
  <div class="page">
    <LoadState>
      <div class="filters">
        <input v-model="text" class="input" type="search" placeholder="輸入關鍵字，用空白隔開多個字" aria-label="關鍵字">
        <select v-model="paper" class="input" aria-label="考卷">
          <option value="">所有考卷</option>
          <option v-for="p in bank.papers" :key="p.key" :value="p.key">{{ paperTitle(p) }}</option>
        </select>
        <select v-if="bank.tags.length" v-model.number="tag" class="input" aria-label="標籤">
          <option :value="0">所有標籤</option>
          <option v-for="t in bank.tags" :key="t.id" :value="t.id">{{ t.name }}（{{ t.count }}）</option>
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
.filters { display: grid; grid-template-columns: repeat(auto-fit, minmax(13rem, 1fr)); gap: .6rem; }
.count { margin: .8rem 0 .5rem; }
.more { margin-top: 1rem; text-align: center; }
@media (max-width: 40rem) { .filters { grid-template-columns: 1fr; } }
</style>
