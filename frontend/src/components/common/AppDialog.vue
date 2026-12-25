<template>
  <Teleport to="body">
    <div class="app-dialog-overlay" @click.self="$emit('close')" @keydown.esc="$emit('close')">
      <div ref="panel" class="app-dialog" :class="{ wide }" :role="alert ? 'alertdialog' : 'dialog'" aria-modal="true"
        :aria-labelledby="titleId" tabindex="-1">
        <h2 :id="titleId">{{ title }}</h2>
        <slot />
        <p v-if="error" class="error" role="alert">{{ error }}</p>
        <!-- 按鈕加 class：main 主要、danger 刪除、quiet 靠左的次要選項 -->
        <div class="actions"><slot name="actions" /></div>
      </div>
    </div>
  </Teleport>
</template>

<script setup>
import { onMounted, ref, useId } from 'vue'

defineProps({
  title: { type: String, required: true },
  error: { type: String, default: '' },
  alert: { type: Boolean, default: false },
  wide: { type: Boolean, default: false }
})
defineEmits(['close'])

const titleId = useId()
const panel = ref(null)
onMounted(() => panel.value.focus())
</script>

<style scoped>
.app-dialog-overlay {
  position: fixed;
  z-index: 1000;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  background: var(--overlay);
}

.app-dialog {
  overflow-y: auto;
  width: 100%;
  max-width: 440px;
  max-height: calc(100vh - 32px);
  padding: 28px;
  border: 1px solid var(--border);
  border-radius: 16px;
  outline: 0;
  background: var(--surface-raised, var(--surface));
  color: var(--text-primary);
}

.app-dialog.wide {
  max-width: 640px;
}

h2 {
  margin: 0 0 12px;
  font-size: 20px;
  font-weight: 700;
}

.app-dialog :slotted(p),
.error {
  margin: 0;
  color: var(--text-secondary);
  font-size: 15px;
  line-height: 1.7;
}

.error {
  margin-top: 12px;
  color: var(--danger);
}

.actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 24px;
}

.actions :slotted(button) {
  min-height: 44px;
  padding: 0 18px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: transparent;
  color: var(--text-primary);
  font: inherit;
  font-size: 15px;
  font-weight: 600;
  cursor: pointer;
}

.actions :slotted(button:hover) {
  background: var(--primary-soft);
}

.actions :slotted(.main) {
  border-color: var(--primary);
  background: var(--primary);
  color: var(--on-primary);
}

.actions :slotted(.main:hover) {
  background: var(--primary-hover);
}

.actions :slotted(.danger),
.actions :slotted(.danger:hover) {
  border-color: var(--danger);
  background: var(--danger);
  color: var(--on-primary);
}

.actions :slotted(.quiet) {
  margin-right: auto;
  padding: 0 10px;
  border-color: transparent;
  color: var(--danger);
}

.actions :slotted(.quiet:hover) {
  background: var(--danger-soft);
}

.actions :slotted(button:disabled) {
  opacity: 0.6;
  cursor: default;
}

/* 手機上按鈕疊起來，主要的在最上面 */
@media (max-width: 480px) {
  .app-dialog {
    padding: 22px;
  }

  .actions {
    flex-direction: column-reverse;
  }

  .actions :slotted(.quiet) {
    margin-right: 0;
  }
}
</style>
