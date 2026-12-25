<template>
  <FlashcardSession v-if="session" :key="session.key" :cards="session.cards" :practice="session.practice" @exit="exit"
    @practice="(list) => start(list, true)" />

  <div v-else class="page">
    <h1>快閃卡</h1>

    <p v-if="loading" class="note" role="status">載入中…</p>
    <div v-else-if="failed" class="note">
      <p>快閃卡載入失敗。</p>
      <button type="button" class="outline" @click="load">再試一次</button>
    </div>

    <div v-else-if="!cards.length" class="empty">
      <h2>還沒有快閃卡</h2>
      <p>在錯題本或收藏裡，按題目旁邊的卡片圖示就能加進來。模擬考交卷後，也能把答錯的題目一次做成快閃卡。</p>
      <div class="links">
        <RouterLink class="outline" to="/practice?tab=wrong">打開錯題本</RouterLink>
        <RouterLink class="outline" to="/practice?tab=bookmarks">打開收藏</RouterLink>
      </div>
    </div>

    <template v-else>
      <!-- 今天的一疊 -->
      <section class="today" :class="[`left-${Math.min(2, dueCards.length - 1)}`, { photo }]">
        <div class="top-card">
          <CardPhoto v-if="photo" :src="photo" />
          <h2>{{ dueCards.length ? `今天要複習 ${dueCards.length} 張` : '今天的都複習完了' }}</h2>
          <p>{{ dueCards.length ? `一共 ${cards.length} 張，已掌握 ${counts.mastered} 張` : `${inDays(nextBatch.days)}有 ${nextBatch.count} 張要複習` }}</p>
          <button v-if="dueCards.length" type="button" class="main" @click="start(dueCards)">開始複習</button>
          <button v-else type="button" class="main" @click="start(cards, true)">先練習全部</button>
        </div>
      </section>

      <section>
        <header class="list-head">
          <h2>我的卡片</h2>
          <button type="button" class="text" @click="toggleSelecting">{{ selecting ? '完成' : '選取' }}</button>
          <button v-if="!selecting" type="button" class="outline" :disabled="!shown.length" @click="start(shown, true)">練習這 {{ shown.length }} 張</button>
        </header>

        <div class="filters">
          <div class="statuses" role="group" aria-label="狀態">
            <button v-for="option in statusOptions" :key="option.key" type="button" :class="{ on: status === option.key }"
              :aria-pressed="status === option.key" @click="setStatus(option.key)">{{ option.label }} {{ option.count }}</button>
          </div>
          <select v-if="subjects.length > 1" v-model="subject" aria-label="科目" @change="resetList">
            <option value="">全部科目</option>
            <option v-for="name in subjects" :key="name">{{ name }}</option>
          </select>
        </div>

        <p v-if="!shown.length" class="note">沒有符合的卡片。</p>
        <ul v-else class="list">
          <li v-for="(card, i) in shown.slice(0, limit)" :key="card.id" :class="{ picked: selected.has(card.id) }">
            <label v-if="selecting" class="row">
              <input type="checkbox" :checked="selected.has(card.id)" @change="toggle(card.id)">
              <CardRow :card="card" />
            </label>
            <template v-else>
              <button type="button" class="row" @click="start([...shown.slice(i), ...shown.slice(0, i)], true)"><CardRow :card="card" /></button>
              <button type="button" class="remove" aria-label="刪除這張" title="刪除" @click="askDelete([card.id])">
                <i class="bi bi-trash" aria-hidden="true"></i>
              </button>
            </template>
          </li>
        </ul>
        <button v-if="shown.length > limit" type="button" class="outline more" @click="limit += PAGE">再看 {{ Math.min(PAGE, shown.length - limit) }} 張</button>
      </section>

      <div v-if="selecting" class="selection">
        <span role="status">已選 {{ selected.size }} 張</span>
        <button type="button" class="text" @click="toggleAll">{{ allSelected ? '全部不選' : '全選' }}</button>
        <button type="button" class="outline" :disabled="!selected.size" @click="start(selectedCards, true)">練習</button>
        <button type="button" class="outline danger" :disabled="!selected.size" @click="askDelete([...selected])">刪除</button>
      </div>
    </template>

    <AppDialog v-if="deleting" :title="deleting.length > 1 ? `刪除 ${deleting.length} 張快閃卡？` : '刪除這張快閃卡？'" :error="deleteError"
      alert @close="closeDelete">
      <p>複習進度會一起刪掉，不能復原。題目本身還留在題庫。</p>
      <template #actions>
        <button type="button" @click="closeDelete">取消</button>
        <button type="button" class="danger" :disabled="busy" @click="remove">{{ busy ? '刪除中…' : '刪除' }}</button>
      </template>
    </AppDialog>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import AppDialog from '@/components/common/AppDialog.vue'
import CardPhoto from '@/components/common/CardPhoto.vue'
import CardRow from '@/components/flashcard/CardRow.vue'
import FlashcardSession from '@/components/flashcard/FlashcardSession.vue'
import flashcardService from '@/services/flashcardService'
import { examPhoto } from '@/lib/examName'
import { daysUntil, inDays, isDue, STATUSES, statusOf } from '@/lib/flashcards'

const PAGE = 20

const cards = ref([])
const loading = ref(true)
const failed = ref(false)

const load = async () => {
  failed.value = false
  try {
    cards.value = await flashcardService.getCards()
  } catch (e) {
    console.error('載入快閃卡失敗:', e)
    failed.value = true
  } finally {
    loading.value = false
  }
}
onMounted(load)

const dueCards = computed(() => cards.value.filter((card) => isDue(card)))
const counts = computed(() => Object.fromEntries(
  STATUSES.map(({ key }) => [key, cards.value.filter((card) => statusOf(card) === key).length])
))
// 今天沒有要複習的時候，告訴他下一次是什麼時候。卡片已經照日期排好
const nextBatch = computed(() => {
  const date = cards.value[0].next_review_date
  return { days: daysUntil(date), count: cards.value.filter((card) => card.next_review_date === date).length }
})
const photo = computed(() => {
  const { category, year } = (dueCards.value[0] || cards.value[0]).question
  return examPhoto(category || '', year || 0)
})

const status = ref('all')
const subject = ref('')
const limit = ref(PAGE)
const statusOptions = computed(() => [
  { key: 'all', label: '全部', count: cards.value.length },
  ...STATUSES.map((option) => ({ ...option, count: counts.value[option.key] }))
])
const subjects = computed(() => [...new Set(cards.value.map(({ question }) => question.subject).filter(Boolean))])
const shown = computed(() => cards.value.filter((card) =>
  (status.value === 'all' || statusOf(card) === status.value) && (!subject.value || card.question.subject === subject.value)
))
// 換篩選就取消選取，才不會刪到看不見的卡片
const resetList = () => {
  limit.value = PAGE
  selected.value = new Set()
}
const setStatus = (key) => {
  status.value = key
  resetList()
}

const selecting = ref(false)
const selected = ref(new Set())
const selectedCards = computed(() => cards.value.filter(({ id }) => selected.value.has(id)))
const allSelected = computed(() => shown.value.length > 0 && selected.value.size === shown.value.length)
const toggleSelecting = () => {
  selecting.value = !selecting.value
  selected.value = new Set()
}
const toggle = (id) => {
  const next = new Set(selected.value)
  if (!next.delete(id)) next.add(id)
  selected.value = next
}
const toggleAll = () => {
  selected.value = new Set(allSelected.value ? [] : shown.value.map(({ id }) => id))
}

const session = ref(null)
let sessions = 0
let reviewed = false // 複習過就要重新載入日期，就算後來又接著練習忘記的
const start = (list, practice = false) => {
  reviewed ||= !practice
  session.value = { key: ++sessions, cards: [...list], practice }
}
const exit = () => {
  session.value = null
  if (reviewed) load()
  reviewed = false
}

const deleting = ref(null)
const deleteError = ref('')
const busy = ref(false)
const askDelete = (ids) => {
  deleteError.value = ''
  deleting.value = ids
}
const closeDelete = () => {
  if (!busy.value) deleting.value = null
}
const remove = async () => {
  busy.value = true
  deleteError.value = ''
  const ids = new Set(deleting.value)
  try {
    await flashcardService.deleteFlashcards([...ids])
    cards.value = cards.value.filter(({ id }) => !ids.has(id))
    if (!subjects.value.includes(subject.value)) subject.value = ''
    selected.value = new Set()
    selecting.value = false
    deleting.value = null
  } catch (e) {
    console.error('刪除快閃卡失敗:', e)
    deleteError.value = '沒有刪掉，請再試一次'
  } finally {
    busy.value = false
  }
}
</script>

<style scoped>
.page {
  max-width: 1200px;
  margin: 0 auto;
  padding: 28px 20px 80px;
  color: var(--text-primary);
}

h1 {
  margin: 0 0 20px;
  font-size: 28px;
  font-weight: 700;
}

h2 {
  margin: 0;
  font-size: 20px;
  font-weight: 700;
}

button,
select,
.outline {
  font: inherit;
  font-size: 15px;
}

button {
  cursor: pointer;
}

button:disabled {
  opacity: 0.5;
  cursor: default;
}

.note {
  color: var(--text-secondary);
}

.empty {
  max-width: 560px;
}

.empty p {
  margin: 8px 0 20px;
  color: var(--text-secondary);
  line-height: 1.8;
}

.links {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}

.outline {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  padding: 0 18px;
  border: 1px solid var(--border-strong);
  border-radius: 10px;
  background: var(--surface);
  color: var(--text-primary);
  font-weight: 600;
  text-decoration: none;
}

.outline:hover:not(:disabled) {
  background: var(--surface-hover);
}

.outline.danger {
  border-color: var(--danger);
  color: var(--danger);
}

.text {
  min-height: 44px;
  padding: 0 10px;
  border: 0;
  background: transparent;
  color: var(--primary-text);
  font-weight: 600;
}

/* 今天的一疊：和考卷頁的卡片同一種樣子，後面露出幾張代表還有幾張 */
.today {
  position: relative;
  max-width: 560px;
  margin-bottom: 56px;
}

.today::before,
.today::after {
  position: absolute;
  inset: 0;
  border: 1px solid var(--border);
  border-radius: 20px;
  background: var(--surface);
  content: '';
}

.today.photo::before,
.today.photo::after {
  border-color: transparent;
  background: #33475f;
}

.today::before {
  inset: 0 36px;
  transform: translateY(20px);
}

.today.photo::before {
  background: #4b6078;
}

.today::after {
  inset: 0 18px;
  transform: translateY(10px);
}

.left--1::before,
.left--1::after,
.left-0::before,
.left-0::after,
.left-1::before {
  display: none;
}

.top-card {
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  justify-content: flex-end;
  min-height: 230px;
  overflow: hidden;
  padding: 28px;
  border: 1px solid var(--border);
  border-radius: 20px;
  background: var(--surface);
  box-shadow: var(--shadow-elegant);
}

.photo .top-card {
  border-color: transparent;
  background: #1d2a3a;
  color: #fff;
}

.top-card > * {
  position: relative;
  z-index: 1;
}

.top-card h2 {
  font-size: 28px;
}

.top-card p {
  margin: 6px 0 20px;
  font-size: 16px;
}

.main {
  min-height: 48px;
  padding: 0 28px;
  border: 0;
  border-radius: 12px;
  background: var(--primary);
  color: var(--on-primary);
  font-size: 16px;
  font-weight: 700;
}

.main:hover {
  background: var(--primary-hover);
}

.photo .main {
  background: #fff;
  color: #19212d;
}

.photo .main:hover {
  background: #e4e9f0;
}

.list-head {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
}

.list-head h2 {
  margin-right: auto;
}

.filters {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  margin-bottom: 14px;
}

.statuses {
  display: flex;
  padding: 4px;
  border-radius: 12px;
  background: var(--surface-muted);
}

.statuses button {
  min-height: 40px;
  padding: 0 14px;
  border: 0;
  border-radius: 9px;
  background: transparent;
  color: var(--text-secondary);
  white-space: nowrap;
}

.statuses .on {
  background: var(--surface-raised);
  color: var(--text-primary);
  font-weight: 600;
  box-shadow: var(--shadow);
}

select {
  max-width: 100%;
  min-height: 48px;
  padding: 0 36px 0 14px;
  border: 1px solid var(--border);
  border-radius: 12px;
  background-color: var(--surface);
  color: var(--text-primary);
}

.list {
  overflow: hidden;
  margin: 0;
  padding: 0;
  border: 1px solid var(--border);
  border-radius: 14px;
  background: var(--surface);
  list-style: none;
}

li {
  display: flex;
  align-items: center;
}

li + li {
  border-top: 1px solid var(--border);
}

li:hover {
  background: var(--surface-muted);
}

li.picked {
  background: var(--primary-soft);
}

.row {
  display: flex;
  flex: 1;
  align-items: center;
  gap: 16px;
  min-width: 0;
  margin: 0;
  padding: 16px 20px;
  border: 0;
  background: transparent;
  color: inherit;
  text-align: left;
  cursor: pointer;
}

.row input {
  flex-shrink: 0;
  width: 20px;
  height: 20px;
  accent-color: var(--primary);
}

.remove {
  display: grid;
  flex-shrink: 0;
  place-items: center;
  width: 44px;
  height: 44px;
  margin-right: 12px;
  border: 0;
  border-radius: 10px;
  background: transparent;
  color: var(--text-secondary);
  font-size: 17px;
}

.remove:hover {
  background: var(--danger-soft);
  color: var(--danger);
}

/* 有滑鼠的時候，移到那一列才出現 */
@media (hover: hover) {
  .remove {
    opacity: 0;
  }

  li:hover .remove,
  .remove:focus-visible {
    opacity: 1;
  }
}

.more {
  margin: 16px auto 0;
  display: flex;
}

.selection {
  position: sticky;
  z-index: 5;
  bottom: 16px;
  display: flex;
  align-items: center;
  gap: 8px;
  width: fit-content;
  max-width: 100%;
  margin: 20px auto 0;
  padding: 10px 12px 10px 20px;
  border: 1px solid var(--border);
  border-radius: 14px;
  background: var(--surface-raised);
  box-shadow: var(--shadow-elegant);
  white-space: nowrap;
}

@media (max-width: 640px) {
  .page {
    padding: 20px 16px 64px;
  }

  .top-card {
    min-height: 210px;
    padding: 22px;
  }

  .top-card h2 {
    font-size: 24px;
  }

  .statuses {
    width: 100%;
  }

  .statuses button {
    flex: 1;
    padding: 0 4px;
    font-size: 14px;
  }

  select {
    width: 100%;
  }

  .row {
    padding: 14px 4px 14px 16px;
  }

  .remove {
    margin-right: 4px;
  }

  .selection {
    gap: 4px;
    width: 100%;
    padding: 8px 8px 8px 14px;
    font-size: 14px;
  }

  .selection .text {
    margin-right: auto;
    padding: 0 6px;
  }

  .selection .outline {
    padding: 0 14px;
  }
}
</style>
