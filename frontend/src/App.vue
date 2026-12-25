<script setup>
import { ref, computed, onMounted, onUnmounted, watch } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import LoginModal from './components/LoginModal.vue'
import NoteDrawer from './components/notes/NoteDrawer.vue'
import ThemeToggle from './components/common/ThemeToggle.vue'
import { supabase } from './lib/supabase'
import userProfileService from './services/userProfileService'

const router = useRouter()
const route = useRoute()

const tabs = [
  { name: '首頁', path: '/', key: 'landing', icon: 'bi-house-door' },
  { name: '考卷', path: '/practice', key: 'practice', icon: 'bi-journal-text' },
  { name: '快閃卡', path: '/flashcard', key: 'flashcard', icon: 'bi-card-text' },
  { name: '筆記', path: '/notes', key: 'notes', icon: 'bi-journal-bookmark' },
  { name: '學習追蹤', path: '/analytics', key: 'analytics', icon: 'bi-graph-up' },
  { name: '題庫管理', path: '/admin', key: 'admin', adminOnly: true, icon: 'bi-gear' }
]

// 個人的東西，放在頭像選單和手機側邊選單，不佔導航欄
const personalLinks = [
  { name: '我的考卷', path: '/user-exam', key: 'user-exam', icon: 'bi-folder' },
  { name: '錯題本', path: '/practice?tab=wrong', key: 'wrong', icon: 'bi-journal-x' },
  { name: '收藏', path: '/practice?tab=bookmarks', key: 'bookmarks', icon: 'bi-bookmark' }
]
// 錯題本和收藏的網址也在 /practice 底下，要自己判斷，才不會連「考卷」一起亮
const activePersonalLink = computed(() => route.path === '/user-exam'
  ? 'user-exam'
  : route.path === '/practice' && personalLinks.find(({ key }) => key === route.query.tab)?.key)

// /admin 會轉到 /admin/exams，router-link 認不出來，要自己標
const isAdminTab = (tab) => tab.key === 'admin' && route.path.startsWith('/admin')

// We don't need an `activeTab` ref – router-link provides active-class handling
const showLoginModal = ref(false)
const showMobileMenu = ref(false) // State for mobile drawer

// 使用 ref 來追蹤登入狀態變化
const loginStateVersion = ref(0)

// Store for Supabase user
const supabaseUser = ref(null)

// 使用者在「個人資料」取的名字，有設定就優先於 Google 的名字
const displayName = ref('')
watch(() => supabaseUser.value?.id, (id) => {
  displayName.value = ''
  if (!id) return
  // 登入狀態的回呼裡直接呼叫 Supabase 會卡住，所以延後一拍
  setTimeout(async () => {
    try {
      const profile = await userProfileService.getProfile(id)
      // 等待期間可能換了帳號，或剛存了新名字
      if (supabaseUser.value?.id === id && !displayName.value) displayName.value = profile?.display_name || ''
    } catch {
      // 讀不到就維持 Google 的名字
    }
  })
})
const setDisplayName = (e) => {
  displayName.value = e.detail
}
onMounted(() => window.addEventListener('display-name-changed', setDisplayName))
onUnmounted(() => window.removeEventListener('display-name-changed', setDisplayName))

// 檢查是否已登入
const isAuthenticated = computed(() => {
  loginStateVersion.value // 依賴此值來觸發重新計算
  return !!supabaseUser.value
})

// 取得當前使用者（computed 會自動響應變化）
const currentUser = computed(() => {
  loginStateVersion.value // 依賴此值來觸發重新計算

  if (!supabaseUser.value) return null
  const user = supabaseUser.value
  return {
    id: user.id,
    username: displayName.value || user.user_metadata?.full_name || user.email?.split('@')[0] || 'User',
    email: user.email,
    isAdmin: user.app_metadata?.is_admin || false,
    role: user.app_metadata?.is_admin ? 'admin' : 'user'
  }
})

// 根據使用者角色篩選可見的 tabs
const visibleTabs = computed(() => {
  // 未登入時不顯示導航欄
  if (!isAuthenticated.value) return []

  // 已登入時根據權限顯示 tabs
  return tabs.filter(tab => {
    if (tab.adminOnly) {
      return currentUser.value?.isAdmin
    }
    return true
  })
})

// `switchTab` 已移除：改用 router-link 做導航，並由 `route` 自動同步 `activeTab`。

const handleLogin = () => {
  showLoginModal.value = true
}

const handleLogout = async () => {
  if (confirm('確定要登出嗎？')) {
    await supabase.auth.signOut()
    // Clear state immediately — don't wait for the async onAuthStateChange listener
    supabaseUser.value = null
    localStorage.removeItem('user_id')
    localStorage.removeItem('username')
    localStorage.removeItem('user_role')
    loginStateVersion.value++
    router.push('/')
  }
}

// 右上角的帳號選單：點外面或按 Esc 就收起來
const userMenu = ref(null)
const closeUserMenu = () => {
  if (userMenu.value) userMenu.value.open = false
}
const closeUserMenuOutside = (e) => {
  if (!userMenu.value?.contains(e.target)) closeUserMenu()
}
onMounted(() => document.addEventListener('click', closeUserMenuOutside))
onUnmounted(() => document.removeEventListener('click', closeUserMenuOutside))

// 全域監聽需要登入的事件
const showLogin = () => {
  // show login modal (closable)
  showLoginModal.value = true
}

const handleModalClose = () => {
  showLoginModal.value = false
}

// Auth state subscription
let authSubscription = null

const applySupabaseSession = (session) => {
  supabaseUser.value = session?.user || null
  loginStateVersion.value++

  if (session?.user) {
    localStorage.setItem('user_id', session.user.id)
    localStorage.setItem('username', session.user.user_metadata?.full_name || session.user.email?.split('@')[0] || 'User')
    localStorage.setItem('user_role', session.user.app_metadata?.is_admin ? 'admin' : 'user')
  } else {
    localStorage.removeItem('user_id')
    localStorage.removeItem('username')
    localStorage.removeItem('user_role')
  }
}

// 掛載時註冊全域事件監聽器
onMounted(() => {
  // 註冊全域事件監聽器
  window.addEventListener('show-login', showLogin)

  // Subscribe FIRST so no auth events are missed during initial getSession
  const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
    console.log('Auth state changed:', event, session?.user?.email)
    applySupabaseSession(session)
  })
  authSubscription = subscription

  // Then load any existing session (won't miss events thanks to the listener above)
  supabase.auth.getSession().then(({ data: { session } }) => {
    if (session?.user) {
      applySupabaseSession(session)
    }
  })
})

// Cleanup on unmount
onUnmounted(() => {
  window.removeEventListener('show-login', showLogin)
  if (authSubscription) {
    authSubscription.unsubscribe()
  }
})
</script>

<template>
  <div class="app-container" :class="{ 'on-landing': route.name === 'Landing' }">
    <header>
      <div class="header-content">
        <h1><router-link to="/" class="home-link">ExamPrep</router-link></h1>

        <!-- Desktop Navigation (Hidden on Tablet/Mobile) -->
        <nav v-if="visibleTabs.length" class="desktop-nav hidden-tablet" aria-label="主要導航">
          <router-link v-for="tab in visibleTabs" :key="tab.key" :to="tab.path" :active-class="activePersonalLink ? '' : 'active'"
            :exact-active-class="activePersonalLink ? '' : 'active'" :class="{ active: isAdminTab(tab) }">
            {{ tab.name }}
          </router-link>
        </nav>

        <!-- Desktop Actions -->
        <div class="user-section hidden-tablet">
          <ThemeToggle />
          <details v-if="isAuthenticated" ref="userMenu" class="user-menu" @keydown.esc="closeUserMenu">
            <summary :aria-label="`${currentUser?.username} 的帳號選單`" :title="currentUser?.username">
              {{ [...(currentUser?.username || '')][0]?.toUpperCase() }}
            </summary>
            <div class="user-menu-panel">
              <div class="user-menu-who">
                <strong>{{ currentUser?.username }}</strong>
                <span v-if="currentUser?.isAdmin" class="admin-badge">管理員</span>
                <small>{{ currentUser?.email }}</small>
              </div>
              <router-link v-for="link in personalLinks" :key="link.key" :to="link.path" class="user-menu-item"
                :aria-current="activePersonalLink === link.key ? 'page' : undefined" @click="closeUserMenu">
                <i :class="['bi', link.icon]" aria-hidden="true"></i> {{ link.name }}
              </router-link>
              <hr class="user-menu-line" />
              <router-link to="/profile" class="user-menu-item" @click="closeUserMenu">
                <i class="bi bi-person" aria-hidden="true"></i> 個人資料
              </router-link>
              <button type="button" class="user-menu-item" @click="closeUserMenu(); handleLogout()">
                <i class="bi bi-box-arrow-right" aria-hidden="true"></i> 登出
              </button>
            </div>
          </details>
          <button v-else class="btn btn-login" @click="handleLogin">登入</button>
        </div>

        <!-- Hamburger Button (Tablet/Mobile) -->
        <button class="hamburger-btn hidden-desktop" aria-label="開啟選單" @click="showMobileMenu = true">
          <i class="bi bi-list"></i>
        </button>
      </div>
    </header>

    <!-- Main Content -->
    <main class="main-content">
      <router-view />
    </main>

    <!-- Mobile/Tablet Side Drawer -->
    <div class="drawer-overlay" :class="{ show: showMobileMenu }" @click="showMobileMenu = false">
      <div class="drawer-content" :class="{ show: showMobileMenu }" @click.stop>
        <div class="drawer-header">
          <h3>選單</h3>
          <button class="close-btn" @click="showMobileMenu = false">
            <i class="bi bi-x-lg"></i>
          </button>
        </div>
        
        <div class="drawer-body">
          <!-- User Info (Mobile) -->
          <div v-if="isAuthenticated" class="drawer-user-info">
            <router-link to="/profile" class="user-avatar-link" @click="showMobileMenu = false">
              <div class="user-avatar">
                <i class="bi bi-person-circle"></i>
              </div>
            </router-link>
            <div class="user-details">
              <router-link to="/profile" class="username-link" @click="showMobileMenu = false">{{ currentUser?.username }}</router-link>
              <span v-if="currentUser?.isAdmin" class="admin-badge">管理員</span>
            </div>
          </div>
          <div v-else class="drawer-user-action">
             <button class="btn btn-login full-width" @click="handleLogin(); showMobileMenu = false">登入</button>
          </div>

          <hr class="drawer-divider" />

          <!-- Navigation Links -->
          <nav v-if="visibleTabs.length" class="drawer-nav">
             <router-link v-for="tab in visibleTabs" :key="tab.key" :to="tab.path"
              :active-class="activePersonalLink ? '' : 'active'"
              class="drawer-nav-item" :class="{ active: isAdminTab(tab) }" @click="showMobileMenu = false">
              <i :class="['bi', tab.icon]"></i>
              {{ tab.name }}
            </router-link>
            <hr class="drawer-divider" />
            <router-link v-for="link in personalLinks" :key="link.key" :to="link.path" active-class=""
              class="drawer-nav-item" :class="{ active: activePersonalLink === link.key }" @click="showMobileMenu = false">
              <i :class="['bi', link.icon]"></i>
              {{ link.name }}
            </router-link>
          </nav>

          <hr v-if="visibleTabs.length" class="drawer-divider" />

           <!-- Settings / Logout -->
          <div class="drawer-actions">
            <div class="drawer-action-item">
              <span>外觀</span>
              <ThemeToggle block />
            </div>
            <button v-if="isAuthenticated" class="btn btn-logout full-width mt-4" @click="handleLogout(); showMobileMenu = false">
              <i class="bi bi-box-arrow-right me-2"></i> 登出
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- Login Modal -->
    <LoginModal :visible="showLoginModal" @close="handleModalClose" />
    
    <!-- Note Drawer (Global) -->
    <NoteDrawer />
  </div>
</template>

<style scoped>
/* Dark Mode */

.app-container {
  --header-height: 64px;
  min-height: 100vh;
  background: var(--bg-page);
  color: var(--text-primary);
  font-family: "Inter", "Noto Sans TC", system-ui, -apple-system, sans-serif;
  -webkit-font-smoothing: antialiased;
}

.home-link {
  color: inherit;
  text-decoration: none;
}

/* Header */
header {
  position: sticky;
  top: 0;
  z-index: 120; /* Stay above content but below modals */
  height: var(--header-height);
  background: var(--nav-surface);
  border-bottom: 1px solid var(--nav-border);
}

.header-content {
  max-width: 1200px;
  height: 100%;
  margin: 0 auto;
  padding: 0 24px;
  display: flex;
  align-items: center;
  gap: 24px;
}

header h1 {
  margin: 0;
  font-size: 22px;
  font-weight: 600;
  letter-spacing: -0.01em;
}

/* User Section */
.user-section {
  display: flex;
  align-items: center;
  margin-left: auto;
  gap: 10px;
}

.user-menu {
  position: relative;
}

.user-menu summary {
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  border-radius: 50%;
  background: var(--primary);
  color: var(--on-primary);
  font-size: 16px;
  font-weight: 600;
  list-style: none;
  cursor: pointer;
}

.user-menu summary::-webkit-details-marker {
  display: none;
}

.user-menu summary:hover {
  background: var(--primary-hover);
}

.user-menu-panel {
  position: absolute;
  top: calc(100% + 8px);
  right: 0;
  z-index: 200;
  min-width: 220px;
  padding: 6px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 12px;
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.16);
}

.user-menu-who {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 8px;
  padding: 10px 12px 12px;
  margin-bottom: 6px;
  border-bottom: 1px solid var(--border);
  font-size: 15px;
}

.user-menu-who .admin-badge {
  margin-left: auto;
}

.user-menu-who small {
  flex-basis: 100%;
  color: var(--text-secondary);
  font-size: 13px;
}

.user-menu-item {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 10px 12px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--text-primary);
  font: inherit;
  font-size: 14px;
  text-decoration: none;
  cursor: pointer;
}

.user-menu-line {
  margin: 6px 0;
  border: 0;
  border-top: 1px solid var(--border);
  opacity: 1;
}

.user-menu-item[aria-current],
.user-menu-item:hover {
  background: var(--surface-muted);
}

.username-link {
  font-size: 14px;
  font-weight: 500;
  color: var(--text-primary);
  text-decoration: none;
  transition: color 0.2s;
}

.username-link:hover {
  color: var(--primary);
  text-decoration: underline;
}

.user-avatar-link {
  text-decoration: none;
}

.admin-badge {
  padding: 4px 10px;
  background: var(--primary-soft);
  color: var(--primary);
  border-radius: 10px;
  font-size: 12px;
  font-weight: 600;
}

.btn {
  padding: 8px 16px;
  border: 1px solid transparent;
  border-radius: 10px;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s ease;
}

.btn-login {
  background: var(--primary);
  color: #f7f9fc;
  box-shadow: var(--shadow);
}

.btn-login:hover {
  background: var(--primary-hover);
  transform: translateY(-1px);
  box-shadow: var(--shadow-hover);
}

.btn-logout {
  background: var(--surface);
  color: var(--text-secondary);
  border-color: var(--border);
}

.btn-logout:hover {
  background: var(--surface-muted);
  color: var(--text-primary);
}

/* Navigation */
/* Helper Classes for Responsive Visibility */
.hidden-tablet {
  display: flex !important;
}

.hidden-desktop {
  display: none !important;
}

@media (max-width: 1024px) {
  .hidden-tablet {
    display: none !important;
  }
  
  .hidden-desktop {
    display: flex !important;
  }
}

/* Hamburger Button */
.hamburger-btn {
  margin-left: auto;
  background: transparent;
  border: none;
  font-size: 24px;
  color: var(--text-primary);
  cursor: pointer;
  padding: 8px;
  border-radius: 8px;
  display: flex; /* Important for center alignment */
  align-items: center;
  justify-content: center;
}

.hamburger-btn:hover {
  background: var(--surface-muted);
}


.desktop-nav {
  align-items: center;
  gap: 2px;
}

.desktop-nav a {
  padding: 8px 12px;
  border-radius: 10px;
  color: var(--text-secondary);
  font-size: 15px;
  font-weight: 600;
  text-decoration: none;
  white-space: nowrap;
  transition: background-color 0.2s ease, color 0.2s ease;
}

.desktop-nav a:hover {
  background: var(--surface-muted);
  color: var(--text-primary);
}

.desktop-nav a.active {
  background: var(--primary-soft);
  color: var(--primary);
}

/* 首頁：header 透明，疊在滿版的第一屏上面 */
.on-landing {
  position: relative;
}

.on-landing header {
  position: absolute;
  inset: 0 0 auto;
  background: transparent;
  border-color: transparent;
}

/* Main */
main.main-content {
  min-height: calc(100vh - var(--header-height));
  background: var(--bg-page);
  /* No padding bottom needed anymore as we removed bottom nav */
}

/* Drawer / Sidebar Styles */
.drawer-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.5);
  z-index: 3000;
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.3s ease;
  backdrop-filter: blur(2px);
}

.drawer-overlay.show {
  opacity: 1;
  pointer-events: auto;
}

.drawer-content {
  position: fixed;
  top: 0;
  right: 0;
  bottom: 0;
  width: 280px;
  background: var(--surface);
  z-index: 3001;
  transform: translateX(100%);
  transition: transform 0.3s cubic-bezier(0.4, 0, 0.2, 1);
  display: flex;
  flex-direction: column;
}

.drawer-content.show {
  box-shadow: -4px 0 20px rgba(0, 0, 0, 0.15);
  transform: translateX(0);
}

.drawer-header {
  padding: 16px 20px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  border-bottom: 1px solid var(--border);
}

.drawer-header h3 {
  margin: 0;
  font-size: 18px;
  font-weight: 600;
  color: var(--text-primary);
}

.drawer-body {
  flex: 1;
  overflow-y: auto;
  padding: 16px 0;
}

.drawer-user-info {
  padding: 0 20px 16px;
  display: flex;
  align-items: center;
  gap: 12px;
}

.user-avatar {
  width: 40px;
  height: 40px;
  background: var(--primary-soft);
  color: var(--primary);
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 20px;
}

.user-details {
  display: flex;
  flex-direction: column;
}

.drawer-user-action {
  padding: 0 20px 16px;
}

.full-width {
  width: 100%;
}

.mt-4 {
  margin-top: 1rem;
}

.drawer-divider {
  border: none;
  border-top: 1px solid var(--border);
  margin: 8px 0;
}

.drawer-nav {
  display: flex;
  flex-direction: column;
  padding: 8px 0;
}

.drawer-nav-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 24px;
  color: var(--text-secondary);
  text-decoration: none;
  font-size: 15px;
  font-weight: 500;
  transition: all 0.2s;
  border-left: 3px solid transparent;
}

.drawer-nav-item:hover {
  background: var(--surface-muted);
  color: var(--primary);
}

.drawer-nav-item.active {
  background: var(--primary-soft);
  color: var(--primary);
  border-left-color: var(--primary);
}

.drawer-nav-item i {
  font-size: 18px;
}

.drawer-actions {
  padding: 16px 20px;
}

.drawer-action-item {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 8px 0;
  font-size: 13px;
  font-weight: 500;
  color: var(--text-secondary);
}



/* Responsive Overrides */
@media (max-width: 768px) {
  .header-content {
    padding: 0 16px;
  }
}

/* ============================================
   GLOBAL UTILITY CLASSES
   ============================================ */

/* Glass Effect */
:global(.glass) {
  background: var(--surface);
  border: 1px solid var(--border);
}

/* Card Hover Effect */
:global(.card-hover) {
  transition: transform 0.3s ease, box-shadow 0.3s ease;
}

:global(.card-hover:hover) {
  transform: translateY(-4px);
  box-shadow: var(--shadow-hover);
}

/* Animations */
:global(.animate-fade-up) {
  animation: fadeUp 0.6s ease-out forwards;
}

:global(.animate-fade-in) {
  animation: fadeIn 0.5s ease-out forwards;
}

:global(.animate-slide-in) {
  animation: slideIn 0.4s ease-out forwards;
}

:global(.animate-scale-in) {
  animation: scaleIn 0.3s ease-out forwards;
}

/* Animation Delays */
:global(.delay-100) { animation-delay: 100ms; }
:global(.delay-200) { animation-delay: 200ms; }
:global(.delay-300) { animation-delay: 300ms; }
:global(.delay-400) { animation-delay: 400ms; }

@keyframes fadeUp {
  from {
    opacity: 0;
    transform: translateY(10px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}


@keyframes fadeIn {
  from { opacity: 0; }
  to { opacity: 1; }
}

@keyframes slideIn {
  from {
    opacity: 0;
    transform: translateX(-10px);
  }
  to {
    opacity: 1;
    transform: translateX(0);
  }
}

@keyframes scaleIn {
  from {
    opacity: 0;
    transform: scale(0.95);
  }
  to {
    opacity: 1;
    transform: scale(1);
  }
}

/* Custom Scrollbar */
:global(::-webkit-scrollbar) {
  width: 8px;
  height: 8px;
}

:global(::-webkit-scrollbar-track) {
  background: var(--surface-muted);
  border-radius: 4px;
}

:global(::-webkit-scrollbar-thumb) {
  background: var(--text-secondary);
  border-radius: 4px;
  opacity: 0.3;
}

:global(::-webkit-scrollbar-thumb:hover) {
  opacity: 0.5;
}

/* Flashcard 3D Flip Utilities */
:global(.perspective-1000) {
  perspective: 1000px;
}

:global(.transform-style-3d) {
  transform-style: preserve-3d;
}

:global(.backface-hidden) {
  backface-visibility: hidden;
}

:global(.rotate-y-180) {
  transform: rotateY(180deg);
}

/* Status Colors Utilities */
:global(.text-success) { color: var(--success); }
:global(.text-warning) { color: var(--warning); }
:global(.text-destructive) { color: var(--destructive); }
:global(.bg-success-soft) { background: var(--success-soft); }
:global(.bg-warning-soft) { background: var(--warning-soft); }
:global(.bg-destructive-soft) { background: var(--destructive-soft); }

/* ============================================
   RESPONSIVE UTILITIES
   ============================================ */

/* Container System */
:global(.container) {
  width: 100%;
  padding-left: 16px;
  padding-right: 16px;
  margin-left: auto;
  margin-right: auto;
}

@media (min-width: 640px) {
  :global(.container) {
    padding-left: 24px;
    padding-right: 24px;
    max-width: 640px;
  }
}

@media (min-width: 768px) {
  :global(.container) {
    max-width: 768px;
  }
}

@media (min-width: 1024px) {
  :global(.container) {
    max-width: 1024px;
  }
}

@media (min-width: 1280px) {
  :global(.container) {
    max-width: 1280px;
  }
}

/* Touch Targets */
:global(.touch-target) {
  min-width: 44px;
  min-height: 44px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

/* Visibility Utilities */
:global(.hidden-mobile) {
  display: none !important;
}

@media (min-width: 768px) {
  :global(.hidden-mobile) {
    display: block !important; /* Use block for nav elements */
  }
  :global(.hidden-desktop) {
    display: none !important;
  }
}

/* For inline elements that use hidden-mobile, allow revert */
:global(span.hidden-mobile) {
  display: none !important;
}

@media (min-width: 768px) {
  :global(span.hidden-mobile) {
    display: inline !important;
  }
}

/* Layout Utilities */
:global(.mobile-stack) {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

@media (min-width: 640px) {
  :global(.mobile-stack) {
    flex-direction: row;
    align-items: center;
  }
}

/* ============================================
   CHECK-CIRCLE PATTERN
   ============================================ */
:global(.check-circle) {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  background: var(--success-soft);
  color: var(--success);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  font-size: 12px;
}

/* ============================================
   ICON-BOX COMPONENT
   ============================================ */
:global(.icon-box) {
  width: 48px;
  height: 48px;
  border-radius: 12px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 20px;
  flex-shrink: 0;
  transition: transform 0.3s ease;
}

:global(.icon-box.blue) {
  background: var(--icon-blue-bg);
  color: var(--icon-blue-fg);
}

:global(.icon-box.green) {
  background: var(--icon-green-bg);
  color: var(--icon-green-fg);
}

:global(.icon-box.purple) {
  background: var(--icon-purple-bg);
  color: var(--icon-purple-fg);
}

:global(.icon-box.orange) {
  background: var(--icon-orange-bg);
  color: var(--icon-orange-fg);
}

:global(.icon-box.amber) {
  background: var(--icon-amber-bg);
  color: var(--icon-amber-fg);
}

/* ============================================
   GLASS-CARD COMPONENT
   ============================================ */
:global(.glass-card) {
  background: var(--glass-bg);
  border: 1px solid var(--glass-border);
  border-radius: var(--radius);
  box-shadow: var(--shadow-elegant);
}

/* ============================================
   CARD-INTERACTIVE COMPONENT
   ============================================ */
:global(.card-interactive) {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  box-shadow: var(--shadow-elegant);
  transition: all 0.3s ease;
}

:global(.card-interactive:hover) {
  transform: translateY(-4px);
  box-shadow: var(--shadow-hover);
  border-color: var(--primary);
}

:global(.card-interactive:hover .icon-box) {
  transform: scale(1.1);
}

/* ============================================
   BADGE-POPULAR COMPONENT
   ============================================ */
:global(.badge-popular) {
  position: absolute;
  top: -14px;
  left: 50%;
  transform: translateX(-50%);
  background: linear-gradient(135deg, var(--primary) 0%, var(--primary-hover) 100%);
  color: var(--on-primary);
  padding: 6px 16px;
  border-radius: 20px;
  font-size: 12px;
  font-weight: 600;
  white-space: nowrap;
  box-shadow: 0 4px 12px rgba(71, 105, 150, 0.25);
}

/* ============================================
   FLOATING ANIMATION
   ============================================ */
@keyframes floatBounce {
  0%, 100% { transform: translateY(0); }
  50% { transform: translateY(-8px); }
}

:global(.animate-float) {
  animation: floatBounce 3s ease-in-out infinite;
}

/* ============================================
   GLOBAL DARK MODE OVERRIDES
   ============================================ */

/* Cards and Surfaces */

/* Form Inputs */

/* Search filters and controls */

/* Table rows and list items */

/* Table headers */

/* Progress bars */

/* Modal/Dialog backgrounds */

/* Tabs */

/* Badges and Tags */

/* Empty states */

/* Pagination */

/* QuestionList specific - white rows issue */

/* Landing page - pricing cards */

/* Alert box */

/* Review header in flashcard */

/* AI Essay Analysis cards */

/* Admin page - override white backgrounds */
</style>
