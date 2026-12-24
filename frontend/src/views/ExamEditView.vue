<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { onBeforeRouteLeave, useRouter } from 'vue-router'
import { auth } from '@/lib/auth'
import { bank, loadBank } from '@/lib/bank'
import { exams, loadExams, saveExam } from '@/lib/exams'
import { LETTERS, paperTitle, shuffle, suggestedMinutes } from '@/lib/questions'
import { notify } from '@/lib/toast'

const props = defineProps({ id: { type: Number, default: null } })
const router = useRouter()

const stage = ref('loading') // loading | error | missing | ready
const draft = ref({ id: null, name: '', description: '', time_limit: 60, publish: false, question_ids: [] })
const before = ref('')
const saving = ref(false)
const problem = ref('')
const dirty = computed(() => stage.value === 'ready' && JSON.stringify(draft.value) !== before.value)

async function open() {
  stage.value = 'loading'
  try {
    await Promise.all([loadBank(), props.id ? loadExams() : null])
    if (props.id) {
      if (exams.error) throw exams.error
      const found = exams.list.find(e => e.id === props.id)
      if (!found || !(found.is_owner || auth.isAdmin)) { stage.value = 'missing'; return }
      const { id, name, description, time_limit, publish, question_ids } = found
      draft.value = { id, name, description, time_limit, publish, question_ids: question_ids.filter(q => bank.byId.has(q)) }
    }
    before.value = JSON.stringify(draft.value)
    stage.value = 'ready'
  } catch {
    stage.value = 'error'
  }
}

const chosen = computed(() => draft.value.question_ids.map(id => bank.byId.get(id)).filter(Boolean))
const chosenSet = computed(() => new Set(draft.value.question_ids))

async function save() {
  problem.value = ''
  if (!draft.value.name.trim()) { problem.value = '請先替考卷取個名字。'; return }
  saving.value = true
  try {
    const id = await saveExam(draft.value)
    before.value = JSON.stringify(draft.value)
    notify('考卷已儲存。')
    if (!props.id) router.replace(`/exams/${id}`)
  } catch (e) {
    problem.value = `沒有存成功：${e.message}`
  }
  saving.value = false
}

// ---- 考卷裡的題目 ---------------------------------------------------------

function move(from, to) {
  const ids = draft.value.question_ids
  if (to < 0 || to >= ids.length || from === to) return
  ids.splice(to, 0, ...ids.splice(from, 1))
}
const remove = (id) => { draft.value.question_ids = draft.value.question_ids.filter(x => x !== id) }
function clear() {
  const old = draft.value.question_ids
  draft.value.question_ids = []
  undo.value = old
}
const undo = ref(null)

const dragging = ref(-1)
const over = ref(-1)
function drop(i) {
  if (dragging.value >= 0) move(dragging.value, i)
  dragging.value = over.value = -1
}

// ---- 從題庫挑題 -----------------------------------------------------------

const STEP = 40
const text = ref('')
const paper = ref('')
const tag = ref(0)
const hideChosen = ref(false)
const amount = ref(10)
const shown = ref(STEP)
const pool = computed(() => {
  const words = text.value.trim().toLowerCase().split(/\s+/).filter(Boolean)
  return (bank.papers.find(p => p.key === paper.value)?.questions || bank.questions).filter(q =>
    (!tag.value || q.tags.some(t => t.id === tag.value)) &&
    (!hideChosen.value || !chosenSet.value.has(q.id)) &&
    words.every(w => q.content.toLowerCase().includes(w)))
})
const left = computed(() => pool.value.filter(q => !chosenSet.value.has(q.id)))

const add = (list) => { draft.value.question_ids = [...draft.value.question_ids, ...list.map(q => q.id)] }
function pickRandom() {
  const got = shuffle(left.value.filter(q => q.answers.length)).slice(0, Math.max(1, amount.value || 0))
  add(got)
  notify(got.length ? `加了 ${got.length} 題。` : '符合條件的題目都加過了。')
}
const toggle = (q) => chosenSet.value.has(q.id) ? remove(q.id) : add([q])

const warn = (e) => { if (dirty.value) e.preventDefault() }
onMounted(() => { window.addEventListener('beforeunload', warn); open() })
onBeforeUnmount(() => window.removeEventListener('beforeunload', warn))
onBeforeRouteLeave(() => !dirty.value || window.confirm('考卷還沒儲存，確定要離開嗎？'))
</script>

<template>
  <div class="top">
    <div class="inner">
      <router-link class="btn quiet" to="/exams">返回考卷</router-link>
      <p class="title">{{ draft.name || '新考卷' }}</p>
      <template v-if="stage === 'ready'">
        <span class="state small" role="status">{{ dirty ? '有還沒儲存的變更' : id ? '已儲存' : '' }}</span>
        <router-link v-if="id && !dirty && chosen.length" class="btn try" :to="`/practice/${encodeURIComponent(`@exam.${id}`)}`">試做</router-link>
        <button class="btn accent" :disabled="saving || !dirty" @click="save">{{ saving ? '儲存中…' : '儲存' }}</button>
      </template>
    </div>
  </div>

  <p v-if="stage === 'loading'" class="empty muted" role="status">載入考卷中…</p>
  <div v-else-if="stage === 'error'" class="empty" role="alert"><p>考卷載入失敗，請檢查網路。</p><button class="btn" @click="open">重新載入</button></div>
  <div v-else-if="stage === 'missing'" class="empty"><p>找不到這份考卷，或是你不能編輯它。</p><router-link class="btn" to="/exams">返回考卷</router-link></div>

  <div v-else class="page">
    <p v-if="problem" class="notice bad" role="alert">{{ problem }}</p>
    <section class="sheet about">
      <label class="field name"><span>考卷名稱</span><input v-model="draft.name" class="input" maxlength="200" placeholder="例如：憲法衝刺卷"></label>
      <label class="field"><span>作答時間（分鐘，0 是不限時）</span><input v-model.number="draft.time_limit" class="input num" type="number" min="0" max="600"></label>
      <label class="field desc"><span>說明（選填）</span><input v-model="draft.description" class="input" maxlength="500"></label>
      <label v-if="auth.isAdmin" class="check"><input v-model="draft.publish" type="checkbox"><span><b>公開</b>，所有人都能在首頁看到</span></label>
    </section>

    <div class="cols">
      <section aria-labelledby="chosen-title">
        <div class="head">
          <h2 id="chosen-title">考卷裡的題目 <span class="num">{{ chosen.length }}</span></h2>
          <div class="row">
            <button v-if="undo && !chosen.length" class="btn small" @click="draft.question_ids = undo; undo = null">復原</button>
            <button v-if="chosen.length" class="btn small" @click="draft.time_limit = suggestedMinutes(chosen.length)">時間設為 {{ suggestedMinutes(chosen.length) }} 分</button>
            <button v-if="chosen.length > 1" class="btn small" @click="draft.question_ids = shuffle(draft.question_ids)">打亂順序</button>
            <button v-if="chosen.length" class="btn small" @click="clear">清空</button>
          </div>
        </div>
        <ol v-if="chosen.length" class="sheet list">
          <li
            v-for="(q, i) in chosen" :key="q.id" draggable="true" :class="{ dragging: dragging === i, over: over === i && dragging !== i }"
            @dragstart="dragging = i; $event.dataTransfer.effectAllowed = 'move'" @dragover.prevent="over = i" @drop.prevent="drop(i)" @dragend="dragging = over = -1"
          >
            <span class="grip num" title="拖曳可以換位置">{{ i + 1 }}</span>
            <span class="text">{{ q.content }}</span>
            <span class="tools">
              <button :disabled="i === 0" :aria-label="`第 ${i + 1} 題往上移`" @click="move(i, i - 1)">↑</button>
              <button :disabled="i === chosen.length - 1" :aria-label="`第 ${i + 1} 題往下移`" @click="move(i, i + 1)">↓</button>
              <button :aria-label="`拿掉第 ${i + 1} 題`" @click="remove(q.id)">✕</button>
            </span>
          </li>
        </ol>
        <p v-else class="sheet empty muted">還沒有題目，從題庫挑幾題進來。</p>
      </section>

      <section aria-labelledby="pool-title">
        <div class="head"><h2 id="pool-title">從題庫挑題</h2></div>
        <div class="filters">
          <input v-model="text" class="input" type="search" placeholder="搜尋題目" aria-label="搜尋題目" @input="shown = STEP">
          <select v-model="paper" class="input" aria-label="來源考卷" @change="shown = STEP">
            <option value="">所有來源</option>
            <option v-for="p in bank.papers" :key="p.key" :value="p.key">{{ paperTitle(p) }}</option>
          </select>
          <select v-if="bank.tags.length" v-model.number="tag" class="input" aria-label="標籤" @change="shown = STEP">
            <option :value="0">所有標籤</option>
            <option v-for="t in bank.tags" :key="t.id" :value="t.id">{{ t.name }}（{{ t.count }}）</option>
          </select>
        </div>
        <div class="random">
          <button class="btn" :disabled="!left.length" @click="pickRandom">隨機加</button>
          <input v-model.number="amount" class="input num" type="number" min="1" max="200" aria-label="隨機加幾題"> 題
          <button class="btn" :disabled="!left.length" @click="add(left)">全部加入（{{ left.length }}）</button>
          <label class="check small"><input v-model="hideChosen" type="checkbox"><span>隱藏已加入的</span></label>
        </div>
        <ul v-if="pool.length" class="sheet list pool">
          <li v-for="q in pool.slice(0, shown)" :key="q.id" :class="{ in: chosenSet.has(q.id) }">
            <details>
              <summary><span class="text">{{ q.content }}</span></summary>
              <ol><li v-for="(o, i) in q.options" :key="i" :class="{ 'right-text': q.answers.includes(i) }">{{ LETTERS[i] }}. {{ o }}</li></ol>
              <p class="muted small">{{ [q.year && `${q.year} 年`, q.category, q.subject].filter(Boolean).join(' · ') }}</p>
            </details>
            <button class="btn small" :class="{ primary: !chosenSet.has(q.id) }" :aria-pressed="chosenSet.has(q.id)" @click="toggle(q)">{{ chosenSet.has(q.id) ? '已加入' : '加入' }}</button>
          </li>
        </ul>
        <p v-else class="sheet empty muted">沒有符合的題目。</p>
        <p v-if="pool.length > shown" class="more"><button class="btn" @click="shown += STEP">再顯示 {{ Math.min(STEP, pool.length - shown) }} 題</button></p>
      </section>
    </div>
  </div>
</template>

<style scoped>
.top { position: sticky; top: 0; z-index: 5; background: var(--field); color: var(--on-field); }
.top .inner { max-width: 72rem; margin: 0 auto; padding: .5rem 1.25rem; min-height: 3.75rem; display: flex; align-items: center; gap: .75rem; }
.top .quiet, .top .try { background: transparent; color: inherit; border-color: var(--field-line); }
.top .quiet { border-color: transparent; margin-left: -.75rem; }
.top .quiet:hover, .top .try:hover { background: var(--field-soft); }
.title { flex: 1; min-width: 0; font-weight: 700; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.state { color: var(--on-field-muted); }
.page { padding-top: 1.5rem; display: grid; gap: 1.5rem; }
.about { padding: 1.25rem; display: grid; grid-template-columns: minmax(0, 1fr) 16rem; gap: 1rem; border-top: 5px solid var(--accent); }
.desc { grid-column: 1 / -1; }
.check { display: inline-flex; align-items: center; gap: .5rem; cursor: pointer; }
.check input { width: 1.15rem; height: 1.15rem; accent-color: var(--print); }
.cols { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 1.5rem; align-items: start; }
.cols > section { display: grid; gap: .75rem; min-width: 0; }
.head { min-height: 2.5rem; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .5rem; }
.head h2 .num { color: var(--print); }
.head .row { gap: .35rem; }
.list > li { display: flex; align-items: center; gap: .75rem; padding: .6rem .8rem; }
.list > li + li { border-top: 1px solid var(--line); }
.list .text { flex: 1; min-width: 0; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; line-height: 1.5; }
.grip { flex: none; min-width: 1.9rem; text-align: center; font-weight: 800; color: var(--print); cursor: grab; }
.dragging { opacity: .4; }
.over { box-shadow: inset 0 3px 0 var(--accent); }
.tools { flex: none; display: flex; }
.tools button { width: 2.25rem; height: 2.25rem; border: 0; border-radius: 6px; background: none; color: var(--muted); font: inherit; cursor: pointer; }
.tools button:hover:not(:disabled) { background: var(--print-soft); color: var(--print); }
.tools button:disabled { opacity: .3; cursor: default; }
.filters { display: grid; grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr)); gap: .5rem; }
.random { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem; }
.random .input { width: 4.75rem; }
.pool { max-height: 70dvh; overflow: auto; }
.pool details { flex: 1; min-width: 0; }
.pool summary { cursor: pointer; list-style: none; }
.pool summary::-webkit-details-marker { display: none; }
.pool details[open] .text { display: block; }
.pool ol { margin: .4rem 0; display: grid; gap: .1rem; }
.pool .in { background: var(--sunken); }
.more { text-align: center; }
@media (max-width: 56rem) { .cols { grid-template-columns: minmax(0, 1fr); } }
@media (max-width: 40rem) {
  .top .inner { padding: .4rem .8rem; gap: .5rem; }
  .state, .try { display: none; }
  .about { grid-template-columns: minmax(0, 1fr); }
}
</style>
