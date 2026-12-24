<script setup>
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { bank } from '@/lib/bank'
import { records } from '@/lib/records'
import { progress, sessionKey, dropSession } from '@/lib/progress'
import { paperTitle, summarize } from '@/lib/questions'
import LoadState from '@/components/LoadState.vue'

const router = useRouter()
const category = ref('')
const categories = computed(() => [...new Set(bank.papers.map(p => p.category))])
const groups = computed(() => categories.value
  .filter(c => !category.value || c === category.value)
  .map(name => ({ name, papers: bank.papers.filter(p => p.category === name) })))

const unfinished = computed(() => Object.values(progress.sessions)
  .filter(s => !s.done && (s.mode === 'exam' || Object.keys(s.answers).length))
  .sort((a, b) => b.at - a.at)
  .slice(0, 3))

const lastResult = (paper) => records.results.find(r => r.exam_name === paperTitle(paper))
function practiced(paper) {
  const s = progress.sessions[sessionKey('practice', paper.key)]
  const done = s && Object.keys(s.answers).length
  if (!done) return ''
  if (!s.done) return `練到 ${done} / ${s.ids.length} 題`
  const sum = summarize(paper.questions.filter(q => s.ids.includes(q.id)), s.answers)
  return `練習答對 ${sum.correct} / ${sum.total}`
}

function mix(name) {
  const set = `@mix.${name}`
  dropSession('practice', set)
  router.push(`/practice/${encodeURIComponent(set)}`)
}
const link = (mode, key) => `/${mode}/${encodeURIComponent(key)}`
</script>

<template>
  <div class="page">
    <LoadState>
      <section v-if="unfinished.length" class="resume" aria-labelledby="resume-title">
        <h2 id="resume-title">還沒寫完</h2>
        <ul class="sheet">
          <li v-for="s in unfinished" :key="s.mode + s.set">
            <div>
              <strong>{{ s.title }}</strong>
              <span class="muted small num">{{ s.mode === 'exam' ? '計時考' : '練習' }}，已寫 {{ Object.keys(s.answers).length }} / {{ s.ids.length }} 題</span>
            </div>
            <router-link class="btn primary" :to="link(s.mode, s.set)">繼續</router-link>
          </li>
        </ul>
      </section>

      <div class="page-head">
        <h1>選一份考卷</h1>
        <div v-if="categories.length > 1" class="chips" role="group" aria-label="類科">
          <button class="chip" :aria-pressed="!category" @click="category = ''">全部</button>
          <button v-for="c in categories" :key="c" class="chip" :aria-pressed="category === c" @click="category = c">{{ c }}</button>
        </div>
      </div>

      <section v-for="g in groups" :key="g.name" class="group">
        <div class="group-head">
          <h2>{{ g.name }}</h2>
          <button class="btn quiet" @click="mix(g.name)">隨機抽 20 題</button>
        </div>
        <ul class="sheet">
          <li v-for="p in g.papers" :key="p.key">
            <div>
              <strong>{{ p.subject }}</strong>
              <span class="muted small num">
                {{ [p.year && `${p.year} 年`, `${p.questions.length} 題`, practiced(p), lastResult(p) && `上次計時考 ${Math.round(lastResult(p).score)} 分`].filter(Boolean).join(' · ') }}
              </span>
            </div>
            <div class="row">
              <router-link class="btn" :to="link('practice', p.key)" :aria-label="`練習 ${paperTitle(p)}`">練習</router-link>
              <router-link class="btn" :to="link('exam', p.key)" :aria-label="`計時考 ${paperTitle(p)}`">計時考</router-link>
            </div>
          </li>
        </ul>
      </section>
      <p v-if="!bank.papers.length" class="empty muted">題庫裡還沒有題目。</p>
    </LoadState>
  </div>
</template>

<style scoped>
.resume { margin-bottom: 2.25rem; display: grid; gap: .6rem; }
.group { margin-bottom: 1.75rem; }
.group-head { display: flex; align-items: center; justify-content: space-between; min-height: 2.75rem; }
.group-head .btn { color: var(--print); margin-right: -.75rem; }
li { display: flex; align-items: center; justify-content: space-between; gap: .75rem 1.5rem; padding: .85rem 1.1rem; }
li + li { border-top: 1px solid var(--line); }
li > div:first-child { display: grid; min-width: 0; }
@media (max-width: 40rem) {
  .group li { display: grid; }
  .group .row .btn { flex: 1; }
}
</style>
