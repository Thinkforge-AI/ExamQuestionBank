<template>
  <header class="exam-header" :class="{ photo }" role="banner" aria-label="考卷資訊">
    <CardPhoto v-if="photo" :src="photo" />
    <div class="top">
      <button type="button" class="back" aria-label="返回" title="返回" @click="$emit('back')">
        <i class="bi bi-arrow-left" aria-hidden="true"></i>
      </button>
      <slot />
    </div>
    <div class="exam-info">
      <p v-if="label" class="exam-label">{{ label }}</p>
      <h1 class="exam-title">{{ title || exam?.name || '載入考卷中…' }}</h1>
      <p v-if="exam?.description" class="exam-description">{{ exam.description }}</p>
      <p class="exam-meta">
        <span class="question-count">{{ count || `${exam?.questions?.length || 0} 題` }}</span>
        <span v-if="exam?.timeLimit" class="time-limit">{{ exam.timeLimit }} 分鐘</span>
      </p>
    </div>
  </header>
</template>

<script setup>
import CardPhoto from '@/components/common/CardPhoto.vue'

defineProps({
  exam: { type: Object, default: null },
  // 名稱拆得出類科和科目時，科目當標題、類科和年度當小標
  title: { type: String, default: '' },
  label: { type: String, default: '' },
  photo: { type: String, default: '' },
  // 有申論題時，兩種題型分開寫的題數
  count: { type: String, default: '' }
})
defineEmits(['back'])
</script>

<style scoped>
.exam-header {
  position: relative;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 32px;
  overflow: hidden;
  min-height: 260px;
  padding: 24px 28px 28px;
  border: 1px solid var(--border);
  border-radius: 20px;
  background:
    radial-gradient(circle at 90% 0%, color-mix(in srgb, #f0a35a 45%, transparent), transparent 55%),
    radial-gradient(circle at 0% 100%, color-mix(in srgb, #ee7f9b 40%, transparent), transparent 50%),
    var(--surface);
  color: var(--text-primary);
}

.exam-header.photo {
  border-color: transparent;
  background: #1d2a3a;
  color: #fff;
}

.top {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.back {
  position: relative;
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  border: 0;
  border-radius: 12px;
  background: color-mix(in srgb, var(--surface) 70%, transparent);
  color: inherit;
  font-size: 18px;
  cursor: pointer;
}

.photo .back {
  background: rgba(10, 20, 34, 0.5);
}

.photo .back:hover {
  background: rgba(10, 20, 34, 0.7);
}

.back:hover {
  background: var(--surface);
}

.exam-info {
  position: relative;
}

.exam-info p {
  margin: 0;
}

.exam-label {
  font-size: 16px;
  font-weight: 600;
}

.exam-title {
  margin: 4px 0 10px;
  color: inherit;
  font-size: 32px;
  font-weight: 700;
  line-height: 1.3;
}

.exam-info .exam-description {
  margin-bottom: 10px;
  font-size: 15px;
}

.exam-meta {
  display: flex;
  gap: 16px;
  font-size: 16px;
}

@media (max-width: 640px) {
  .exam-header {
    min-height: 220px;
    padding: 16px 20px 20px;
  }

  .exam-title {
    font-size: 26px;
  }
}
</style>
