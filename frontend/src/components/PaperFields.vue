<script setup>
import { computed } from 'vue'
import { bank } from '@/lib/bank'

const paper = defineModel({ type: Object, required: true })
const categories = computed(() => [...new Set(bank.questions.map(q => q.category).filter(Boolean))])
const subjects = computed(() => [...new Set(bank.questions.map(q => q.subject).filter(Boolean))])
</script>

<template>
  <div class="grid">
    <label class="field"><span>年份（民國）</span><input v-model.number="paper.year" class="input" type="number" min="1" max="200" required></label>
    <label class="field"><span>類科</span><input v-model.trim="paper.category" class="input" list="categories" required></label>
    <label class="field"><span>科目</span><input v-model.trim="paper.subject" class="input" list="subjects" required></label>
    <datalist id="categories"><option v-for="c in categories" :key="c" :value="c" /></datalist>
    <datalist id="subjects"><option v-for="s in subjects" :key="s" :value="s" /></datalist>
  </div>
</template>

<style scoped>
.grid { display: grid; grid-template-columns: 8rem 1fr 1fr; gap: .8rem; }
@media (max-width: 40rem) { .grid { grid-template-columns: 1fr; } }
</style>
