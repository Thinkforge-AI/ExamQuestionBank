<template>
  <section class="results-breakdown" role="region" aria-labelledby="breakdown-title">
    <header class="breakdown-header">
      <h2 id="breakdown-title">{{ title }}</h2>
      <div v-if="missed.length" class="filter" role="group" aria-label="要看哪些題目">
        <button type="button" :class="{ on: !showAll }" :aria-pressed="!showAll" @click="showAll = false">沒答對 {{ missed.length }}</button>
        <button type="button" :class="{ on: showAll }" :aria-pressed="showAll" @click="showAll = true">全部 {{ results.details.length }}</button>
      </div>
      <span v-else class="all-right">全部答對了</span>
    </header>
    <ol>
      <li v-for="detail in shown" :key="detail.questionId" class="question-item" :class="statusOf(detail)">
        <span class="number">{{ detail.number }}</span>
        <div class="body">
          <p class="question-text">{{ detail.question }}</p>
          <dl>
            <div class="mine">
              <dt>你的答案</dt>
              <dd>
                <i v-if="detail.userAnswer" class="bi" :class="detail.isCorrect ? 'bi-check-lg' : 'bi-x-lg'" aria-hidden="true"></i>
                {{ detail.userAnswer || '未作答' }}
              </dd>
            </div>
            <div v-if="!detail.isCorrect" class="answer">
              <dt>正確答案</dt>
              <dd><i class="bi bi-check-lg" aria-hidden="true"></i>{{ detail.correctAnswer }}</dd>
            </div>
          </dl>
        </div>
      </li>
    </ol>
  </section>
</template>

<script setup>
import { computed, ref } from 'vue'

const props = defineProps({
  // details: [{ questionId, number, question, isCorrect, userAnswer（沒作答是 null）, correctAnswer }]
  results: { type: Object, required: true },
  title: { type: String, default: '作答檢討' }
})

// 預設只列沒答對的；全對就全部列出來
const showAll = ref(false)
const missed = computed(() => props.results.details.filter((detail) => !detail.isCorrect))
const shown = computed(() => (showAll.value || !missed.value.length ? props.results.details : missed.value))

const statusOf = ({ isCorrect, userAnswer }) => (isCorrect ? 'correct' : userAnswer ? 'incorrect' : 'unanswered')
</script>

<style scoped>
.breakdown-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 14px;
}

h2 {
  margin: 0;
  color: var(--text-primary);
  font-size: 20px;
  font-weight: 700;
}

.all-right {
  color: var(--success);
  font-weight: 600;
}

.filter {
  display: flex;
  gap: 4px;
}

.filter button {
  min-height: 40px;
  padding: 0 14px;
  border: 0;
  border-radius: 10px;
  background: transparent;
  color: var(--text-secondary);
  font: inherit;
  font-size: 15px;
  font-weight: 600;
  cursor: pointer;
}

.filter button:hover,
.filter button.on {
  background: var(--primary-soft);
  color: var(--primary-text);
}

ol {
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
  gap: 16px;
  padding: 20px;
}

li + li {
  border-top: 1px solid var(--border);
}

.number {
  flex-shrink: 0;
  min-width: 28px;
  color: var(--text-muted);
  font-size: 16px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  line-height: 1.7;
}

.body {
  flex: 1;
  min-width: 0;
}

.question-text {
  margin: 0 0 12px;
  color: var(--text-primary);
  font-size: 16px;
  line-height: 1.7;
}

dl {
  display: grid;
  gap: 6px;
  margin: 0;
  font-size: 15px;
}

dl div {
  display: flex;
  gap: 12px;
}

dt {
  flex-shrink: 0;
  width: 4.5em;
  color: var(--text-secondary);
  font-weight: 400;
}

dd {
  margin: 0;
  font-weight: 600;
}

dd i {
  margin-right: 4px;
}

.correct .mine dd,
.answer dd {
  color: var(--success);
}

.incorrect .mine dd {
  color: var(--danger);
}

.unanswered .mine dd {
  color: var(--text-muted);
}

@media (max-width: 640px) {
  li {
    gap: 8px;
    padding: 16px;
  }
}
</style>
