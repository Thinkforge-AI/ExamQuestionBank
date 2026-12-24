<script setup>
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { bank } from '@/lib/bank'
import { auth } from '@/lib/auth'
import { exams, loadExams, questionsOf, sameAsPaper } from '@/lib/exams'
import { records } from '@/lib/records'
import { progress, dropSession } from '@/lib/progress'
import { coversWholePapers, paperTitle } from '@/lib/questions'
import LoadState from '@/components/LoadState.vue'

const router = useRouter()
const category = ref('')
loadExams() // 讀不到就不顯示，不影響題庫

const categories = computed(() => [...new Set(bank.papers.map(p => p.category))])
const groups = computed(() => categories.value
  .filter(c => !category.value || c === category.value)
  .map(name => ({ name, hue: categories.value.indexOf(name) % 4, papers: bank.papers.filter(p => p.category === name) })))
// 內容和歷屆考卷一樣的不重複列
const published = computed(() => exams.list.filter(e => e.publish && questionsOf(e).length && !sameAsPaper(e)))

const unfinished = computed(() => Object.values(progress.sessions)
  .filter(s => !s.done && (s.mode === 'exam' || Object.keys(s.answers).length))
  .sort((a, b) => b.at - a.at))

/** 1 答對、0 答錯、undefined 沒寫過。別台裝置答錯的，從錯題本補上 */
function mark(q) {
  const m = progress.marks[q.id]
  const w = records.wrong.get(q.id)
  return m ?? (w ? (w.reviewed ? 1 : 0) : undefined)
}
function tally(questions) {
  let right = 0
  let wrong = 0
  for (const q of questions) {
    const m = mark(q)
    if (m === 1) right++
    else if (m === 0) wrong++
  }
  return { right, wrong, done: right + wrong, total: questions.length }
}
const all = computed(() => tally(bank.questions))
const rate = computed(() => all.value.done ? Math.round(all.value.right / all.value.done * 100) : 0)
const cells = computed(() => bank.papers.flatMap(p => p.questions).map(mark))
const lastScore = (title) => records.results.find(r => r.exam_name === title)?.score

function fresh(set) {
  dropSession('practice', set)
  router.push(link('practice', set))
}
const link = (mode, key) => `/${mode}/${encodeURIComponent(key)}`
const topics = computed(() => bank.tags.filter(t => !coversWholePapers(t.id, bank.papers)))
</script>

<template>
  <LoadState>
    <section class="hero">
      <div class="hero-inner">
        <div class="pitch">
          <h1>{{ all.done ? `已經寫了 ${all.done} 題` : '把這張答案卡塗滿' }}</h1>
          <p v-if="all.done">答對率 {{ rate }}%，還有 {{ all.total - all.done }} 題沒碰過。</p>
          <p v-else>{{ all.total }} 題歷屆試題，每寫一題就塗滿一格。選了馬上知道對錯，不用登入。</p>
          <div class="row">
            <router-link v-if="unfinished.length" class="btn accent" :to="link(unfinished[0].mode, unfinished[0].set)">繼續寫：{{ unfinished[0].title }}（{{ Object.keys(unfinished[0].answers).length }}/{{ unfinished[0].ids.length }}）</router-link>
            <button class="btn" :class="unfinished.length ? 'ghost' : 'accent'" @click="fresh('@mix')">隨機練 20 題</button>
            <router-link v-if="auth.user" class="btn ghost" to="/exams/new">自己組一份考卷</router-link>
          </div>
        </div>
        <div class="map" role="img" :aria-label="`題庫進度：${all.total} 題中答對 ${all.right} 題、答錯 ${all.wrong} 題`">
          <i v-for="(c, i) in cells" :key="i" :class="{ right: c === 1, wrong: c === 0 }" />
        </div>
        <p class="legend"><i class="right" />答對 {{ all.right }}<i class="wrong" />答錯 {{ all.wrong }}<i />沒寫過 {{ all.total - all.done }}</p>
      </div>
    </section>

    <div class="page">
      <section v-if="unfinished.length > 1" class="group">
        <h2>其他寫到一半的</h2>
        <div class="chips">
          <router-link v-for="s in unfinished.slice(1, 6)" :key="s.mode + s.set" class="chip resume num" :to="link(s.mode, s.set)">{{ s.title }}，{{ s.mode === 'exam' ? '計時考' : '練習' }} {{ Object.keys(s.answers).length }}/{{ s.ids.length }}</router-link>
        </div>
      </section>

      <section v-if="published.length" class="group">
        <h2>精選考卷</h2>
        <ul class="cards">
          <li v-for="e in published" :key="e.id" class="card sheet pick">
            <div class="face">
              <strong>{{ e.name }}</strong>
              <span v-if="e.description" class="small">{{ e.description }}</span>
            </div>
            <div class="foot">
              <p class="small muted num">{{ questionsOf(e).length }} 題，{{ e.time_limit ? `${e.time_limit} 分鐘` : '不限時' }}<template v-if="lastScore(e.name) !== undefined">，上次 <b>{{ Math.round(lastScore(e.name)) }} 分</b></template></p>
              <div class="row">
                <router-link class="btn primary" :to="link('practice', `@exam.${e.id}`)" :aria-label="`練習 ${e.name}`">練習</router-link>
                <router-link class="btn" :to="link('exam', `@exam.${e.id}`)" :aria-label="`計時考 ${e.name}`">計時考</router-link>
              </div>
            </div>
          </li>
        </ul>
      </section>

      <section v-if="topics.length" class="group">
        <h2>依標籤練習</h2>
        <div class="tags">
          <button v-for="t in topics" :key="t.id" class="chip num" @click="fresh(`@tag.${t.id}`)">{{ t.name }} {{ t.count }}</button>
        </div>
      </section>

      <div v-if="categories.length > 1" class="chips filter" role="group" aria-label="類科">
        <button class="chip" :aria-pressed="!category" @click="category = ''">全部類科</button>
        <button v-for="c in categories" :key="c" class="chip" :aria-pressed="category === c" @click="category = c">{{ c }}</button>
      </div>
      <section v-for="g in groups" :key="g.name" class="group" :class="`hue${g.hue}`">
        <div class="group-head">
          <h2>{{ g.name }}</h2>
          <button class="btn quiet" @click="fresh(`@mix.${g.name}`)">隨機抽 20 題</button>
        </div>
        <ul class="cards">
          <li v-for="p in g.papers" :key="p.key" class="card sheet">
            <div class="face">
              <span class="year num">{{ p.year }}<small>年</small></span>
              <strong>{{ p.subject }}</strong>
            </div>
            <div class="foot">
              <div class="meter" aria-hidden="true"><i class="right" :style="{ width: `${tally(p.questions).right / p.questions.length * 100}%` }" /><i class="wrong" :style="{ width: `${tally(p.questions).wrong / p.questions.length * 100}%` }" /></div>
              <p class="small muted num">寫過 {{ tally(p.questions).done }} / {{ p.questions.length }} 題<template v-if="lastScore(paperTitle(p)) !== undefined">，上次計時考 <b>{{ Math.round(lastScore(paperTitle(p))) }} 分</b></template></p>
              <div class="row">
                <router-link class="btn primary" :to="link('practice', p.key)" :aria-label="`練習 ${paperTitle(p)}`">練習</router-link>
                <router-link class="btn" :to="link('exam', p.key)" :aria-label="`計時考 ${paperTitle(p)}`">計時考</router-link>
              </div>
            </div>
          </li>
        </ul>
      </section>
      <p v-if="!bank.papers.length" class="empty muted">題庫裡還沒有題目。</p>
    </div>
  </LoadState>
</template>

<style scoped>
.hero { background: var(--field); color: var(--on-field); }
.hero-inner { max-width: 72rem; margin: 0 auto; padding: 2.5rem 1.25rem 2.25rem; display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.15fr); gap: .6rem 3rem; align-items: center; }
.pitch { display: grid; gap: .9rem; grid-row: span 2; }
.pitch h1 { font-size: clamp(2rem, 1.3rem + 2.6vw, 3.25rem); line-height: 1.15; }
.pitch p { color: var(--on-field-muted); font-size: 1.0625rem; max-width: 26rem; }
.pitch .row { margin-top: .5rem; }
.pitch .btn { max-width: 100%; white-space: normal; padding-block: .4rem; line-height: 1.35; }
.ghost { background: transparent; border-color: var(--field-line); color: inherit; }
.ghost:hover:not(:disabled) { background: var(--field-soft); border-color: var(--on-field); }
.map { display: grid; grid-template-columns: repeat(25, minmax(0, 1fr)); gap: 4px 5px; }
.map i, .legend i { display: block; aspect-ratio: 8 / 5; border: 1.5px solid var(--field-line); border-radius: 3px; }
.legend { display: flex; flex-wrap: wrap; align-items: center; gap: .4rem; font-size: .875rem; color: var(--on-field-muted); font-variant-numeric: tabular-nums; }
.legend i { width: 1.1rem; }
.legend i:not(:first-child) { margin-left: .8rem; }
.map .right, .legend .right { background: var(--accent); border-color: var(--accent); }
.map .wrong, .legend .wrong { background: #ff7d70; border-color: #ff7d70; }

.group { margin-bottom: 2.25rem; display: grid; gap: .8rem; }
.group-head { display: flex; align-items: center; justify-content: space-between; }
.group-head .btn { color: var(--print); margin-right: -.75rem; }
.filter { margin-bottom: 1.25rem; }
.tags { display: flex; flex-wrap: wrap; gap: .5rem; }
.resume { display: inline-flex; align-items: center; text-decoration: none; }
.cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 17rem), 1fr)); gap: 1rem; }
.card { display: grid; grid-template-rows: 1fr auto; }
.face { --c: #2452bd; background: var(--c); color: #fff; min-height: 7rem; padding: 1rem 1.15rem; display: flex; flex-direction: column; justify-content: space-between; gap: .5rem; }
.face strong { font-size: 1.375rem; line-height: 1.3; font-weight: 800; }
.year { font-size: 1rem; font-weight: 700; opacity: .88; }
.year small { font-size: .875rem; margin-left: .15rem; }
.hue1 .face { --c: #0f7268; }
.hue2 .face { --c: #7a3b94; }
.hue3 .face { --c: #a8441f; }
.pick .face { background: var(--accent); color: var(--on-accent); }
.foot { padding: 1rem 1.15rem 1.15rem; display: grid; gap: .55rem; }
.foot .btn { flex: 1; }
.foot b { color: var(--ink); }
.meter { height: .5rem; display: flex; border-radius: 99px; overflow: hidden; background: var(--line); }
.meter .right { background: var(--right); }
.meter .wrong { background: var(--wrong); }
@media (max-width: 52rem) {
  .hero-inner { grid-template-columns: minmax(0, 1fr); padding: 1.75rem 1.25rem; gap: 1.1rem; }
  .pitch { grid-row: auto; }
}
</style>
