<script setup>
import { ref } from 'vue'
import QuestionCard from './QuestionCard.vue'
import SaveButton from './SaveButton.vue'

defineProps({ question: { type: Object, required: true }, note: { type: String, default: '' } })
const open = ref(false)
</script>

<template>
  <li>
    <details @toggle="open = $event.target.open">
      <summary>
        <span class="text">{{ question.content }}</span>
        <span class="muted small num">{{ [question.year && `${question.year} 年`, question.category, question.subject, note].filter(Boolean).join(' · ') }}<template v-if="question.tags.length">&ensp;<span v-for="t in question.tags" :key="t.id" class="tag">{{ t.name }}</span></template></span>
      </summary>
      <div v-if="open" class="inside">
        <QuestionCard :question="question" reveal locked>
          <div><SaveButton :question-id="question.id" /></div>
        </QuestionCard>
      </div>
    </details>
  </li>
</template>

<style scoped>
li + li { border-top: 1px solid var(--line); }
summary { padding: .85rem 1.1rem; cursor: pointer; display: grid; gap: .15rem; list-style: none; }
summary::-webkit-details-marker { display: none; }
summary:hover { background: var(--sunken); }
.text { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
details[open] .text { display: none; }
.inside { padding: .4rem 1.1rem 1.25rem; }
</style>
