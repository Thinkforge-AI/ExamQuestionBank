import { onUnmounted, ref } from 'vue'

const THRESHOLD = 6 // 移動超過幾像素才算拖曳，不然是點一下
const EDGE = 70 // 靠近畫面上下緣多少像素時自動捲動

/**
 * 用滑鼠把卡片拖到某個區域。觸控留給捲動和滑卡片，手機上用按鈕。
 * drag: null 或 { item, x, y, over }，畫面用它來畫跟著游標的卡片
 */
export const useCardDrag = ({ isOver, onDrop }) => {
  const drag = ref(null)
  let from = null
  let frame = 0

  const scroll = () => {
    if (!drag.value) return
    const { y } = drag.value
    const step = y < EDGE ? y - EDGE : y > window.innerHeight - EDGE ? y - window.innerHeight + EDGE : 0
    if (step) window.scrollBy(0, step / 5)
    frame = requestAnimationFrame(scroll)
  }

  const move = (e) => {
    if (!drag.value) {
      if (Math.hypot(e.clientX - from.x, e.clientY - from.y) < THRESHOLD) return
      frame = requestAnimationFrame(scroll)
    }
    drag.value = { item: from.item, x: e.clientX, y: e.clientY, over: isOver(e.clientX, e.clientY, from.item) }
  }

  const stop = () => {
    cancelAnimationFrame(frame)
    window.removeEventListener('pointermove', move)
    window.removeEventListener('pointerup', up)
    window.removeEventListener('pointercancel', stop)
    window.removeEventListener('keydown', escape)
    from = null
    drag.value = null
  }

  const up = () => {
    const dropped = drag.value
    stop()
    if (!dropped) return
    // 拖完放開，瀏覽器還會送一次 click，不要當成點卡片
    const swallow = (e) => e.stopPropagation()
    window.addEventListener('click', swallow, { capture: true, once: true })
    setTimeout(() => window.removeEventListener('click', swallow, { capture: true }))
    if (dropped.over) onDrop(dropped.item, { x: dropped.x, y: dropped.y })
  }

  const escape = (e) => {
    if (e.key === 'Escape') stop()
  }

  const start = (e, item) => {
    if (e.pointerType !== 'mouse' || e.button !== 0 || from || e.target.closest('[data-no-drag]')) return
    from = { item, x: e.clientX, y: e.clientY }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', stop)
    window.addEventListener('keydown', escape)
  }

  onUnmounted(stop)
  return { drag, start }
}
