<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { onBeforeRouteLeave, useRouter } from 'vue-router'
import { bank, loadBank, addQuestion, questionProblem } from '@/lib/bank'
import { readPdf, parseQuestions, parseAnswers, needsLook } from '@/lib/pdf'
import { LETTERS, paperKey } from '@/lib/questions'
import { notify } from '@/lib/toast'
import ManageBand from '@/components/ManageBand.vue'
import QuestionFields from '@/components/QuestionFields.vue'
import PaperFields from '@/components/PaperFields.vue'

const router = useRouter()
const paper = ref({ year: null, category: '', subject: '' })
const questions = ref([])
const answers = ref(null)
const names = ref({ questions: '', answers: '' })
const reading = ref('')
const error = ref('')
const editing = ref(-1)
const saved = ref(0) // 已經存進資料庫的題數
const saving = ref(false)

loadBank().catch(() => {})

const flags = computed(() => questions.value.map(needsLook))
const flaggedCount = computed(() => flags.value.filter(Boolean).length)
const mismatch = computed(() => answers.value && questions.value.length && answers.value.answers.length !== questions.value.length)
const duplicate = computed(() => !saved.value && questions.value.length > 0 && bank.papers.some(p => p.key === paperKey(paper.value)))
const blocked = computed(() => questions.value.findIndex(q => questionProblem(q)))

function applyAnswers() {
  if (!answers.value) return
  questions.value.forEach((q, i) => { q.answers = [...(answers.value.answers[i] || [])] })
}

async function pick(kind, event) {
  const file = event.target.files[0]
  event.target.value = ''
  if (!file) return
  error.value = ''
  reading.value = kind
  try {
    const pages = await readPdf(file)
    if (kind === 'questions') {
      const { questions: found, ...meta } = parseQuestions(pages)
      if (!found.length) throw new Error('這份 PDF 裡沒有找到選擇題。請確認是官方的試題檔，不是掃描圖片。')
      questions.value = found
      paper.value = meta
      editing.value = -1
      saved.value = 0
    } else {
      const parsed = parseAnswers(pages)
      if (!parsed.answers.length) throw new Error('這份 PDF 裡沒有找到答案。請確認是官方的測驗題答案檔。')
      answers.value = parsed
    }
    names.value[kind] = file.name
    applyAnswers()
  } catch (e) {
    // 自己丟的 Error 才有給人看的說明
    error.value = e.name === 'InvalidPDFException' ? '這個檔案不是 PDF，或是已經損壞。'
      : e.name === 'Error' ? e.message : '這個檔案讀不出來，請重新下載後再試一次。'
  }
  reading.value = ''
}

async function save() {
  if (blocked.value >= 0) { editing.value = blocked.value; return }
  error.value = ''
  saving.value = true
  try {
    // 依序新增，題號順序才會正確；失敗時從停住的那一題接著存
    while (saved.value < questions.value.length) {
      await addQuestion({ ...questions.value[saved.value], ...paper.value })
      saved.value++
    }
    await loadBank(true)
    notify(`已匯入 ${saved.value} 題。`)
    router.push('/manage')
  } catch (e) {
    error.value = `存到第 ${saved.value + 1} 題時停住了：${e.message}。再按一次會從這題接著存。`
  }
  saving.value = false
}

const unsaved = () => questions.value.length > 0 && saved.value < questions.value.length
const warn = (e) => { if (unsaved()) e.preventDefault() }
onMounted(() => window.addEventListener('beforeunload', warn))
onBeforeUnmount(() => window.removeEventListener('beforeunload', warn))
onBeforeRouteLeave(() => !unsaved() || window.confirm('題目還沒存完，確定要離開嗎？'))
</script>

<template>
  <ManageBand title="匯入考卷 PDF" />
  <div class="page">
    <p class="muted intro">從考選部或觀光署下載同一科的「試題」和「答案」PDF。有更正答案時，請用更正後的版本。</p>

    <div class="files">
      <label v-for="f in [{ kind: 'questions', label: '試題 PDF' }, { kind: 'answers', label: '答案 PDF' }]" :key="f.kind" class="file sheet">
        <strong>{{ f.label }}</strong>
        <span class="muted small">{{ reading === f.kind ? '讀取中…' : names[f.kind] || '選擇檔案' }}</span>
        <input type="file" accept="application/pdf,.pdf" :disabled="!!reading || saving || saved > 0" @change="pick(f.kind, $event)">
      </label>
    </div>
    <p v-if="error" class="notice bad" role="alert">{{ error }}</p>

    <template v-if="questions.length">
      <PaperFields v-model="paper" class="paper" />
      <p v-if="duplicate" class="notice bad">題庫裡已經有同年、同類科、同科目的考卷，匯入後題目會重複。要換新版本的話，請先刪除舊的。</p>
      <p v-if="mismatch" class="notice bad">試題有 {{ questions.length }} 題，答案有 {{ answers.answers.length }} 題，對不起來。請確認兩個檔案是同一科。</p>
      <p v-else-if="answers?.corrected.length" class="notice">第 {{ answers.corrected.join('、') }} 題的答案更正過，已照備註處理，請對一下答案檔的備註。</p>

      <h2 class="list-title">{{ questions.length }} 題<template v-if="flaggedCount">，其中 {{ flaggedCount }} 題請看一下</template></h2>
      <ol class="sheet">
        <li v-for="(q, i) in questions" :key="i">
          <button class="line" :aria-expanded="editing === i" @click="editing = editing === i ? -1 : i">
            <span class="num muted">{{ i + 1 }}</span>
            <span class="text">{{ q.content || '（空白）' }}</span>
            <span v-if="flags[i]" class="wrong-text small">{{ flags[i] }}</span>
            <span class="key">{{ q.answers.map(a => LETTERS[a]).join('') || '–' }}</span>
          </button>
          <div v-if="editing === i" class="edit"><QuestionFields v-model="questions[i]" /></div>
        </li>
      </ol>
      <div class="save">
        <p v-if="saving" class="num" role="status">儲存中 {{ saved }} / {{ questions.length }}</p>
        <p v-else-if="blocked >= 0" class="wrong-text">第 {{ blocked + 1 }} 題：{{ questionProblem(questions[blocked]) }}</p>
        <button class="btn primary" :disabled="saving || !paper.subject || !paper.category || !paper.year" @click="save">{{ blocked >= 0 ? '去修正' : saved ? '接著存' : `匯入 ${questions.length} 題` }}</button>
      </div>
    </template>
  </div>
</template>

<style scoped>
.intro { margin: 0 0 1.25rem; }
.files { display: grid; grid-template-columns: 1fr 1fr; gap: .8rem; margin-bottom: 1rem; }
.file { position: relative; padding: 1.1rem 1.25rem; display: grid; border-style: dashed; border-color: var(--line-strong); cursor: pointer; overflow-wrap: anywhere; }
.file:hover { background: var(--sunken); }
.file input { position: absolute; inset: 0; opacity: 0; cursor: pointer; }
.file:focus-within { outline: 2px solid var(--print); outline-offset: 2px; }
.paper { margin: 1.5rem 0 1rem; }
.notice { margin-bottom: .8rem; }
.list-title { margin: 1.5rem 0 .6rem; }
li + li { border-top: 1px solid var(--line); }
.line { width: 100%; display: grid; grid-template-columns: 2rem 1fr auto 2.75rem; gap: .75rem; align-items: baseline; padding: .7rem 1.1rem; border: 0; background: none; color: inherit; font: inherit; text-align: left; cursor: pointer; }
.line:hover { background: var(--sunken); }
.text { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.key { grid-column: 4; font-weight: 700; text-align: right; }
.edit { padding: .5rem 1.1rem 1.25rem; }
.save { position: sticky; bottom: 0; display: flex; align-items: center; justify-content: flex-end; gap: 1rem; padding: 1rem 0; background: var(--bg); }
@media (max-width: 40rem) {
  .files { grid-template-columns: 1fr; }
  .line { grid-template-columns: 1.6rem 1fr 2.2rem; }
  .line .small { grid-column: 2; grid-row: 2; }
  .key { grid-column: 3; grid-row: 1; }
  .save { bottom: calc(3.6rem + env(safe-area-inset-bottom)); }
}
</style>
