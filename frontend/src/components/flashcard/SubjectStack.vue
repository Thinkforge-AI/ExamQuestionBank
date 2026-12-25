<template>
  <!-- 上下疊的卡片：看過的疊在上面露出標題，後面的從下面露出來 -->
  <div class="subject-stack" :style="{ '--above': above, '--below': behind - above }">
    <Swiper :modules="[EffectCreative]" direction="vertical" effect="creative" :creative-effect="effect" :initial-slide="active" :loop="loop"
      :speed="speed" :simulate-touch="false" touch-release-on-edges centered-slides :loop-additional-slides="1" focusable-elements="button"
      @swiper="swiper = $event" @slide-change="active = $event.realIndex">
      <SwiperSlide v-for="(deck, i) in decks" :key="deck.name">
        <article class="deck" :class="{ photo: deck.photo, front: i === active, below: offset(i) > 0 }" @pointerdown="i === active && $emit('grab', $event, deck)"
          @click="onCard(i)">
          <CardPhoto v-if="deck.photo" :src="deck.photo" />
          <header>
            <h3>{{ deck.name }}</h3>
            <span>{{ deck.cards.length }} 張</span>
          </header>
          <!-- 疊在下面時只露出底部，所以標題在底部也放一份 -->
          <p class="foot-title" aria-hidden="true">{{ deck.name }}</p>
          <footer>
            <p>{{ deck.due ? `今天 ${deck.due} 張` : '今天沒有' }}</p>
            <button v-if="deck.due < deck.cards.length" type="button" data-no-drag :tabindex="i === active ? 0 : -1"
              @click.stop="$emit('add', deck, $event)">加進今天</button>
            <button type="button" class="main" data-no-drag :tabindex="i === active ? 0 : -1" @click.stop="$emit('practice', deck)">練習</button>
          </footer>
        </article>
      </SwiperSlide>
    </Swiper>

    <div v-if="decks.length > 1" class="move">
      <button type="button" aria-label="上一科" title="上一科" :disabled="!loop && active === 0" @click="swiper.slidePrev()">
        <i class="bi bi-chevron-up" aria-hidden="true"></i>
      </button>
      <span role="status" :aria-label="`${decks[active]?.name}，第 ${active + 1} 科，共 ${decks.length} 科`">{{ active + 1 }} / {{ decks.length }}</span>
      <button type="button" aria-label="下一科" title="下一科" :disabled="!loop && active === decks.length - 1" @click="swiper.slideNext()">
        <i class="bi bi-chevron-down" aria-hidden="true"></i>
      </button>
    </div>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import { Swiper, SwiperSlide } from 'swiper/vue'
import { EffectCreative } from 'swiper/modules'
import CardPhoto from '@/components/common/CardPhoto.vue'
import 'swiper/css'
import 'swiper/css/effect-creative'

const props = defineProps({
  // { name, cards, due, photo }
  decks: { type: Array, required: true }
})
const emit = defineEmits(['grab', 'add', 'open', 'practice'])

// 停在第幾科。從列表回來時要留在原本那科
const active = defineModel('active', { type: Number, default: 0 })

const PEEK = 46 // 疊在後面的卡片露出多少
// 五科以上可以一直轉，上下各露兩張。不到五科就全部露出來，總高度不變，位置跟著翻到哪裡走
const loop = computed(() => props.decks.length >= 5)
const behind = computed(() => (loop.value ? 4 : props.decks.length - 1))
const above = computed(() => (loop.value ? 2 : active.value))
const effect = computed(() => ({
  limitProgress: loop.value ? 2 : Math.max(1, behind.value),
  prev: { translate: [0, -PEEK, -50], rotate: [6, 0, 0], origin: 'top center' },
  next: { translate: [0, PEEK, -50], rotate: [-10, 0, 0], origin: 'bottom center' }
}))
// 這一科離最前面那張幾張，負的在上面
const offset = (i) => {
  const count = props.decks.length
  const distance = i - active.value
  if (!loop.value) return distance
  return ((distance + count + Math.floor(count / 2)) % count) - Math.floor(count / 2)
}
const speed = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 0 : 350

const swiper = ref(null)

// 點後面的卡片就翻到那一科，點最前面的就打開
const onCard = (i) => {
  if (i === active.value) emit('open', props.decks[i])
  else if (loop.value) swiper.value.slideToLoop(i)
  else swiper.value.slideTo(i)
}
</script>

<style scoped>
.subject-stack {
  --card: 212px;
  --peek: 46px;
  position: relative;
  /* 後面的卡片因為透視會小一點，扣掉差距才會和右邊對齊 */
  padding: calc(var(--above) * (var(--peek) - 5px)) 60px calc(var(--below) * var(--peek)) 0;
  transition: padding 0.35s ease;
}

.swiper {
  width: 100%;
  height: var(--card);
  overflow: visible;
}

/* centered-slides 是為了讓循環時上下都有卡片，但它在直向時會把整疊往右推半張 */
.swiper :deep(.swiper-wrapper) {
  transform: none !important;
}

.swiper-slide {
  border-radius: 20px;
}

.deck {
  position: relative;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  height: 100%;
  overflow: hidden;
  border: 1px solid var(--border-strong);
  border-radius: 20px;
  background: var(--surface);
  color: var(--text-primary);
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.18);
}

.deck.photo {
  border-color: rgba(255, 255, 255, 0.18);
  background: #1d2a3a;
  color: #fff;
}

/* 標題那一條在照片上也要看得清楚 */
.deck.photo::before,
.deck.photo::after {
  position: absolute;
  z-index: 1;
  right: 0;
  left: 0;
  height: 90px;
  content: '';
}

.deck.photo::before {
  top: 0;
  background: linear-gradient(rgba(10, 20, 34, 0.75), transparent);
}

.deck.photo::after {
  bottom: 0;
  background: linear-gradient(transparent, rgba(10, 20, 34, 0.75));
}

header,
footer,
.foot-title {
  position: relative;
  z-index: 2;
}

header {
  display: flex;
  align-items: center;
  gap: 16px;
  height: 46px;
  padding: 4px 22px 0;
}

h3 {
  flex: 1;
  min-width: 0;
  margin: 0;
  overflow: hidden;
  font-size: 17px;
  font-weight: 700;
  text-overflow: ellipsis;
  white-space: nowrap;
}

header span {
  font-size: 15px;
  white-space: nowrap;
}

/* 最前面那張地方大，名稱放大並可以換行 */
.front header {
  align-items: flex-start;
  height: auto;
  padding: 20px 22px 0;
}

.front h3 {
  display: -webkit-box;
  font-size: 22px;
  line-height: 1.4;
  white-space: normal;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

.front header span {
  line-height: 31px;
}

.foot-title {
  position: absolute;
  right: 22px;
  bottom: 0;
  left: 22px;
  margin: 0;
  overflow: hidden;
  font-size: 17px;
  font-weight: 700;
  line-height: 44px;
  text-overflow: ellipsis;
  white-space: nowrap;
  opacity: 0;
}

.below .foot-title {
  opacity: 1;
}

footer {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 0 22px 20px;
  opacity: 0;
  transition: opacity 0.2s;
}

.front footer {
  opacity: 1;
}

.deck {
  cursor: pointer;
  user-select: none;
}

@media (hover: hover) {
  .deck.front {
    cursor: grab;
  }
}

.deck:not(.front) footer {
  visibility: hidden;
}

footer p {
  flex: 1;
  margin: 0;
  font-size: 15px;
}

footer button {
  min-height: 44px;
  padding: 0 18px;
  border: 1px solid currentColor;
  border-radius: 11px;
  background: transparent;
  color: inherit;
  font: inherit;
  font-size: 15px;
  font-weight: 700;
  cursor: pointer;
}

footer .main {
  border-color: var(--primary);
  background: var(--primary);
  color: var(--on-primary);
}

.photo footer button {
  border-color: rgba(255, 255, 255, 0.6);
  background: rgba(10, 20, 34, 0.35);
}

.photo footer .main {
  border-color: #fff;
  background: #fff;
  color: #19212d;
}

.move {
  position: absolute;
  top: 50%;
  right: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  color: var(--text-secondary);
  font-size: 14px;
  font-variant-numeric: tabular-nums;
  transform: translateY(-50%);
}

.move button {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--surface);
  color: var(--text-primary);
  font-size: 17px;
  cursor: pointer;
}

.move button:hover:not(:disabled) {
  background: var(--surface-hover);
}

.move button:disabled {
  opacity: 0.4;
  cursor: default;
}

@media (prefers-reduced-motion: reduce) {
  .subject-stack,
  .move {
    transition: none;
  }
}

@media (max-width: 640px) {
  .subject-stack {
    padding-right: 0;
  }

  header,
  .front header,
  footer {
    padding-right: 18px;
    padding-left: 18px;
  }

  .front h3 {
    font-size: 20px;
  }

  .move {
    position: static;
    flex-direction: row;
    justify-content: center;
    gap: 16px;
    margin-top: calc(var(--below) * var(--peek) + 14px);
    transition: margin 0.35s ease;
    transform: none;
  }

  .subject-stack {
    padding-bottom: 0;
  }
}
</style>
