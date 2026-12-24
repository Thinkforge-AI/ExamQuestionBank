<script setup>
import { computed, ref } from 'vue'
import { auth } from '@/lib/auth'
import { records, toggleSaved } from '@/lib/records'
import { notify } from '@/lib/toast'

const props = defineProps({ questionId: { type: Number, required: true } })
const busy = ref(false)
const saved = computed(() => records.saved.has(props.questionId))

async function toggle() {
  if (!auth.user) return notify('登入後才能收藏題目。')
  busy.value = true
  try { await toggleSaved(props.questionId) } catch { notify('收藏沒有成功，請再試一次。') }
  busy.value = false
}
</script>

<template>
  <button type="button" class="btn" :aria-pressed="saved" :disabled="busy" @click="toggle">{{ saved ? '已收藏' : '收藏' }}</button>
</template>
