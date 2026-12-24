<script setup>
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, useTemplateRef, nextTick } from 'vue'
import { useRouter } from 'vue-router'
import { bank, loadBank } from '@/lib/bank'
import { auth, authReady } from '@/lib/auth'
import { records, loadRecords, recordAnswer, saveResult } from '@/lib/records'
import { exams, loadExams, questionsOf } from '@/lib/exams'
import { progress, saveSession, sessionKey, markAnswers } from '@/lib/progress'
import { paperTitle, summarize, grade, shuffle, suggestedMinutes, formatClock, LETTERS } from '@/lib/questions'
import { notify } from '@/lib/toast'
import QuestionCard from '@/components/QuestionCard.vue'
import AnswerCard from '@/components/AnswerCard.vue'
import SaveButton from '@/components/SaveButton.vue'

const props = defineProps({ set: { type: String, required: true }, mode: { type: String, required: true } })
const router = useRouter()

const isExam = props.mode === 'exam'
const stage = ref('loading') // loading | error | empty | intro | running | done
const session = ref(null)
const source = shallowRef(null) // { title, ids }
const minutes = ref(60)
const saveState = ref('') // '' | saving | saved | failed
const onlyWrong = ref(false)
const cardOpen = ref(false)
const confirmBox = useTemplateRef('confirmBox')
const body = useTemplateRef('body')

const questions = computed(() => (session.value?.ids || []).map(id => bank.byId.get(id)).filter(Boolean))
const index = computed(() => Math.min(session.value?.index || 0, questions.value.length - 1))
const current = computed(() => questions.value[index.value])
const choice = computed(() => session.value.answers[current.value.id])
const answeredCount = computed(() => questions.value.filter(q => session.value.answers[q.id] !== undefined).length)
const isLast = computed(() => index.value === questions.value.length - 1)
const summary = computed(() => summarize(questions.value, session.value.answers))
const remaining = computed(() => session.value.limit ? session.value.limit - session.value.elapsed : null)
const flagged = computed(() => session.value.flagged.includes(current.value.id))
const reviewList = computed(() => questions.value
  .map((q, i) => ({ q, n: i + 1, choice: session.value.answers[q.id] }))
  .filter(r => !onlyWrong.value || grade(r.q, r.choice) === false))

// ---- 準備題目 -------------------------------------------------------------

/** 這組題目的名稱與題號；找不到就是 null */
async function resolveSet() {
  if (props.set === '@mix' || props.set.startsWith('@mix.')) {
    const name = props.set.slice(5) // 空的就是整個題庫
    const pool = bank.papers.filter(p => !name || p.category === name).flatMap(p => p.questions).filter(q => q.answers.length)
    return { title: `${name} 隨機 20 題`.trim(), ids: shuffle(pool).slice(0, 20).map(q => q.id) }
  }
  if (props.set.startsWith('@tag.')) {
    const tag = bank.tags.find(t => t.id === Number(props.set.slice(5)))
    return tag ? { title: `標籤：${tag.name}`, ids: bank.questions.filter(q => q.tags.some(t => t.id === tag.id)).map(q => q.id) } : null
  }
  if (props.set.startsWith('@exam.')) {
    await loadExams()
    if (exams.error) throw exams.error
    const exam = exams.list.find(e => e.id === Number(props.set.slice(6)))
    return exam ? { title: exam.name, about: exam.description, minutes: exam.time_limit, ids: questionsOf(exam).map(q => q.id) } : null
  }
  if (props.set === '@wrong' || props.set === '@saved') {
    if (auth.user && !records.loaded) await loadRecords()
    if (records.error) throw records.error
    const ids = props.set === '@wrong'
      ? [...records.wrong].filter(([, w]) => !w.reviewed).map(([id]) => id)
      : [...records.saved]
    return { title: props.set === '@wrong' ? '錯題複習' : '收藏的題目', ids: ids.filter(id => bank.byId.has(id)) }
  }
  const paper = bank.papers.find(p => p.key === props.set)
  return paper ? { title: paperTitle(paper), ids: paper.questions.map(q => q.id) } : null
}

async function open() {
  stage.value = 'loading'
  try {
    await Promise.all([loadBank(), authReady])
    const existing = progress.sessions[sessionKey(props.mode, props.set)]
    if (existing && !existing.done) {
      session.value = existing
      if (questions.value.length) return begin()
    }
    source.value = await resolveSet()
    if (!source.value?.ids.length) { stage.value = 'empty'; return }
    minutes.value = source.value.minutes ?? suggestedMinutes(source.value.ids.length)
    if (isExam) stage.value = 'intro'
    else start()
  } catch (error) {
    console.error(error)
    stage.value = 'error'
  }
}

function start(ids = source.value.ids) {
  progress.sessions[sessionKey(props.mode, props.set)] = {
    mode: props.mode, set: props.set, title: source.value?.title || session.value.title, ids,
    answers: {}, flagged: [], index: 0, elapsed: 0, limit: isExam ? minutes.value * 60 : 0, done: false
  }
  session.value = progress.sessions[sessionKey(props.mode, props.set)]
  saveState.value = ''
  onlyWrong.value = false
  save()
  begin()
}

function begin() {
  stage.value = 'running'
  lastTick = Date.now()
}

async function restart(ids) {
  if (ids) return start(ids)
  source.value = await resolveSet().catch(() => null)
  if (!source.value?.ids.length) { stage.value = 'empty'; return }
  if (isExam) stage.value = 'intro'
  else start()
}

const save = () => saveSession(session.value)

// ---- 作答 -----------------------------------------------------------------

function choose(i) {
  const q = current.value
  const s = session.value
  if (i >= q.options.length) return
  if (isExam) {
    if (s.answers[q.id] === i) delete s.answers[q.id] // 再點一次就是擦掉
    else s.answers[q.id] = i
  } else {
    if (s.answers[q.id] !== undefined) return
    s.answers[q.id] = i
    markAnswers([[q.id, grade(q, i)]])
    recordAnswer(q.id, grade(q, i)).catch(() => notify('這題沒有記進錯題本，請檢查網路。'))
  }
  save()
}

async function go(i) {
  if (i < 0 || i >= questions.value.length) return
  session.value.index = i
  cardOpen.value = false
  save()
  await nextTick()
  window.scrollTo(0, 0)
}

function next() {
  if (!isLast.value) go(index.value + 1)
  else if (isExam) confirmBox.value.showModal()
  else finish()
}

function toggleFlag() {
  const list = session.value.flagged
  const at = list.indexOf(current.value.id)
  if (at < 0) list.push(current.value.id)
  else list.splice(at, 1)
  save()
}

async function finish() {
  confirmBox.value?.close()
  session.value.done = true
  if (isExam) markAnswers(questions.value.filter(q => session.value.answers[q.id] !== undefined).map(q => [q.id, grade(q, session.value.answers[q.id])]))
  save()
  stage.value = 'done'
  cardOpen.value = false
  window.scrollTo(0, 0)
  if (isExam && auth.user) await store()
}

async function store() {
  saveState.value = 'saving'
  try {
    const s = session.value
    await saveResult({ examId: s.set.startsWith('@exam.') ? Number(s.set.slice(6)) : null, title: s.title, set: s.set, summary: summary.value, seconds: s.elapsed, answers: s.answers })
    saveState.value = 'saved'
  } catch (error) {
    console.error(error)
    saveState.value = 'failed'
  }
}

// ---- 計時：只算看著這一頁的時間 -------------------------------------------

let lastTick = Date.now()
const timer = setInterval(() => {
  const now = Date.now()
  const passed = Math.min((now - lastTick) / 1000, 2)
  lastTick = now
  if (stage.value !== 'running' || document.hidden) return
  const s = session.value
  s.elapsed += passed
  if (Math.floor(s.elapsed) % 5 === 0) save()
  if (isExam && s.limit && s.elapsed >= s.limit) {
    notify('時間到，已經自動交卷。')
    finish()
  }
}, 1000)

function onKey(e) {
  if (stage.value !== 'running' || e.metaKey || e.ctrlKey || e.altKey || confirmBox.value?.open) return
  if (e.target.closest?.('input, textarea, select')) return
  const key = e.key.toLowerCase()
  const option = '1234'.includes(key) ? Number(key) - 1 : LETTERS.indexOf(key.toUpperCase())
  if (key.length === 1 && option >= 0) choose(option)
  else if (key === 'arrowright') { if (!isLast.value) next() }
  else if (key === 'arrowleft') go(index.value - 1)
  // 焦點在按鈕上時，Enter 要留給那顆按鈕；剛點過選項的例外，那時 Enter 就是下一題
  else if (key === 'enter' && (!e.target.closest('button, a, summary') || e.target.closest('.option')) && choice.value !== undefined) { e.preventDefault(); next() }
}

const persist = () => { if (stage.value === 'running') save() }
onMounted(() => {
  window.addEventListener('keydown', onKey)
  window.addEventListener('pagehide', persist)
  open()
})
onBeforeUnmount(() => {
  persist()
  clearInterval(timer)
  window.removeEventListener('keydown', onKey)
  window.removeEventListener('pagehide', persist)
})

const leave = () => router.push(['@wrong', '@saved'].includes(props.set) ? '/review' : window.history.state?.back?.startsWith('/exams') ? '/exams' : '/')
function jump(i) {
  if (stage.value === 'running') return go(i)
  onlyWrong.value = false
  nextTick(() => body.value.querySelector(`#q${i + 1}`)?.scrollIntoView({ block: 'start' }))
}
</script>

<template>
  <div class="session">
    <header class="top">
      <div class="inner">
        <button class="btn quiet" @click="leave">離開</button>
        <p class="title">{{ session?.title || source?.title }}</p>
        <template v-if="stage === 'running'">
          <span v-if="remaining !== null" class="clock num" :class="{ low: remaining < 300 }" role="timer" aria-label="剩餘時間">{{ formatClock(remaining) }}</span>
          <button class="btn card-toggle num" :aria-expanded="cardOpen" @click="cardOpen = !cardOpen">答案卡 {{ answeredCount }}/{{ questions.length }}</button>
          <button v-if="isExam" class="btn primary" @click="confirmBox.showModal()">交卷</button>
        </template>
      </div>
    </header>

    <p v-if="stage === 'loading'" class="empty muted" role="status">載入題目中…</p>
    <div v-else-if="stage === 'error'" class="empty" role="alert">
      <p>題目載入失敗，請檢查網路。</p>
      <button class="btn" @click="open">重新載入</button>
    </div>
    <div v-else-if="stage === 'empty'" class="empty">
      <p>{{ set === '@wrong' ? '沒有待複習的錯題。' : set === '@saved' ? '還沒有收藏題目。' : '找不到這份考卷。' }}</p>
      <button class="btn" @click="leave">返回</button>
    </div>

    <form v-else-if="stage === 'intro'" class="intro sheet" @submit.prevent="start()">
      <h1>{{ source.title }}</h1>
      <p v-if="source.about">{{ source.about }}</p>
      <p>共 {{ source.ids.length }} 題。作答時不會顯示對錯，交卷後才看得到答案。</p>
      <label class="field">
        <span>作答時間</span>
        <select v-model.number="minutes" class="input">
          <option v-for="m in [...new Set([30, 60, 90, 120, minutes || 60])].sort((a, b) => a - b)" :key="m" :value="m">{{ m }} 分鐘</option>
          <option :value="0">不限時</option>
        </select>
      </label>
      <p class="muted small">中途離開會保留進度並暫停計時。{{ auth.user ? '' : '登入後，成績和錯題才會存進帳號。' }}</p>
      <button class="btn primary">開始作答</button>
    </form>

    <div v-else ref="body" class="body">
      <div v-if="stage === 'running'" class="main sheet">
        <QuestionCard :key="current.id" :question="current" :number="index + 1" :choice="choice" :reveal="!isExam && choice !== undefined" :locked="!isExam && choice !== undefined" @choose="choose" />
        <div class="actions">
          <button class="btn" :disabled="index === 0" @click="go(index - 1)">上一題</button>
          <button v-if="isExam" class="btn" :aria-pressed="flagged" @click="toggleFlag">{{ flagged ? '已標記' : '標記' }}</button>
          <SaveButton v-else :question-id="current.id" />
          <button class="btn next" :class="{ primary: choice !== undefined }" @click="next">{{ !isLast ? '下一題' : isExam ? '交卷' : '看結果' }}</button>
        </div>
        <p class="keys muted small">鍵盤：1 到 4 選答案，Enter 下一題，左右鍵換題</p>
      </div>

      <div v-else class="main">
        <section class="sheet result">
          <p v-if="isExam" class="score num">
            <strong>{{ summary.score }}</strong> 分
            <svg viewBox="0 0 200 110" preserveAspectRatio="none" aria-hidden="true"><path d="M150 14C105-2 32 6 14 44c-17 37 32 58 86 56 58-2 94-28 88-58-6-27-50-38-104-32" /></svg>
          </p>
          <h1 v-else>答對 {{ summary.correct }} 題，共 {{ summary.total }} 題</h1>
          <p>
            <template v-if="isExam">答對 {{ summary.correct }} 題，</template>答錯 {{ summary.wrong }} 題<template v-if="summary.blank">，{{ summary.blank }} 題沒寫</template><template v-if="summary.ungraded">，{{ summary.ungraded }} 題沒有標準答案不計分</template>。<template v-if="isExam">用時 {{ formatClock(session.elapsed) }}。</template>
          </p>
          <p v-if="saveState === 'saving'" class="muted small" role="status">儲存成績中…</p>
          <p v-else-if="saveState === 'saved'" class="muted small" role="status">成績已儲存<template v-if="summary.wrong">，答錯的題目已放進錯題本</template>。</p>
          <div v-else-if="saveState === 'failed'" class="notice bad row" role="alert">成績沒有存成功。<button class="btn" @click="store">再存一次</button></div>
          <div class="row">
            <router-link v-if="isExam && summary.wrong && auth.user" class="btn primary" to="/review">去複習錯題</router-link>
            <button v-else-if="!isExam && summary.wrong" class="btn primary" @click="restart(summary.wrongIds)">只練答錯的 {{ summary.wrong }} 題</button>
            <button class="btn" @click="restart()">重新開始</button>
            <button class="btn" @click="leave">返回</button>
          </div>
        </section>
        <div v-if="summary.wrong" class="chips" role="group" aria-label="顯示題目">
          <button class="chip" :aria-pressed="!onlyWrong" @click="onlyWrong = false">全部 {{ questions.length }} 題</button>
          <button class="chip" :aria-pressed="onlyWrong" @click="onlyWrong = true">只看答錯 {{ summary.wrong }} 題</button>
        </div>
        <section v-for="r in reviewList" :id="`q${r.n}`" :key="r.q.id" class="sheet reviewed">
          <QuestionCard :question="r.q" :number="r.n" :choice="r.choice" reveal locked>
            <div><SaveButton :question-id="r.q.id" /></div>
          </QuestionCard>
        </section>
      </div>

      <aside class="side sheet" :class="{ open: cardOpen }">
        <div class="side-head">
          <h2>答案卡</h2>
          <span class="muted small num">已寫 {{ answeredCount }} / {{ questions.length }}</span>
          <button class="btn quiet close" @click="cardOpen = false">關閉</button>
        </div>
        <AnswerCard :questions="questions" :answers="session.answers" :index="stage === 'running' ? index : -1" :flagged="session.flagged" :reveal="!isExam || stage === 'done'" @go="jump" />
        <button v-if="!isExam && stage === 'running' && answeredCount" class="btn quiet end" @click="finish">結束練習，看結果</button>
      </aside>
    </div>

    <dialog ref="confirmBox" class="narrow" aria-labelledby="confirm-title">
      <div v-if="stage === 'running'" class="stack">
        <h2 id="confirm-title">確定要交卷？</h2>
        <p>{{ questions.length - answeredCount ? `還有 ${questions.length - answeredCount} 題沒寫。` : '全部都寫完了。' }}<template v-if="session.flagged.length">你標記了 {{ session.flagged.length }} 題。</template>交卷後不能再改答案。</p>
        <div class="dialog-actions">
          <button class="btn" @click="confirmBox.close()">繼續作答</button>
          <button class="btn primary" @click="finish">交卷</button>
        </div>
      </div>
    </dialog>
  </div>
</template>

<style scoped>
.top { position: sticky; top: 0; z-index: 5; background: var(--field); color: var(--on-field); }
.top .btn:not(.primary) { background: transparent; border-color: var(--field-line); color: inherit; }
.top .btn.quiet { border-color: transparent; }
.top .btn:hover:not(:disabled):not(.primary) { background: var(--field-soft); }
.top .btn.primary { background: var(--accent); border-color: var(--accent); color: var(--on-accent); }
.inner { max-width: 72rem; margin: 0 auto; padding: .5rem 1.25rem; min-height: 3.75rem; display: flex; align-items: center; gap: .75rem; }
.inner > .quiet { margin-left: -.75rem; }
.title { flex: 1; min-width: 0; font-weight: 700; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.clock { font-size: 1.25rem; font-weight: 700; }
.clock.low { color: var(--accent); }
.card-toggle, .close { display: none; }
.intro { border-top: 5px solid var(--accent); max-width: 30rem; margin: 3rem auto; padding: 1.75rem; display: grid; gap: 1.1rem; }
.body { max-width: 72rem; margin: 0 auto; padding: 1.5rem 1.25rem 4rem; display: grid; grid-template-columns: minmax(0, 1fr) 19rem; gap: 1.25rem; align-items: start; }
.main { display: grid; gap: 1rem; min-width: 0; }
.main.sheet { padding: 1.75rem; gap: 1.5rem; }
.actions { display: flex; gap: .6rem; }
.actions .next { margin-left: auto; min-width: 7.5rem; }
.keys { display: none; }
.side { position: sticky; top: 5.25rem; max-height: calc(100dvh - 6.5rem); overflow: auto; padding: 1rem; display: grid; gap: .75rem; }
.side { border-top: 5px solid var(--print); }
.side-head { display: flex; align-items: baseline; justify-content: space-between; }
.end { color: var(--print); }
.result { padding: 1.75rem; display: grid; gap: .8rem; }
.result .row { margin-top: .4rem; }
.score { position: relative; justify-self: start; padding: 1.1rem 2.2rem; color: var(--wrong); font-weight: 700; }
.score strong { font-size: 4rem; line-height: 1; font-weight: 800; }
.score svg { position: absolute; inset: 0; width: 100%; height: 100%; fill: none; stroke: currentColor; }
.score path { stroke-width: 3; stroke-linecap: round; vector-effect: non-scaling-stroke; }
.reviewed { padding: 1.5rem; scroll-margin-top: 5rem; }

@media (hover: hover) and (min-width: 60.01rem) { .keys { display: block; } }
@media (max-width: 60rem) {
  .body { grid-template-columns: minmax(0, 1fr); padding-bottom: 6.5rem; }
  .card-toggle, .close { display: inline-flex; }
  .side { display: none; }
  .side.open { display: grid; position: fixed; inset: auto 0 0; top: auto; z-index: 10; max-height: 75dvh; border-radius: 12px 12px 0 0; padding-bottom: calc(1rem + env(safe-area-inset-bottom)); box-shadow: 0 -8px 40px rgb(10 12 16 / .35); }
}
@media (max-width: 40rem) {
  .inner { padding: .4rem .8rem; gap: .5rem; }
  .inner .btn { padding: 0 .75rem; min-height: 2.5rem; font-size: .9375rem; }
  .title { font-size: .9375rem; }
  .body { padding: 0 0 5.5rem; }
  .main.sheet { border: 0; border-radius: 0; padding: 1.25rem 1rem; }
  .main:not(.sheet) { padding: 1rem; }
  .result, .reviewed { padding: 1.1rem; }
  .actions { position: fixed; inset: auto 0 0; z-index: 4; padding: .6rem 1rem calc(.6rem + env(safe-area-inset-bottom)); background: var(--paper); border-top: 1px solid var(--line); }
  .actions .btn { flex: 1; min-width: 0; }
  .intro { margin: 1rem; padding: 1.25rem; }
}
</style>
