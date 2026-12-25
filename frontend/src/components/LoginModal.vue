<template>
  <div v-if="visible" class="modal-overlay" @click.self="emit('close')" @keydown.esc="emit('close')">
    <div ref="dialog" class="modal-content" role="dialog" aria-modal="true" aria-labelledby="login-title" tabindex="-1">
      <button type="button" class="close-button" aria-label="關閉" @click="emit('close')">
        <i class="bi bi-x-lg" aria-hidden="true"></i>
      </button>

      <h2 id="login-title">登入 ExamPrep</h2>
      <p class="modal-hint">保存作答紀錄、錯題和筆記</p>

      <p v-if="errorMessage" class="error-message" role="alert">{{ errorMessage }}</p>

      <p v-if="signingIn" class="signing-in" role="status">登入中…</p>
      <div v-show="useOfficialButton && !signingIn" ref="officialButton" class="official-button"></div>

      <button v-if="!useOfficialButton" type="button" class="google-button" :disabled="loading" @click="handleGoogleLogin">
      <svg class="google-icon" viewBox="0 0 24 24" width="20" height="20">
        <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
        <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
        <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
        <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
      </svg>
        {{ loading ? '前往 Google…' : '使用 Google 繼續' }}
      </button>
    </div>
  </div>
</template>

<script setup>
import { nextTick, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import authService from '../services/authService'
import { hasGoogleButton, renderGoogleButton } from '../lib/googleSignIn'

const props = defineProps({
  visible: {
    type: Boolean,
    default: false
  }
})

const emit = defineEmits(['close'])

const dialog = ref(null)
const loading = ref(false)
const errorMessage = ref('')
const route = useRoute()
const router = useRouter()

const officialButton = ref(null)
const useOfficialButton = ref(hasGoogleButton)
const signingIn = ref(false)

const showOfficialButton = async () => {
  try {
    await renderGoogleButton(officialButton.value, {
      dark: document.documentElement.classList.contains('dark'),
      onCredential: handleCredential
    })
  } catch (error) {
    // 被擋廣告的外掛擋掉之類的，退回轉址登入
    console.warn('Google button unavailable:', error)
    useOfficialButton.value = false
  }
}

const handleCredential = async (credential) => {
  signingIn.value = true
  errorMessage.value = ''
  try {
    await authService.loginWithGoogleToken(credential)
    const intendedPath = sessionStorage.getItem('intended_path')
    sessionStorage.removeItem('intended_path')
    emit('close')
    // 在首頁登入就帶去考卷頁，其他頁面留在原地
    if (intendedPath || route.path === '/') router.push(intendedPath || '/practice')
  } catch (error) {
    console.error('Google login error:', error)
    errorMessage.value = '登入沒有成功，請再試一次'
    if (props.visible) showOfficialButton() // 換一組新的 nonce
  } finally {
    signingIn.value = false
  }
}

// 從 Google 按上一頁回來時按鈕可能還停在載入中，關掉再開就會重來
watch(() => props.visible, async (visible) => {
  loading.value = false
  errorMessage.value = ''
  if (visible) {
    await nextTick()
    dialog.value?.focus() // 讓 Esc 馬上能用
    useOfficialButton.value = hasGoogleButton
    if (hasGoogleButton) showOfficialButton()
  }
})

const handleGoogleLogin = async () => {
  loading.value = true
  errorMessage.value = ''

  try {
    // 成功的話瀏覽器會直接轉到 Google
    await authService.loginWithGoogle()
  } catch (error) {
    console.error('Google login error:', error)
    errorMessage.value = '連不上 Google 登入，請稍後再試'
    loading.value = false
  }
}
</script>

<style scoped>
.modal-overlay {
  position: fixed;
  inset: 0;
  z-index: 9999;
  display: grid;
  place-items: center;
  padding: 20px;
  background: rgba(10, 15, 25, 0.45);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  animation: fade-in 0.2s;
}

.modal-content {
  position: relative;
  width: 100%;
  max-width: 380px;
  padding: 44px 32px 36px;
  border: 1px solid var(--border);
  border-radius: 20px;
  outline: none;
  background: var(--surface);
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.25);
  text-align: center;
  animation: rise 0.25s ease-out;
}

.close-button {
  position: absolute;
  top: 12px;
  right: 12px;
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  border: 0;
  border-radius: 10px;
  background: transparent;
  color: var(--text-secondary);
  font-size: 16px;
  cursor: pointer;
}

.close-button:hover {
  background: var(--surface-muted);
  color: var(--text-primary);
}

h2 {
  margin: 0 0 8px;
  color: var(--text-primary);
  font-size: 24px;
  font-weight: 700;
}

.modal-hint {
  margin: 0 0 28px;
  color: var(--text-secondary);
  font-size: 15px;
}

.error-message {
  margin: 0 0 16px;
  padding: 10px 14px;
  border-radius: 10px;
  background: var(--danger-soft);
  color: var(--danger);
  font-size: 14px;
}

/* 先留好高度，按鈕載入時視窗不會跳 */
.official-button {
  display: flex;
  justify-content: center;
  min-height: 44px;
  color-scheme: light; /* 深色模式下 iframe 才不會多一塊白底 */
}

.signing-in {
  margin: 0;
  color: var(--text-secondary);
  font-size: 15px;
  line-height: 44px;
}

.google-button {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  width: 100%;
  height: 48px;
  border: 1px solid var(--border-strong);
  border-radius: 12px;
  background: var(--surface);
  color: var(--text-primary);
  font-size: 15px;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 0.2s ease;
}

.google-button:hover:not(:disabled) {
  background: var(--surface-muted);
}

.google-button:disabled {
  opacity: 0.6;
  cursor: default;
}

.google-icon {
  flex-shrink: 0;
}

@keyframes fade-in {
  from { opacity: 0; }
}

@keyframes rise {
  from {
    opacity: 0;
    transform: translateY(16px);
  }
}
</style>
