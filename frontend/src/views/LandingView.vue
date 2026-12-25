<template>
  <div class="landing-view">
    <!-- Hero Section -->
    <section class="hero-section">
      <!-- Blur circles for visual effect -->
      <div class="hero-blur-circle hero-blur-1"></div>
      <div class="hero-blur-circle hero-blur-2"></div>

      <!-- 題庫裡的題目，從四周往標題後面聚攏 -->
      <div class="hero-bubbles" aria-hidden="true">
        <span
          v-for="(bubble, i) in bubbles"
          :key="bubble.id"
          class="bubble"
          :class="`depth-${i % 3}`"
          :style="bubble.style"
        >{{ bubble.text }}</span>
      </div>
      
      <div class="hero-content">
        <div class="hero-badge">
          <i class="bi bi-stars"></i>
          國家考試歷屆試題練習
        </div>
        <h1 class="hero-title">從歷屆試題開始<br><span class="title-highlight">準備國家考試</span></h1>
        <p class="hero-description">
          刷歷屆試題、計時考整份考卷，<br>答錯的題目留下來複習
        </p>
        <div class="hero-cta">
          <button class="btn btn-primary btn-lg" @click="handleStartFree">
            開始練習 <i class="bi bi-arrow-right"></i>
          </button>
          <a class="btn btn-outline btn-lg" href="#features">看看有哪些功能</a>
        </div>
        
        <div class="trust-indicators">
          <div v-if="questionCount" class="trust-item">
            <i class="bi bi-journal-text"></i>
            <span>目前收錄 {{ questionCount }} 題</span>
          </div>
          <div class="trust-item">
            <i class="bi bi-check2-circle"></i>
            <span>114 年導遊、領隊答案已與官方公告核對</span>
          </div>
        </div>
      </div>
    </section>

    <!-- Features Grid -->
    <section id="features" class="features-section">
      <div class="container">
        <h2 class="section-title">主要功能</h2>
        <div class="features-grid">
          <div class="feature-card">
            <div class="feature-icon blue">
              <i class="bi bi-journal-bookmark"></i>
            </div>
            <h3>歷屆試題庫</h3>
            <p>收錄國家考試歷屆試題，可以依類科、科目和標籤篩選</p>
          </div>
          <div class="feature-card">
            <div class="feature-icon purple">
              <i class="bi bi-stopwatch"></i>
            </div>
            <h3>模擬考</h3>
            <p>照考卷限時作答，交卷後看成績；想慢慢寫就選練習，每題馬上看答案</p>
          </div>
          <div class="feature-card">
            <div class="feature-icon green">
              <i class="bi bi-layers"></i>
            </div>
            <h3>快閃卡</h3>
            <p>把題目做成閃卡，依記得的程度安排下次複習時間</p>
          </div>
          <div class="feature-card">
            <div class="feature-icon orange">
              <i class="bi bi-bar-chart-line"></i>
            </div>
            <h3>學習追蹤</h3>
            <p>查看作答紀錄和歷次成績，知道哪些科目要加強</p>
          </div>
          <div class="feature-card">
            <div class="feature-icon red">
              <i class="bi bi-bullseye"></i>
            </div>
            <h3>計時考卷</h3>
            <p>整份考卷計時作答，也能自己選題組一份考卷</p>
          </div>
          <div class="feature-card">
            <div class="feature-icon cyan">
              <i class="bi bi-clock-history"></i>
            </div>
            <h3>錯題複習</h3>
            <p>答錯的題目自動收進錯題本，也可以收藏想再看的題目</p>
          </div>
          <div class="feature-card">
            <div class="feature-icon pink">
              <i class="bi bi-stars"></i>
            </div>
            <h3>申論題閱卷</h3>
            <p>寫完請 AI 逐小題給分，指出沒寫到的重點，也能先看解析</p>
          </div>
          <div class="feature-card">
            <div class="feature-icon yellow">
              <i class="bi bi-pencil"></i>
            </div>
            <h3>筆記</h3>
            <p>練習時隨手記下重點，之後集中整理和複習</p>
          </div>
        </div>
      </div>
    </section>

    <!-- Footer Section -->
    <footer class="site-footer">
      <div class="container">
        <p class="copyright">ExamPrep <a href="/privacy">隱私權政策</a></p>
      </div>
    </footer>
  </div>
</template>

<script setup>
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { supabase } from '@/lib/supabase'
import authService from '@/services/authService'

const router = useRouter()

const handleStartFree = () => {
  if (authService.isAuthenticated()) {
    router.push('/practice')
  } else {
    window.dispatchEvent(new Event('show-login'))
  }
}

// 題數和泡泡裡的題目都直接問資料庫；問不到就不顯示
const BUBBLES = 18
const SECONDS = 28 // 一顆泡泡從邊緣走到中央的時間

const questionCount = ref(0)
const bubbles = ref([])

const toBubble = (question, i) => {
  // 每顆轉黃金角，前後出發的泡泡才會來自不同方向
  const angle = i * Math.PI * (3 - Math.sqrt(5))
  return {
    id: question.id,
    text: question.content.length > 20 ? `${question.content.slice(0, 20)}…` : question.content,
    style: {
      '--x': Math.cos(angle).toFixed(3),
      '--y': Math.sin(angle).toFixed(3),
      animationDuration: `${SECONDS}s`,
      // 負的延遲讓畫面一開始就有泡泡在路上
      animationDelay: `${(-i / BUBBLES) * SECONDS}s`
    }
  }
}

const getQuestions = async (page, size) => {
  const { data } = await supabase.rpc('get_questions', { p_page: page, p_page_size: size, p_type: 'multipleChoice' })
  return data
}

onMounted(async () => {
  try {
    questionCount.value = (await getQuestions(1, 1))?.count || 0
    const pages = Math.max(1, Math.floor(questionCount.value / BUBBLES))
    const data = await getQuestions(1 + Math.floor(Math.random() * pages), BUBBLES)
    bubbles.value = (data?.results || []).map(toBubble)
  } catch { /* 首頁不需要因此報錯 */ }
})
</script>

<style scoped>
.landing-view {
  width: 100%;
  overflow-x: hidden;
  background: var(--bg-page);
  color: var(--text-primary);
}

/* Hero Section */
.hero-section {
  background: var(--gradient-hero);
  color: var(--text-primary);
  /* 撐滿整個畫面；上面留給疊在上面的 header */
  min-height: 100vh;
  min-height: 100svh;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 104px 24px 80px;
  text-align: center;
  position: relative;
  overflow: hidden;
}

/* Hero blur circles */
.hero-blur-circle {
  position: absolute;
  border-radius: 50%;
  filter: blur(80px);
  opacity: 0.5;
  pointer-events: none;
}

.hero-blur-1 {
  width: 400px;
  height: 400px;
  background: var(--primary);
  top: -100px;
  left: -100px;
  opacity: 0.15;
}

.hero-blur-2 {
  width: 300px;
  height: 300px;
  background: var(--success);
  bottom: -50px;
  right: -50px;
  opacity: 0.1;
}

/* 題目泡泡 */
.hero-bubbles {
  position: absolute;
  inset: 0;
  pointer-events: none;
  container-type: size;
  /* 中間和上方淡掉，標題和 header 的字才看得清楚 */
  mask-image:
    radial-gradient(ellipse 420px 330px at center, rgba(0, 0, 0, 0.15) 45%, #000 100%),
    linear-gradient(transparent 64px, #000 170px);
  mask-composite: intersect;
}

.bubble {
  position: absolute;
  left: 50%;
  top: 50%;
  padding: 10px 20px;
  border-radius: 999px;
  background: var(--surface);
  border: 1px solid var(--border);
  color: var(--text-secondary);
  font-size: 14px;
  white-space: nowrap;
  animation: bubble-gather cubic-bezier(0.4, 0.2, 0.8, 0.7) infinite;
}

.bubble.depth-0 {
  filter: blur(1px);
}

.bubble.depth-1 {
  filter: blur(2px);
  font-size: 17px;
}

.bubble.depth-2 {
  filter: blur(3px);
  font-size: 12px;
}

/* 從畫面邊緣（x、y 是方向）走到中央，邊走邊縮小、變淡 */
@keyframes bubble-gather {
  from {
    transform: translate(-50%, -50%) translate(calc(var(--x) * 62cqw), calc(var(--y) * 66cqh)) scale(1.1);
    opacity: 0;
  }

  15% {
    opacity: 0.9;
  }

  70% {
    opacity: 0.6;
  }

  to {
    transform: translate(-50%, -50%) scale(0.3);
    opacity: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .bubble {
    animation-play-state: paused;
  }
}

.hero-content {
  max-width: 700px;
  margin: 0 auto;
  position: relative;
  z-index: 1;
}

.hero-badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  background: rgba(59, 130, 246, 0.1);
  color: var(--primary);
  padding: 8px 16px;
  border-radius: 50px;
  font-size: 14px;
  font-weight: 500;
  margin-bottom: 24px;
}

.hero-badge i {
  font-size: 14px;
}

.hero-title {
  font-size: 48px;
  font-weight: 800;
  margin-bottom: 20px;
  line-height: 1.2;
  letter-spacing: -0.02em;
  color: var(--text-primary);
}

.title-highlight {
  color: var(--primary);
}

.hero-subtitle {
  font-size: 22px;
  margin-bottom: 10px;
  color: var(--text-secondary);
}

.hero-description {
  font-size: 18px;
  margin-bottom: 36px;
  color: var(--text-secondary);
  line-height: 1.7;
}

.hero-cta {
  display: flex;
  gap: 16px;
  justify-content: center;
  flex-wrap: wrap;
  margin-bottom: 32px;
}

/* Trust Indicators */
.trust-indicators {
  display: flex;
  justify-content: center;
  gap: 32px;
  flex-wrap: wrap;
}

.trust-item {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--text-secondary);
  font-size: 14px;
}

.trust-item i {
  color: var(--primary);
  font-size: 16px;
}

.btn {
  padding: 12px 26px;
  border: 1px solid transparent;
  border-radius: 12px;
  font-size: 15px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s ease;
  text-decoration: none;
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.btn-lg {
  padding: 14px 32px;
  font-size: 16px;
  border-radius: 14px;
}

.btn-block {
  width: 100%;
  justify-content: center;
}

.btn {
  padding: 12px 26px;
  border: 1px solid transparent;
  border-radius: 12px;
  font-size: 15px;
  font-weight: 700;
  cursor: pointer;
  transition: all 0.2s ease;
  text-decoration: none;
  display: inline-block;
}

.btn-primary {
  background: var(--primary);
  color: var(--on-primary);
  border: 1px solid transparent;
  box-shadow: 0 2px 5px rgba(0,0,0,0.05);
}

.btn-primary:hover {
  background: var(--primary-hover);
  transform: translateY(-1px);
  box-shadow: 0 4px 12px rgba(0,0,0,0.1);
}

.btn-secondary {
  background: var(--surface);
  color: var(--text-primary);
  border: 1px solid var(--border);
}

.btn-secondary:hover {
  background: var(--primary-soft);
  border-color: var(--primary);
  color: var(--primary);
}

.btn-large {
  padding: 14px 32px;
  font-size: 16px;
}

.btn-outline {
  background: transparent;
  color: var(--primary);
  border: 1px solid var(--primary);
}

.btn-outline:hover {
  background: var(--primary);
  color: #f7f9fc;
}

/* Container */
.container {
  max-width: 1180px;
  margin: 0 auto;
  padding: 0 20px;
}

/* Section shared */
.section-title {
  font-size: 30px;
  font-weight: 800;
  text-align: center;
  margin-bottom: 36px;
  color: var(--text-primary);
  letter-spacing: 0.01em;
}

/* Features Section */
.features-section {
  /* 和第一屏一樣撐滿畫面，卡片跟著螢幕變高 */
  min-height: 100vh;
  min-height: 100svh;
  display: flex;
  align-items: center;
  padding: 64px 0;
  background: var(--surface);
  border-top: 1px solid var(--border);
}

.features-section .container {
  width: 100%;
  max-width: 1440px;
  padding: 0 clamp(16px, 4vw, 64px);
}

.features-section .section-title {
  font-size: clamp(28px, 3vw, 40px);
  margin-bottom: clamp(28px, 5vh, 56px);
}

.features-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  grid-auto-rows: minmax(clamp(200px, 30vh, 340px), auto);
  gap: 20px;
}

.feature-card {
  display: flex;
  flex-direction: column;
  text-align: left;
  padding: 28px;
  border-radius: var(--radius);
  background: var(--surface);
  border: 1px solid var(--border);
  transition: all 0.3s ease;
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.02);
}

.feature-card:hover {
  transform: translateY(-4px);
  box-shadow: 0 12px 30px rgba(0, 0, 0, 0.08);
  border-color: rgba(71, 105, 150, 0.2);
}

.feature-card:hover .feature-icon {
  transform: scale(1.1);
}

.feature-icon {
  width: 48px;
  height: 48px;
  border-radius: 12px;
  display: grid;
  place-items: center;
  /* 圖示在上、文字貼底 */
  margin-bottom: auto;
  font-size: 20px;
  transition: transform 0.3s ease;
}

/* Colored icon backgrounds */
.feature-icon.blue {
  background: var(--primary-soft);
  color: var(--primary-text);
}

.feature-icon.purple {
  background: var(--icon-purple-bg);
  color: #8b5cf6;
}

.feature-icon.green {
  background: var(--success-soft);
  color: var(--success);
}

.feature-icon.orange {
  background: var(--warning-soft);
  color: #f97316;
}

.feature-icon.red {
  background: var(--danger-soft);
  color: var(--danger);
}

.feature-icon.cyan {
  background: var(--primary-soft);
  color: #06b6d4;
}

.feature-icon.pink {
  background: var(--icon-purple-bg);
  color: #ec4899;
}

.feature-icon.yellow {
  background: var(--warning-soft);
  color: #eab308;
}

.feature-card h3 {
  margin-top: 20px;
  font-size: 19px;
  font-weight: 700;
  margin-bottom: 8px;
  color: var(--text-primary);
}

.feature-card p {
  color: var(--text-secondary);
  margin: 0;
  line-height: 1.6;
  font-size: 15px;
}

/* Responsive */
@media (max-width: 900px) {
  .hero-title {
    font-size: 34px;
  }

  .hero-subtitle {
    font-size: 19px;
  }

  .features-grid {
    grid-template-columns: repeat(2, 1fr);
  }
}

@media (max-width: 1024px) {
  .features-grid {
    grid-auto-rows: minmax(180px, auto);
    grid-template-columns: repeat(2, 1fr);
  }
}

@media (max-width: 768px) {
  .hero-title {
    font-size: 36px;
  }

  .hero-subtitle {
    font-size: 18px;
  }

  .features-grid {
    grid-template-columns: 1fr;
    grid-auto-rows: auto;
    gap: 12px;
  }
}

@media (max-width: 640px) {
  .hero-section {
    padding: 96px 16px 70px;
  }

  .hero-title {
    font-size: 28px;
  }

  .hero-description {
    font-size: 15px;
  }

  .trust-indicators {
    gap: 16px;
  }
}

/* Footer Section */
.site-footer {
  padding: 24px 0;
  background: var(--bg-page);
  border-top: 1px solid var(--border);
  text-align: center;
}

.copyright {
  font-size: 13px;
  color: var(--text-secondary);
  margin: 0;
}

.copyright a {
  display: inline-block;
  margin-left: 12px;
  padding: 8px 0;
  color: inherit;
}
</style>
