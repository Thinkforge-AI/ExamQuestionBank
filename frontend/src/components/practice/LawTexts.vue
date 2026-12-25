<template>
  <details v-if="laws?.length" class="laws">
    <summary>對照的 {{ laws.length }} 條條文</summary>
    <p class="note">來自網站的法規資料庫，可能不是最新版，也可能和考試當年的版本不同。</p>
    <div v-for="item in laws" :key="item.law + item.article">
      <h4>{{ item.law }}{{ item.article }}</h4>
      <p>{{ item.content }}</p>
    </div>
  </details>
</template>

<script setup>
defineProps({ laws: { type: Array, default: () => [] } })
</script>

<style scoped>
.laws {
  margin-top: 20px;
  padding-top: 8px;
  border-top: 1px solid var(--border);
}

summary {
  padding: 8px 0;
  color: var(--primary-text);
  font-weight: 600;
  cursor: pointer;
}

h4 {
  margin: 14px 0 2px;
  font-size: 16px;
  font-weight: 700;
}

p {
  margin: 0;
  color: var(--text-secondary);
  white-space: pre-line;
}

.note {
  font-size: 14px;
}
</style>
