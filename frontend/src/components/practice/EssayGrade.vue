<template>
  <section class="result" aria-label="閱卷結果">
    <header>
      <p class="score"><strong>{{ Number(grade.score) }}</strong> / {{ Number(grade.max_score) }} 分</p>
      <slot />
    </header>
    <p class="note">AI 評的分數，僅供參考。官方沒有公布參考答案，條文以題目附的和官方版本為準。<template v-if="changed">這是修改前那份作答的結果。</template></p>
    <p class="summary">{{ feedback.summary }}</p>

    <article v-for="(part, index) in feedback.parts" :key="index">
      <h3>{{ part.label }}<span>{{ part.score }} / {{ part.max }} 分</span></h3>
      <ul>
        <li v-for="(point, i) in part.points" :key="i" :class="point.status">
          <span class="status">{{ STATUS[point.status] }}</span>
          <div>
            <strong>{{ point.title }}</strong>
            <p>{{ point.comment }}</p>
          </div>
        </li>
      </ul>
      <details>
        <summary>參考作答方向</summary>
        <p>{{ part.direction }}</p>
      </details>
    </article>

    <template v-if="feedback.improve?.length">
      <h3>下次可以加強</h3>
      <ol>
        <li v-for="(item, index) in feedback.improve" :key="index">{{ item }}</li>
      </ol>
    </template>

    <details v-if="feedback.laws?.length" class="laws">
      <summary>這次對照的 {{ feedback.laws.length }} 條條文</summary>
      <p class="note">來自網站的法規資料庫，可能不是最新版，也可能和考試當年的版本不同。</p>
      <div v-for="item in feedback.laws" :key="item.law + item.article">
        <h4>{{ item.law }}{{ item.article }}</h4>
        <p>{{ item.content }}</p>
      </div>
    </details>
  </section>
</template>

<script setup>
import { computed } from 'vue'

const STATUS = { hit: '有寫到', partial: '不完整', missed: '沒寫到' }

const props = defineProps({
  grade: { type: Object, required: true },
  // 閱卷後又改過作答
  changed: { type: Boolean, default: false }
})
const feedback = computed(() => props.grade.feedback || {})
</script>

<style scoped>
.result {
  margin-top: 20px;
  padding: 24px;
  border: 1px solid var(--border);
  border-radius: 14px;
  background: var(--surface);
  color: var(--text-primary);
  font-size: 16px;
  line-height: 1.75;
  scroll-margin-top: calc(var(--header-height, 64px) + 16px);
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

article,
article + h3 {
  margin-top: 20px;
  padding-top: 16px;
  border-top: 1px solid var(--border);
}

h3 {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  margin: 0 0 8px;
  font-size: 18px;
  font-weight: 700;
}

h3 span {
  flex-shrink: 0;
  font-variant-numeric: tabular-nums;
}

ul {
  margin: 0;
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
details p {
  color: var(--text-secondary);
}

details p {
  white-space: pre-line;
}

summary {
  padding: 8px 0;
  color: var(--primary-text);
  font-weight: 600;
  cursor: pointer;
}

.laws {
  margin-top: 20px;
  padding-top: 8px;
  border-top: 1px solid var(--border);
}

.laws h4 {
  margin: 14px 0 2px;
  font-size: 16px;
  font-weight: 700;
}

ol {
  margin: 0;
  padding-left: 24px;
}

ol li {
  padding: 3px 0;
}

@media (max-width: 640px) {
  .result {
    padding: 18px;
  }
}
</style>
