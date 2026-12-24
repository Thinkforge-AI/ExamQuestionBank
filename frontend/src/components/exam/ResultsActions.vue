<template>
  <div class="results-actions">
    <div class="buttons">
      <button type="button" class="main" data-action="retake" @click="$emit('retake-exam')">再寫一次</button>
      <button v-if="wrongCount" type="button" data-action="bookmark" :disabled="isBookmarking" @click="bookmarkWrong">
        <i class="bi bi-bookmark" aria-hidden="true"></i>
        {{ isBookmarking ? '收藏中…' : `收藏沒答對的 ${wrongCount} 題` }}
      </button>
      <button v-if="wrongCount" type="button" data-action="flashcards" :disabled="isCreatingFlashcards" @click="createFlashcards">
        <i class="bi bi-layers" aria-hidden="true"></i>
        {{ isCreatingFlashcards ? '製作中…' : `做成 ${wrongCount} 張快閃卡` }}
      </button>
      <button type="button" data-action="list" @click="$emit('return-to-list')">回考卷列表</button>
    </div>
    <p v-if="message" class="success-message" role="status">{{ message }}</p>
    <p v-if="error" class="error-message" role="alert">{{ error }}</p>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import { useExamStore } from '@/stores/examStore'
import flashcardService from '@/services/flashcardService'

const props = defineProps({
  // 沒答對的題目，包括沒作答的
  wrongQuestionIds: { type: Array, required: true }
})
defineEmits(['retake-exam', 'return-to-list'])

const examStore = useExamStore()
const isBookmarking = ref(false)
const isCreatingFlashcards = ref(false)
const message = ref('')
const error = ref('')
const wrongCount = computed(() => props.wrongQuestionIds.length)

const run = async (busy, action, failed) => {
  busy.value = true
  message.value = ''
  error.value = ''
  try {
    message.value = await action()
  } catch (err) {
    console.error(failed, err)
    error.value = `${failed}，請再試一次`
  } finally {
    busy.value = false
  }
}

const bookmarkWrong = () => run(isBookmarking, async () => {
  await examStore.addBookmark(props.wrongQuestionIds)
  return `已收藏 ${wrongCount.value} 題`
}, '收藏失敗')

const alreadyExists = ({ message: reason = '' }) => /duplicate|already|已/.test(reason)

const createFlashcards = () => run(isCreatingFlashcards, async () => {
  const results = await Promise.allSettled(props.wrongQuestionIds.map((question) => flashcardService.createFlashcard({ question })))
  const failed = results.find(({ status, reason }) => status === 'rejected' && !alreadyExists(reason || {}))
  if (failed) throw failed.reason
  const created = results.filter(({ status }) => status === 'fulfilled').length
  return created ? `已做成 ${created} 張快閃卡` : '這些題目都已經在快閃卡裡了'
}, '快閃卡沒有全部做好')
</script>

<style scoped>
.results-actions {
  margin-top: 24px;
}

.buttons {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

button {
  min-height: 44px;
  padding: 0 18px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--surface);
  color: var(--primary-text);
  font: inherit;
  font-size: 15px;
  font-weight: 600;
  cursor: pointer;
}

button:hover:not(:disabled) {
  background: var(--primary-soft);
}

button:disabled {
  opacity: 0.6;
  cursor: default;
}

.main {
  border-color: transparent;
  background: var(--primary);
  color: var(--on-primary);
}

.main:hover:not(:disabled) {
  background: var(--primary-hover);
}

p {
  margin: 12px 0 0;
  font-size: 15px;
  font-weight: 600;
}

.success-message {
  color: var(--success);
}

.error-message {
  color: var(--danger);
}

@media (max-width: 640px) {
  .buttons {
    display: grid;
  }
}
</style>
