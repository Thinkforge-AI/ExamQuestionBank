<script setup>
import { computed, ref, useTemplateRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { bank, loadBank, addQuestion, updateQuestion, deleteQuestion, questionProblem } from '@/lib/bank'
import { LETTERS, paperTitle, paperKey } from '@/lib/questions'
import { tagQuestions } from '@/lib/tags'
import { saveExam } from '@/lib/exams'
import { notify } from '@/lib/toast'
import LoadState from '@/components/LoadState.vue'
import ManageBand from '@/components/ManageBand.vue'
import TagPicker from '@/components/TagPicker.vue'
import QuestionFields from '@/components/QuestionFields.vue'
import PaperFields from '@/components/PaperFields.vue'

const selected = ref('')
const text = ref('')
const check = ref('') // '' | none | many
const route = useRoute()
const router = useRouter()
const tag = ref(Number(route.query.tag) || 0) // 0 不限、-1 沒有標籤
const shown = ref(50)

const paper = computed(() => bank.papers.find(p => p.key === selected.value))
const list = computed(() => {
  const word = text.value.trim().toLowerCase()
  return (paper.value?.questions || bank.questions).filter(q =>
    (!tag.value || (tag.value < 0 ? !q.tags.length : q.tags.some(t => t.id === tag.value))) &&
    (!word || q.content.toLowerCase().includes(word)) &&
    (!check.value || (check.value === 'none' ? !q.answers.length : q.answers.length > 1)))
})

watch([selected, text, check, tag], () => { shown.value = 50; checked.value = new Set() })

// ---- 勾選一批題目：貼標籤、組成考卷、刪除 ---------------------------------

const checked = ref(new Set())
const allChecked = computed(() => list.value.length > 0 && list.value.every(q => checked.value.has(q.id)))
function toggleCheck(id) {
  const next = new Set(checked.value)
  if (!next.delete(id)) next.add(id)
  checked.value = next
}
const toggleAll = () => { checked.value = allChecked.value ? new Set() : new Set(list.value.map(q => q.id)) }

const tagBox = useTemplateRef('tagBox')
const tagIds = ref([])
function openTags() {
  problem.value = ''
  tagIds.value = []
  tagBox.value.showModal()
}
async function applyTags(remove) {
  busy.value = '儲存中…'
  problem.value = ''
  try {
    await tagQuestions([...checked.value], remove ? [] : tagIds.value, remove ? tagIds.value : [])
    await loadBank(true)
    notify(`${checked.value.size} 題的標籤已更新。`)
    tagBox.value.close()
  } catch (e) {
    problem.value = `沒有成功：${e.message}`
  }
  busy.value = ''
}
async function toExam() {
  busy.value = '建立中…'
  try {
    const ids = list.value.filter(q => checked.value.has(q.id)).map(q => q.id)
    const id = await saveExam({ id: null, name: `新考卷（${ids.length} 題）`, description: '', time_limit: 60, publish: false, question_ids: ids })
    router.push(`/exams/${id}`)
  } catch (e) {
    notify(`考卷沒有建立成功：${e.message}`)
  }
  busy.value = ''
}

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
    ? { ...q, options: [...q.options], answers: [...q.answers], tagIds: q.tags.map(t => t.id) }
    : { id: null, content: '', options: ['', '', '', ''], answers: [], explanation: '', tagIds: [], difficulty: 'normal', source: '', year: paper.value?.year ?? null, category: paper.value?.questions[0].category ?? '', subject: paper.value?.questions[0].subject ?? '' }
  editBox.value.showModal()
}

async function saveQuestion() {
  problem.value = questionProblem(draft.value)
  if (problem.value) return
  busy.value = '儲存中…'
  try {
    const saved = await (draft.value.id ? updateQuestion : addQuestion)(draft.value)
    const id = draft.value.id || saved
    draft.value.id = id // 標籤沒貼成功而再按一次時，不會多出一題
    const had = (bank.byId.get(id)?.tags || []).map(t => t.id)
    const add = draft.value.tagIds.filter(t => !had.includes(t))
    const drop = had.filter(t => !draft.value.tagIds.includes(t))
    if (add.length || drop.length) await tagQuestions([id], add, drop)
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
  <ManageBand title="管理題目">
    <button class="btn accent" @click="edit()">新增一題</button>
  </ManageBand>
  <div class="page">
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
        <select v-model.number="tag" class="input" aria-label="標籤">
          <option :value="0">標籤不限</option>
          <option :value="-1">沒有標籤</option>
          <option v-for="t in bank.tags" :key="t.id" :value="t.id">{{ t.name }}（{{ t.count }}）</option>
        </select>
      </div>
      <div class="list-head">
        <label class="all"><input type="checkbox" :checked="allChecked" @change="toggleAll"><span class="num">{{ checked.size ? `已選 ${checked.size} / ${list.length} 題` : `全選 ${list.length} 題` }}</span></label>
        <div v-if="checked.size" class="row">
          <button class="btn small primary" @click="openTags">貼標籤</button>
          <button class="btn small" :disabled="!!busy" @click="toExam">組成考卷</button>
          <button class="btn small danger" @click="askDelete(list.filter(q => checked.has(q.id)))">刪除</button>
        </div>
        <div v-else-if="paper" class="row">
          <button class="btn quiet" @click="editPaper">改考卷資訊</button>
          <button class="btn quiet wrong-text" @click="askDelete(paper.questions)">刪除整份</button>
        </div>
      </div>
      <ul v-if="list.length" class="sheet">
        <li v-for="q in list.slice(0, shown)" :key="q.id" :class="{ on: checked.has(q.id) }">
          <input type="checkbox" :checked="checked.has(q.id)" :aria-label="`選取題目 ${q.id}`" @change="toggleCheck(q.id)">
          <button @click="edit(q)">
            <span class="num muted small">{{ q.id }}</span>
            <span class="text">{{ q.content }}</span>
            <span class="tags"><span v-for="t in q.tags" :key="t.id" class="tag">{{ t.name }}</span></span>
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
        <TagPicker v-model="draft.tagIds" />
        <p v-if="problem" class="notice bad" role="alert">{{ problem }}</p>
        <div class="dialog-actions">
          <button v-if="draft.id" type="button" class="btn danger left" :disabled="!!busy" @click="askDelete([draft])">刪除</button>
          <button type="button" class="btn" :disabled="!!busy" @click="editBox.close()">取消</button>
          <button class="btn primary" :disabled="!!busy">{{ busy || '儲存' }}</button>
        </div>
      </form>
    </dialog>

    <dialog ref="tagBox" class="narrow" aria-labelledby="tag-title">
      <div class="stack">
        <h2 id="tag-title">替 {{ checked.size }} 題貼標籤</h2>
        <TagPicker v-model="tagIds" label="選要加上或拿掉的標籤" />
        <p v-if="problem" class="notice bad" role="alert">{{ problem }}</p>
        <div class="dialog-actions">
          <button class="btn" :disabled="!!busy" @click="tagBox.close()">取消</button>
          <button class="btn" :disabled="!!busy || !tagIds.length" @click="applyTags(true)">拿掉標籤</button>
          <button class="btn primary" :disabled="!!busy || !tagIds.length" @click="applyTags(false)">{{ busy || '加上標籤' }}</button>
        </div>
      </div>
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
.filters { display: grid; grid-template-columns: 1.4fr 1fr 9rem 11rem; gap: .6rem; }
.list-head { display: flex; align-items: center; justify-content: space-between; min-height: 3.25rem; }
li + li { border-top: 1px solid var(--line); }
li { display: flex; align-items: center; }
li.on { background: var(--print-soft); }
li.on .tag { background: var(--paper); }
input[type="checkbox"] { flex: none; width: 1.15rem; height: 1.15rem; accent-color: var(--print); cursor: pointer; }
li input { margin-left: 1.1rem; }
.all { display: inline-flex; align-items: center; gap: .75rem; padding-left: 1.15rem; cursor: pointer; }
.tags { display: flex; gap: .3rem; }
li button { flex: 1; min-width: 0; display: grid; grid-template-columns: 2.5rem 1fr auto auto; gap: .75rem; align-items: baseline; padding: .7rem 1.1rem; border: 0; background: none; color: inherit; font: inherit; text-align: left; cursor: pointer; }
li button:hover { background: var(--sunken); }
.text { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.more { margin-top: 1rem; text-align: center; }
.left { margin-right: auto; }
@media (max-width: 52rem) { .filters { grid-template-columns: 1fr 1fr; } li button { grid-template-columns: 1fr auto; } li button > .num { display: none; } .tags { grid-column: 1 / -1; grid-row: 2; flex-wrap: wrap; } .tags:empty { display: none; } }
@media (max-width: 40rem) { .filters { grid-template-columns: 1fr; } }
</style>
