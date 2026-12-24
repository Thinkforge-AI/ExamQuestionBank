<script setup>
import { computed, ref, useTemplateRef } from 'vue'
import { auth } from '@/lib/auth'
import { bank } from '@/lib/bank'
import { exams, loadExams, saveExam, deleteExam, questionsOf, sameAsPaper } from '@/lib/exams'
import { paperTitle } from '@/lib/questions'
import { notify } from '@/lib/toast'
import LoadState from '@/components/LoadState.vue'
import PageBand from '@/components/PageBand.vue'
import ManageBand from '@/components/ManageBand.vue'

const show = ref(auth.isAdmin ? 'all' : 'mine') // all | mine | published
const text = ref('')
const busy = ref(0)
const doomed = ref(null)
const deleteBox = useTemplateRef('deleteBox')
loadExams()

const filters = computed(() => [
  ...(auth.isAdmin ? [{ id: 'all', label: '全部' }] : []),
  { id: 'mine', label: '我建立的' },
  { id: 'published', label: '已公開' }
])
const match = { all: () => true, mine: e => e.is_owner, published: e => e.publish }
const list = computed(() => exams.list.filter(e =>
  match[show.value](e) && e.name.toLowerCase().includes(text.value.trim().toLowerCase())))
const canEdit = (e) => e.is_owner || auth.isAdmin
const link = (mode, e) => `/${mode}/${encodeURIComponent(`@exam.${e.id}`)}`

async function act(exam, action, done) {
  busy.value = exam.id
  try {
    await action()
    await loadExams()
    notify(done)
    return true
  } catch (e) {
    notify(`沒有成功：${e.message}`)
    return false
  } finally {
    busy.value = 0
  }
}
const toggle = (e) => act(e, () => saveExam({ ...e, publish: !e.publish }), e.publish ? '已改成不公開。' : '已公開，所有人都看得到。')
const copy = (e) => act(e, () => saveExam({ ...e, id: null, publish: false, name: `${e.name}（複本）`.slice(0, 200) }), '已複製一份，在「我建立的」裡。')
async function remove() {
  if (await act(doomed.value, () => deleteExam(doomed.value.id), '考卷已刪除。')) deleteBox.value.close()
}
</script>

<template>
  <component :is="auth.isAdmin ? ManageBand : PageBand" :title="auth.isAdmin ? '管理考卷' : '我的考卷'" :about="auth.isAdmin ? null : '從題庫挑題目，組成自己的考卷。'">
    <router-link class="btn accent" to="/exams/new">新增考卷</router-link>
  </component>
  <div class="page">
    <LoadState>
      <div class="tools">
        <div class="chips" role="group" aria-label="顯示">
          <button v-for="f in filters" :key="f.id" class="chip num" :aria-pressed="show === f.id" @click="show = f.id">{{ f.label }} {{ exams.list.filter(match[f.id]).length }}</button>
        </div>
        <input v-model="text" class="input" type="search" placeholder="搜尋考卷名稱" aria-label="搜尋考卷名稱">
      </div>
      <div v-if="exams.error" class="empty" role="alert">
        <p>考卷載入失敗，請檢查網路。</p>
        <button class="btn" @click="loadExams">重新載入</button>
      </div>
      <p v-else-if="!exams.loaded" class="empty muted" role="status">載入考卷中…</p>
      <ul v-else-if="list.length" class="sheet">
        <li v-for="e in list" :key="e.id">
          <div class="info">
            <p class="name">
              <router-link v-if="canEdit(e)" :to="`/exams/${e.id}`">{{ e.name }}</router-link>
              <strong v-else>{{ e.name }}</strong>
              <span class="badge" :class="{ on: e.publish }">{{ e.publish ? '已公開' : '只有自己' }}</span>
            </p>
            <p class="muted small num">{{ questionsOf(e).length }} 題，{{ e.time_limit ? `${e.time_limit} 分鐘` : '不限時' }}<template v-if="auth.isAdmin && !e.is_owner">，別人建立的</template></p>
            <p v-if="e.publish && sameAsPaper(e)" class="muted small">題目和「{{ paperTitle(sameAsPaper(e)) }}」一樣，首頁不會重複顯示。</p>
          </div>
          <div class="row">
            <template v-if="questionsOf(e).length">
              <router-link class="btn small" :to="link('practice', e)">練習</router-link>
              <router-link class="btn small" :to="link('exam', e)">計時考</router-link>
            </template>
            <router-link v-if="canEdit(e)" class="btn small" :to="`/exams/${e.id}`">編輯</router-link>
            <button v-if="auth.isAdmin" class="btn small" :disabled="busy === e.id" @click="toggle(e)">{{ e.publish ? '取消公開' : '公開' }}</button>
            <button class="btn small" :disabled="busy === e.id" @click="copy(e)">複製</button>
            <button v-if="canEdit(e)" class="btn small danger" :disabled="busy === e.id" @click="doomed = e; deleteBox.showModal()">刪除</button>
          </div>
        </li>
      </ul>
      <div v-else class="sheet empty">
        <p class="muted">{{ text ? '沒有符合的考卷。' : show === 'published' ? '還沒有公開的考卷。' : `還沒有考卷。從 ${bank.questions.length} 題裡挑，幾分鐘就能組一份。` }}</p>
        <router-link v-if="!text" class="btn primary" to="/exams/new">新增考卷</router-link>
      </div>
    </LoadState>

    <dialog ref="deleteBox" class="narrow" aria-labelledby="delete-title">
      <div v-if="doomed" class="stack">
        <h2 id="delete-title">刪除「{{ doomed.name }}」？</h2>
        <p>只刪這份考卷，題目會留在題庫裡。考卷刪掉就救不回來。</p>
        <div class="dialog-actions">
          <button class="btn" @click="deleteBox.close()">取消</button>
          <button class="btn danger" :disabled="!!busy" @click="remove">刪除考卷</button>
        </div>
      </div>
    </dialog>
  </div>
</template>

<style scoped>
.tools { display: flex; flex-wrap: wrap; gap: .75rem; justify-content: space-between; margin-bottom: 1rem; }
.tools .input { width: min(100%, 18rem); }
li { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .75rem 1.5rem; padding: 1rem 1.15rem; }
li + li { border-top: 1px solid var(--line); }
.info { flex: 1 1 18rem; min-width: 0; }
.name { font-size: 1.0625rem; font-weight: 700; display: flex; flex-wrap: wrap; align-items: center; gap: .3rem .6rem; }
.name a { color: var(--ink); }
.name a:hover { color: var(--print); }
li .row { gap: .4rem; }
</style>
