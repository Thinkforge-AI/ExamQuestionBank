<template>
  <nav class="question-navigator" role="navigation" aria-labelledby="navigator-title">
    <h3 id="navigator-title" class="navigator-title">題號</h3>
    <div v-for="group in groups" :key="group.name" class="question-group" role="group" :aria-label="group.name || '題號'">
      <h4 v-if="group.name">{{ group.name }}</h4>
      <div class="question-grid">
        <button
          v-for="({ question, index }, i) in group.items"
          :key="question.id"
          type="button"
          class="question-button"
          :class="[stateOf(index), { current: index === currentIndex, flagged: flaggedQuestions.has(index) }]"
          :aria-label="labelOf(index, i + 1, group.name)"
          :aria-current="index === currentIndex ? 'step' : undefined"
          @click="$emit('navigate-to', index)"
        >
          {{ i + 1 }}
        </button>
      </div>
    </div>
    <div class="navigator-legend" aria-hidden="true">
      <span v-for="state in legend" :key="state"><i class="legend-dot" :class="state"></i>{{ STATES[state] }}</span>
    </div>
  </nav>
</template>

<script setup>
import { computed } from 'vue'

const STATES = { answered: '已作答', right: '答對', wrong: '答錯', unanswered: '未作答', flagged: '已標記' }

const props = defineProps({
  // essay 是申論題，自己一區、題號從 1 開始
  questions: { type: Array, required: true },
  currentIndex: { type: Number, required: true },
  answeredQuestions: { type: Set, required: true },
  flaggedQuestions: { type: Set, default: () => new Set() },
  // 練習：答對的題目位置，給了就標出對錯。模擬考不給，只標有沒有作答
  rightQuestions: { type: Set, default: null }
})
defineEmits(['navigate-to'])

const groups = computed(() => {
  const items = props.questions.map((question, index) => ({ question, index }))
  const essays = items.filter(({ question }) => question.essay)
  if (!essays.length) return [{ name: '', items }]
  return [{ name: '選擇題', items: items.filter(({ question }) => !question.essay) }, { name: '申論題', items: essays }]
    .filter((group) => group.items.length)
})

// 申論題沒有對錯，只標有沒有作答
const legend = computed(() => {
  const essays = props.questions.filter((question) => question.essay).length
  const judged = props.rightQuestions && essays < props.questions.length
  return [...(judged ? ['right', 'wrong'] : []), ...(essays || !judged ? ['answered'] : []), 'unanswered', 'flagged']
})

const stateOf = (index) => {
  if (!props.answeredQuestions.has(index)) return 'unanswered'
  if (!props.rightQuestions || props.questions[index].essay) return 'answered'
  return props.rightQuestions.has(index) ? 'right' : 'wrong'
}

const labelOf = (index, number, group) =>
  [`${group}第 ${number} 題`, STATES[stateOf(index)], props.flaggedQuestions.has(index) && STATES.flagged].filter(Boolean).join('，')
</script>

<style scoped>
.navigator-title {
  margin: 0 0 12px;
  color: var(--text-primary);
  font-size: 16px;
  font-weight: 600;
}

h4 {
  margin: 0 0 8px;
  color: var(--text-secondary);
  font-size: 14px;
  font-weight: 600;
}

.question-group + .question-group {
  margin-top: 16px;
}

.question-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(40px, 1fr));
  gap: 8px;
}

.question-button {
  position: relative;
  height: 40px;
  padding: 0;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--surface);
  color: var(--text-secondary);
  font: inherit;
  font-size: 15px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
}

.question-button:hover {
  border-color: var(--primary);
}

.answered {
  border-color: transparent;
  background: var(--primary-soft);
  color: var(--primary-text);
}

.right {
  border-color: transparent;
  background: var(--success-soft);
  color: var(--success);
}

.wrong {
  border-color: transparent;
  background: var(--danger-soft);
  color: var(--danger);
}

.question-button.current {
  outline: 2px solid var(--primary);
  outline-offset: 1px;
}

.question-button:focus-visible {
  outline: 3px solid var(--primary);
  outline-offset: 2px;
}

.question-button.flagged::after {
  position: absolute;
  top: -3px;
  right: -3px;
  width: 11px;
  height: 11px;
  border: 2px solid var(--surface);
  border-radius: 50%;
  background: #f97316;
  content: '';
}

.navigator-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 14px;
  margin-top: 14px;
  color: var(--text-secondary);
  font-size: 13px;
}

.navigator-legend span {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.legend-dot {
  width: 12px;
  height: 12px;
  border: 1px solid transparent;
  border-radius: 3px;
}

.legend-dot.answered,
.legend-dot.right,
.legend-dot.wrong {
  border-color: currentColor;
}

.legend-dot.unanswered {
  border-color: var(--border-strong, var(--text-muted));
}

.legend-dot.flagged {
  border-radius: 50%;
  background: #f97316;
}

@media (max-width: 1024px) {
  .question-grid {
    grid-template-columns: repeat(auto-fill, minmax(46px, 1fr));
  }

  .question-button {
    height: 46px;
  }
}
</style>
