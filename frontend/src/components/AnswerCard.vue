<script setup>
import { LETTERS, grade } from '@/lib/questions'

const props = defineProps({
  questions: { type: Array, required: true },
  answers: { type: Object, required: true },
  index: { type: Number, default: -1 },
  flagged: { type: Array, default: () => [] },
  reveal: Boolean
})
defineEmits(['go'])

function cell(q, i) {
  const choice = props.answers[q.id]
  const answered = choice !== undefined
  const result = answered && props.reveal ? grade(q, choice) : null
  const flagged = props.flagged.includes(q.id)
  return {
    letter: answered ? LETTERS[choice] : '',
    cls: { now: i === props.index, answered, right: result === true, wrong: result === false, flagged },
    label: [`第 ${i + 1} 題`, answered ? `選 ${LETTERS[choice]}` : '未作答', result === true && '答對', result === false && '答錯', flagged && '已標記'].filter(Boolean).join(',')
  }
}
</script>

<template>
  <ol class="grid" aria-label="答案卡">
    <li v-for="(q, i) in questions" :key="q.id">
      <button type="button" :class="cell(q, i).cls" :aria-label="cell(q, i).label" :aria-current="i === index ? 'step' : null" @click="$emit('go', i)">
        <span class="n num">{{ i + 1 }}</span>
        <span class="mark">{{ cell(q, i).letter }}</span>
      </button>
    </li>
  </ol>
</template>

<style scoped>
.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(2.75rem, 1fr)); border: solid var(--line); border-width: 1px 0 0 1px; }
button {
  position: relative; width: 100%; min-height: 3.1rem; padding: .25rem 0 .35rem; display: grid; justify-items: center; gap: .15rem;
  border: solid var(--line); border-width: 0 1px 1px 0; background: none; color: var(--print); font: inherit; cursor: pointer;
}
button:hover { background: var(--sunken); }
button:focus-visible { z-index: 1; }
.n { font-size: .75rem; line-height: 1.2; }
.mark { width: 1.75rem; height: 1.15rem; display: grid; place-items: center; border: 1.5px solid currentColor; border-radius: 3px; font-size: .75rem; font-weight: 700; line-height: 1; }
.answered .mark { background: var(--pencil); border-color: var(--pencil); color: var(--on-pencil); }
.right .mark { background: var(--right); border-color: var(--right); color: var(--paper); }
.wrong .mark { background: var(--wrong); border-color: var(--wrong); color: var(--paper); }
.now { background: var(--print-soft); box-shadow: inset 0 0 0 2px var(--print); }
.now .n { font-weight: 800; }
.flagged::after { content: ""; position: absolute; top: 0; right: 0; border: solid transparent; border-width: 0 .7rem .7rem 0; border-right-color: var(--wrong); }
</style>
