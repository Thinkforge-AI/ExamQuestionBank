<template>
  <span class="card-row">
    <span class="content">{{ card.question.content }}</span>
    <span class="meta">
      <span v-if="card.question.subject">{{ card.question.subject }}</span>
      <span :class="{ due }">{{ due ? '今天要複習' : `${inDays(daysUntil(card.next_review_date))}複習` }}</span>
      <span>{{ card.review_count ? `複習過 ${card.review_count} 次` : '還沒複習過' }}</span>
    </span>
  </span>
</template>

<script setup>
import { computed } from 'vue'
import { daysUntil, inDays, isDue } from '@/lib/flashcards'

const props = defineProps({ card: { type: Object, required: true } })
const due = computed(() => isDue(props.card))
</script>

<style scoped>
.card-row {
  flex: 1;
  min-width: 0;
}

.content {
  display: -webkit-box;
  overflow: hidden;
  color: var(--text-primary);
  font-size: 16px;
  line-height: 1.6;
  overflow-wrap: anywhere;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

.meta {
  display: flex;
  flex-wrap: wrap;
  gap: 2px 16px;
  margin-top: 4px;
  color: var(--text-secondary);
  font-size: 14px;
}

.due {
  color: var(--primary-text);
  font-weight: 600;
}
</style>
