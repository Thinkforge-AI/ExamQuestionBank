<template>
  <div class="toast-area" role="status" aria-live="polite">
    <Transition name="toast">
      <div v-if="current" :key="current.id" class="toast-message" :class="{ error: current.error }"
        @mouseenter="pause" @mouseleave="start" @focusin="pause" @focusout="start">
        <span>{{ current.text }}</span>
        <button v-if="current.undo" type="button" @click="undo">復原</button>
      </div>
    </Transition>
  </div>
</template>

<script setup>
import { onBeforeUnmount, ref } from 'vue'

// 一次只顯示一則，新的會取代舊的；滑鼠停在上面時不會消失
const DURATION = 5000
const current = ref(null)
let timer = null
let nextId = 0

const pause = () => clearTimeout(timer)
const start = () => {
  pause()
  timer = setTimeout(() => { current.value = null }, DURATION)
}

const show = (text, { undo: onUndo, error = false } = {}) => {
  current.value = { id: ++nextId, text, undo: onUndo, error }
  start()
}

const undo = () => {
  const { undo: run } = current.value
  pause()
  current.value = null
  run()
}

onBeforeUnmount(pause)
defineExpose({ show })
</script>

<style scoped>
.toast-area {
  position: fixed;
  right: 24px;
  bottom: 24px;
  z-index: 1100;
  max-width: min(400px, calc(100vw - 24px));
}

.toast-message {
  display: flex;
  align-items: center;
  gap: 16px;
  min-height: 48px;
  padding: 8px 18px;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--surface);
  color: var(--text-primary);
  font-size: 15px;
  box-shadow: 0 8px 28px rgba(0, 0, 0, 0.16);
}

.toast-message.error {
  color: var(--danger);
}

.toast-message button {
  min-height: 36px;
  padding: 0 10px;
  margin-right: -8px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--primary-text);
  font-size: 15px;
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
}

.toast-message button:hover {
  background: var(--primary-soft);
}

.toast-enter-active,
.toast-leave-active {
  transition: opacity 0.2s, transform 0.2s;
}

.toast-leave-active {
  position: absolute;
  right: 0;
  bottom: 0;
}

.toast-enter-from,
.toast-leave-to {
  opacity: 0;
  transform: translateY(8px);
}

/* 手機上避開畫面下方的選取工具列 */
@media (max-width: 768px) {
  .toast-area {
    right: 12px;
    bottom: 88px;
    left: 12px;
    max-width: none;
  }

  .toast-message {
    justify-content: space-between;
  }

  .toast-leave-active {
    left: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .toast-enter-active,
  .toast-leave-active {
    transition: none;
  }
}
</style>
