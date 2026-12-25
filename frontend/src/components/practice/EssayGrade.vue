<template>
  <section class="result" aria-label="閱卷結果">
    <header>
      <p class="score"><strong>{{ Number(grade.score) }}</strong> / {{ Number(grade.max_score) }} 分</p>
      <slot />
    </header>
    <p class="note">AI 評的分數，僅供參考。官方沒有公布參考答案，條文以題目附的和官方版本為準。<template v-if="changed">這是修改前那份作答的結果。</template></p>
    <p class="summary">{{ feedback.summary }}</p>

    <template v-if="feedback.improve?.length">
      <h3>下次可以加強</h3>
      <ol>
        <li v-for="(item, index) in feedback.improve" :key="index">{{ item }}</li>
      </ol>
    </template>

    <h3>各小題</h3>
    <!-- 只有一個小題就直接打開，不用多點一次 -->
    <details v-for="(part, index) in parts" :key="index" class="part" :open="parts.length === 1">
      <summary>
        <span class="label">{{ part.label }}</span>
        <span class="tally"><span v-for="item in part.tally" :key="item">{{ item }}</span></span>
        <span class="points">{{ part.score }} / {{ part.max }} 分</span>
        <i class="bi bi-chevron-down" aria-hidden="true"></i>
      </summary>
      <ul>
        <li v-for="(point, i) in part.points" :key="i" :class="point.status">
          <span class="status">{{ STATUS[point.status] }}</span>
          <div>
            <strong>{{ point.title }}</strong>
            <p>{{ point.comment }}</p>
          </div>
        </li>
      </ul>
      <h4>參考作答方向</h4>
      <p class="direction">{{ part.direction }}</p>
    </details>

    <LawTexts :laws="feedback.laws" />
  </section>
</template>

<script setup>
import { computed } from 'vue'
import LawTexts from './LawTexts.vue'

// 照這個順序排，最需要看的在前面
const STATUS = { missed: '沒寫到', partial: '不完整', hit: '有寫到' }
const ORDER = Object.keys(STATUS)

const props = defineProps({
  grade: { type: Object, required: true },
  // 閱卷後又改過作答
  changed: { type: Boolean, default: false }
})
const feedback = computed(() => props.grade.feedback || {})
const parts = computed(() => (feedback.value.parts || []).map((part) => ({
  ...part,
  points: [...part.points].sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status)),
  tally: ORDER.map((status) => [STATUS[status], part.points.filter((point) => point.status === status).length])
    .filter(([, count]) => count).map(([name, count]) => `${name} ${count}`)
})))
</script>

<style scoped>
.result {
  padding: 24px;
  border: 1px solid var(--border);
  border-radius: 14px;
  background: var(--surface);
  color: var(--text-primary);
  font-size: 16px;
  line-height: 1.75;
}

header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 16px;
}

p {
  margin: 0;
}

.score {
  color: var(--text-secondary);
  font-size: 18px;
}

.score strong {
  color: var(--text-primary);
  font-size: 40px;
  line-height: 1.2;
}

.note {
  margin-top: 4px;
  color: var(--text-secondary);
  font-size: 14px;
}

.summary {
  margin-top: 16px;
}

h3 {
  margin: 24px 0 8px;
  font-size: 18px;
  font-weight: 700;
}

ol {
  margin: 0;
  padding-left: 24px;
}

ol li {
  padding: 3px 0;
}

.part {
  border: 1px solid var(--border);
  border-radius: 12px;
}

.part + .part {
  margin-top: 10px;
}

.part > :not(summary) {
  margin-right: 16px;
  margin-left: 16px;
}

summary {
  display: flex;
  align-items: center;
  gap: 4px 12px;
  min-height: 56px;
  padding: 8px 16px;
  border-radius: 12px;
  cursor: pointer;
  list-style: none;
}

summary::-webkit-details-marker {
  display: none;
}

summary:hover {
  background: var(--surface-muted);
}

.label,
.points {
  flex-shrink: 0;
  font-weight: 700;
}

.tally {
  display: flex;
  flex: 1;
  flex-wrap: wrap;
  gap: 0 12px;
  color: var(--text-secondary);
  font-size: 14px;
}

.points {
  font-variant-numeric: tabular-nums;
}

summary i {
  transition: transform 0.2s;
}

[open] summary i {
  transform: rotate(180deg);
}

ul {
  padding: 0;
  list-style: none;
}

ul li {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 8px 0;
}

.status {
  flex-shrink: 0;
  margin-top: 2px;
  padding: 1px 10px;
  border-radius: 8px;
  font-size: 14px;
  font-weight: 600;
}

.hit .status {
  background: var(--success-soft);
  color: var(--success);
}

.partial .status {
  background: var(--warning-soft);
  color: var(--warning);
}

.missed .status {
  background: var(--danger-soft);
  color: var(--danger);
}

ul p,
.direction {
  color: var(--text-secondary);
}

h4 {
  margin-top: 8px;
  margin-bottom: 2px;
  font-size: 16px;
  font-weight: 700;
}

.direction {
  margin-bottom: 16px;
  white-space: pre-line;
}

@media (max-width: 640px) {
  .result {
    padding: 18px;
  }

  .part > :not(summary) {
    margin-right: 12px;
    margin-left: 12px;
  }

  /* 放不下一排，數量改到第二行 */
  summary {
    flex-wrap: wrap;
    padding: 8px 12px;
  }

  .label {
    flex: 1;
  }

  .tally {
    flex-basis: 100%;
    order: 1;
  }
}

@media (prefers-reduced-motion: reduce) {
  summary i {
    transition: none;
  }
}
</style>
