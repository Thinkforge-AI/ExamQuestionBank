<script setup>
import { ref, computed, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { auth, signOut } from '@/lib/auth'
import { records } from '@/lib/records'
import { toast } from '@/lib/toast'

const route = useRoute()
const router = useRouter()
const menu = ref(null)

const tabs = [
  { to: '/', label: '題庫' },
  { to: '/exams', label: '我的考卷' },
  { to: '/review', label: '複習' },
  { to: '/search', label: '查題' }
]
const wrongCount = computed(() => [...records.wrong.values()].filter(w => !w.reviewed).length)

const closeMenu = () => { if (menu.value) menu.value.open = false }
watch(() => route.fullPath, closeMenu)

async function leave() {
  closeMenu()
  await signOut()
  if (route.meta.admin) router.push('/')
}
</script>

<template>
  <header v-if="!route.meta.focus" class="bar">
    <div class="inner">
      <router-link to="/" class="brand">國考題庫</router-link>
      <nav aria-label="主選單">
        <router-link v-for="t in tabs" :key="t.to" :to="t.to" class="tab">
          {{ t.label }}<span v-if="t.to === '/review' && wrongCount" class="count num" :aria-label="`${wrongCount} 題錯題待複習`">{{ wrongCount }}</span>
        </router-link>
      </nav>
      <details v-if="auth.user" ref="menu" class="account" @keydown.esc="closeMenu" @focusout="e => { if (!menu.contains(e.relatedTarget) && e.relatedTarget) closeMenu() }">
        <summary>{{ auth.name }}</summary>
        <div class="sheet panel">
          <p class="small muted">{{ auth.user.email }}</p>
          <router-link v-if="auth.isAdmin" to="/manage" class="btn">管理題庫</router-link>
          <button class="btn" @click="leave">登出</button>
        </div>
      </details>
      <router-link v-else :to="{ path: '/login', query: route.path === '/login' ? route.query : { next: route.fullPath } }" class="btn login">登入</router-link>
    </div>
  </header>

  <main>
    <router-view v-slot="{ Component }">
      <!-- 換一組題目就要重新開始，所以用路徑當 key;只換查詢字串不算 -->
      <component :is="Component" :key="route.path" />
    </router-view>
  </main>

  <p class="toast" role="status" :class="{ on: toast.text }">{{ toast.text }}</p>
</template>

<style scoped>
.bar { background: var(--field); color: var(--on-field); position: sticky; top: 0; z-index: 5; }
.inner { max-width: 72rem; margin: 0 auto; padding: 0 1.25rem; min-height: 3.75rem; display: flex; align-items: center; gap: 1.75rem; }
.brand { font-weight: 800; font-size: 1.25rem; color: var(--accent); text-decoration: none; white-space: nowrap; }
nav { display: flex; gap: .25rem; align-self: stretch; margin-right: auto; }
.tab { display: flex; align-items: center; gap: .4rem; padding: 0 .85rem; color: var(--on-field-muted); text-decoration: none; border-block: 3px solid transparent; }
.tab:hover { color: var(--on-field); }
.tab.router-link-exact-active { color: var(--on-field); font-weight: 700; border-bottom-color: var(--accent); }
.count { font-size: .75rem; line-height: 1.25rem; min-width: 1.25rem; padding: 0 .35rem; text-align: center; border-radius: 4px; background: var(--accent); color: var(--on-accent); font-weight: 700; }
.login { min-height: 2.4rem; background: transparent; color: inherit; border-color: var(--field-line); }
.login:hover { background: var(--field-soft) !important; }
.account { position: relative; }
.account summary { cursor: pointer; list-style: none; padding: .5rem 0; font-weight: 600; max-width: 9rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.account summary::-webkit-details-marker { display: none; }
.account summary::after { content: ""; display: inline-block; width: .4rem; height: .4rem; margin-left: .5rem; border: solid currentColor; border-width: 0 1.5px 1.5px 0; transform: translateY(-3px) rotate(45deg); }
.panel { position: absolute; right: 0; top: calc(100% + .4rem); width: 15rem; padding: 1rem; display: grid; gap: .6rem; color: var(--ink); box-shadow: 0 8px 28px rgb(10 12 16 / .16); }
.panel p { overflow-wrap: anywhere; }

.toast { position: fixed; left: 50%; bottom: calc(5.5rem + env(safe-area-inset-bottom)); translate: -50% 0; z-index: 20; max-width: calc(100vw - 2rem); padding: .7rem 1.1rem; border-radius: var(--radius); background: var(--pencil); color: var(--on-pencil); visibility: hidden; opacity: 0; }
.toast.on { visibility: visible; opacity: 1; }

@media (max-width: 40rem) {
  .inner { gap: .75rem; }
  nav { position: fixed; inset: auto 0 0; z-index: 5; margin: 0; gap: 0; background: var(--field); padding-bottom: env(safe-area-inset-bottom); }
  .tab { flex: 1; justify-content: center; padding: 0 .25rem; font-size: .9375rem; white-space: nowrap; min-height: 3.5rem; border-bottom: 0; }
  .tab.router-link-exact-active { border-top-color: var(--accent); }
  .account, .login { margin-left: auto; }
}
</style>
