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
          :aria-pressed="card === openedCard" @click="$emit('select', { deck: opened.key, year: card.year })">{{ card.year }} 年</button>
      </div>
      <span v-else-if="openedCard?.year" class="year">{{ openedCard.year }} 年</span>
    </header>
    <ul v-if="openedCard" class="panel">
      <li v-for="exam in openedCard.exams" :key="exam.id" @click="$emit('open', exam.id)">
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
          @click.stop="$emit('open', exam.id)">{{ exam.action }}</button>
      </li>
    </ul>
  </section>

  <!-- 每個類科一疊卡片，一個年度一張 -->
  <div v-else class="decks">
    <section v-for="item in decks" :key="item.key" :class="{ mine: item.key === MINE }" :aria-label="item.title">
      <Swiper :modules="[EffectCards]" effect="cards" :cards-effect="CARDS_EFFECT" :grab-cursor="item.cards.length > 1"
        :initial-slide="shown[item.key] || 0" focusable-elements="input" class="deck" @swiper="swipers[item.key] = $event"
        @slide-change="shown[item.key] = $event.activeIndex">
        <SwiperSlide v-for="(card, index) in item.cards" :key="card.year">
          <button type="button" class="card" :class="{ photo: card.photo }"
            :tabindex="index === (shown[item.key] || 0) ? 0 : -1" @pointerdown="pressedAt = $event.clientX"
            @click="openCard($event, item, card)">
            <template v-if="card.photo">
              <img :src="card.photo" alt="" draggable="false">
              <img :src="card.photo" alt="" draggable="false" class="blurred">
            </template>
            <span v-if="card.year || item.key === MINE" class="badge">{{ card.year ? `${card.year} 年` : '自訂' }}</span>
            <span class="card-title">{{ item.title }}</span>
            <span class="card-foot">
              <span>{{ card.exams.length }} {{ item.key === MINE || item.key === OTHER ? '份' : '科' }}</span>
              <span v-if="card.status">{{ card.status }}</span>
              <i class="bi bi-arrow-right" aria-hidden="true"></i>
            </span>
          </button>
        </SwiperSlide>
      </Swiper>
      <div v-if="item.cards.length > 1" class="flip">
        <button type="button" aria-label="較新的年度" :disabled="!(shown[item.key] > 0)" @click="swipers[item.key].slidePrev()">
          <i class="bi bi-chevron-left" aria-hidden="true"></i>
        </button>
        <span aria-live="polite">{{ item.cards[shown[item.key] || 0].year }} 年</span>
        <button type="button" aria-label="較舊的年度" :disabled="(shown[item.key] || 0) >= item.cards.length - 1"
          @click="swipers[item.key].slideNext()">
          <i class="bi bi-chevron-right" aria-hidden="true"></i>
        </button>
      </div>
    </section>
  </div>
</template>

<script setup>
import { computed, reactive } from 'vue'
import { Swiper, SwiperSlide } from 'swiper/vue'
import { EffectCards } from 'swiper/modules'
import leader1 from '@/assets/exam-cards/leader-1.webp'
import leader2 from '@/assets/exam-cards/leader-2.webp'
import leader3 from '@/assets/exam-cards/leader-3.webp'
import guide1 from '@/assets/exam-cards/guide-1.webp'
import guide2 from '@/assets/exam-cards/guide-2.webp'
import guide3 from '@/assets/exam-cards/guide-3.webp'
import 'swiper/css'
import 'swiper/css/effect-cards'

// 跟快閃卡同一種翻法
const CARDS_EFFECT = { perSlideOffset: 8, perSlideRotate: 2, rotate: true, slideShadows: false }
const MINE = 'mine'
const OTHER = 'other'

// 卡片背景照片，每個年度輪流用一張。都來自 Pexels，可免費使用、不需標註（https://www.pexels.com/license/）：
// leader: 3939833、1547726、12720523；guide: 2873649（九份）、18477444（台北）、5656454（日月潭文武廟）
// 沒有對應照片的類科用漸層色塊
const PHOTOS = [
  { match: /領隊/, photos: [leader1, leader2, leader3] },
  { match: /導遊/, photos: [guide1, guide2, guide3] }
]

const props = defineProps({
  exams: { type: Array, required: true },
  // 自己建立或寫過的考卷，帶著成績和沒寫完的進度
  myExams: { type: Array, default: () => [] },
  // 打開的是哪一疊、哪一年；沒有就顯示所有卡片
  deck: { type: String, default: '' },
  year: { type: Number, default: 0 }
})
const emit = defineEmits(['open', 'select'])

const swipers = {}
const shown = reactive({}) // 每一疊翻到第幾張

// 拖曳翻卡片放開時也會觸發 click，移動過就不算點擊；用鍵盤按的 click 沒有位置（detail 是 0）
let pressedAt = 0
const openCard = (event, { key }, { year }) => {
  if (event.detail && Math.abs(event.clientX - pressedAt) > 8) return
  emit('select', { deck: key, year })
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

// 一疊是一個類科，裡面一張卡片是一個年度，新的在前。年度、類科和科目都寫在名稱裡，例如「114年 華語領隊人員-觀光資源概要」。
// 沒公開的是自己組的考卷，另外放最後
const decks = computed(() => {
  const mine = new Map(props.myExams.map((exam) => [exam.id, exam]))
  const map = new Map()
  for (const exam of props.exams) {
    const [, year, category, subject] = exam.name.match(/^\s*(\d{2,3})\s*年\s*(.+?)\s*[-－]\s*(.+)$/) || []
    const key = exam.publish === false ? MINE : category || OTHER
    const cardYear = category && key !== MINE ? Number(year) : 0
    if (!map.has(key)) map.set(key, new Map())
    const cards = map.get(key)
    if (!cards.has(cardYear)) cards.set(cardYear, [])
    cards.get(cardYear).push({
      id: exam.id,
      title: cardYear ? subject : exam.name,
      meta: `${exam.question_count || 0} 題，${exam.time_limit ? `${exam.time_limit} 分鐘` : '不限時'}`,
      ...statusOf(mine.get(exam.id))
    })
  }
  const rank = (key) => [OTHER, MINE].indexOf(key)
  return [...map].sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b, 'zh-Hant')).map(([key, cards]) => ({
    key,
    title: { [MINE]: '我的考卷', [OTHER]: '其他考卷' }[key] || key,
    cards: [...cards].sort(([a], [b]) => b - a).map(([year, exams], index) => {
      const open = exams.filter((exam) => exam.open).length
      const done = exams.filter((exam) => exam.progress && !exam.open).length
      const photos = PHOTOS.find(({ match }) => match.test(key))?.photos
      return {
        year,
        photo: photos?.[index % photos.length],
        status: open ? `${open} 份還沒寫完` : done ? `寫過 ${done} 份` : '',
        // 自己的考卷照原本的順序（新的在前），歷屆的照科目名稱
        exams: key === MINE ? exams : exams.sort((a, b) => a.title.localeCompare(b.title, 'zh-Hant'))
      }
    })
  }))
})

const opened = computed(() => decks.value.find((item) => item.key === props.deck))
const openedCard = computed(() => opened.value?.cards.find((card) => card.year === props.year) || opened.value?.cards[0])
</script>

<style scoped>
.decks {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 32px 40px;
  margin-top: 20px;
}

/* 每一疊的顏色 */
.decks section {
  --glow-a: #4a8ff0;
  --glow-b: #2fc2b4;
}

.decks section:nth-child(even) {
  --glow-a: #8a74f5;
  --glow-b: #4a9df0;
}

.decks section.mine {
  --glow-a: #f0a35a;
  --glow-b: #ee7f9b;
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

/* 有照片的卡片：右上清楚，往左下有字的地方漸漸模糊變暗 */
.card.photo {
  border-color: transparent;
  background: #1d2a3a;
  color: #fff;
}

.card.photo::before {
  display: none;
}

.card.photo::after {
  inset: 0;
  width: auto;
  height: auto;
  border-radius: 0;
  background: linear-gradient(to top right, rgba(10, 20, 34, 0.82), rgba(10, 20, 34, 0.4) 50%, rgba(10, 20, 34, 0.05));
  filter: none;
  opacity: 1;
}

.card.photo:hover::after {
  opacity: 0.88;
}

.card img {
  position: absolute;
  z-index: 0;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.card img.blurred {
  filter: blur(9px);
  transform: scale(1.08);
  -webkit-mask-image: linear-gradient(to top right, #000 45%, transparent 78%);
  mask-image: linear-gradient(to top right, #000 45%, transparent 78%);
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

.card-foot i {
  margin-left: auto;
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
  .decks {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 640px) {
  .decks {
    grid-template-columns: minmax(0, 1fr);
    gap: 24px;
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
