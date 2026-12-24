<template>
  <div class="board">
    <section v-for="group in groups" :key="group.title" class="group">
      <h2>{{ group.title }}</h2>
      <div class="panels" :class="{ single: group.panels.length === 1 }">
        <div v-for="panel in group.panels" :key="panel.title" class="panel">
          <h3 v-if="panel.title">{{ panel.title }}</h3>
          <ul>
            <li v-for="exam in panel.exams" :key="exam.id" @click="$emit('open', exam.id)">
              <div class="info">
                <div class="name">{{ exam.title }}</div>
                <div class="meta">
                  <span>{{ exam.meta }}</span>
                  <span v-if="exam.progress" class="progress" :class="{ open: exam.open }">
                    <span class="bar" aria-hidden="true"><span :style="{ width: `${exam.percent}%` }"></span></span>
                    {{ exam.progress }}
                  </span>
                </div>
              </div>
              <button type="button" :class="{ main: exam.open }"
                :aria-label="`${exam.action}：${[panel.title, exam.title].filter(Boolean).join(' ')}`"
                @click.stop="$emit('open', exam.id)">{{ exam.action }}</button>
            </li>
          </ul>
        </div>
      </div>
    </section>
  </div>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({
  exams: { type: Array, required: true },
  // 自己建立或寫過的考卷，帶著成績和沒寫完的進度
  myExams: { type: Array, default: () => [] }
})
defineEmits(['open'])

const percent = (part, whole) => (whole ? Math.round((part / whole) * 100) : 0)

// 沒寫完的優先顯示進度，寫過的顯示上次成績
const statusOf = (exam) => {
  const { open_attempt: attempt, last_result: result } = exam || {}
  if (attempt) {
    const { answered_count: done, question_count: total } = attempt
    return { open: true, action: '繼續作答', percent: percent(done, total), progress: `已寫 ${done} / ${total} 題` }
  }
  if (result) {
    const { correct_count: correct, total_count: total } = result
    return { action: '再做一次', percent: percent(correct, total), progress: `上次 ${correct} / ${total} 題（${percent(correct, total)}%）` }
  }
  return { action: '開始作答' }
}

// 考卷先依年度、再依類科分組，新的在前。年度、類科和科目都寫在名稱裡，例如「114年 華語領隊人員-觀光資源概要」。
// 沒公開的是自己組的考卷，另外放最後
const groups = computed(() => {
  const mine = new Map(props.myExams.map((exam) => [exam.id, exam]))
  const years = new Map()
  for (const exam of props.exams) {
    const [, year, rest] = exam.name.match(/^\s*(\d{2,3})\s*年\s*(.+)$/) || []
    const order = exam.publish === false ? -1 : Number(year) || 0
    const [first, second] = order > 0 ? rest.split(/\s*[-－]\s*/, 2) : [exam.name]
    const category = second ? first : ''
    if (!years.has(order)) years.set(order, new Map())
    const panels = years.get(order)
    if (!panels.has(category)) panels.set(category, [])
    panels.get(category).push({
      id: exam.id,
      title: second || first,
      meta: `${exam.question_count || 0} 題，${exam.time_limit ? `${exam.time_limit} 分鐘` : '不限時'}`,
      ...statusOf(mine.get(exam.id))
    })
  }
  return [...years].sort(([a], [b]) => b - a).map(([order, panels]) => ({
    title: order === -1 ? '我的考卷' : order ? `${order} 年` : '其他考卷',
    panels: [...panels].sort(([a], [b]) => a.localeCompare(b, 'zh-Hant')).map(([title, exams]) => ({
      title,
      // 自己的考卷照原本的順序（新的在前），歷屆的照科目名稱
      exams: order === -1 ? exams : exams.sort((a, b) => a.title.localeCompare(b.title, 'zh-Hant'))
    }))
  }))
})
</script>

<style scoped>
.group {
  margin: 12px 0 32px;
}

h2 {
  margin: 0 0 12px;
  color: var(--text-primary);
  font-size: 22px;
  font-weight: 700;
}

.panels {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  align-items: start;
  gap: 16px;
}

.panels.single {
  grid-template-columns: minmax(0, 1fr);
}

.panel {
  overflow: hidden;
  border: 1px solid var(--border);
  border-radius: 14px;
  background: var(--surface);
}

h3 {
  margin: 0;
  padding: 14px 20px;
  border-bottom: 1px solid var(--border);
  background: var(--bg-soft, var(--surface-muted));
  color: var(--text-primary);
  font-size: 15px;
  font-weight: 700;
}

ul {
  margin: 0;
  padding: 0;
  list-style: none;
}

li {
  display: flex;
  align-items: center;
  gap: 16px;
  min-height: 80px;
  padding: 12px 20px;
  cursor: pointer;
}

li + li {
  border-top: 1px solid var(--border);
}

li:hover {
  background: var(--surface-muted);
}

.info {
  flex: 1;
  min-width: 0;
}

.name {
  color: var(--text-primary);
  font-size: 17px;
  font-weight: 600;
}

.meta {
  display: flex;
  flex-wrap: wrap;
  gap: 2px 16px;
  margin-top: 2px;
  color: var(--text-secondary);
  font-size: 14px;
}

.progress {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: auto;
  overflow: visible;
  background: none;
  font-size: inherit;
  white-space: nowrap;
}

.progress.open {
  color: var(--primary-text);
  font-weight: 600;
}

.bar {
  width: 56px;
  height: 4px;
  overflow: hidden;
  border-radius: 2px;
  background: var(--border);
}

.bar span {
  display: block;
  height: 100%;
  background: var(--primary);
}

button {
  flex-shrink: 0;
  min-height: 40px;
  padding: 0 16px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--surface);
  color: var(--primary-text);
  font-size: 15px;
  font-weight: 600;
  cursor: pointer;
}

button:hover {
  background: var(--primary-soft);
}

button.main {
  border-color: transparent;
  background: var(--primary);
  color: var(--on-primary);
}

button.main:hover {
  background: var(--primary-hover);
}

@media (max-width: 860px) {
  .panels {
    grid-template-columns: minmax(0, 1fr);
  }

  li,
  h3 {
    padding-right: 14px;
    padding-left: 14px;
  }

  li {
    gap: 12px;
  }
}
</style>
