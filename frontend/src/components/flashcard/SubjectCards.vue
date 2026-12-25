<template>
  <!-- 最前面那一科的卡片，可以一張一張拖 -->
  <div class="subject-cards">
    <ul>
      <li v-for="card in deck.cards.slice(0, MOST)" :key="card.id" @pointerdown="$emit('grab', $event, card)">
        <button type="button" class="open" @click="$emit('practice', card)">
          <span class="content">{{ card.question.content }}</span>
          <span class="when" :class="{ due: isDue(card) }">{{ isDue(card) ? '在今天的牌堆裡' : `${inDays(daysUntil(card.next_review_date))}複習` }}</span>
        </button>
        <button v-if="!isDue(card)" type="button" class="add" data-no-drag aria-label="加進今天的牌堆" title="加進今天的牌堆"
          @click="$emit('add', card, $event)"><i class="bi bi-plus-lg" aria-hidden="true"></i></button>
      </li>
    </ul>
    <button type="button" class="all" @click="$emit('open')">{{ deck.cards.length > MOST ? `看全部 ${deck.cards.length} 張` : '整理這一科' }}</button>
  </div>
</template>

<script setup>
import { daysUntil, inDays, isDue } from '@/lib/flashcards'

const MOST = 4

defineProps({ deck: { type: Object, required: true } })
defineEmits(['grab', 'practice', 'add', 'open'])
</script>

<style scoped>
.subject-cards {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
  min-width: 0;
}

ul {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 10px;
  width: 100%;
  margin: 0;
  padding: 0;
  list-style: none;
}

li {
  display: flex;
  align-items: center;
  border: 1px solid var(--border);
  border-radius: 14px;
  background: var(--surface);
  user-select: none;
}

li:hover {
  border-color: var(--border-strong);
  box-shadow: var(--shadow-hover);
}

button {
  border: 0;
  background: transparent;
  color: var(--text-primary);
  font: inherit;
  cursor: pointer;
}

@media (hover: hover) {
  .open {
    cursor: grab;
  }
}

.open {
  flex: 1;
  min-width: 0;
  padding: 12px 8px 12px 18px;
  text-align: left;
}

.content {
  display: block;
  overflow: hidden;
  font-size: 16px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.when {
  display: block;
  margin-top: 2px;
  color: var(--text-secondary);
  font-size: 14px;
}

.due {
  color: var(--primary-text);
  font-weight: 600;
}

.add {
  display: grid;
  flex-shrink: 0;
  place-items: center;
  width: 44px;
  height: 44px;
  margin-right: 8px;
  border-radius: 10px;
  color: var(--text-secondary);
  font-size: 18px;
}

.add:hover {
  background: var(--primary-soft);
  color: var(--primary-text);
}

.all {
  min-height: 44px;
  padding: 0 4px;
  color: var(--primary-text);
  font-size: 15px;
  font-weight: 600;
}

.all:hover {
  text-decoration: underline;
}
</style>
