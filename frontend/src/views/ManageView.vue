<script setup>
import { computed, ref, useTemplateRef } from 'vue'
import { bank, loadBank, addQuestion, updateQuestion, deleteQuestion, questionProblem } from '@/lib/bank'
import { LETTERS, paperTitle, paperKey } from '@/lib/questions'
import { notify } from '@/lib/toast'
import LoadState from '@/components/LoadState.vue'
import QuestionFields from '@/components/QuestionFields.vue'
import PaperFields from '@/components/PaperFields.vue'

const selected = ref('')
const text = ref('')
const check = ref('') // '' | none | many
const shown = ref(50)

const paper = computed(() => bank.papers.find(p => p.key === selected.value))
const list = computed(() => {
  const word = text.value.trim().toLowerCase()
  return (paper.value?.questions || bank.questions).filter(q =>
    (!word || q.content.toLowerCase().includes(word)) &&
    (!check.value || (check.value === 'none' ? !q.answers.length : q.answers.length > 1)))
})

const editBox = useTemplateRef('editBox')
const paperBox = useTemplateRef('paperBox')
const deleteBox = useTemplateRef('deleteBox')
const draft = ref(null)
const paperDraft = ref(null)
const doomed = ref([]) // 等著確認刪除的題目
const busy = ref('')
const problem = ref('')

function edit(q) {
  problem.value = ''
  draft.value = q
    ? { ...q, options: [...q.options], answers: [...q.answers] }
    : { id: null, content: '', options: ['', '', '', ''], answers: [], explanation: '', difficulty: 'normal', source: '', year: paper.value?.year ?? null, category: paper.value?.questions[0].category ?? '', subject: paper.value?.questions[0].subject ?? '' }
  editBox.value.showModal()
}

async function saveQuestion() {
  problem.value = questionProblem(draft.value)
  if (problem.value) return
  busy.value = '儲存中…'
  try {
    await (draft.value.id ? updateQuestion : addQuestion)(draft.value)
    await loadBank(true)
    editBox.value.close()
    notify('題目已儲存。')
  } catch (e) {
    problem.value = `沒有存成功：${e.message}`
  }
  busy.value = ''
}

function editPaper() {
  problem.value = ''
  const { year, category, subject } = paper.value.questions[0]
  paperDraft.value = { year, category, subject }
  paperBox.value.showModal()
}

/** 一題一題送；中途失敗就停下來，已經完成的不會還原 */
async function each(items, label, action) {
  for (const [i, item] of items.entries()) {
    busy.value = `${label} ${i + 1} / ${items.length}`
    await action(item)
  }
}

async function savePaper() {
  problem.value = ''
  try {
    await each(paper.value.questions, '更新第', q => updateQuestion({ ...q, ...paperDraft.value }))
    notify('考卷資訊已更新。')
    paperBox.value.close()
  } catch (e) {
    problem.value = `更新到一半停住了：${e.message}。再按一次儲存會接著完成。`
  }
  await loadBank(true).catch(() => {})
  selected.value = bank.papers.some(p => p.key === selected.value) ? selected.value : paperKey(paperDraft.value)
  busy.value = ''
}

function askDelete(questions) {
  problem.value = ''
  doomed.value = questions
  deleteBox.value.showModal()
}

async function confirmDelete() {
  problem.value = ''
  try {
    await each(doomed.value, '刪除第', q => deleteQuestion(q.id))
    notify(`已刪除 ${doomed.value.length} 題。`)
    deleteBox.value.close()
    editBox.value.close()
  } catch (e) {
    problem.value = `刪到一半停住了：${e.message}`
  }
  await loadBank(true).catch(() => {})
  doomed.value = doomed.value.filter(q => bank.byId.has(q.id))
  if (!paper.value) selected.value = ''
  busy.value = ''
}
</script>

<template>
  <div class="page">
    <div class="page-head">
      <h1>管理題目</h1>
      <div class="row">
        <button class="btn" @click="edit()">新增一題</button>
        <router-link class="btn primary" to="/manage/import">匯入考卷 PDF</router-link>
      </div>
    </div>
    <LoadState>
      <div class="filters">
        <select v-model="selected" class="input" aria-label="考卷">
          <option value="">所有考卷</option>
          <option v-for="p in bank.papers" :key="p.key" :value="p.key">{{ paperTitle(p) }}（{{ p.questions.length }} 題）</option>
        </select>
        <input v-model="text" class="input" type="search" placeholder="搜尋題目" aria-label="搜尋題目">
        <select v-model="check" class="input" aria-label="答案狀況">
          <option value="">答案不限</option>
          <option value="none">沒有答案</option>
          <option value="many">多個答案</option>
        </select>
      </div>
      <div class="list-head">
        <p class="muted small num">{{ list.length }} 題</p>
        <div v-if="paper" class="row">
          <button class="btn quiet" @click="editPaper">改考卷資訊</button>
          <button class="btn quiet wrong-text" @click="askDelete(paper.questions)">刪除整份</button>
        </div>
      </div>
      <ul v-if="list.length" class="sheet">
        <li v-for="q in list.slice(0, shown)" :key="q.id">
          <button @click="edit(q)">
            <span class="num muted small">{{ q.id }}</span>
            <span class="text">{{ q.content }}</span>
            <span :class="q.answers.length ? 'muted' : 'wrong-text'">{{ q.answers.map(i => LETTERS[i]).join('') || '沒有答案' }}</span>
          </button>
        </li>
      </ul>
      <p v-else class="sheet empty muted">沒有符合的題目。</p>
      <p v-if="list.length > shown" class="more"><button class="btn" @click="shown += 50">再顯示 {{ Math.min(50, list.length - shown) }} 題</button></p>
    </LoadState>

    <dialog ref="editBox" aria-labelledby="edit-title">
      <form v-if="draft" @submit.prevent="saveQuestion">
        <h2 id="edit-title">{{ draft.id ? `編輯題目 ${draft.id}` : '新增題目' }}</h2>
        <PaperFields v-model="draft" />
        <QuestionFields v-model="draft" />
        <p v-if="problem" class="notice bad" role="alert">{{ problem }}</p>
        <div class="dialog-actions">
          <button v-if="draft.id" type="button" class="btn danger left" :disabled="!!busy" @click="askDelete([draft])">刪除</button>
          <button type="button" class="btn" :disabled="!!busy" @click="editBox.close()">取消</button>
          <button class="btn primary" :disabled="!!busy">{{ busy || '儲存' }}</button>
        </div>
      </form>
    </dialog>

    <dialog ref="paperBox" aria-labelledby="paper-title">
      <form v-if="paperDraft" @submit.prevent="savePaper">
        <h2 id="paper-title">改考卷資訊</h2>
        <PaperFields v-model="paperDraft" />
        <p v-if="problem" class="notice bad" role="alert">{{ problem }}</p>
        <div class="dialog-actions">
          <button type="button" class="btn" :disabled="!!busy" @click="paperBox.close()">取消</button>
          <button class="btn primary" :disabled="!!busy">{{ busy || '儲存' }}</button>
        </div>
      </form>
    </dialog>

    <dialog ref="deleteBox" class="narrow" aria-labelledby="delete-title">
      <div class="stack">
        <h2 id="delete-title">刪除 {{ doomed.length }} 題？</h2>
        <p>刪掉就救不回來，大家的錯題和收藏裡也會一起消失。</p>
        <p v-if="problem" class="notice bad" role="alert">{{ problem }}</p>
        <div class="dialog-actions">
          <button class="btn" :disabled="!!busy" @click="deleteBox.close()">取消</button>
          <button class="btn danger" :disabled="!!busy || !doomed.length" @click="confirmDelete">{{ busy || `刪除 ${doomed.length} 題` }}</button>
        </div>
      </div>
    </dialog>
  </div>
</template>

<style scoped>
.filters { display: grid; grid-template-columns: 1.4fr 1fr 9rem; gap: .6rem; }
.list-head { display: flex; align-items: center; justify-content: space-between; min-height: 3.25rem; }
li + li { border-top: 1px solid var(--line); }
li button { width: 100%; display: grid; grid-template-columns: 2.5rem 1fr auto; gap: .75rem; align-items: baseline; padding: .7rem 1.1rem; border: 0; background: none; color: inherit; font: inherit; text-align: left; cursor: pointer; }
li button:hover { background: var(--sunken); }
.text { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.more { margin-top: 1rem; text-align: center; }
.left { margin-right: auto; }
@media (max-width: 40rem) { .filters { grid-template-columns: 1fr; } }
</style>
