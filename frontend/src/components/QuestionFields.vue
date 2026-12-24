<script setup>
import { LETTERS } from '@/lib/questions'

const q = defineModel({ type: Object, required: true })
function toggle(i) {
  const at = q.value.answers.indexOf(i)
  if (at < 0) q.value.answers.push(i)
  else q.value.answers.splice(at, 1)
}
</script>

<template>
  <div class="stack">
    <label class="field"><span>題目</span><textarea v-model="q.content" class="input" /></label>
    <fieldset class="field">
      <span id="options-label">選項（按字母設為正確答案，可以複選）</span>
      <div v-for="(_, i) in q.options" :key="i" class="option">
        <button type="button" class="btn" :aria-pressed="q.answers.includes(i)" :aria-label="`${LETTERS[i]} 是正確答案`" @click="toggle(i)">{{ LETTERS[i] }}</button>
        <input v-model="q.options[i]" class="input" :aria-label="`選項 ${LETTERS[i]}`">
      </div>
    </fieldset>
    <label class="field"><span>解析（選填）</span><textarea v-model="q.explanation" class="input" /></label>
  </div>
</template>

<style scoped>
.option { display: grid; grid-template-columns: 3rem 1fr; gap: .5rem; }
.option .btn { padding: 0; }
.option .btn[aria-pressed="true"] { background: var(--right); border-color: var(--right); color: var(--paper); }
</style>
