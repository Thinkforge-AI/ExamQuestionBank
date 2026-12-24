<script setup>
import { computed, ref } from 'vue'
import { tags, loadTags, createTag } from '@/lib/tags'
import { notify } from '@/lib/toast'

// 選標籤；打字可以篩選，沒有的可以當場新增
const picked = defineModel({ type: Array, required: true }) // 標籤編號
const props = defineProps({ label: { type: String, default: '標籤' } })
const text = ref('')
const busy = ref(false)
if (!tags.loaded) loadTags()

const word = computed(() => text.value.trim())
const shown = computed(() => tags.list.filter(t => t.name.toLowerCase().includes(word.value.toLowerCase())))
const isNew = computed(() => word.value && !tags.list.some(t => t.name === word.value))

function toggle(id) {
  picked.value = picked.value.includes(id) ? picked.value.filter(x => x !== id) : [...picked.value, id]
}
async function add() {
  if (!word.value || busy.value) return
  const same = tags.list.find(t => t.name === word.value)
  if (same) { if (!picked.value.includes(same.id)) toggle(same.id); text.value = ''; return }
  busy.value = true
  try {
    const tag = await createTag(word.value)
    await loadTags()
    toggle(tag.id)
    text.value = ''
  } catch (e) {
    notify(`標籤沒有新增成功：${e.message}`)
  }
  busy.value = false
}
</script>

<template>
  <fieldset class="field">
    <span>{{ props.label }}</span>
    <div class="line">
      <input v-model="text" class="input" maxlength="100" placeholder="找標籤，或輸入新的名稱" :aria-label="`${props.label}：找或新增`" @keydown.enter.prevent="add">
      <button v-if="isNew" type="button" class="btn" :disabled="busy" @click="add">新增「{{ word }}」</button>
    </div>
    <div v-if="shown.length" class="list">
      <button v-for="t in shown" :key="t.id" type="button" class="chip" :aria-pressed="picked.includes(t.id)" @click="toggle(t.id)">{{ t.name }}</button>
    </div>
    <p v-else-if="tags.loaded && !word" class="muted small">還沒有標籤，輸入名稱就能新增第一個。</p>
  </fieldset>
</template>

<style scoped>
.line { display: flex; gap: .5rem; }
.line .btn { max-width: 50%; overflow: hidden; text-overflow: ellipsis; }
.list { display: flex; flex-wrap: wrap; gap: .4rem; max-height: 9.5rem; overflow: auto; padding: 2px; }
.list .chip { min-height: 2.25rem; }
</style>
