<template>
  <div 
    class="progress-tracker"
    role="region"
    aria-label="作答進度"
  >
    <div class="progress-info">
      <span 
        class="progress-text"
        id="progress-text"
        aria-live="polite"
      >
        已作答 {{ answeredCount }} / {{ totalQuestions }} 題
      </span>
      <span 
        class="progress-percentage"
        aria-hidden="true"
      >
        {{ Math.round(progressPercentage) }}%
      </span>
    </div>
    <div 
      class="progress-bar"
      role="progressbar"
      :aria-valuenow="Math.round(progressPercentage)"
      aria-valuemin="0"
      aria-valuemax="100"
      aria-label="作答進度"
      aria-describedby="progress-text"
    >
      <div 
        class="progress-fill" 
        :style="{ width: `${progressPercentage}%` }"
        aria-hidden="true"
      ></div>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'

/**
 * ProgressTracker Component
 * Visual indicator showing completion status of questions
 */

const props = defineProps({
  answeredQuestions: {
    type: Set,
    required: true
  },
  totalQuestions: {
    type: Number,
    required: true
  }
})

const answeredCount = computed(() => props.answeredQuestions.size)

const progressPercentage = computed(() => {
  if (props.totalQuestions === 0) return 0
  return (answeredCount.value / props.totalQuestions) * 100
})
</script>

<style scoped>
.progress-tracker {
  margin-bottom: 18px;
}

.progress-info {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 8px;
}

.progress-text {
  color: var(--text-primary);
  font-weight: 500;
}

.progress-percentage {
  color: var(--primary-text);
  font-weight: 600;
}

.progress-bar {
  width: 100%;
  height: 8px;
  background: var(--surface-hover);
  border-radius: 4px;
  overflow: hidden;
}

.progress-fill {
  height: 100%;
  background: linear-gradient(90deg, var(--primary), var(--primary));
  border-radius: 4px;
  transition: width 0.3s ease;
}

/* Focus styles for accessibility */
.progress-tracker:focus-within {
  outline: 2px solid var(--primary);
  outline-offset: 2px;
}

/* High contrast mode support */
@media (prefers-contrast: high) {
  .progress-bar {
    border: 2px solid #374151;
  }
  
  .progress-fill {
    background: var(--primary);
  }
}

/* Reduced motion support */
@media (prefers-reduced-motion: reduce) {
  .progress-fill {
    transition: none;
  }
}

</style>