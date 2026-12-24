<template>
  <div class="landing-view">
    <!-- Hero Section -->
    <section class="hero-section">
      <!-- Blur circles for visual effect -->
      <div class="hero-blur-circle hero-blur-1"></div>
      <div class="hero-blur-circle hero-blur-2"></div>
      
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
        <h2 class="section-title">核心功能</h2>
        <div class="features-grid">
          <div class="feature-card">
            <div class="feature-icon blue">
              <i class="bi bi-journal-bookmark"></i>
            </div>
            <h3>歷屆試題庫</h3>
            <p>收錄導遊、領隊與司律歷屆試題，可以依類科、科目和標籤篩選</p>
          </div>
          <div class="feature-card">
            <div class="feature-icon purple">
              <i class="bi bi-cpu"></i>
            </div>
            <h3>AI 解題</h3>
            <p>看不懂的題目可以直接問 AI，請它解釋選項和考點</p>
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
            <h3>申論題解析</h3>
            <p>貼上申論題，請 AI 分析爭點和作答方向</p>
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

    <!-- Extension Showcase -->
    <section class="extension-section">
      <div class="container">
        <div class="extension-content">
          <div class="extension-text">
            <div class="extension-badge">
              <i class="bi bi-google"></i>
              Chrome 擴充功能
            </div>
            <h2 class="section-title text-left">看網頁時順手查法條</h2>
            <p class="section-description">
              在瀏覽網頁時識別內文引用的法條，不用另外開分頁查。
            </p>
            <ul class="extension-features">
              <li><i class="bi bi-check2"></i> 自動識別網頁中的法條引用</li>
              <li><i class="bi bi-check2"></i> 即時彈窗預覽法律資訊</li>
              <li><i class="bi bi-check2"></i> 使用和題庫網站相同的帳號登入</li>
            </ul>
          </div>
          <div class="extension-demo">
            <!-- Floating notification card -->
            <div class="floating-notification animate-float">
              <div class="notification-icon">
                <i class="bi bi-bell-fill"></i>
              </div>
              <div class="notification-content">
                <span class="notification-title">法條已識別</span>
                <span class="notification-desc">民法第 184 條</span>
              </div>
            </div>
            
            <div class="demo-placeholder">
              <p>擴充功能示範</p>
              <p class="demo-note"><img src="../assets/demo.png" alt="ext-demo" class="demo-image"></p>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- Footer Section -->
    <footer class="site-footer">
      <div class="container">
        <p class="copyright">司律考題練習題庫系統</p>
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

// 題數直接問資料庫；問不到就不顯示
const questionCount = ref(0)
onMounted(async () => {
  try {
    const { data } = await supabase.rpc('get_questions', { p_page: 1, p_page_size: 1 })
    questionCount.value = data?.count || 0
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
  padding: 100px 24px 80px;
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
  padding: 70px 0;
  background: var(--surface);
  border-top: 1px solid var(--border);
}

.features-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 20px;
}

.feature-card {
  text-align: left;
  padding: 28px 22px;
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
  margin-bottom: 14px;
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
  font-size: 17px;
  font-weight: 700;
  margin-bottom: 8px;
  color: var(--text-primary);
}

.feature-card p {
  color: var(--text-secondary);
  line-height: 1.6;
  font-size: 14px;
}

/* Extension Section */
.extension-section {
  padding: 70px 0;
  background: var(--bg-page);
}

.extension-content {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 38px;
  align-items: center;
}

.extension-text {
  max-width: 600px;
}

.section-description {
  font-size: 16px;
  color: var(--text-secondary);
  line-height: 1.8;
  margin-bottom: 20px;
}

.extension-badge {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  background: var(--primary-soft); /* equivalent to blue-50 */
  color: var(--primary);
  padding: 6px 14px;
  border-radius: 50px;
  font-size: 14px;
  font-weight: 500;
  margin-bottom: 20px;
}

.text-left {
  text-align: left;
}

.extension-features {
  list-style: none;
  padding: 0;
  margin: 22px 0 28px;
}

.extension-features li {
  padding: 8px 0;
  font-size: 15px;
  color: var(--text-primary);
  display: flex;
  align-items: center;
  gap: 10px;
}

.extension-features li i {
  color: var(--success); /* emerald-500/success color */
  font-size: 16px;
  background: var(--success-soft); /* emerald-50 */
  width: 20px; /* circle container */
  height: 20px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  padding: 2px;
}

.extension-demo {
  background: var(--surface);
  border-radius: var(--radius);
  padding: 32px;
  box-shadow: var(--shadow);
  min-height: 280px;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 1px solid var(--border);
  position: relative;
}

/* Floating notification card */
.floating-notification {
  position: absolute;
  top: 20px;
  right: 20px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 12px;
  padding: 12px 16px;
  display: flex;
  align-items: center;
  gap: 12px;
  box-shadow: var(--shadow-elegant);
  z-index: 10;
}

.notification-icon {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  background: var(--primary-soft);
  color: var(--primary);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 16px;
}

.notification-content {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.notification-title {
  font-size: 12px;
  font-weight: 600;
  color: var(--text-primary);
}

.notification-desc {
  font-size: 11px;
  color: var(--text-secondary);
}

.demo-placeholder {
  text-align: center;
  color: var(--text-secondary);
}

.demo-note {
  font-size: 13px;
  margin-top: 6px;
  color: var(--text-secondary);
}

.demo-image {
  width: min(100%, 600px);
  height: auto;
}

/* Responsive */
@media (max-width: 900px) {
  .hero-title {
    font-size: 34px;
  }

  .hero-subtitle {
    font-size: 19px;
  }

  .extension-content {
    grid-template-columns: 1fr;
  }

  .features-grid {
    grid-template-columns: repeat(2, 1fr);
  }
}

@media (max-width: 1024px) {
  .features-grid {
    grid-template-columns: repeat(2, 1fr);
  }

  .extension-content {
    grid-template-columns: 1fr;
    text-align: center;
  }

  .extension-text {
    margin: 0 auto;
    text-align: center; /* Center text on tablet/mobile */
  }

  .text-left {
    text-align: center; /* Override text-left utility */
  }

  .extension-features {
    display: inline-block;
    text-align: left;
  }

  .extension-demo {
    order: -1; /* Demo on top */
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
  }
}

@media (max-width: 640px) {
  .hero-section {
    padding: 80px 16px 70px;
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
</style>
