<script setup>
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { supabase } from '@/lib/supabase'

const router = useRouter()
const failed = ref('')
const fromExtension = ref(false)

/**
 * Precedent 瀏覽器擴充功能也用這一頁登入。它聽 BroadcastChannel('precedent_auth')
 * 和 localStorage 的 precedent_auth_success;訊息的欄位是跟它的約定，不要改。
 */
function notifyExtension(session, localUserId) {
  const { user } = session
  const info = {
    userId: user.id,
    email: user.email,
    displayName: user.user_metadata?.full_name || user.email?.split('@')[0] || 'User',
    localUserId
  }
  localStorage.setItem('precedent_auth_success', JSON.stringify({ ...info, timestamp: Date.now() }))
  const channel = new BroadcastChannel('precedent_auth')
  channel.postMessage({ type: 'AUTH_SUCCESS', ...info, accessToken: session.access_token })
  setTimeout(() => {
    channel.close()
    if (window.opener) window.close()
  }, 1500)
}

// supabase-js 會自己處理網址裡的 code 或 token,getSession 會等它處理完
const query = new URLSearchParams(location.search)
const hash = new URLSearchParams(location.hash.slice(1))

onMounted(async () => {
  const problem = query.get('error_description') || hash.get('error_description')
  const { data } = await supabase.auth.getSession()
  if (!data.session) {
    failed.value = problem || '登入連結可能過期了。'
    return
  }
  if (query.get('source') === 'precedent_extension') {
    fromExtension.value = true
    notifyExtension(data.session, query.get('local_user_id'))
    return
  }
  const next = sessionStorage.getItem('after-login') || '/'
  sessionStorage.removeItem('after-login')
  router.replace(next)
})
</script>

<template>
  <div class="page empty">
    <template v-if="failed">
      <h1>登入沒有完成</h1>
      <p class="muted">{{ failed }}</p>
      <router-link class="btn primary" to="/login">重新登入</router-link>
    </template>
    <p v-else-if="fromExtension" role="status">擴充功能已登入，可以關掉這個分頁。</p>
    <p v-else class="muted" role="status">正在完成登入…</p>
  </div>
</template>
