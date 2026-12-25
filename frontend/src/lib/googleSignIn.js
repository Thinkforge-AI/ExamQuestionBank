/**
 * Google 官方登入按鈕。登入視窗由 Google 直接對我們的網域開啟，
 * 使用者看到的是自己網站的網址，而不是 Supabase 專案的網址。
 *
 * 網域要先加進 Google Cloud 該用戶端的「已授權的 JavaScript 來源」，否則視窗會顯示錯誤。
 * 沒設定 VITE_GOOGLE_CLIENT_ID 時（例如本機開發）改用原本的轉址登入。
 */
const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID

let scriptPromise = null

const loadScript = () => {
  if (window.google?.accounts?.id) return Promise.resolve()
  scriptPromise ??= new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = 'https://accounts.google.com/gsi/client'
    script.async = true
    script.onload = resolve
    script.onerror = () => {
      scriptPromise = null // 下次打開再試一次
      script.remove()
      reject(new Error('載入不了 Google 登入'))
    }
    document.head.append(script)
  })
  return scriptPromise
}

const toHex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')

// Google 拿到雜湊過的 nonce，Supabase 拿到原文，兩邊對得起來才算數
export const createNonce = async () => {
  const nonce = toHex(crypto.getRandomValues(new Uint8Array(32)))
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(nonce))
  return { nonce, hashedNonce: toHex(new Uint8Array(digest)) }
}

export const hasGoogleButton = Boolean(clientId)

/**
 * 在 el 裡畫出 Google 按鈕，登入完成時呼叫 onCredential({ token, nonce })
 */
export const renderGoogleButton = async (el, { dark, onCredential }) => {
  const [{ nonce, hashedNonce }] = await Promise.all([createNonce(), loadScript()])
  const { id } = window.google.accounts
  id.initialize({
    client_id: clientId,
    nonce: hashedNonce,
    ux_mode: 'popup',
    callback: ({ credential }) => onCredential({ token: credential, nonce })
  })
  el.replaceChildren()
  id.renderButton(el, {
    type: 'standard',
    theme: dark ? 'filled_black' : 'outline',
    size: 'large',
    text: 'continue_with',
    shape: 'rectangular',
    logo_alignment: 'center',
    locale: 'zh_TW',
    width: Math.min(400, Math.max(200, el.clientWidth))
  })
}
