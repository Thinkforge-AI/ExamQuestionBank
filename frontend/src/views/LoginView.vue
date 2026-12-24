<script setup>
import { ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { supabase } from '@/lib/supabase'
import { auth, authMessage } from '@/lib/auth'

const route = useRoute()
const router = useRouter()
const mode = ref('login') // login | register | link
const email = ref('')
const password = ref('')
const busy = ref(false)
const error = ref(String(route.query.error || ''))
const sent = ref('')

// 只接受站內路徑
const next = () => {
  const path = String(route.query.next || '/')
  return /^\/(?!\/)/.test(path) ? path : '/'
}
const remember = () => sessionStorage.setItem('after-login', next())
const redirectTo = `${location.origin}/auth/callback`

watch(() => auth.user, (user) => { if (user) router.replace(next()) }, { immediate: true })

const LABEL = { login: '登入', register: '註冊', link: '寄登入連結' }

async function run(action) {
  busy.value = true
  error.value = ''
  sent.value = ''
  try {
    const { data, error: failed } = await action()
    if (failed) throw failed
    return data
  } catch (e) {
    error.value = authMessage(e)
  } finally {
    busy.value = false
  }
}

function google() {
  remember()
  return run(() => supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo } }))
}

async function submit() {
  const credentials = { email: email.value.trim(), password: password.value }
  if (mode.value === 'login') return run(() => supabase.auth.signInWithPassword(credentials))
  remember()
  if (mode.value === 'register') {
    const data = await run(() => supabase.auth.signUp({ ...credentials, options: { emailRedirectTo: redirectTo } }))
    if (data && !data.session) sent.value = `驗證信已寄到 ${credentials.email}，點開信裡的連結就完成註冊。`
    return
  }
  const data = await run(() => supabase.auth.signInWithOtp({ email: credentials.email, options: { emailRedirectTo: redirectTo, shouldCreateUser: false } }))
  if (data) sent.value = `登入連結已寄到 ${credentials.email}。`
}

function switchTo(value) {
  mode.value = value
  error.value = ''
  sent.value = ''
}
</script>

<template>
  <div class="page">
    <section class="sheet login">
      <h1>{{ mode === 'register' ? '註冊' : '登入' }}</h1>
      <p class="muted">不登入也能練習。登入後會保存錯題、收藏和成績。</p>
      <button class="btn" :disabled="busy" @click="google">使用 Google 帳號</button>
      <p class="or muted small">或用電子郵件</p>
      <form class="stack" @submit.prevent="submit">
        <label class="field"><span>電子郵件</span><input v-model="email" class="input" type="email" autocomplete="email" required></label>
        <label v-if="mode !== 'link'" class="field">
          <span>密碼{{ mode === 'register' ? '（至少 8 個字元）' : '' }}</span>
          <input v-model="password" class="input" type="password" required :minlength="mode === 'register' ? 8 : null" :autocomplete="mode === 'register' ? 'new-password' : 'current-password'">
        </label>
        <p v-if="error" class="notice bad" role="alert">{{ error }}</p>
        <p v-if="sent" class="notice" role="status">{{ sent }}</p>
        <button class="btn primary" :disabled="busy">{{ busy ? '處理中…' : LABEL[mode] }}</button>
      </form>
      <div class="switch">
        <button v-if="mode !== 'login'" class="btn quiet" @click="switchTo('login')">用密碼登入</button>
        <button v-if="mode !== 'register'" class="btn quiet" @click="switchTo('register')">註冊新帳號</button>
        <button v-if="mode === 'login'" class="btn quiet" @click="switchTo('link')">忘記密碼</button>
      </div>
    </section>
  </div>
</template>

<style scoped>
.login { max-width: 26rem; margin: 1rem auto; padding: 1.75rem; display: grid; gap: 1rem; }
.or { text-align: center; }
.switch { display: flex; justify-content: center; flex-wrap: wrap; }
.switch .btn { color: var(--print); }
</style>
