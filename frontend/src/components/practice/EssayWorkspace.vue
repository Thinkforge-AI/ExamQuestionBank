<template>
  <!-- 電腦上題目一直在左邊；手機放不下，題目也變成一個分頁 -->
  <div class="columns">
    <h2 v-if="!narrow" class="question-title">題目</h2>
    <h2 v-if="tabs.length === 1" class="question-title answer-title">作答</h2>
    <div v-else ref="tabsRef" class="tabs" role="tablist" aria-label="內容">
      <button v-for="tab in tabs" :id="`tab-${tab.key}`" :key="tab.key" type="button" role="tab"
        :aria-selected="view === tab.key" aria-controls="essay-panel" :class="{ on: view === tab.key }"
        @click="show(tab.key)">{{ tab.label }}</button>
    </div>

    <section v-if="!narrow || view === 'question'" class="question" aria-label="題目">
      <p v-if="item.origin" class="origin">{{ item.origin }}</p>
      <p class="body">{{ item.body }}</p>
      <details v-if="item.reference">
        <summary>參考條文</summary>
        <p class="body">{{ item.reference }}</p>
      </details>
    </section>

    <div v-if="view !== 'question'" id="essay-panel" class="panel" role="tabpanel" :aria-labelledby="tabs.length > 1 ? `tab-${view}` : undefined">
      <template v-if="view === 'answer'">
        <div class="paper">
          <textarea :key="item.id" v-model="text" aria-label="你的作答" :placeholder="readonly ? '這題沒有作答' : PLACEHOLDER"
            :maxlength="MAX_LENGTH" :readonly="readonly" :disabled="item.grading"></textarea>
          <footer>
            <span class="count">{{ countWords(item.text) }} 字</span>
            <span class="saved" :class="{ failed: saveFailed }" role="status">{{ saveText }}</span>
            <button v-if="aids" type="button" class="grade" :disabled="!!blocked || item.grading" @click="grade(item)">
              {{ item.grading ? '閱卷中…' : 'AI 閱卷' }}
            </button>
          </footer>
        </div>
        <template v-if="aids">
          <p v-if="item.grading" class="hint" role="status">通常要等半分鐘到一分鐘。可以先{{ readonly ? '看' : '寫' }}別題，回來就會看到結果。</p>
          <p v-else-if="item.error" class="hint error" role="alert">{{ item.error }}</p>
          <p v-else-if="blocked && item.text" class="hint">{{ blocked }}</p>
        </template>
      </template>

      <template v-else-if="view === 'result'">
        <EssayGrade v-if="shownGrade && !(readonly && item.grading)" :key="shownGrade.id" :grade="shownGrade" :changed="shownGrade.answer !== item.text.trim()">
          <label v-if="item.grades.length > 1" class="history">
            閱卷紀錄
            <select :value="item.shown" @change="update({ shown: Number($event.target.value) })">
              <option v-for="(record, index) in item.grades" :key="record.id" :value="index">
                {{ formatTime(record.created_at) }}，{{ Number(record.score) }} 分
              </option>
            </select>
          </label>
        </EssayGrade>
        <div v-else-if="item.grading" class="empty" role="status">
          <span class="spinner" aria-hidden="true"></span>
          <p class="waiting">閱卷中</p>
          <p>通常要等半分鐘到一分鐘，好了會直接顯示在這裡。</p>
        </div>
        <div v-else-if="item.error" class="empty">
          <p class="failed" role="alert">{{ item.error }}</p>
          <button type="button" class="grade" :disabled="!!blocked" @click="grade(item)">再試一次</button>
        </div>
        <p v-else class="empty">{{ readonly && blocked ? `這題沒有閱卷，${blocked}。` : `還沒有閱卷結果。${readonly ? '到「作答」' : '寫完'}按「AI 閱卷」，結果會顯示在這裡。` }}</p>
      </template>

      <EssayExplanation v-else :explanation="item.explanation" :loading="item.explaining"
        :error="item.explainError" @request="explain(item)" />
    </div>
  </div>
</template>

<script setup>
import { computed, nextTick, ref } from 'vue'
import { useMediaQuery } from '@vueuse/core'
import EssayExplanation from './EssayExplanation.vue'
import EssayGrade from './EssayGrade.vue'
import essayService from '@/services/essayService'
import { countWords, MIN_ANSWER } from '@/lib/essay'

const MAX_LENGTH = 10000
const PLACEHOLDER = '在這裡作答，會自動儲存。小題請照題目的編號分開寫，例如「(一)」。'

const props = defineProps({
  // lib/essay 的 newEssayItem。閱卷要等一陣子，換題或換頁後結果還是寫回這一題，所以狀態都放在上面
  item: { type: Object, required: true },
  // AI 閱卷和解析，模擬考交卷前不給
  aids: { type: Boolean, default: true },
  readonly: { type: Boolean, default: false },
  saveText: { type: String, default: '' },
  saveFailed: { type: Boolean, default: false },
  // 送出閱卷前先存好作答
  beforeGrade: { type: Function, default: () => {} }
})
const emit = defineEmits(['edit'])

const update = (values, item = props.item) => Object.assign(item, values)
const text = computed({ get: () => props.item.text, set: (value) => emit('edit', value) })
const shownGrade = computed(() => props.item.grades[props.item.shown])

// ---- 分頁，每題記住自己停在哪一頁 -----------------------------------------
const tabsRef = ref(null)
const narrow = useMediaQuery('(max-width: 900px)')
const tabs = computed(() => [
  ...(narrow.value ? [{ key: 'question', label: '題目' }] : []),
  { key: 'answer', label: '作答' },
  ...(props.aids ? [{ key: 'result', label: '閱卷結果' }, { key: 'explanation', label: '解析' }] : [])
])
const view = computed(() => (tabs.value.some(({ key }) => key === props.item.tab) ? props.item.tab : 'answer'))

const show = async (tab) => {
  update({ tab })
  await nextTick()
  if (!tabsRef.value) return
  // 往下捲過之後換頁，要回到新一頁的開頭
  const past = tabsRef.value.parentElement.getBoundingClientRect().top - parseInt(getComputedStyle(tabsRef.value).top)
  if (past < 0) window.scrollBy(0, past)
}

// ---- 閱卷和解析 -----------------------------------------------------------
// 不能送出的原因；同一份內容不用再改一次
const blocked = computed(() => {
  const answer = props.item.text.trim()
  if (answer.length < MIN_ANSWER) return `至少寫 ${MIN_ANSWER} 個字才能閱卷`
  if (props.item.grades[0]?.answer === answer) return props.readonly ? '這份作答已經閱卷過' : '這份內容已經閱卷過，改過再送出'
  return ''
})

const formatTime = (time) =>
  new Date(time).toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })

const grade = async (item) => {
  const done = await essayService.grade(item, props.beforeGrade)
  if (!done) return
  if (item === props.item) await show('result')
  else update({ tab: 'result' }, item)
}

const explain = async (item) => {
  update({ explaining: true, explainError: '' }, item)
  try {
    update({ explanation: await essayService.explain(item.id) }, item)
  } catch (error) {
    update({ explainError: error.message }, item)
  } finally {
    update({ explaining: false }, item)
  }
}
</script>

<style scoped>
.columns {
  /* 左右兩塊一樣高，剛好放滿畫面 */
  --pane: max(440px, calc(100vh - var(--header-height, 64px) - var(--pane-gap, 176px)));
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  grid-template-rows: auto 1fr;
  align-items: start;
  gap: 12px 24px;
}

.tabs,
.question-title {
  position: sticky;
  z-index: 1;
  top: var(--pane-top, var(--header-height, 64px));
  display: flex;
  align-items: center;
  min-height: 60px;
  margin: -8px 0;
  padding: 8px 0;
  background: var(--bg-page);
}

.tabs {
  grid-area: 1 / 2;
  gap: 4px;
}

.question-title {
  grid-area: 1 / 1;
  color: var(--text-primary);
  font-size: 16px;
  font-weight: 600;
}

.answer-title {
  grid-column: 2;
}

.tabs button {
  min-height: 44px;
  padding: 0 18px;
  border: 0;
  border-radius: 10px;
  background: transparent;
  color: var(--text-secondary);
  font-size: 16px;
  font-weight: 600;
  cursor: pointer;
}

.tabs button:hover,
.tabs button.on {
  background: var(--primary-soft);
  color: var(--primary-text);
}

.panel {
  grid-area: 2 / 2;
  min-width: 0;
}

.panel > :deep(section),
.panel > .empty {
  min-height: var(--pane);
}

.empty {
  margin: 0;
  padding: 72px 24px;
  border: 1px solid var(--border);
  border-radius: 14px;
  background: var(--surface);
  color: var(--text-secondary);
  font-size: 16px;
  text-align: center;
}

.empty p {
  margin: 0;
}

.empty .waiting {
  margin: 14px 0 4px;
  color: var(--text-primary);
  font-size: 19px;
  font-weight: 700;
}

.empty .failed {
  color: var(--danger);
}

.empty .grade {
  margin: 16px auto 0;
}

.spinner {
  display: inline-block;
  width: 32px;
  height: 32px;
  border: 3px solid var(--border);
  border-top-color: var(--primary);
  border-radius: 50%;
  animation: spin 1s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

.question {
  grid-area: 2 / 1;
  position: sticky;
  top: calc(var(--pane-top, var(--header-height, 64px)) + 64px);
  overflow-y: auto;
  height: var(--pane);
  padding: 24px;
  border: 1px solid var(--border);
  border-radius: 14px;
  background: var(--surface);
}

.body {
  margin: 0;
  font-size: 17px;
  line-height: 1.9;
  overflow-wrap: anywhere;
  white-space: pre-line;
}

.origin {
  margin: 0 0 12px;
  color: var(--text-secondary);
  font-size: 14px;
}

details {
  margin-top: 20px;
  padding-top: 12px;
  border-top: 1px solid var(--border);
}

summary {
  padding: 8px 0;
  color: var(--primary-text);
  font-size: 16px;
  font-weight: 600;
  cursor: pointer;
}

details .body {
  color: var(--text-secondary);
  font-size: 15px;
}

.paper {
  display: flex;
  flex-direction: column;
  min-height: var(--pane);
  overflow: hidden;
  border: 1px solid var(--border);
  border-radius: 14px;
  background: var(--surface);
}

.paper:focus-within {
  border-color: var(--primary);
}

textarea {
  display: block;
  width: 100%;
  flex: 1;
  padding: 24px;
  border: 0;
  outline: 0;
  background: transparent;
  color: var(--text-primary);
  font: inherit;
  font-size: 17px;
  line-height: 1.9;
  resize: none;
}

textarea::placeholder {
  color: var(--text-secondary);
}

.paper footer {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 16px;
  padding: 12px 16px 12px 24px;
  border-top: 1px solid var(--border);
  color: var(--text-secondary);
  font-size: 15px;
}

.count {
  font-variant-numeric: tabular-nums;
}

.saved.failed,
.hint.error {
  color: var(--danger);
}

.grade {
  min-height: 44px;
  margin-left: auto;
  padding: 0 22px;
  border: 0;
  border-radius: 10px;
  background: var(--primary);
  color: var(--on-primary);
  font-size: 16px;
  font-weight: 600;
  cursor: pointer;
}

.grade:hover:not(:disabled) {
  background: var(--primary-hover);
}

.grade:disabled {
  opacity: 0.5;
  cursor: default;
}

.hint {
  margin: 10px 4px 0;
  color: var(--text-secondary);
  font-size: 15px;
}

.history {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--text-secondary);
  font-size: 14px;
}

.history select {
  min-height: 40px;
  padding: 0 10px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--surface);
  color: var(--text-primary);
  font: inherit;
}

@media (max-width: 900px) {
  .columns {
    --pane: 60vh;
    grid-template-columns: minmax(0, 1fr);
  }

  .tabs,
  .panel,
  .question {
    grid-column: 1;
  }

  .question {
    grid-row: 2;
    position: static;
    height: auto;
    padding: 18px;
  }

  textarea {
    padding: 18px;
  }
}

@media (max-width: 640px) {
  .tabs button {
    flex: 1;
    padding: 0 4px;
  }
}
</style>
