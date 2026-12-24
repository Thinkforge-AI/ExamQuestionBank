<script setup>
import { useTheme } from '@/composables/useTheme'

defineProps({
  // 手機選單：三個選項攤開。預設是一顆圖示，按了直接切換深淺。
  block: { type: Boolean, default: false }
})

const { preference, isDark, setPreference, toggle } = useTheme()

const options = [
  { value: 'light', label: '淺色', icon: 'bi-sun' },
  { value: 'dark', label: '深色', icon: 'bi-moon' },
  { value: 'system', label: '系統', icon: 'bi-display' }
]
</script>

<template>
  <button
    v-if="!block"
    type="button"
    class="theme-icon"
    :aria-label="isDark ? '切換成淺色' : '切換成深色'"
    :title="isDark ? '切換成淺色' : '切換成深色'"
    @click="toggle"
  >
    <i :class="['bi', isDark ? 'bi-sun' : 'bi-moon']" aria-hidden="true"></i>
  </button>
  <div v-else class="theme-toggle" role="group" aria-label="外觀">
    <button
      v-for="option in options"
      :key="option.value"
      type="button"
      class="theme-option"
      :class="{ active: preference === option.value }"
      :aria-pressed="preference === option.value"
      :title="option.value === 'system' ? '依裝置設定自動切換' : undefined"
      @click="setPreference(option.value)"
    >
      <i :class="['bi', option.icon]" aria-hidden="true"></i>
      <span>{{ option.label }}</span>
    </button>
  </div>
</template>

<style scoped>
.theme-icon {
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  border: 0;
  border-radius: 10px;
  background: transparent;
  color: var(--text-secondary);
  font-size: 18px;
  cursor: pointer;
}

.theme-icon:hover {
  background: var(--surface-muted);
  color: var(--text-primary);
}

.theme-toggle {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  width: 100%;
  gap: 2px;
  padding: 3px;
  background: var(--surface-muted);
  border: 1px solid var(--border);
  border-radius: 10px;
}

.theme-option {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 44px;
  padding: 0 12px;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: var(--text-secondary);
  font: inherit;
  font-size: 14px;
  cursor: pointer;
}

.theme-option:hover {
  color: var(--text-primary);
}

.theme-option.active {
  background: var(--surface);
  color: var(--text-primary);
  font-weight: 500;
  box-shadow: var(--shadow);
}

.theme-option i {
  font-size: 14px;
}
</style>
