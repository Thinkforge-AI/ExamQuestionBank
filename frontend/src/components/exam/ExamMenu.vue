<template>
  <div ref="root" class="exam-menu" @keydown.esc="close">
    <button ref="trigger" type="button" class="trigger" :aria-label="`「${exam.name}」的選單`" title="更多"
      aria-haspopup="menu" :aria-expanded="open" @click="toggle">
      <i class="bi bi-three-dots-vertical" aria-hidden="true"></i>
    </button>
    <div v-if="open" ref="menu" class="menu" role="menu" @keydown.down.prevent="move(1)" @keydown.up.prevent="move(-1)">
      <button type="button" role="menuitem" @click="router.push(`/exams/${exam.id}/edit`)">
        <i class="bi bi-pencil" aria-hidden="true"></i>編輯
      </button>
      <button type="button" role="menuitem" @click="openDialog('cover')">
        <i class="bi bi-image" aria-hidden="true"></i>換背景
      </button>
      <button type="button" role="menuitem" class="danger" @click="openDialog('delete')">
        <i class="bi bi-trash3" aria-hidden="true"></i>刪除
      </button>
    </div>

    <AppDialog v-if="dialog === 'delete'" title="刪除這份考卷？" :error="error" alert @close="closeDialog">
      <p>「{{ exam.name }}」會永久刪除，沒寫完的進度也會一起清掉。題目本身還留在題庫。</p>
      <template #actions>
        <button type="button" @click="closeDialog">取消</button>
        <button type="button" class="danger" :disabled="busy" @click="remove">{{ busy ? '刪除中…' : '刪除考卷' }}</button>
      </template>
    </AppDialog>

    <AppDialog v-else-if="dialog === 'cover'" title="換背景" :error="error" wide @close="closeDialog">
      <div class="covers" role="group" aria-label="背景圖片">
        <button type="button" class="cover none" :class="{ on: !picked }" :aria-pressed="!picked" @click="picked = null">不放圖片</button>
        <button v-for="(src, key, index) in COVERS" :key="key" type="button" class="cover" :class="{ on: picked === key }"
          :aria-pressed="picked === key" :aria-label="`圖片 ${index + 1}`" @click="picked = key"><img :src="src" alt=""></button>
        <button v-if="uploaded" type="button" class="cover" :class="{ on: picked === uploaded }" :aria-pressed="picked === uploaded"
          aria-label="你上傳的圖片" @click="picked = uploaded"><img :src="uploaded" alt=""></button>
        <label class="cover upload">
          <i class="bi bi-upload" aria-hidden="true"></i>{{ uploaded ? '換一張' : '上傳圖片' }}
          <input type="file" accept="image/*" @change="upload">
        </label>
      </div>
      <template #actions>
        <button type="button" @click="closeDialog">取消</button>
        <button type="button" class="main" :disabled="busy" @click="saveCover">{{ busy ? '儲存中…' : '儲存' }}</button>
      </template>
    </AppDialog>
  </div>
</template>

<script setup>
import { nextTick, ref } from 'vue'
import { useRouter } from 'vue-router'
import { onClickOutside } from '@vueuse/core'
import AppDialog from '@/components/common/AppDialog.vue'
import examService from '@/services/examService'
import { clearAttempt } from '@/lib/examAttemptStorage'
import { COVERS, fileToCover, isUpload } from '@/lib/examCover'

const props = defineProps({
  // { id, name }，自己建立的考卷
  exam: { type: Object, required: true },
  // 現在的背景，見 lib/examCover
  cover: { type: String, default: null }
})
const emit = defineEmits(['deleted', 'cover'])

const router = useRouter()

// ---- 選單 -----------------------------------------------------------------
const root = ref(null)
const trigger = ref(null)
const menu = ref(null)
const open = ref(false)

const toggle = async () => {
  open.value = !open.value
  await nextTick()
  menu.value?.querySelector('button').focus()
}
const close = () => {
  if (!open.value) return
  open.value = false
  trigger.value.focus()
}
onClickOutside(root, () => { open.value = false })

const move = (step) => {
  const items = [...menu.value.children]
  items[(items.indexOf(document.activeElement) + step + items.length) % items.length].focus()
}

// ---- 換背景和刪除 ---------------------------------------------------------
const dialog = ref('') // cover 或 delete
const busy = ref(false)
const error = ref('')
const picked = ref(null)
const uploaded = ref('')

const openDialog = (name) => {
  open.value = false
  error.value = ''
  picked.value = props.cover
  uploaded.value = isUpload(props.cover) ? props.cover : ''
  dialog.value = name
}
const closeDialog = () => {
  if (busy.value) return
  dialog.value = ''
  trigger.value?.focus()
}

const run = async (action, failed) => {
  busy.value = true
  error.value = ''
  try {
    await action()
    dialog.value = ''
    return true
  } catch (err) {
    console.error(failed, err)
    error.value = failed
    return false
  } finally {
    busy.value = false
  }
}

const upload = async (event) => {
  const [file] = event.target.files
  event.target.value = ''
  if (!file) return
  error.value = ''
  try {
    uploaded.value = await fileToCover(file)
    picked.value = uploaded.value
  } catch (err) {
    console.error('讀取圖片失敗:', err)
    error.value = '這張圖片打不開，換一張 JPG 或 PNG 試試。'
  }
}

const saveCover = async () => {
  if (await run(() => examService.setCover(props.exam.id, picked.value), '背景沒有存成功，請再試一次。')) emit('cover', picked.value)
}

const remove = async () => {
  if (!await run(() => examService.deleteExam(props.exam.id), '刪除失敗，請稍後再試。')) return
  clearAttempt(props.exam.id)
  emit('deleted')
}
</script>

<style scoped>
.exam-menu {
  position: relative;
}

.trigger {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  border: 0;
  border-radius: 12px;
  background: transparent;
  color: inherit; /* 跟著卡片，照片上是白色 */
  font-size: 20px;
  cursor: pointer;
}

.trigger:hover,
.trigger[aria-expanded='true'] {
  background: color-mix(in srgb, currentColor 16%, transparent);
}

/* 照片的右上角可能很亮，加一點陰影才看得清楚 */
.photo .trigger i {
  filter: drop-shadow(0 0 3px rgba(0, 0, 0, 0.7));
}

.photo .trigger:hover,
.photo .trigger[aria-expanded='true'] {
  background: rgba(10, 20, 34, 0.5);
}

.menu {
  position: absolute;
  z-index: 30;
  top: calc(100% + 6px);
  right: 0;
  display: grid;
  min-width: 148px;
  padding: 6px;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--surface-raised, var(--surface));
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.18);
}

.menu button {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 44px;
  padding: 0 12px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--text-primary);
  font: inherit;
  font-size: 15px;
  text-align: left;
  cursor: pointer;
}

.menu button:hover,
.menu button:focus-visible {
  background: var(--primary-soft);
  outline: 0;
}

.menu .danger {
  color: var(--danger);
}

.menu .danger:hover,
.menu .danger:focus-visible {
  background: var(--danger-soft);
}

.covers {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
}

.cover {
  position: relative;
  display: grid;
  place-items: center;
  overflow: hidden;
  aspect-ratio: 16 / 10;
  padding: 0;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--bg-page);
  color: var(--text-primary);
  font: inherit;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
}

.cover img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.cover.on,
.cover:focus-visible,
.cover:focus-within {
  outline: 3px solid var(--primary);
  outline-offset: 1px;
}

.upload {
  align-content: center;
  gap: 4px;
  border-style: dashed;
  color: var(--primary-text);
}

.upload input {
  position: absolute;
  inset: 0;
  opacity: 0;
  cursor: pointer;
}

@media (max-width: 640px) {
  .covers {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
</style>
