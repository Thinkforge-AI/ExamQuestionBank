<template>
  <div class="essay-view">
    <p v-if="loading" class="notice">載入中…</p>
    <div v-else-if="loadError" class="notice">
      <p>{{ loadError }}</p>
      <RouterLink to="/practice">回到練習模式</RouterLink>
    </div>

    <template v-else>
      <header class="head">
        <button type="button" class="back" aria-label="回到考卷" title="回到考卷" @click="goBack">
          <i class="bi bi-arrow-left" aria-hidden="true"></i>
        </button>
        <div class="names">
          <h1>{{ customId ? examName : name.title }}</h1>
          <p>{{ customId ? '自訂考卷' : [name.year && `${name.year} 年`, name.category].filter(Boolean).join(' ') }}</p>
        </div>
        <nav aria-label="題目">
          <RouterLink v-for="item in items" :key="item.id" replace :to="{ name: 'Essay', params: { id: item.id }, query: route.query }"
            :class="{ on: item === current }" :aria-current="item === current ? 'page' : undefined">
            第 {{ item.number }} 題
            <span>{{ item.grades.length ? `${Number(item.grades[0].score)} / ${item.points} 分` : `${item.points} 分` }}</span>
          </RouterLink>
        </nav>
      </header>

      <!-- 電腦上題目一直在左邊；手機放不下，題目也變成一個分頁 -->
      <div class="columns">
        <h2 v-if="!narrow" class="question-title">題目</h2>
        <div ref="tabsRef" class="tabs" role="tablist" aria-label="內容">
          <button v-for="tab in tabs" :id="`tab-${tab.key}`" :key="tab.key" type="button" role="tab"
            :aria-selected="view === tab.key" aria-controls="essay-panel" :class="{ on: view === tab.key }"
            @click="show(tab.key)">{{ tab.label }}</button>
        </div>

        <section v-if="!narrow || view === 'question'" class="question" aria-label="題目">
          <p v-if="current.origin" class="origin">{{ current.origin }}</p>
          <p class="body">{{ current.body }}</p>
          <details v-if="current.reference">
            <summary>參考條文</summary>
            <p class="body">{{ current.reference }}</p>
          </details>
        </section>

        <div v-if="view !== 'question'" id="essay-panel" class="panel" role="tabpanel" :aria-labelledby="`tab-${view}`">
          <template v-if="view === 'answer'">
            <div class="paper">
              <textarea :key="current.id" v-model="current.text" aria-label="你的作答" :placeholder="PLACEHOLDER"
                :maxlength="MAX_LENGTH" :disabled="current.grading" @input="onInput(current)"></textarea>
              <footer>
                <span class="count">{{ countWords(current.text) }} 字</span>
                <span class="saved" :class="{ failed: current.saveState === 'failed' }" role="status">{{ SAVE_TEXT[current.saveState] }}</span>
                <button type="button" class="grade" :disabled="!!blocked || current.grading" @click="grade(current)">
                  {{ current.grading ? '閱卷中…' : 'AI 閱卷' }}
                </button>
              </footer>
            </div>
            <p v-if="current.grading" class="hint" role="status">通常要等半分鐘到一分鐘。可以先寫別題，回來就會看到結果。</p>
            <p v-else-if="current.error" class="hint error" role="alert">{{ current.error }}</p>
            <p v-else-if="blocked && current.text" class="hint">{{ blocked }}</p>
          </template>

          <template v-else-if="view === 'result'">
            <EssayGrade v-if="shownGrade" :key="shownGrade.id" :grade="shownGrade"
              :changed="shownGrade.answer !== current.text.trim()">
              <label v-if="current.grades.length > 1" class="history">
                閱卷紀錄
                <select v-model="current.shown">
                  <option v-for="(item, index) in current.grades" :key="item.id" :value="index">
                    {{ formatTime(item.created_at) }}，{{ Number(item.score) }} 分
                  </option>
                </select>
              </label>
            </EssayGrade>
            <p v-else class="empty">{{ current.grading ? '閱卷中，通常要等半分鐘到一分鐘。' : '還沒有閱卷結果。寫完按「AI 閱卷」，結果會顯示在這裡。' }}</p>
          </template>

          <EssayExplanation v-else :explanation="current.explanation" :loading="current.explaining"
            :error="current.explainError" @request="explain(current)" />
        </div>
      </div>
    </template>
  </div>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useMediaQuery } from '@vueuse/core'
import EssayExplanation from '@/components/practice/EssayExplanation.vue'
import EssayGrade from '@/components/practice/EssayGrade.vue'
import essayService from '@/services/essayService'
import { countWords, splitReference } from '@/lib/essay'
import { parseExamName } from '@/lib/examName'
import { supabase } from '@/lib/supabase'

const MIN_LENGTH = 30
const MAX_LENGTH = 10000
const SAVE_DELAY = 1000
const PLACEHOLDER = '在這裡作答，會自動存草稿。小題請照題目的編號分開寫，例如「(一)」。'
const SAVE_TEXT = { idle: '', saving: '儲存中…', saved: '已儲存', failed: '還沒存到雲端，先留在這個瀏覽器' }

const route = useRoute()
const router = useRouter()

// 從自訂考卷打開時網址帶著考卷 id
const customId = Number(route.query.exam) || 0
const loading = ref(true)
const loadError = ref('')
const examName = ref('')
const items = ref([])
const tabsRef = ref(null)
const name = computed(() => parseExamName(examName.value))
const current = computed(() => items.value.find((item) => item.id === Number(route.params.id)) || items.value[0])
const shownGrade = computed(() => current.value.grades[current.value.shown])

// ---- 分頁，每題記住自己停在哪一頁 -----------------------------------------
const narrow = useMediaQuery('(max-width: 900px)')
const view = computed(() => (!narrow.value && current.value.tab === 'question' ? 'answer' : current.value.tab))
const tabs = computed(() => [
  ...(narrow.value ? [{ key: 'question', label: '題目' }] : []),
  { key: 'answer', label: '作答' },
  { key: 'result', label: '閱卷結果' },
  { key: 'explanation', label: '解析' }
])

const show = async (tab) => {
  current.value.tab = tab
  await nextTick()
  // 往下捲過之後換頁，要回到新一頁的開頭
  const past = tabsRef.value.parentElement.getBoundingClientRect().top - parseInt(getComputedStyle(tabsRef.value).top)
  if (past < 0) window.scrollBy(0, past)
}

// 不能送出的原因；同一份內容不用再改一次
const blocked = computed(() => {
  const text = current.value.text.trim()
  if (text.length < MIN_LENGTH) return `至少寫 ${MIN_LENGTH} 個字才能閱卷`
  if (current.value.grades[0]?.answer === text) return '這份內容已經閱卷過，改過再送出'
  return ''
})

const formatTime = (time) =>
  new Date(time).toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })

// ---- 自動存草稿 -----------------------------------------------------------
// 每次輸入先留一份在瀏覽器，存到雲端後才刪，斷線或直接關掉分頁也不會不見
let userId = ''
const localKey = (id) => `essay-draft:${userId}:${id}`
const local = {
  get: (id) => { try { return localStorage.getItem(localKey(id)) } catch { return null } },
  set: (id, text) => { try { localStorage.setItem(localKey(id), text) } catch { /* 空間滿了就只靠雲端 */ } },
  remove: (id) => { try { localStorage.removeItem(localKey(id)) } catch { /* 同上 */ } }
}

const timers = new Map()

const save = async (item) => {
  clearTimeout(timers.get(item.id))
  timers.delete(item.id)
  if (item.saving) return // 存完會再檢查一次有沒有新的內容
  item.saving = true
  try {
    while (item.text !== item.savedText) {
      const text = item.text
      item.saveState = 'saving'
      await essayService.saveAnswer(item.id, text)
      item.savedText = text
    }
    local.remove(item.id)
    item.saveState = 'saved'
  } catch (error) {
    console.error('草稿沒有存成功:', error)
    item.saveState = 'failed'
  } finally {
    item.saving = false
  }
}

const onInput = (item) => {
  local.set(item.id, item.text)
  item.saveState = 'saving'
  clearTimeout(timers.get(item.id))
  timers.set(item.id, setTimeout(() => save(item), SAVE_DELAY))
}

const saveAll = () => items.value.filter((item) => item.text !== item.savedText).forEach(save)
const onHide = () => { if (document.visibilityState === 'hidden') saveAll() }

// ---- 閱卷 -----------------------------------------------------------------
const grade = async (item) => {
  item.grading = true
  item.error = ''
  try {
    if (item.text !== item.savedText) await save(item)
    item.grades.unshift(await essayService.grade(item.id, item.text.trim()))
    item.shown = 0
    if (item === current.value) await show('result')
    else item.tab = 'result'
  } catch (error) {
    item.error = error.message
  } finally {
    item.grading = false
  }
}

const explain = async (item) => {
  item.explaining = true
  item.explainError = ''
  try {
    item.explanation = await essayService.explain(item.id)
  } catch (error) {
    item.explainError = error.message
  } finally {
    item.explaining = false
  }
}

const goBack = () => router.push({ path: '/practice', query: customId ? {} : { deck: name.value.category, year: name.value.year || undefined } })

onMounted(async () => {
  window.addEventListener('online', saveAll)
  document.addEventListener('visibilitychange', onHide)
  try {
    const { data: { session } } = await supabase.auth.getSession()
    userId = session?.user.id || ''
    const paper = await essayService.getPaper(Number(route.params.id), customId)
    const answers = new Map(paper.answers.map((answer) => [answer.question_id, answer.content]))
    examName.value = paper.exam
    items.value = paper.questions.map((question) => {
      const savedText = answers.get(question.id) || ''
      const text = local.get(question.id) ?? savedText
      return {
        id: question.id,
        number: question.number,
        points: question.points,
        origin: question.origin,
        ...splitReference(question.content),
        text,
        savedText,
        saveState: savedText && text === savedText ? 'saved' : 'idle',
        saving: false,
        grades: paper.grades.filter((item) => item.question_id === question.id),
        shown: 0,
        tab: 'question',
        explanation: paper.explanations.find((item) => item.question_id === question.id) || null,
        explaining: false,
        explainError: '',
        grading: false,
        error: ''
      }
    })
    saveAll()
  } catch (error) {
    console.error('載入申論題失敗:', error)
    loadError.value = '找不到這份考卷，或目前連不上。'
  } finally {
    loading.value = false
  }
})

onBeforeUnmount(() => {
  window.removeEventListener('online', saveAll)
  document.removeEventListener('visibilitychange', onHide)
  timers.forEach(clearTimeout)
  saveAll()
})
</script>

<style scoped>
.essay-view {
  max-width: 1400px;
  margin: 0 auto;
  padding: 24px;
  color: var(--text-primary);
}

.notice {
  padding: 80px 0;
  color: var(--text-secondary);
  font-size: 17px;
  text-align: center;
}

.head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px 16px;
  margin-bottom: 20px;
}

.back {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 44px;
  height: 44px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--surface);
  color: var(--text-primary);
  font-size: 18px;
  cursor: pointer;
}

.back:hover {
  background: var(--primary-soft);
}

.names {
  flex: 1;
  min-width: 200px;
}

h1 {
  margin: 0;
  font-size: 22px;
  font-weight: 700;
  line-height: 1.35;
}

.names p {
  margin: 0;
  color: var(--text-secondary);
  font-size: 15px;
}

nav {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

nav a {
  display: flex;
  flex-direction: column;
  justify-content: center;
  min-height: 48px;
  padding: 4px 16px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--surface);
  color: var(--text-primary);
  font-size: 15px;
  font-weight: 600;
  line-height: 1.35;
  text-decoration: none;
}

nav a span {
  color: var(--text-secondary);
  font-size: 13px;
  font-weight: 400;
}

nav a:hover,
nav a.on {
  background: var(--primary-soft);
}

nav a.on {
  border-color: var(--primary);
  color: var(--primary-text);
}

.columns {
  /* 左右兩塊一樣高，剛好放滿畫面 */
  --pane: max(440px, calc(100vh - var(--header-height, 64px) - 176px));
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
  top: var(--header-height, 64px);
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

.question {
  grid-area: 2 / 1;
  position: sticky;
  top: calc(var(--header-height, 64px) + 64px);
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
  .essay-view {
    padding: 16px;
  }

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
  }

  .question {
    position: static;
    height: auto;
    padding: 18px;
  }

  textarea {
    padding: 18px;
  }
}

@media (max-width: 640px) {
  nav {
    flex-wrap: nowrap;
    width: 100%;
  }

  nav a {
    flex: 1;
    padding: 4px 10px;
  }

  .tabs button {
    flex: 1;
    padding: 0 4px;
  }
}
</style>
