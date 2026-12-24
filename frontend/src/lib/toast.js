import { reactive } from 'vue'

export const toast = reactive({ text: '' })
let timer

export function notify(text) {
  toast.text = text
  clearTimeout(timer)
  timer = setTimeout(() => { toast.text = '' }, 5000)
}
