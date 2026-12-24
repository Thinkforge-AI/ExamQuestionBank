<script setup>
import PageBand from './PageBand.vue'
defineProps({ title: { type: String, required: true } })
const tabs = [
  { to: '/manage', label: '題目' },
  { to: '/exams', label: '考卷' },
  { to: '/manage/tags', label: '標籤' },
  { to: '/manage/import', label: '匯入 PDF' }
]
</script>

<template>
  <PageBand :title="title">
    <slot />
    <template #tabs>
      <nav aria-label="管理">
        <router-link v-for="t in tabs" :key="t.to" :to="t.to">{{ t.label }}</router-link>
      </nav>
    </template>
  </PageBand>
</template>

<style scoped>
nav { max-width: 72rem; margin: 0 auto; padding: 0 1.25rem; display: flex; gap: .3rem; overflow-x: auto; scrollbar-width: none; }
a { flex: none; padding: .55rem 1.1rem; border-radius: 10px 10px 0 0; color: var(--on-field-muted); text-decoration: none; font-weight: 600; }
a:hover { color: var(--on-field); background: var(--field-soft); }
a.router-link-exact-active { background: var(--bg); color: var(--ink); }
</style>
