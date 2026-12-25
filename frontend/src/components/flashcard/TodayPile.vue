<template>
  <!-- 第一張是封面，後面一張一題 -->
  <div class="pile">
    <Swiper :modules="[EffectCards]" effect="cards" :cards-effect="EFFECT" :simulate-touch="false" :speed="speed"
      focusable-elements="button" @swiper="swiper = $event" @slide-change="active = $event.activeIndex">
      <SwiperSlide key="cover">
        <div class="card cover" :class="{ photo }" @click="go(1)">
          <slot name="cover" />
        </div>
      </SwiperSlide>
      <SwiperSlide v-for="(card, i) in cards" :key="card.id">
        <article class="card question" :class="{ away: card.id === away }" @pointerdown="i + 1 === active && $emit('grab', $event, card)" @click="go(i + 2)">
          <p class="subject">{{ card.question.subject || card.question.category }}</p>
          <p class="content">{{ card.question.content }}</p>
          <button type="button" data-no-drag :tabindex="i + 1 === active ? 0 : -1" @click.stop="$emit('remove', card, $event)">移出今天</button>
        </article>
      </SwiperSlide>
    </Swiper>
  </div>
  <div v-if="cards.length" class="flip">
    <button type="button" aria-label="上一張" title="上一張" :disabled="active === 0" @click="go(active - 1)">
      <i class="bi bi-chevron-left" aria-hidden="true"></i>
    </button>
    <span role="status">{{ active ? `第 ${active} / ${cards.length} 張` : `翻翻看這 ${cards.length} 張` }}</span>
    <button type="button" aria-label="下一張" title="下一張" :disabled="active >= cards.length" @click="go(active + 1)">
      <i class="bi bi-chevron-right" aria-hidden="true"></i>
    </button>
  </div>
</template>

<script setup>
import { nextTick, ref, watch } from 'vue'
import { Swiper, SwiperSlide } from 'swiper/vue'
import { EffectCards } from 'swiper/modules'
import 'swiper/css'
import 'swiper/css/effect-cards'

const props = defineProps({
  cards: { type: Array, required: true },
  photo: { type: Boolean, default: false },
  // 正在被拿走的那張，先變淡
  away: { type: Number, default: null }
})
defineEmits(['grab', 'remove'])

const EFFECT = { perSlideOffset: 8, perSlideRotate: 2, rotate: true, slideShadows: false }
const speed = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 0 : 300

const swiper = ref(null)
const active = ref(0)
// 點一下翻下一張，最後一張再點就回到封面
const go = (index) => swiper.value.slideTo(index > props.cards.length ? 0 : index)

// 洗進新的卡片就回到封面看張數；拿走一張就停在原本的位置
watch(() => props.cards.length, async (count, before) => {
  await nextTick()
  swiper.value.update()
  swiper.value.slideTo(count > before ? 0 : Math.min(active.value, count))
})
</script>

<style scoped>
.pile {
  position: relative;
  min-width: 0;
}

.swiper {
  width: 100%;
  height: 240px;
  overflow: visible;
}

.swiper-slide {
  border-radius: 20px;
}

.card {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  height: 100%;
  overflow: hidden;
  padding: 24px 28px;
  border: 1px solid var(--border);
  border-radius: 20px;
  background: var(--surface);
  color: var(--text-primary);
  box-shadow: 0 10px 26px rgba(0, 0, 0, 0.12);
  cursor: pointer;
  user-select: none;
}

.cover {
  justify-content: flex-end;
}

.cover.photo {
  border-color: transparent;
  background: #1d2a3a;
  color: #fff;
}

.cover > :slotted(*) {
  position: relative;
  z-index: 1;
}

@media (hover: hover) {
  .question {
    cursor: grab;
  }
}

/* 只淡化文字，底色要留著，不然會透出後面幾張的字 */
.question.away > * {
  opacity: 0.3;
}

.subject {
  margin: 0 0 6px;
  color: var(--text-secondary);
  font-size: 14px;
}

.content {
  display: -webkit-box;
  margin: 0;
  overflow: hidden;
  font-size: 18px;
  line-height: 1.6;
  overflow-wrap: anywhere;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 4;
}

.question button {
  min-height: 44px;
  margin: auto 0 -10px -12px;
  padding: 0 12px;
  border: 0;
  border-radius: 10px;
  background: transparent;
  color: var(--primary-text);
  font: inherit;
  font-size: 15px;
  font-weight: 600;
  cursor: pointer;
}

.question button:hover {
  background: var(--primary-soft);
}

.flip {
  margin-top: 18px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  color: var(--text-primary);
  font-size: 15px;
  font-variant-numeric: tabular-nums;
}

.flip span {
  min-width: 120px;
  text-align: center;
}

.flip button {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--surface);
  color: var(--text-primary);
  font-size: 18px;
  cursor: pointer;
}

.flip button:hover:not(:disabled) {
  background: var(--primary-soft);
}

.flip button:disabled {
  opacity: 0.4;
  cursor: default;
}
</style>
