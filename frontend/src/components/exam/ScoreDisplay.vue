<template>
  <section class="score-display" role="region" aria-labelledby="score-title">
    <div class="score-main">
      <div v-if="results.totalCount" class="score-circle" :style="{ '--percent': `${results.percentage}%` }" aria-hidden="true">
        <span class="score-percentage">{{ results.percentage }}%</span>
      </div>
      <div class="score-details">
        <h1 id="score-title" class="score-title">{{ title }}</h1>
        <p v-if="results.totalCount" class="score-fraction">{{ essays ? '選擇題' : '' }}答對 <strong>{{ results.correctCount }}</strong> / {{ results.totalCount }} 題</p>
        <p v-if="essays" :class="results.totalCount ? 'score-essays' : 'score-fraction'">申論題寫了 <strong>{{ essays.written }}</strong> / {{ essays.total }} 題<template v-if="essays.note">，{{ essays.note }}</template></p>
        <p v-if="examName || duration" class="score-metadata">
          <span v-if="examName">{{ examName }}</span>
          <span v-if="duration">用時 {{ duration }}</span>
        </p>
      </div>
    </div>
    <slot></slot>
  </section>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({
  // { percentage, correctCount, totalCount, duration（秒） }
  results: { type: Object, required: true },
  title: { type: String, default: '成績' },
  examName: { type: String, default: '' },
  // { written, total, note }，考卷裡有申論題才給
  essays: { type: Object, default: null }
})

const duration = computed(() => {
  const total = props.results.duration || 0
  if (total <= 0) return ''
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  if (hours) return `${hours} 小時 ${minutes} 分`
  return minutes ? `${minutes} 分 ${total % 60} 秒` : `${total} 秒`
})
</script>

<style scoped>
.score-display {
  padding: 28px;
  border: 1px solid var(--border);
  border-radius: 20px;
  background: var(--surface);
}

.score-main {
  display: flex;
  align-items: center;
  gap: 28px;
}

.score-circle {
  display: grid;
  flex-shrink: 0;
  place-items: center;
  width: 116px;
  height: 116px;
  border-radius: 50%;
  background:
    radial-gradient(closest-side, var(--surface) 84%, transparent 86%),
    conic-gradient(var(--primary) var(--percent), var(--border) 0);
}

.score-percentage {
  color: var(--text-primary);
  font-size: 28px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.score-title,
.score-details p {
  margin: 0;
}

.score-title {
  color: var(--text-secondary);
  font-size: 16px;
  font-weight: 600;
}

.score-details .score-fraction {
  margin: 4px 0 6px;
  color: var(--text-primary);
  font-size: 24px;
  font-weight: 600;
}

.score-fraction strong {
  font-size: 34px;
}

.score-details .score-essays {
  color: var(--text-primary);
  font-size: 17px;
}

.score-metadata {
  display: flex;
  flex-wrap: wrap;
  gap: 2px 16px;
  color: var(--text-secondary);
  font-size: 15px;
}

@media (max-width: 640px) {
  .score-display {
    padding: 20px;
  }

  .score-main {
    gap: 18px;
  }

  .score-circle {
    width: 88px;
    height: 88px;
  }

  .score-percentage {
    font-size: 21px;
  }

  .score-details .score-fraction {
    font-size: 19px;
  }

  .score-fraction strong {
    font-size: 26px;
  }
}
</style>
