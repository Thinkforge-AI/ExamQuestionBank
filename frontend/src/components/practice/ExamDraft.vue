<template>
  <!-- 手機放不下兩欄，平常只留底下這一條，點開才是整張考卷 -->
  <div v-if="questions.length && !open" class="draft-bar">
    <span>已選 <b>{{ questions.length }}</b> 題</span>
    <button type="button" class="primary" @click="open = true">查看考卷</button>
  </div>
  <div v-if="open" class="draft-backdrop" @click="open = false"></div>

  <form class="draft" :class="{ open }" aria-label="這份考卷" @submit.prevent="$emit('create')" @keydown.esc="open = false">
    <div class="draft-head">
      <h2>這份考卷</h2>
      <span class="count" aria-live="polite">{{ questions.length }} 題</span>
      <button type="button" class="icon close" aria-label="收起" @click="open = false">
        <i class="bi bi-x-lg" aria-hidden="true"></i>
      </button>
    </div>

    <div class="fields" :class="{ single: essay }">
      <label>
        名稱
        <input v-model.trim="exam.name" type="text" maxlength="200" required>
      </label>
      <label v-if="!essay">
        作答時間
        <select v-model="exam.timeLimit">
          <option v-for="minutes in TIME_LIMITS" :key="minutes" :value="minutes">{{ minutes ? `${minutes} 分鐘` : '不限時' }}</option>
        </select>
      </label>
    </div>

    <p v-if="!questions.length" class="empty">從左邊點題目，就會加到這裡</p>
    <template v-else>
      <div class="picked-head">
        <span>題目</span>
        <button type="button" class="text" @click="$emit('clear')">全部清除</button>
      </div>
      <ol class="picked">
        <li v-for="(question, index) in questions" :key="question.id">
          <span class="number">{{ index + 1 }}</span>
          <div>
            <div class="content">{{ question.content }}</div>
            <div v-if="question.subject" class="subject">{{ question.subject }}</div>
          </div>
          <button type="button" class="icon" :aria-label="`移除第 ${index + 1} 題`" title="移除" @click="$emit('remove', question.id)">
            <i class="bi bi-x-lg" aria-hidden="true"></i>
          </button>
        </li>
      </ol>
    </template>

    <div class="draft-foot">
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <button type="submit" class="primary" :disabled="creating || !questions.length || !exam.name">
        {{ creating ? '建立中…' : '建立並開始作答' }}
      </button>
      <button type="button" class="secondary" :disabled="!questions.length" @click="$emit('add-to-existing')">加入現有考卷</button>
    </div>
  </form>
</template>

<script setup>
import { ref, watch } from 'vue'

const TIME_LIMITS = [0, 30, 60, 90, 120]

const props = defineProps({
  questions: { type: Array, required: true },
  // 申論題的作答頁不計時
  essay: { type: Boolean, default: false },
  creating: { type: Boolean, default: false },
  error: { type: String, default: '' }
})
defineEmits(['create', 'remove', 'clear', 'add-to-existing'])

// { name, timeLimit }
const exam = defineModel('exam', { type: Object, required: true })

const open = ref(false)
watch(() => props.questions.length, (count) => { if (!count) open.value = false })
</script>

<style scoped>
.draft {
  position: sticky;
  top: 20px;
  display: flex;
  flex-direction: column;
  /* 還沒往下捲時，上面有頁面標題，扣掉它按鈕才不會被切掉 */
  max-height: calc(100vh - var(--header-height, 64px) - 124px);
  border: 1px solid var(--border);
  border-radius: 14px;
  background: var(--surface);
  color: var(--text-primary);
}

.draft-head {
  display: flex;
  align-items: baseline;
  gap: 10px;
  padding: 16px 18px 12px;
}

h2 {
  margin: 0;
  font-size: 18px;
  font-weight: 700;
}

.count {
  color: var(--text-secondary);
  font-size: 15px;
  font-variant-numeric: tabular-nums;
}

.close,
.draft-bar,
.draft-backdrop {
  display: none;
}

.fields {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 112px;
  gap: 10px;
  padding: 0 18px 16px;
}

.fields.single {
  grid-template-columns: minmax(0, 1fr);
}

label {
  color: var(--text-secondary);
  font-size: 13px;
  font-weight: 600;
}

input,
select {
  display: block;
  width: 100%;
  min-height: 42px;
  margin-top: 4px;
  padding: 0 12px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--surface);
  color: var(--text-primary);
  font-size: 15px;
}

.empty {
  margin: 0 18px 16px;
  padding: 28px 12px;
  border: 1px dashed var(--border-strong, var(--border));
  border-radius: 10px;
  color: var(--text-secondary);
  font-size: 14px;
  text-align: center;
}

.picked-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 4px 10px 4px 18px;
  border-top: 1px solid var(--border);
  color: var(--text-secondary);
  font-size: 13px;
  font-weight: 600;
}

.picked {
  flex: 1;
  min-height: 0;
  margin: 0;
  padding: 0;
  overflow-y: auto;
  list-style: none;
}

.picked li {
  display: grid;
  grid-template-columns: 24px minmax(0, 1fr) 36px;
  gap: 6px;
  padding: 8px 8px 8px 18px;
}

.number {
  color: var(--text-secondary);
  font-size: 14px;
  font-variant-numeric: tabular-nums;
  line-height: 1.5;
}

.content {
  display: -webkit-box;
  overflow: hidden;
  font-size: 14px;
  line-height: 1.5;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

.subject {
  color: var(--text-secondary);
  font-size: 13px;
}

.draft-foot {
  display: grid;
  gap: 8px;
  padding: 14px 18px 18px;
  border-top: 1px solid var(--border);
}

.error {
  margin: 0;
  color: var(--danger);
  font-size: 14px;
}

button {
  min-height: 44px;
  padding: 0 16px;
  border: 1px solid transparent;
  border-radius: 10px;
  background: transparent;
  color: var(--primary-text);
  font-size: 15px;
  font-weight: 600;
  cursor: pointer;
}

button:hover:not(:disabled) {
  background: var(--primary-soft);
}

button:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.primary {
  background: var(--primary);
  color: var(--on-primary);
}

.primary:hover:not(:disabled) {
  background: var(--primary-hover);
}

.secondary {
  border-color: var(--border);
}

.text {
  min-height: 36px;
  padding: 0 8px;
  font-size: 13px;
}

.icon {
  width: 36px;
  min-height: 36px;
  padding: 0;
  color: var(--text-secondary);
  font-size: 13px;
}

@media (max-width: 1024px) {
  .draft-bar {
    position: fixed;
    inset: auto 12px 12px;
    z-index: 900;
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 8px 8px 8px 18px;
    border: 1px solid var(--border);
    border-radius: 14px;
    background: var(--surface);
    color: var(--text-primary);
    font-size: 15px;
    box-shadow: 0 8px 28px rgba(0, 0, 0, 0.16);
  }

  .draft {
    display: none;
  }

  .draft-backdrop {
    position: fixed;
    inset: 0;
    z-index: 901;
    display: block;
    background: rgba(15, 23, 42, 0.5);
  }

  .draft.open {
    position: fixed;
    inset: auto 0 0;
    z-index: 902;
    display: flex;
    max-width: 640px;
    max-height: 88dvh;
    margin: 0 auto;
    border-width: 1px 0 0;
    border-radius: 18px 18px 0 0;
  }

  .close {
    display: block;
    align-self: center;
    margin-left: auto;
    font-size: 16px;
  }

  input,
  select {
    font-size: 16px;
  }
}
</style>
