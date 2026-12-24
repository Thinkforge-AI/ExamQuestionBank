<script setup>
import { computed } from 'vue'
import { LETTERS, splitStem, grade } from '@/lib/questions'

const props = defineProps({
  question: { type: Object, required: true },
  number: { type: Number, default: null },
  choice: { type: Number, default: undefined },
  reveal: Boolean, // 顯示正確答案
  locked: Boolean // 不能再選
})
const emit = defineEmits(['choose'])

const stem = computed(() => splitStem(props.question.content))
const verdict = computed(() => {
  if (!props.reveal) return null
  const q = props.question
  const key = q.answers.map(i => LETTERS[i]).join('、')
  if (!q.answers.length) return { kind: 'none', text: '這題還沒有標準答案，不計分。' }
  if (props.choice === undefined) return { kind: 'none', text: `答案是 ${key}。` }
  if (grade(q, props.choice)) return { kind: 'right', text: q.answers.length > 1 ? `答對了。這題選 ${key} 都給分。` : '答對了。' }
  return { kind: 'wrong', text: `答錯了，答案是 ${key}。` }
})

function state(i) {
  if (!props.reveal) return props.choice === i ? 'picked' : ''
  if (props.question.answers.includes(i)) return 'right'
  return props.choice === i ? 'wrong' : ''
}
function note(i) {
  if (!props.reveal) return ''
  if (props.question.answers.includes(i)) return props.choice === i ? '你選的，正確' : '正確答案'
  return props.choice === i ? '你選的' : ''
}
</script>

<template>
  <article class="question">
    <div class="stem">
      <span v-if="number" class="no num">{{ number }}</span>
      <div>
        <p>{{ stem.lead }}</p>
        <ul v-if="stem.items.length">
          <li v-for="item in stem.items" :key="item"><span>{{ item[0] }}</span><span>{{ item.slice(1) }}</span></li>
        </ul>
      </div>
    </div>

    <component :is="locked ? 'ul' : 'div'" class="options" :role="locked ? null : 'group'" aria-label="選項">
      <component
        :is="locked ? 'li' : 'button'" v-for="(text, i) in question.options" :key="i"
        class="option" :class="state(i)" :type="locked ? null : 'button'"
        :aria-pressed="locked ? null : choice === i" @click="locked || emit('choose', i)"
      >
        <span class="box">{{ LETTERS[i] }}</span>
        <span class="text">{{ text }}</span>
        <span v-if="note(i)" class="note">{{ note(i) }}</span>
      </component>
    </component>

    <div v-if="verdict" class="verdict" :class="verdict.kind" role="status">
      <strong>{{ verdict.text }}</strong>
      <p v-if="question.explanation" class="why">{{ question.explanation }}</p>
    </div>
    <slot />
  </article>
</template>

<style scoped>
.question { display: grid; gap: 1.25rem; }
.stem { display: flex; gap: .85rem; font-size: 1.125rem; line-height: 1.8; }
.stem .no { flex: none; font-size: 1.75rem; line-height: 1.15; font-weight: 800; color: var(--print); min-width: 1.75rem; }
.stem p { text-wrap: pretty; }
.stem ul { margin-top: .5rem; display: grid; gap: .2rem; }
.stem li { display: flex; gap: .4rem; }
.options { display: grid; gap: .55rem; }
.option {
  display: flex; align-items: flex-start; gap: .85rem; width: 100%; padding: .8rem 1rem; text-align: left;
  border: 1px solid var(--line); border-radius: var(--radius); background: var(--paper); color: inherit; font: inherit;
}
button.option { cursor: pointer; }
button.option:hover { border-color: var(--print); }
/* 答案卡上的格子：長方形，選了就塗滿 */
.box {
  flex: none; width: 2.25rem; height: 1.5rem; margin-top: .08rem; display: grid; place-items: center; border: 1.5px solid var(--print); border-radius: 3px;
  color: var(--print); font-size: .8125rem; font-weight: 700; line-height: 1;
}
.text { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.note { flex: none; font-size: .875rem; font-weight: 600; }
.picked { border-color: var(--print); background: var(--print-soft); box-shadow: inset 0 0 0 1px var(--print); }
.picked .box { background: var(--pencil); border-color: var(--pencil); color: var(--on-pencil); }
.right { border-color: var(--right); background: var(--right-soft); }
.right .box { background: var(--right); border-color: var(--right); color: var(--paper); }
.right .note { color: var(--right); }
.wrong { border-color: var(--wrong); background: var(--wrong-soft); }
.option.wrong .box { background: var(--wrong); border-color: var(--wrong); color: var(--paper); }
.option.wrong .note { color: var(--wrong); }
.verdict { padding: .8rem 1rem; border-radius: var(--radius); background: var(--sunken); }
.verdict.right { color: var(--right); background: none; padding: 0; }
.verdict.wrong { color: var(--wrong); background: none; padding: 0; }
.why { margin-top: .5rem; padding: .9rem 1rem; border-radius: var(--radius); background: var(--sunken); color: var(--ink); white-space: pre-line; }
@media (max-width: 40rem) {
  .stem { font-size: 1.0625rem; gap: .6rem; }
  .option { flex-wrap: wrap; padding: .75rem .8rem; gap: .7rem; }
  .note { flex-basis: 100%; padding-left: 2.95rem; }
}
</style>
