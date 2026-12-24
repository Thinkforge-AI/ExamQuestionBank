<script setup>
import { computed, ref, useTemplateRef } from 'vue'
import { bank, loadBank } from '@/lib/bank'
import { tags, loadTags, createTag, renameTag, deleteTag } from '@/lib/tags'
import { notify } from '@/lib/toast'
import LoadState from '@/components/LoadState.vue'
import ManageBand from '@/components/ManageBand.vue'

const name = ref('')
const editing = ref(null) // { id, name }
const doomed = ref(null)
const busy = ref(false)
const deleteBox = useTemplateRef('deleteBox')
loadTags()

const count = (id) => bank.tags.find(t => t.id === id)?.count || 0
const list = computed(() => [...tags.list].sort((a, b) => count(b.id) - count(a.id) || a.name.localeCompare(b.name, 'zh-TW')))

async function act(action, done) {
  busy.value = true
  try {
    await action()
    await Promise.all([loadTags(), loadBank(true)])
    notify(done)
    return true
  } catch (e) {
    notify(e.code === '23505' ? '已經有同名的標籤了。' : `沒有成功：${e.message}`)
    return false
  } finally {
    busy.value = false
  }
}
async function add() {
  const value = name.value.trim()
  if (!value) return
  if (tags.list.some(t => t.name === value)) return notify('已經有同名的標籤了。')
  if (await act(() => createTag(value), '標籤已新增。')) name.value = ''
}
async function rename() {
  if (!editing.value.name.trim()) return
  if (await act(() => renameTag(editing.value.id, editing.value.name), '標籤已改名。')) editing.value = null
}
async function remove() {
  if (await act(() => deleteTag(doomed.value.id), '標籤已刪除。')) deleteBox.value.close()
}
const vFocus = { mounted: el => el.focus() }
</script>

<template>
  <ManageBand title="管理標籤" />
  <div class="page">
    <form class="add" @submit.prevent="add">
      <input v-model="name" class="input" maxlength="100" placeholder="新標籤，例如：兩岸條例" aria-label="新標籤名稱">
      <button class="btn primary" :disabled="busy || !name.trim()">新增標籤</button>
    </form>
    <LoadState>
      <div v-if="tags.error" class="empty" role="alert"><p>標籤載入失敗，請檢查網路。</p><button class="btn" @click="loadTags">重新載入</button></div>
      <p v-else-if="!tags.loaded" class="empty muted" role="status">載入標籤中…</p>
      <ul v-else-if="list.length" class="sheet">
        <li v-for="t in list" :key="t.id">
          <form v-if="editing?.id === t.id" class="rename" @submit.prevent="rename">
            <input v-model="editing.name" v-focus class="input" maxlength="100" aria-label="標籤名稱" @keydown.esc="editing = null">
            <button class="btn small primary" :disabled="busy">儲存</button>
            <button type="button" class="btn small" @click="editing = null">取消</button>
          </form>
          <template v-else>
            <span class="tag big">{{ t.name }}</span>
            <span class="muted small num">{{ count(t.id) }} 題</span>
            <div class="row">
              <router-link class="btn small" :to="{ path: '/manage', query: { tag: t.id } }">看題目</router-link>
              <button class="btn small" @click="editing = { id: t.id, name: t.name }">改名</button>
              <button class="btn small danger" @click="doomed = t; deleteBox.showModal()">刪除</button>
            </div>
          </template>
        </li>
      </ul>
      <p v-else class="sheet empty muted">還沒有標籤。新增之後，到「題目」勾選題目就能貼上。</p>
    </LoadState>

    <dialog ref="deleteBox" class="narrow" aria-labelledby="delete-title">
      <div v-if="doomed" class="stack">
        <h2 id="delete-title">刪除標籤「{{ doomed.name }}」？</h2>
        <p>會從 {{ count(doomed.id) }} 題上拿掉這個標籤，題目本身不會刪。</p>
        <div class="dialog-actions">
          <button class="btn" @click="deleteBox.close()">取消</button>
          <button class="btn danger" :disabled="busy" @click="remove">刪除標籤</button>
        </div>
      </div>
    </dialog>
  </div>
</template>

<style scoped>
.add { display: flex; gap: .5rem; max-width: 32rem; margin-bottom: 1.25rem; }
li { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem .9rem; padding: .75rem 1.1rem; }
li + li { border-top: 1px solid var(--line); }
li .row { margin-left: auto; gap: .4rem; }
.big { font-size: 1rem; padding: .2rem .8rem; }
.rename { display: flex; flex: 1; align-items: center; gap: .5rem; }
</style>
