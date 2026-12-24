import { reactive, computed } from 'vue'
import { supabase } from './supabase'

const state = reactive({ user: null })

export const auth = reactive({
  user: computed(() => state.user),
  name: computed(() => state.user?.user_metadata?.full_name || state.user?.email?.split('@')[0] || ''),
  // app_metadata 只有伺服器能改；user_metadata 是套用 admin_role migration 之前的舊位置
  isAdmin: computed(() => !!(state.user?.app_metadata?.is_admin || state.user?.user_metadata?.is_admin))
})

const setUser = (user) => {
  // 換發 token 也會觸發事件；同一個人就不要讓整個畫面重算
  if (user?.id !== state.user?.id) state.user = user || null
}

supabase.auth.onAuthStateChange((_event, session) => setUser(session?.user))
export const authReady = supabase.auth.getSession()
  .then(({ data }) => setUser(data.session?.user))
  .catch(() => {})

export const signOut = () => supabase.auth.signOut()

const MESSAGES = {
  invalid_credentials: '電子郵件或密碼不正確。',
  email_not_confirmed: '這個信箱還沒驗證，請先點開驗證信裡的連結。',
  user_already_exists: '這個信箱已經註冊過，請直接登入。',
  email_exists: '這個信箱已經註冊過，請直接登入。',
  weak_password: '密碼太簡單，請至少用 8 個字元。',
  over_email_send_rate_limit: '寄信太頻繁，請過幾分鐘再試。',
  over_request_rate_limit: '嘗試太多次，請過幾分鐘再試。',
  email_address_invalid: '這個電子郵件格式不正確。',
  otp_disabled: '這個信箱還沒註冊。',
  signup_disabled: '目前沒有開放註冊。'
}

export const authMessage = (error) =>
  MESSAGES[error?.code] || (error?.name === 'AuthRetryableFetchError'
    ? '連不上伺服器，請檢查網路後再試。'
    : `登入沒有成功：${error?.message || '未知的錯誤'}`)
