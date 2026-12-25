<template>
  <!-- 點進卡片：這個類科的科目 -->
  <section v-if="deck">
    <header class="deck-head">
      <button type="button" class="back" aria-label="回到所有考卷" title="回到所有考卷" @click="$emit('select', null)">
        <i class="bi bi-arrow-left" aria-hidden="true"></i>
      </button>
      <h1>{{ opened?.title || '找不到這組考卷' }}</h1>
      <div v-if="opened?.cards.length > 1" class="years" role="group" aria-label="年度">
        <button v-for="card in opened.cards" :key="card.year" type="button" :class="{ on: card === openedCard }"
          :aria-pressed="card === openedCard" @click="$emit('select', { deck: opened.title, year: card.year })">{{ card.year }} 年</button>
      </div>
      <span v-else-if="openedCard?.year" class="year">{{ openedCard.year }} 年</span>
    </header>
    <ul v-if="openedCard" class="panel">
      <li v-for="exam in openedCard.exams" :key="exam.key" @click="open(exam)">
        <div class="info">
          <div class="name">{{ exam.title }}</div>
          <div class="meta">
            <span>{{ exam.meta }}</span>
            <span v-if="exam.progress" class="progress" :class="{ open: exam.open }">
              <span class="bar" aria-hidden="true"><span :style="{ width: `${exam.percent}%` }"></span></span>
              {{ exam.progress }}
            </span>
          </div>
        </div>
        <button type="button" class="start" :class="{ main: exam.open }" :aria-label="`${exam.action}：${exam.title}`"
          @click.stop="open(exam)">{{ exam.action }}</button>
      </li>
    </ul>
  </section>

  <div v-else class="board">
    <section v-if="unfinished.length">
      <h2>沒寫完</h2>
      <div class="grid">
        <button v-for="exam in unfinished" :key="exam.key" type="button" class="card small" :class="{ photo: exam.photo }"
          @click="open(exam)">
          <CardPhoto v-if="exam.photo" :src="exam.photo" />
          <span class="badge">{{ exam.label }}</span>
          <span class="card-title">{{ exam.title }}</span>
          <span class="card-foot">
            <span>{{ exam.mode }}，已寫 {{ exam.done }} / {{ exam.total }} 題</span>
            <span class="go">繼續作答 <i class="bi bi-arrow-right" aria-hidden="true"></i></span>
          </span>
          <span class="card-bar" aria-hidden="true"><span :style="{ width: `${percent(exam.done, exam.total)}%` }"></span></span>
        </button>
      </div>
    </section>

    <!-- 每個類科一疊卡片，一個年度一張 -->
    <section v-if="decks.length">
      <h2>歷屆考卷</h2>
      <div class="grid">
        <div v-for="item in decks" :key="item.title" role="group" :aria-label="item.title">
          <Swiper :modules="[EffectCards]" effect="cards" :cards-effect="CARDS_EFFECT" :grab-cursor="item.cards.length > 1"
            :initial-slide="shown[item.title] || 0" focusable-elements="input" class="deck"
            @swiper="swipers[item.title] = $event" @slide-change="shown[item.title] = $event.activeIndex">
            <SwiperSlide v-for="(card, index) in item.cards" :key="card.year">
              <button type="button" class="card" :class="{ photo: card.photo }"
                :tabindex="index === (shown[item.title] || 0) ? 0 : -1" @pointerdown="pressedAt = $event.clientX"
                @click="openCard($event, item, card)">
                <CardPhoto v-if="card.photo" :src="card.photo" />
                <span v-if="card.year" class="badge">{{ card.year }} 年</span>
                <span class="card-title">{{ item.title }}</span>
                <span class="card-foot">
                  <span>{{ card.exams.length }} {{ card.year ? '科' : '份' }}</span>
                  <span v-if="card.done">寫過 {{ card.done }} 份</span>
                  <i class="bi bi-arrow-right go" aria-hidden="true"></i>
                </span>
              </button>
            </SwiperSlide>
          </Swiper>
          <div v-if="item.cards.length > 1" class="flip">
            <button type="button" aria-label="較新的年度" :disabled="!(shown[item.title] > 0)" @click="swipers[item.title].slidePrev()">
              <i class="bi bi-chevron-left" aria-hidden="true"></i>
            </button>
            <span aria-live="polite">{{ item.cards[shown[item.title] || 0].year }} 年</span>
            <button type="button" aria-label="較舊的年度" :disabled="(shown[item.title] || 0) >= item.cards.length - 1"
              @click="swipers[item.title].slideNext()">
              <i class="bi bi-chevron-right" aria-hidden="true"></i>
            </button>
          </div>
        </div>
      </div>
    </section>

    <section>
      <div class="section-head">
        <h2>自訂考卷</h2>
        <RouterLink v-if="custom.length" to="/user-exam">管理</RouterLink>
      </div>
      <div class="grid">
        <button type="button" class="card small add" @click="$emit('create')">
          <i class="bi bi-plus-lg" aria-hidden="true"></i>
          <span>自訂考卷</span>
        </button>
        <div v-for="exam in custom" :key="exam.id" class="own" :class="{ photo: exam.photo }">
          <button type="button" class="card small" :class="{ photo: exam.photo }" @click="$emit('open', exam.id)">
            <CardPhoto v-if="exam.photo" :src="exam.photo" />
            <span class="card-title">{{ exam.title }}</span>
            <span class="card-foot">
              <span>{{ exam.meta }}</span>
              <span v-if="exam.progress">{{ exam.progress }}</span>
              <i class="bi bi-arrow-right go" aria-hidden="true"></i>
            </span>
          </button>
          <ExamMenu class="own-menu" :exam="{ id: exam.id, name: exam.title }" :cover="covers.get(exam.id)"
            @deleted="$emit('deleted', exam)" @cover="(cover) => $emit('cover', { id: exam.id, cover })" />
        </div>
      </div>
    </section>
  </div>
</template>

<script setup>
import { computed, reactive } from 'vue'
import { Swiper, SwiperSlide } from 'swiper/vue'
import { EffectCards } from 'swiper/modules'
import CardPhoto from '@/components/common/CardPhoto.vue'
import ExamMenu from '@/components/exam/ExamMenu.vue'
import { coverSrc } from '@/lib/examCover'
import { examPhoto, parseExamName } from '@/lib/examName'
import 'swiper/css'
import 'swiper/css/effect-cards'

// 跟快閃卡同一種翻法
const CARDS_EFFECT = { perSlideOffset: 8, perSlideRotate: 2, rotate: true, slideShadows: false }
const OTHER = '其他考卷'

const props = defineProps({
  exams: { type: Array, required: true },
  // 自己建立或寫過的考卷，帶著成績和沒寫完的進度
  myExams: { type: Array, default: () => [] },
  // 申論考卷，見 lib/essay 的 groupPapers
  essays: { type: Array, default: () => [] },
  // 放了申論題的考卷：考卷 id 對到有幾題申論
  essayCounts: { type: Map, default: () => new Map() },
  // 自訂考卷的背景：考卷 id 對到背景，見 lib/examCover
  covers: { type: Map, default: () => new Map() },
  // 打開的是哪一疊、哪一年；沒有就顯示所有卡片
  deck: { type: String, default: '' },
  year: { type: Number, default: 0 }
})
const emit = defineEmits(['open', 'open-essay', 'select', 'create', 'deleted', 'cover'])

const open = ({ essay, id }) => emit(essay ? 'open-essay' : 'open', id)

const swipers = {}
const shown = reactive({}) // 每一疊翻到第幾張

// 拖曳翻卡片放開時也會觸發 click，移動過就不算點擊；用鍵盤按的 click 沒有位置（detail 是 0）
let pressedAt = 0
const openCard = (event, { title }, { year }) => {
  if (event.detail && Math.abs(event.clientX - pressedAt) > 8) return
  emit('select', { deck: title, year })
}

const percent = (part, whole) => (whole ? Math.round((part / whole) * 100) : 0)

// 沒寫完的優先顯示進度，寫過的顯示上次成績
const statusOf = (exam) => {
  const { open_attempt: attempt, last_result: result } = exam || {}
  if (attempt) {
    const { answered_count: done, question_count: total } = attempt
    return { open: true, action: '繼續作答', percent: percent(done, total), progress: `已寫 ${done} / ${total} 題` }
  }
  if (result) {
    const { correct_count: correct, total_count: total } = result
    return { action: '再做一次', percent: percent(correct, total), progress: `上次 ${correct} / ${total} 題（${percent(correct, total)}%）` }
  }
  return { action: '開始作答' }
}

const mine = computed(() => new Map(props.myExams.map((exam) => [exam.id, exam])))

const parseName = (name) => {
  const parsed = parseExamName(name)
  return { ...parsed, category: parsed.category || OTHER }
}

const describeCount = ({ id, question_count: total = 0 }) => {
  const essays = props.essayCounts.get(id) || 0
  if (!essays) return `${total} 題`
  return [total > essays && `${total - essays} 題選擇`, `${essays} 題申論`].filter(Boolean).join('、')
}

const toRow = (exam) => ({
  key: exam.id,
  id: exam.id,
  title: parseName(exam.name).title,
  meta: `${describeCount(exam)}，${exam.time_limit ? `${exam.time_limit} 分鐘` : '不限時'}`,
  ...statusOf(mine.value.get(exam.id))
})

// 寫了但還沒閱卷的算沒寫完；都閱卷過的顯示 AI 給的分數
const toEssayRow = (paper) => ({
  key: `essay-${paper.id}`,
  essay: true,
  id: paper.nextId,
  title: parseName(paper.name).title,
  meta: `${paper.count} 題申論，${paper.points} 分`,
  ...(paper.waiting
    ? { open: true, action: '繼續作答', percent: percent(paper.written, paper.count), progress: `已寫 ${paper.written} / ${paper.count} 題` }
    : paper.graded
      ? { action: paper.graded < paper.count ? '繼續作答' : '再看一次', percent: percent(paper.score, paper.gradedPoints), progress: `AI 評 ${paper.score} / ${paper.gradedPoints} 分` }
      : { action: '開始作答' })
})

// 一疊是一個類科，裡面一張卡片是一個年度，新的在前
const decks = computed(() => {
  const map = new Map()
  const add = (name, row) => {
    const { year, category } = parseName(name)
    if (!map.has(category)) map.set(category, new Map())
    const cards = map.get(category)
    if (!cards.has(year)) cards.set(year, [])
    cards.get(year).push(row)
  }
  props.exams.filter((exam) => exam.publish !== false).forEach((exam) => add(exam.name, toRow(exam)))
  props.essays.forEach((paper) => add(paper.name, toEssayRow(paper)))
  return [...map]
    .sort(([a], [b]) => (a === OTHER) - (b === OTHER) || a.localeCompare(b, 'zh-Hant'))
    .map(([title, cards]) => ({
      title,
      cards: [...cards].sort(([a], [b]) => b - a).map(([year, exams]) => ({
        year,
        photo: examPhoto(title, year),
        done: exams.filter((exam) => exam.progress && !exam.open).length,
        exams: exams.sort((a, b) => a.title.localeCompare(b.title, 'zh-Hant'))
      }))
    }))
})

// 沒公開的是自己組的考卷，照建立時間，新的在前
const custom = computed(() => props.exams.filter((exam) => exam.publish === false).map((exam) => ({
  ...toRow(exam),
  title: exam.name,
  photo: coverSrc(props.covers.get(exam.id))
})))

// 最近寫的排前面；照片跟它那一疊的卡片一樣
const unfinished = computed(() => {
  const names = new Map(props.exams.map((exam) => [exam.id, exam]))
  const exams = props.myExams
    .filter((exam) => exam.open_attempt)
    .sort((a, b) => new Date(b.open_attempt.updated_at || 0) - new Date(a.open_attempt.updated_at || 0))
    .map((exam) => {
      const { name, publish } = { ...exam, ...names.get(exam.id) }
      const own = publish === false
      const { year, category, title } = parseName(name)
      return {
        key: exam.id,
        id: exam.id,
        title: own ? name : title,
        label: own ? '自訂' : [category, year && `${year} 年`].filter(Boolean).join(' '),
        photo: own ? coverSrc(props.covers.get(exam.id)) : examPhoto(category, year),
        mode: exam.open_attempt.mode === 'practice' ? '練習' : '模擬考',
        done: exam.open_attempt.answered_count,
        total: exam.open_attempt.question_count
      }
    })
  const essays = props.essays.filter((paper) => paper.waiting).map((paper) => {
    const { year, category, title } = parseName(paper.name)
    return {
      key: `essay-${paper.id}`,
      essay: true,
      id: paper.nextId,
      title,
      label: [category, year && `${year} 年`].filter(Boolean).join(' '),
      photo: examPhoto(category, year),
      mode: '申論',
      done: paper.written,
      total: paper.count
    }
  })
  return [...exams, ...essays]
})

const opened = computed(() => decks.value.find((item) => item.title === props.deck))
const openedCard = computed(() => opened.value?.cards.find((card) => card.year === props.year) || opened.value?.cards[0])
</script>

<style scoped>
.board > section {
  margin: 20px 0 36px;
}

h2 {
  margin: 0 0 14px;
  color: var(--text-primary);
  font-size: 20px;
  font-weight: 700;
}

.section-head {
  display: flex;
  align-items: baseline;
  gap: 16px;
}

.section-head a {
  padding: 4px 0;
  color: var(--primary-text);
  font-size: 15px;
  font-weight: 600;
  text-decoration: none;
}

.section-head a:hover {
  text-decoration: underline;
}

.grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 24px 40px;
}

/* 後面的卡片要露出來 */
.deck {
  width: 100%;
  height: 230px;
  overflow: visible;
}

.deck :deep(.swiper-slide) {
  border-radius: 20px;
}

.card {
  --glow-a: #f0a35a;
  --glow-b: #ee7f9b;
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  width: 100%;
  height: 100%;
  overflow: hidden;
  padding: 24px;
  border: 1px solid color-mix(in srgb, var(--surface) 70%, var(--glow-a));
  border-radius: 20px;
  background: var(--surface);
  color: var(--text-primary);
  font: inherit;
  text-align: left;
  cursor: pointer;
  box-shadow: 0 10px 26px rgba(0, 0, 0, 0.1);
}

/* 模糊的背景畫在卡片裡面：翻卡片是 3D 效果，Chrome 在裡面不支援 backdrop-filter */
.card::before,
.card::after {
  position: absolute;
  border-radius: 50%;
  content: '';
  filter: blur(38px);
  opacity: 0.5;
  transition: opacity 0.2s;
}

.card::before {
  top: -30%;
  right: -12%;
  width: 72%;
  height: 100%;
  background: var(--glow-a);
}

.card::after {
  bottom: -45%;
  left: -14%;
  width: 66%;
  height: 90%;
  background: var(--glow-b);
}

.card:hover::before,
.card:hover::after {
  opacity: 0.65;
}

.card > * {
  position: relative;
  z-index: 1;
}

.card.small {
  height: 160px;
  padding: 20px;
}

.card.small .card-title {
  display: -webkit-box;
  overflow: hidden;
  font-size: 21px;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

/* 自己的考卷，右上角是選單 */
.own {
  position: relative;
}

.own.photo {
  color: #fff;
}

.own .card-title {
  padding-right: 48px;
}

.own-menu {
  position: absolute;
  z-index: 2;
  top: 10px;
  right: 10px;
}

.card.add {
  align-items: center;
  justify-content: center;
  gap: 8px;
  border: 2px dashed var(--border-strong, var(--border));
  background: transparent;
  color: var(--primary-text);
  font-size: 18px;
  font-weight: 700;
  box-shadow: none;
}

.card.add::before,
.card.add::after {
  display: none;
}

.card.add i {
  font-size: 28px;
}

.card.add:hover {
  border-color: var(--primary);
  background: var(--primary-soft);
}

/* 寫到哪裡，貼在卡片底邊 */
.card .card-bar {
  position: absolute;
  right: 0;
  bottom: 0;
  left: 0;
  height: 5px;
  background: color-mix(in srgb, currentColor 25%, transparent);
}

.card-bar span {
  display: block;
  height: 100%;
  background: currentColor;
}

/* 有照片的卡片，照片見 CardPhoto */
.card.photo {
  border-color: transparent;
  background: #1d2a3a;
  color: #fff;
}

.card.photo::before,
.card.photo::after {
  display: none;
}

.card.photo .badge {
  background: rgba(10, 20, 34, 0.5);
}

.badge {
  padding: 5px 14px;
  border-radius: 20px;
  background: color-mix(in srgb, var(--surface) 65%, transparent);
  color: inherit;
  font-size: 15px;
  font-weight: 700;
}

.card-title {
  margin: auto 0;
  font-size: 26px;
  font-weight: 700;
  line-height: 1.35;
}

.card-foot {
  display: flex;
  gap: 14px;
  width: 100%;
  font-size: 15px;
}

.card-foot .go {
  margin-left: auto;
  font-weight: 600;
  white-space: nowrap;
}

.card-foot i {
  font-size: 18px;
}

.flip {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  margin-top: 18px;
  color: var(--text-primary);
  font-size: 15px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.flip button,
.back {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 44px;
  height: 44px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--surface);
  color: var(--text-primary);
  font-size: 18px;
  cursor: pointer;
}

.flip button:hover:not(:disabled),
.back:hover {
  background: var(--primary-soft);
}

.flip button:disabled {
  opacity: 0.4;
  cursor: default;
}

/* 點進去之後 */
.deck-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  margin-bottom: 16px;
}

h1 {
  margin: 0;
  color: var(--text-primary);
  font-size: 22px;
  font-weight: 700;
}

.year {
  color: var(--text-secondary);
  font-size: 17px;
}

.years {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.years button {
  min-height: 40px;
  padding: 0 14px;
  border: 0;
  border-radius: 10px;
  background: transparent;
  color: var(--text-secondary);
  font-size: 15px;
  font-weight: 600;
  cursor: pointer;
}

.years button:hover,
.years button.on {
  background: var(--primary-soft);
  color: var(--primary-text);
}

.panel {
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
  gap: 16px;
  min-height: 80px;
  padding: 12px 20px;
  cursor: pointer;
}

li + li {
  border-top: 1px solid var(--border);
}

li:hover {
  background: var(--surface-muted);
}

.info {
  flex: 1;
  min-width: 0;
}

.name {
  color: var(--text-primary);
  font-size: 17px;
  font-weight: 600;
}

.meta {
  display: flex;
  flex-wrap: wrap;
  gap: 2px 16px;
  margin-top: 2px;
  color: var(--text-secondary);
  font-size: 14px;
}

.progress {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: auto;
  overflow: visible;
  background: none;
  font-size: inherit;
  white-space: nowrap;
}

.progress.open {
  color: var(--primary-text);
  font-weight: 600;
}

.bar {
  width: 56px;
  height: 4px;
  overflow: hidden;
  border-radius: 2px;
  background: var(--border);
}

.bar span {
  display: block;
  height: 100%;
  background: var(--primary);
}

.start {
  flex-shrink: 0;
  min-height: 40px;
  padding: 0 16px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--surface);
  color: var(--primary-text);
  font-size: 15px;
  font-weight: 600;
  cursor: pointer;
}

.start:hover {
  background: var(--primary-soft);
}

.start.main {
  border-color: transparent;
  background: var(--primary);
  color: var(--on-primary);
}

.start.main:hover {
  background: var(--primary-hover);
}

@media (max-width: 1024px) {
  .grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 640px) {
  .grid {
    grid-template-columns: minmax(0, 1fr);
    gap: 16px;
    /* 後面的卡片會往右露出一點 */
    padding-right: 12px;
  }

  .deck {
    height: 190px;
  }

  li {
    gap: 12px;
    padding-right: 14px;
    padding-left: 14px;
  }
}
</style>
