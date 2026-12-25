<template>
  <div class="essay-view">
    <p v-if="loading" class="notice">載入中…</p>
    <div v-else-if="loadError" class="notice">
      <p>{{ loadError }}</p>
      <RouterLink to="/practice">回到考卷列表</RouterLink>
    </div>

    <template v-else>
      <header class="head">
        <button type="button" class="back" aria-label="回到考卷" title="回到考卷" @click="goBack">
          <i class="bi bi-arrow-left" aria-hidden="true"></i>
        </button>
        <div class="names">
          <h1>{{ name.title }}</h1>
          <p>{{ [name.year && `${name.year} 年`, name.category].filter(Boolean).join(' ') }}</p>
        </div>
        <nav aria-label="題目">
          <RouterLink v-for="item in items" :key="item.id" replace :to="{ name: 'Essay', params: { id: item.id } }"
            :class="{ on: item === current }" :aria-current="item === current ? 'page' : undefined">
            第 {{ item.number }} 題
            <span>{{ item.grades.length ? `${Number(item.grades[0].score)} / ${item.points} 分` : `${item.points} 分` }}</span>
          </RouterLink>
        </nav>
      </header>

      <EssayWorkspace :item="current" :save-text="SAVE_TEXT[current.saveState]" :save-failed="current.saveState === 'failed'"
        :before-grade="save" @edit="(text) => onEdit(current, text)" />
    </template>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import EssayWorkspace from '@/components/practice/EssayWorkspace.vue'
import essayService from '@/services/essayService'
import { newEssayItem } from '@/lib/essay'
import { parseExamName } from '@/lib/examName'
import { supabase } from '@/lib/supabase'

const SAVE_DELAY = 1000
const SAVE_TEXT = { idle: '', saving: '儲存中…', saved: '已儲存', failed: '還沒存到雲端，先留在這個瀏覽器' }

const route = useRoute()
const router = useRouter()

const loading = ref(true)
const loadError = ref('')
const examName = ref('')
const items = ref([])
const name = computed(() => parseExamName(examName.value))
const current = computed(() => items.value.find((item) => item.id === Number(route.params.id)) || items.value[0])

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

const onEdit = (item, text) => {
  item.text = text
  local.set(item.id, item.text)
  item.saveState = 'saving'
  clearTimeout(timers.get(item.id))
  timers.set(item.id, setTimeout(() => save(item), SAVE_DELAY))
}

const saveAll = () => items.value.filter((item) => item.text !== item.savedText).forEach(save)
const onHide = () => { if (document.visibilityState === 'hidden') saveAll() }

const goBack = () => router.push({ path: '/practice', query: { deck: name.value.category, year: name.value.year || undefined } })

onMounted(async () => {
  window.addEventListener('online', saveAll)
  document.addEventListener('visibilitychange', onHide)
  try {
    const { data: { session } } = await supabase.auth.getSession()
    userId = session?.user.id || ''
    const paper = await essayService.getPaper(Number(route.params.id))
    const answers = new Map(paper.answers.map((answer) => [answer.question_id, answer.content]))
    examName.value = paper.exam
    items.value = paper.questions.map((question) => {
      const savedText = answers.get(question.id) || ''
      const text = local.get(question.id) ?? savedText
      return {
        ...newEssayItem(question, paper),
        text,
        savedText,
        saveState: savedText && text === savedText ? 'saved' : 'idle',
        saving: false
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

@media (max-width: 900px) {
  .essay-view {
    padding: 16px;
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
}
</style>
