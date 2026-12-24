<script setup>
import { bank, loadBank } from '@/lib/bank'

loadBank().catch(() => {})
const retry = () => { bank.error = null; loadBank().catch(() => {}) }
</script>

<template>
  <slot v-if="bank.loaded" />
  <div v-else-if="bank.error" class="empty" role="alert">
    <p>題目載入失敗，請檢查網路。</p>
    <button class="btn" @click="retry">重新載入</button>
  </div>
  <p v-else class="empty muted" role="status">載入題目中…</p>
</template>
