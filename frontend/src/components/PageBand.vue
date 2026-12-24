<script setup>
defineProps({ title: { type: String, required: true }, about: { type: String, default: '' } })
</script>

<template>
  <div class="band">
    <div class="inner">
      <div>
        <h1>{{ title }}</h1>
        <p v-if="about">{{ about }}</p>
      </div>
      <div class="row"><slot /></div>
    </div>
    <slot name="tabs" />
  </div>
</template>

<style scoped>
.band { background: var(--field); color: var(--on-field); }
.inner { max-width: 72rem; margin: 0 auto; padding: 1.5rem 1.25rem 1.75rem; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 1rem; }
p { color: var(--on-field-muted); margin-top: .2rem; }
</style>
