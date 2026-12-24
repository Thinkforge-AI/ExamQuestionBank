<script setup>
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { auth } from '@/lib/auth'
import { bank } from '@/lib/bank'
import { records, loadRecords } from '@/lib/records'
import { dropSession } from '@/lib/progress'
import { formatClock } from '@/lib/questions'
import LoadState from '@/components/LoadState.vue'
import PageBand from '@/components/PageBand.vue'
import QuestionRow from '@/components/QuestionRow.vue'

const route = useRoute()
const router = useRouter()
const tab = computed(() => ['saved', 'results'].includes(route.query.tab) ? route.query.tab : 'wrong')

const wrong = computed(() => [...records.wrong]
  .filter(([id, w]) => !w.reviewed && bank.byId.has(id))
  .sort((a, b) => b[1].at.localeCompare(a[1].at))
  .map(([id, w]) => ({ q: bank.byId.get(id), note: w.count > 1 ? `錯過 ${w.count} 次` : '' })))
const saved = computed(() => [...records.saved].filter(id => bank.byId.has(id)).map(id => ({ q: bank.byId.get(id), note: '' })))
const list = computed(() => tab.value === 'wrong' ? wrong.value : saved.value)

const tabs = computed(() => [
  { id: 'wrong', label: `錯題 ${wrong.value.length}` },
  { id: 'saved', label: `收藏 ${saved.value.length}` },
  { id: 'results', label: '計時考成績' }
])

function practice() {
  const set = `@${tab.value}`
  dropSession('practice', set)
  router.push(`/practice/${set}`)
}
const day = (iso) => new Date(iso).toLocaleDateString('zh-TW', { year: 'numeric', month: 'numeric', day: 'numeric' })
</script>

<template>
  <PageBand v-if="auth.user" title="複習" about="答錯的、收藏的，還有每次計時考的成績。" />
  <div class="page">
    <div v-if="!auth.user" class="sheet empty">
      <h1>登入後就能複習</h1>
      <p class="muted">答錯的題目會自動收進錯題本，計時考的成績也會留下來。</p>
      <router-link class="btn primary" :to="{ path: '/login', query: { next: '/review' } }">登入</router-link>
    </div>
    <LoadState v-else>
      <div v-if="records.error" class="empty" role="alert">
        <p>複習紀錄載入失敗，請檢查網路。</p>
        <button class="btn" @click="loadRecords">重新載入</button>
      </div>
      <p v-else-if="!records.loaded" class="empty muted" role="status">載入紀錄中…</p>
      <template v-else>
        <div class="page-head">
          <div class="chips" role="group" aria-label="複習內容">
            <button v-for="t in tabs" :key="t.id" class="chip num" :aria-pressed="tab === t.id" @click="router.replace({ query: t.id === 'wrong' ? {} : { tab: t.id } })">{{ t.label }}</button>
          </div>
        </div>

        <template v-if="tab === 'results'">
          <ul v-if="records.results.length" class="sheet results">
            <li v-for="r in records.results" :key="r.id">
              <div>
                <strong>{{ r.exam_name }}</strong>
                <span class="muted small num">{{ day(r.completed_at) }} · 答對 {{ r.correct_count }} / {{ r.total_count }}{{ r.duration_seconds ? ` · 用時 ${formatClock(r.duration_seconds)}` : '' }}</span>
              </div>
              <span class="points num">{{ Math.round(r.score) }} 分</span>
            </li>
          </ul>
          <p v-else class="sheet empty muted">還沒有計時考的成績。</p>
        </template>

        <template v-else>
          <div v-if="list.length" class="lead">
            <p class="muted">{{ tab === 'wrong' ? '再練一次，答對的題目會自動移出錯題本。' : '你在練習或查題時收藏的題目。' }}</p>
            <button class="btn primary" @click="practice">練習這 {{ list.length }} 題</button>
          </div>
          <ul v-if="list.length" class="sheet">
            <QuestionRow v-for="item in list" :key="item.q.id" :question="item.q" :note="item.note" />
          </ul>
          <p v-else class="sheet empty muted">{{ tab === 'wrong' ? '沒有待複習的錯題。' : '還沒有收藏題目。' }}</p>
        </template>
      </template>
    </LoadState>
  </div>
</template>

<style scoped>
.lead { display: flex; flex-wrap: wrap; gap: .75rem 1rem; align-items: center; justify-content: space-between; margin-bottom: 1rem; }
.results li { display: flex; align-items: center; justify-content: space-between; gap: 1rem; padding: .85rem 1.1rem; }
.results li + li { border-top: 1px solid var(--line); }
.results li > div { display: grid; }
.points { font-size: 1.25rem; font-weight: 700; white-space: nowrap; }
</style>
