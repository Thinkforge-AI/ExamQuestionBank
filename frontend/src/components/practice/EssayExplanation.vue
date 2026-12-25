<template>
  <section class="explanation" aria-label="解析">
    <template v-if="explanation">
      <p class="note">AI 寫的解析，僅供參考。官方沒有公布參考答案。</p>
      <div class="content" v-html="html"></div>
      <LawTexts :laws="explanation.laws" />
    </template>
    <div v-else class="empty">
      <template v-if="loading">
        <h2>正在寫這題的解析</h2>
        <p role="status">通常要等半分鐘到一分鐘。可以先回去作答，寫好會留在這裡。</p>
      </template>
      <template v-else>
        <h2>先看這題怎麼答</h2>
        <p>AI 會整理爭點、作答順序和容易漏掉的地方。想自己先寫的話，寫完再看。</p>
        <button type="button" @click="$emit('request')">看解析</button>
        <p v-if="error" class="error" role="alert">{{ error }}</p>
      </template>
    </div>
  </section>
</template>

<script setup>
import { computed } from 'vue'
import { marked } from 'marked'
import DOMPurify from 'dompurify'
import { boldToHtml } from '@/lib/essay'
import LawTexts from './LawTexts.vue'

const props = defineProps({
  explanation: { type: Object, default: null },
  loading: { type: Boolean, default: false },
  error: { type: String, default: '' }
})
defineEmits(['request'])

const html = computed(() => DOMPurify.sanitize(marked.parse(boldToHtml(props.explanation?.content || ''))))
</script>

<style scoped>
.explanation {
  padding: 24px;
  border: 1px solid var(--border);
  border-radius: 14px;
  background: var(--surface);
  color: var(--text-primary);
  font-size: 16px;
  line-height: 1.8;
}

p {
  margin: 0;
}

.note {
  color: var(--text-secondary);
  font-size: 14px;
}

.content :deep(h2) {
  margin: 24px 0 8px;
  font-size: 19px;
  font-weight: 700;
}

.content :deep(h2:first-child) {
  margin-top: 14px;
}

.content :deep(h3) {
  margin: 18px 0 6px;
  font-size: 17px;
  font-weight: 700;
}

.content :deep(p) {
  margin: 8px 0;
}

.content :deep(ul),
.content :deep(ol) {
  margin: 8px 0;
  padding-left: 24px;
}

.empty {
  padding: 48px 0;
  text-align: center;
}

.empty h2 {
  margin: 0 0 6px;
  font-size: 19px;
  font-weight: 700;
}

.empty p {
  color: var(--text-secondary);
}

button {
  min-height: 44px;
  margin-top: 20px;
  padding: 0 24px;
  border: 0;
  border-radius: 10px;
  background: var(--primary);
  color: var(--on-primary);
  font-size: 16px;
  font-weight: 600;
  cursor: pointer;
}

button:hover {
  background: var(--primary-hover);
}

.empty .error {
  margin-top: 12px;
  color: var(--danger);
}

@media (max-width: 640px) {
  .explanation {
    padding: 18px;
  }
}
</style>
