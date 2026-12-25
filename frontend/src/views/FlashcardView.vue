<template>
  <FlashcardSession v-if="session" :key="session.key" :cards="session.cards" :practice="session.practice" @exit="exit"
    @practice="(list) => start(list, true)" />

  <div v-else class="page">
    <header v-if="opened" class="page-head">
      <RouterLink class="back" to="/flashcard" aria-label="回到快閃卡" title="回到快閃卡"><i class="bi bi-arrow-left" aria-hidden="true"></i></RouterLink>
      <h1>{{ opened }}</h1>
    </header>
    <h1 v-else>快閃卡</h1>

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
      <template v-if="!opened">
        <div class="desk">
          <section ref="pileEl" class="today" aria-label="今天的牌堆">
            <TodayPile :cards="dueCards" :photo="!!photo" :photos="photos" :away="away ?? (drag?.item.leaving ? drag.item.cards[0].id : null)" @grab="(e, card) => grab(e, { ...cardItem(card), leaving: true })"
              @remove="(card, e) => removeToday(cardItem(card), pointOf(e))">
              <template #cover>
                <CardPhoto v-if="photo" :src="photo" />
                <h2>{{ dueCards.length ? `今天要複習 ${dueCards.length} 張` : '今天沒有要複習的了' }}</h2>
                <p>{{ dueCards.length ? `一共 ${cards.length} 張，已掌握 ${mastered} 張` : `${inDays(nextBatch.days)}有 ${nextBatch.count} 張要複習` }}</p>
                <button v-if="dueCards.length" type="button" class="main" @click.stop="start(shuffled(dueCards))">開始複習</button>
                <button v-else type="button" class="main" @click.stop="start(shuffled(cards), true)">先練習全部</button>
              </template>
            </TodayPile>
          </section>
          <!-- 只有滑鼠能拖，觸控裝置不顯示，改用卡片上的按鈕 -->
          <div ref="dropEl" class="drop" :class="{ ready: drag, over: drag?.over }" aria-hidden="true">
            <i class="bi" :class="drag?.item.leaving ? 'bi-box-arrow-right' : 'bi-shuffle'"></i>
            <p v-if="drag?.item.leaving">{{ drag.over ? '放開就移出今天' : '拖到這裡，今天就不複習這題' }}</p>
            <p v-else-if="drag">{{ drag.over ? '放開就洗進今天的牌堆' : '拖到這裡，今天一起複習' }}</p>
            <p v-else>把下面的卡片拖過來，洗進今天的牌堆<br>把左邊的題目拖過來，移出今天</p>
          </div>
        </div>

        <section>
          <header class="list-head">
            <h2>我的卡片</h2>
            <RouterLink class="text" :to="{ query: { subject: ALL } }">看全部 {{ cards.length }} 張</RouterLink>
          </header>
          <div ref="mineEl" class="mine">
            <SubjectStack v-model:active="activeDeck" :decks="decks" @grab="(e, deck) => grab(e, deckItem(deck))"
              @add="(deck, e) => addToday(deckItem(deck), pointOf(e))" @open="openDeck" @practice="(deck) => start(deck.cards, true)" />
            <SubjectCards v-if="frontDeck" :deck="frontDeck" @grab="(e, card) => grab(e, cardItem(card))"
              @add="(card, e) => addToday(cardItem(card), pointOf(e))" @open="openDeck(frontDeck)" @practice="(card) => start(from(frontDeck.cards, card), true)" />
          </div>
        </section>
      </template>

      <section v-else>
        <header class="list-head">
          <div class="statuses" role="group" aria-label="狀態">
            <button v-for="option in statusOptions" :key="option.key" type="button" :class="{ on: status === option.key }"
              :aria-pressed="status === option.key" @click="setStatus(option.key)">{{ option.label }} {{ option.count }}</button>
          </div>
          <button type="button" class="text" @click="toggleSelecting">{{ selecting ? '完成' : '選取' }}</button>
          <button v-if="!selecting" type="button" class="outline" :disabled="!shown.length" @click="start(shown, true)">練習這 {{ shown.length }} 張</button>
        </header>

        <p v-if="!shown.length" class="note">沒有符合的卡片。</p>
        <ul v-else class="list">
          <li v-for="card in shown.slice(0, limit)" :key="card.id" :class="{ picked: selected.has(card.id) }">
            <label v-if="selecting" class="row">
              <input type="checkbox" :checked="selected.has(card.id)" @change="toggle(card.id)">
              <CardRow :card="card" />
            </label>
            <template v-else>
              <button type="button" class="row" @click="start(from(shown, card), true)"><CardRow :card="card" /></button>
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

    <!-- 跟著游標的卡片 -->
    <div v-if="drag" class="ghost" :class="{ over: drag.over, many: drag.item.cards.length > 1 }" :style="{ left: `${drag.x}px`, top: `${drag.y}px` }" aria-hidden="true">
      <strong>{{ drag.item.title }}</strong>
      <span v-if="drag.item.cards.length > 1">{{ drag.item.cards.length }} 張</span>
    </div>

    <div v-if="notice" class="notice" role="status">
      <span>{{ notice.text }}</span>
      <button v-if="notice.undo" type="button" class="text" @click="notice.undo()">復原</button>
    </div>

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
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AppDialog from '@/components/common/AppDialog.vue'
import CardPhoto from '@/components/common/CardPhoto.vue'
import CardRow from '@/components/flashcard/CardRow.vue'
import FlashcardSession from '@/components/flashcard/FlashcardSession.vue'
import SubjectCards from '@/components/flashcard/SubjectCards.vue'
import SubjectStack from '@/components/flashcard/SubjectStack.vue'
import TodayPile from '@/components/flashcard/TodayPile.vue'
import { useCardDrag } from '@/composables/useCardDrag'
import flashcardService from '@/services/flashcardService'
import { examPhoto } from '@/lib/examName'
import { daysUntil, inDays, isDue, shuffled, STATUSES, statusOf, today } from '@/lib/flashcards'
import { dateAfterRemoval, rememberDates } from '@/lib/movedCards'
import { flyBack, shuffleInto } from '@/lib/shuffleInto'

const PAGE = 20
const ALL = '全部卡片'
const OTHER = '其他'

const route = useRoute()
const router = useRouter()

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
const mastered = computed(() => cards.value.filter((card) => statusOf(card) === 'mastered').length)
// 今天沒有要複習的時候，告訴他下一次是什麼時候
const nextBatch = computed(() => {
  const date = cards.value.map((card) => card.next_review_date).sort()[0]
  return { days: daysUntil(date), count: cards.value.filter((card) => card.next_review_date === date).length }
})
const photoOf = ({ question }, n) => examPhoto(`${question.category || ''} ${question.subject || ''}`, n)
const photo = computed(() => {
  const card = dueCards.value[0] || cards.value[0]
  return photoOf(card, card.question.year || 0)
})

// 一科一疊。順序不看今天要複習幾張，洗牌的時候才不會跳來跳去
const subjectOf = ({ question }) => question.subject || OTHER
const decks = computed(() => {
  const groups = new Map()
  for (const card of cards.value) groups.set(subjectOf(card), [...(groups.get(subjectOf(card)) || []), card])
  return [...groups].map(([name, list]) => ({ name, cards: list, due: list.filter((card) => isDue(card)).length }))
    .sort((a, b) => a.name.localeCompare(b.name, 'zh-Hant'))
    // 同類科的照片輪流用，相鄰的才不會一樣
    .map((deck, i) => ({ ...deck, photo: photoOf(deck.cards[0], i) }))
})
// 牌堆裡的題目和下面同一科用同一張照片
const photos = computed(() => new Map(decks.value.flatMap((deck) => (deck.photo ? deck.cards.map((card) => [card.id, deck.photo]) : []))))
const activeDeck = ref(0)
const frontDeck = computed(() => decks.value[activeDeck.value])
const openDeck = (deck) => router.push({ query: { subject: deck.name } })
// 從這一張開始，繞一圈看完
const from = (list, card) => {
  const i = list.indexOf(card)
  return [...list.slice(i), ...list.slice(0, i)]
}

// 網址記著打開哪一科，瀏覽器的上一頁才能用
const opened = computed(() => {
  const name = route.query.subject
  return name === ALL || decks.value.some((deck) => deck.name === name) ? name : ''
})
const inSubject = computed(() => (opened.value === ALL ? cards.value : cards.value.filter((card) => subjectOf(card) === opened.value)))

const status = ref('all')
const limit = ref(PAGE)
const statusOptions = computed(() => [
  { key: 'all', label: '全部', count: inSubject.value.length },
  ...STATUSES.map((option) => ({ ...option, count: inSubject.value.filter((card) => statusOf(card) === option.key).length }))
])
const shown = computed(() => inSubject.value.filter((card) => status.value === 'all' || statusOf(card) === status.value))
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

watch(opened, () => {
  setStatus('all')
  selecting.value = false
  window.scrollTo({ top: 0 })
})

const session = ref(null)
let sessions = 0
let reviewed = false // 複習過就要重新載入日期，就算後來又接著練習忘記的
const start = (list, practice = false) => {
  reviewed ||= !practice
  notice.value = null // 複習過就不能再復原日期
  session.value = { key: ++sessions, cards: [...list], practice }
}
const exit = () => {
  session.value = null
  if (reviewed) load()
  reviewed = false
}

// 把卡片洗進今天的牌堆：下次複習改成今天，明天再來也還在
const pileEl = ref(null)
const dropEl = ref(null)
const mineEl = ref(null)
const notice = ref(null)
let noticeTimer = 0
const notify = (text, undo) => {
  clearTimeout(noticeTimer)
  notice.value = { text, undo }
  noticeTimer = setTimeout(() => { notice.value = null }, 7000)
}
onUnmounted(() => clearTimeout(noticeTimer))

const deckItem = (deck) => ({ title: deck.name, cards: deck.cards, photo: deck.photo })
const cardItem = (card) => ({ title: card.question.content, cards: [card], photo: frontDeck.value.photo })
const pointOf = (e) => {
  const { left, top, width, height } = e.currentTarget?.getBoundingClientRect() || e.target.getBoundingClientRect()
  return { x: left + width / 2, y: top + height / 2 }
}

const setDates = (dates) => {
  cards.value = cards.value.map((card) => (dates.has(card.id) ? { ...card, next_review_date: dates.get(card.id) } : card))
}
const addToday = async ({ cards: list, photo: image }, point) => {
  const added = list.filter((card) => !isDue(card))
  if (!added.length) {
    notify('已經在今天的牌堆裡了')
    return
  }
  const old = new Map(added.map(({ id, next_review_date: date }) => [id, date]))
  try {
    await Promise.all([
      flashcardService.reschedule([...old.keys()], today()),
      shuffleInto(pileEl.value, point, { count: added.length, photo: image })
    ])
    setDates(new Map(added.map(({ id }) => [id, today()])))
    rememberDates(old)
    notify(`${added.length} 張洗進今天的牌堆`, () => restore(old))
  } catch (e) {
    console.error('加進今天失敗:', e)
    notify('沒有加進去，請再試一次')
  }
}
// 只移出今天的牌堆，卡片和進度都還在
const away = ref(null)
const removeToday = async ({ cards: [card] }, point) => {
  if (away.value) return
  away.value = card.id
  const date = dateAfterRemoval(card.id)
  try {
    await Promise.all([flashcardService.reschedule([card.id], date), flyBack(mineEl.value, point, card.question.content)])
    setDates(new Map([[card.id, date]]))
    notify(`移出今天，${inDays(daysUntil(date))}再複習`, () => restore(new Map([[card.id, card.next_review_date]])))
  } catch (e) {
    console.error('移出今天失敗:', e)
    notify('沒有移出，請再試一次')
  } finally {
    away.value = null
  }
}
const restore = async (old) => {
  notice.value = null
  const byDate = new Map([...new Set(old.values())].map((date) => [date, [...old.keys()].filter((id) => old.get(id) === date)]))
  try {
    await Promise.all([...byDate].map(([date, ids]) => flashcardService.reschedule(ids, date)))
    setDates(old)
  } catch (e) {
    console.error('復原失敗:', e)
    notify('沒有復原，請再試一次', () => restore(old))
  }
}

// 洗進來時牌堆本身也收，不用瞄準右邊那一格
const isOver = (x, y, item) => [dropEl.value, !item.leaving && pileEl.value].some((el) => {
  const box = el && el.getBoundingClientRect()
  return box && x >= box.left && x <= box.right && y >= box.top && y <= box.bottom
})
const { drag, start: grab } = useCardDrag({ isOver, onDrop: (item, point) => (item.leaving ? removeToday : addToday)(item, point) })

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
    activeDeck.value = Math.max(0, Math.min(activeDeck.value, decks.value.length - 1))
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
  overflow-x: clip; /* 手機上，牌堆兩側露出來的卡片會超出畫面 */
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

.page-head {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 20px;
}

.page-head h1 {
  margin: 0;
}

.back {
  display: grid;
  flex-shrink: 0;
  place-items: center;
  width: 44px;
  height: 44px;
  margin-left: -12px;
  border-radius: 10px;
  color: var(--text-primary);
  font-size: 20px;
}

.back:hover {
  background: var(--surface-hover);
}

/* 上面是今天的牌堆和放卡片的地方，下面是各科 */
.desk,
.mine {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 40px;
}

.desk {
  margin-bottom: 32px;
}

.drop {
  height: 240px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  border: 2px dashed var(--border);
  border-radius: 20px;
  color: var(--text-secondary);
  font-size: 16px;
  transition: border-color 0.15s, background-color 0.15s, color 0.15s;
}

.drop i {
  font-size: 26px;
}

.drop p {
  margin: 0;
  line-height: 1.8;
  text-align: center;
}

.drop.ready {
  border-color: var(--primary);
  color: var(--primary-text);
}

.drop.over {
  background: var(--primary-soft);
}

.ghost {
  position: fixed;
  z-index: 70;
  display: flex;
  align-items: baseline;
  gap: 12px;
  width: 260px;
  padding: 18px 20px;
  border: 1px solid var(--border-strong);
  border-radius: 14px;
  background: var(--surface-raised);
  color: var(--text-primary);
  box-shadow: 0 16px 40px rgba(0, 0, 0, 0.3);
  font-size: 15px;
  pointer-events: none;
  transform: translate(-50%, -50%) rotate(-3deg);
}

.ghost.many {
  box-shadow: 5px 5px 0 -1px var(--surface-hover), 6px 6px 0 -1px var(--border-strong), 0 16px 40px rgba(0, 0, 0, 0.3);
}

.ghost.over {
  border-color: var(--primary);
}

.ghost strong {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.notice {
  position: fixed;
  z-index: 80;
  bottom: 24px;
  left: 50%;
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 52px;
  padding: 4px 20px;
  border: 1px solid var(--border);
  border-radius: 14px;
  background: var(--surface-raised);
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.2);
  white-space: nowrap;
  transform: translateX(-50%);
}

a.text {
  display: inline-flex;
  align-items: center;
  font-size: 15px;
  text-decoration: none;
}

a.text:hover {
  text-decoration: underline;
}

/* 牌堆和下面的翻頁鈕，右邊的虛線區只跟牌堆一樣高 */
.today {
  min-width: 0;
}

.today h2 {
  font-size: 28px;
}

.today p {
  margin: 6px 0 18px;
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

.today :deep(.photo) .main {
  background: #fff;
  color: #19212d;
}

.today :deep(.photo) .main:hover {
  background: #e4e9f0;
}

.list-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  min-height: 44px;
  margin-bottom: 14px;
}

.list-head h2,
.list-head .statuses {
  margin-right: auto;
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

@media (max-width: 900px) {
  .desk,
  .mine {
    grid-template-columns: minmax(0, 1fr);
    gap: 24px;
  }
}

@media (hover: none), (max-width: 900px) {
  .drop {
    display: none;
  }
}

@media (max-width: 640px) {
  .page {
    padding: 20px 16px 64px;
  }

  .today h2 {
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
