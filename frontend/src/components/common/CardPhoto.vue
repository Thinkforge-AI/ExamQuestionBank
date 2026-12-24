<template>
  <!-- 同一張照片疊兩層：底下清楚的，上面模糊的只蓋住有字的左下側 -->
  <span class="card-photo" aria-hidden="true">
    <img :src="src" alt="" draggable="false">
    <img :src="src" alt="" draggable="false" class="blurred">
  </span>
</template>

<script setup>
defineProps({ src: { type: String, required: true } })
</script>

<style scoped>
/* 外層要自己有 position 和圓角。多寫一次 class 是為了蓋過卡片對內容的 position: relative */
.card-photo.card-photo {
  position: absolute;
  z-index: 0;
  inset: 0;
}

img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.blurred {
  filter: blur(9px);
  transform: scale(1.08);
  -webkit-mask-image: linear-gradient(to top right, #000 45%, transparent 78%);
  mask-image: linear-gradient(to top right, #000 45%, transparent 78%);
}

.card-photo::after {
  position: absolute;
  inset: 0;
  background: linear-gradient(to top right, rgba(10, 20, 34, 0.82), rgba(10, 20, 34, 0.4) 50%, rgba(10, 20, 34, 0.05));
  content: '';
}
</style>
