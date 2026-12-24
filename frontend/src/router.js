import { createRouter, createWebHistory } from 'vue-router'
import { auth, authReady } from '@/lib/auth'
import HomeView from '@/views/HomeView.vue'

const router = createRouter({
  history: createWebHistory(),
  scrollBehavior: (to, from, saved) => saved || (to.path === from.path ? undefined : { top: 0 }),
  routes: [
    { path: '/', component: HomeView },
    { path: '/search', component: () => import('@/views/SearchView.vue'), meta: { title: '查題' } },
    { path: '/review', component: () => import('@/views/ReviewView.vue'), meta: { title: '複習' } },
    // set:考卷代號，或 @wrong、@saved、@mix、@mix.<類科>、@exam.<編號>、@tag.<編號>
    { path: '/practice/:set', component: () => import('@/views/SessionView.vue'), props: r => ({ set: r.params.set, mode: 'practice' }), meta: { focus: true, title: '練習' } },
    { path: '/exam/:set', component: () => import('@/views/SessionView.vue'), props: r => ({ set: r.params.set, mode: 'exam' }), meta: { focus: true, title: '計時考' } },
    { path: '/login', component: () => import('@/views/LoginView.vue'), meta: { title: '登入' } },
    { path: '/auth/callback', alias: '/auth/v1/callback', component: () => import('@/views/AuthCallbackView.vue'), meta: { title: '登入' } },
    { path: '/exams', component: () => import('@/views/ExamsView.vue'), meta: { user: true, title: '我的考卷' } },
    { path: '/exams/:id(\\d+|new)', component: () => import('@/views/ExamEditView.vue'), props: r => ({ id: r.params.id === 'new' ? null : Number(r.params.id) }), meta: { user: true, title: '編輯考卷' } },
    { path: '/manage/tags', component: () => import('@/views/TagsView.vue'), meta: { user: true, admin: true, title: '管理標籤' } },
    { path: '/manage', component: () => import('@/views/ManageView.vue'), meta: { admin: true, title: '管理題目' } },
    { path: '/manage/import', component: () => import('@/views/ImportView.vue'), meta: { admin: true, title: '匯入考卷' } },
    // 舊網址
    { path: '/user-exam', redirect: '/exams' },
    { path: '/admin/:rest(.*)*', redirect: '/manage' },
    { path: '/:rest(.*)*', redirect: '/' }
  ]
})

// 這裡只決定畫面給不給看；真正的權限由資料庫函式把關
router.beforeEach(async (to) => {
  if (!to.meta.admin && !to.meta.user) return
  await authReady
  if (!auth.user) return { path: '/login', query: { next: to.fullPath } }
  if (to.meta.admin && !auth.isAdmin) return '/'
})

router.afterEach((to) => {
  document.title = to.meta.title ? `${to.meta.title}|國考題庫` : '國考題庫'
})

export default router
