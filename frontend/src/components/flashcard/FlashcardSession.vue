<template>
  <div class="session">
    <header>
      <button type="button" class="back" aria-label="回到快閃卡" title="回到快閃卡" @click="$emit('exit')">
        <i class="bi bi-arrow-left" aria-hidden="true"></i>
      </button>
      <h1>{{ practice ? '練習' : '複習' }}</h1>
      <span v-if="!finished" class="count">{{ index + 1 }} / {{ cards.length }}</span>
      <span class="bar" aria-hidden="true"><span :style="{ width: `${(index / cards.length) * 100}%` }"></span></span>
    </header>

    <section v-if="finished" ref="cardEl" class="card done" tabindex="-1">
      <h2>{{ practice ? '練習完了' : '複習完了' }}</h2>
      <p v-if="practice">看完 {{ cards.length }} 張，不影響複習的日期。</p>
      <p v-else>{{ cards.length }} 張裡記得 {{ cards.length - forgotten.length }} 張<template v-if="forgotten.length">，忘記的 {{ forgotten.length }} 張明天會再出現</template>。</p>
      <div class="done-actions">
        <button v-if="forgotten.length" type="button" @click="$emit('practice', forgotten)">再看忘記的 {{ forgotten.length }} 張</button>
        <button type="button" class="main" @click="$emit('exit')">回到快閃卡</button>
      </div>
    </section>

    <template v-else>
      <!-- 後面露出來的是還沒看的卡片 -->
      <div class="stack" :class="`left-${Math.min(2, cards.length - index - 1)}`">
        <Transition name="deal" mode="out-in">
          <section :key="card.id" ref="cardEl" class="card" tabindex="-1" :aria-label="`第 ${index + 1} 張`">
            <p class="subject">{{ subject }}</p>
            <p class="content">{{ card.question.content }}</p>

            <div v-if="card.question.options.length" class="options">
              <button v-for="(option, i) in card.question.options" :key="option.id" type="button" :disabled="revealed"
                :class="{ right: revealed && option.is_correct, wrong: revealed && picked === option.id && !option.is_correct }"
                @click="reveal(option.id)">
                <span class="letter">{{ LETTERS[i] }}</span>
                <span class="option-text">{{ option.content }}</span>
                <i v-if="revealed && option.is_correct" class="bi bi-check-lg" aria-label="正確答案"></i>
                <i v-else-if="revealed && picked === option.id" class="bi bi-x-lg" aria-label="你選的"></i>
              </button>
            </div>

            <div v-if="revealed && (card.question.explanation || !card.question.options.length)" class="explanation">
              <h2>解析</h2>
              <p>{{ card.question.explanation || '這題沒有答案和解析。' }}</p>
            </div>
          </section>
        </Transition>
      </div>

      <footer>
        <p v-if="error" class="error" role="alert">{{ error }}</p>
        <p v-if="revealed && result" class="result" role="status">{{ result }}</p>
        <div class="actions">
          <button v-if="practice" type="button" :disabled="index === 0" @click="go(-1)">上一張</button>
          <button v-if="!revealed" type="button" class="main" @click="reveal()">看答案</button>
          <button v-else-if="practice" type="button" class="main" @click="go(1)">{{ last ? '完成' : '下一張' }}</button>
          <template v-else>
            <button v-for="choice in RATINGS" :key="choice.rating" type="button" :disabled="saving"
              :class="{ main: choice.rating === suggested }" @click="rate(choice.rating)">
              {{ choice.label }}<small>{{ inDays(nextInterval(card, choice.rating)) }}再看</small>
            </button>
          </template>
        </div>
      </footer>
    </template>
  </div>
</template>

<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref } from 'vue'
import flashcardService from '@/services/flashcardService'
import { FORGOT, inDays, nextInterval, REMEMBERED } from '@/lib/flashcards'

const props = defineProps({
  cards: { type: Array, required: true },
  // 練習：只看卡片，不記錄、不改複習日期
  practice: { type: Boolean, default: false }
})
const emit = defineEmits(['exit', 'practice'])

const LETTERS = 'ABCDEFGHIJ'
const RATINGS = [
  { rating: FORGOT, label: '忘記了' },
  { rating: REMEMBERED, label: '記得' }
]

const index = ref(0)
const revealed = ref(false)
const picked = ref(null)
const saving = ref(false)
const error = ref('')
const forgotten = ref([])
const cardEl = ref(null)

const card = computed(() => props.cards[index.value])
const finished = computed(() => index.value >= props.cards.length)
const last = computed(() => index.value === props.cards.length - 1)
const subject = computed(() => [card.value.question.category, card.value.question.subject].filter(Boolean).join('，'))
const right = computed(() => card.value.question.options.some(({ id, is_correct: ok }) => ok && id === picked.value))
const result = computed(() => (picked.value === null ? '' : right.value ? '答對了' : '答錯了'))
// 選錯的時候先幫他選「忘記了」，但還是由他決定
const suggested = computed(() => (picked.value !== null && !right.value ? FORGOT : REMEMBERED))

const reveal = (optionId = null) => {
  picked.value = optionId
  revealed.value = true
}

const go = async (step) => {
  index.value += step
  revealed.value = false
  picked.value = null
  error.value = ''
  window.scrollTo({ top: 0 })
  await nextTick()
  cardEl.value?.focus({ preventScroll: true })
}

const rate = async (rating) => {
  if (saving.value) return
  saving.value = true
  error.value = ''
  try {
    await flashcardService.reviewFlashcard(card.value.id, rating)
    if (rating === FORGOT) forgotten.value.push(card.value)
    await go(1)
  } catch (e) {
    console.error('記錄複習失敗:', e)
    error.value = '沒有存到，請再按一次'
  } finally {
    saving.value = false
  }
}

// 空白鍵看答案，1 忘記了、2 記得；練習時用左右鍵翻
const onKey = (e) => {
  if (finished.value || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
  const onButton = e.target.closest?.('button, a, input')
  if (e.key === ' ' && !revealed.value && !onButton) reveal()
  else if (props.practice && e.key === 'ArrowRight') go(1)
  else if (props.practice && e.key === 'ArrowLeft' && index.value > 0) go(-1)
  else if (!props.practice && revealed.value && (e.key === '1' || e.key === '2')) rate(RATINGS[e.key - 1].rating)
  else return
  e.preventDefault()
}

onMounted(() => {
  window.addEventListener('keydown', onKey)
  window.scrollTo({ top: 0 })
  cardEl.value?.focus({ preventScroll: true })
})
onUnmounted(() => window.removeEventListener('keydown', onKey))
</script>

<style scoped>
.session {
  display: flex;
  flex-direction: column;
  max-width: 760px;
  min-height: calc(100vh - var(--header-height, 64px));
  margin: 0 auto;
  padding: 20px 20px 0;
}

header {
  position: relative;
  display: flex;
  align-items: center;
  gap: 12px;
  padding-bottom: 16px;
}

h1 {
  margin: 0;
  color: var(--text-primary);
  font-size: 20px;
  font-weight: 700;
}

.back {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  margin-left: -12px;
  border: 0;
  border-radius: 10px;
  background: transparent;
  color: var(--text-primary);
  font-size: 20px;
  cursor: pointer;
}

.back:hover {
  background: var(--surface-hover);
}

.count {
  margin-left: auto;
  color: var(--text-secondary);
  font-size: 15px;
  font-variant-numeric: tabular-nums;
}

.bar {
  position: absolute;
  right: 0;
  bottom: 0;
  left: 0;
  height: 4px;
  overflow: hidden;
  border-radius: 2px;
  background: var(--border);
}

.bar span {
  display: block;
  height: 100%;
  border-radius: 2px;
  background: var(--primary);
  transition: width 0.25s;
}

.stack {
  position: relative;
  margin: 28px 0 40px;
}

.stack::before,
.stack::after {
  position: absolute;
  inset: 0;
  border: 1px solid var(--border);
  border-radius: 20px;
  background: var(--surface);
  content: '';
  transition: opacity 0.2s;
}

.stack::before {
  inset: 0 40px;
  transform: translateY(20px);
}

.stack::after {
  inset: 0 20px;
  transform: translateY(10px);
}

.left-0::before,
.left-0::after,
.left-1::before {
  opacity: 0;
}

.card {
  position: relative;
  z-index: 1;
  padding: 28px 32px 32px;
  border: 1px solid var(--border);
  border-radius: 20px;
  outline: 0;
  background: var(--surface);
  color: var(--text-primary);
  box-shadow: var(--shadow-elegant);
}

.subject {
  margin: 0 0 12px;
  color: var(--text-secondary);
  font-size: 14px;
}

.content {
  margin: 0;
  font-size: 20px;
  line-height: 1.75;
  overflow-wrap: anywhere;
  white-space: pre-line;
}

.options {
  display: grid;
  gap: 10px;
  margin-top: 24px;
}

.options button {
  display: flex;
  align-items: baseline;
  gap: 12px;
  min-height: 52px;
  padding: 12px 16px;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: transparent;
  color: var(--text-primary);
  font: inherit;
  font-size: 16px;
  line-height: 1.6;
  text-align: left;
  cursor: pointer;
}

.options button:hover:not(:disabled) {
  border-color: var(--primary);
  background: var(--primary-soft);
}

.options button:disabled {
  cursor: default;
}

.letter {
  color: var(--text-secondary);
  font-weight: 700;
}

.option-text {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}

.options .right {
  border-color: var(--success);
  background: var(--success-soft);
}

.options .wrong {
  border-color: var(--danger);
  background: var(--danger-soft);
}

.right i,
.right .letter {
  color: var(--success);
}

.wrong i,
.wrong .letter {
  color: var(--danger);
}

.explanation {
  margin-top: 24px;
  padding-top: 20px;
  border-top: 1px solid var(--border);
}

.explanation h2 {
  margin: 0 0 6px;
  font-size: 16px;
  font-weight: 700;
}

.explanation p {
  margin: 0;
  font-size: 16px;
  line-height: 1.8;
  overflow-wrap: anywhere;
  white-space: pre-line;
}

/* 題目再長，按鈕都留在畫面底部 */
footer {
  position: sticky;
  z-index: 2;
  bottom: 0;
  margin: auto -20px 0;
  padding: 14px 20px 20px;
  background: var(--bg-page);
}

.actions {
  display: flex;
  justify-content: center;
  gap: 12px;
}

.actions button,
.done-actions button {
  min-height: 48px;
  padding: 6px 24px;
  border: 1px solid var(--border-strong);
  border-radius: 12px;
  background: var(--surface);
  color: var(--text-primary);
  font: inherit;
  font-size: 16px;
  font-weight: 600;
  line-height: 1.35;
  cursor: pointer;
}

.actions button {
  flex: 0 1 200px;
}

.actions small {
  display: block;
  font-size: 13px;
  font-weight: 400;
}

.actions button:hover:not(:disabled),
.done-actions button:hover {
  background: var(--surface-hover);
}

.actions .main,
.done-actions .main {
  border-color: var(--primary);
  background: var(--primary);
  color: var(--on-primary);
}

.actions .main:hover:not(:disabled),
.done-actions .main:hover {
  background: var(--primary-hover);
}

.actions button:disabled {
  opacity: 0.5;
  cursor: default;
}

.result,
.error {
  margin: 0 0 10px;
  color: var(--text-primary);
  font-size: 15px;
  font-weight: 600;
  text-align: center;
}

.error {
  color: var(--danger);
}

.done {
  margin-top: 28px;
}

.done h2 {
  margin: 0 0 8px;
  font-size: 24px;
  font-weight: 700;
}

.done p {
  margin: 0;
  color: var(--text-secondary);
  font-size: 16px;
}

.done-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  margin-top: 24px;
}

.deal-leave-active,
.deal-enter-active {
  transition: opacity 0.14s ease, transform 0.14s ease;
}

.deal-leave-to {
  opacity: 0;
  transform: translateX(-32px) rotate(-2deg);
}

.deal-enter-from {
  opacity: 0;
  transform: translateY(10px) scale(0.97);
}

@media (prefers-reduced-motion: reduce) {
  .deal-leave-active,
  .deal-enter-active,
  .bar span {
    transition: none;
  }
}

@media (max-width: 640px) {
  .session {
    padding: 12px 16px 0;
  }

  .stack {
    margin-top: 20px;
  }

  .card {
    padding: 20px 18px 22px;
  }

  .content {
    font-size: 18px;
  }

  footer {
    margin: auto -16px 0;
    padding: 12px 16px 16px;
  }

  .actions button {
    flex: 1;
  }

  .done-actions button {
    width: 100%;
  }
}
</style>
