const MOST = 7 // 再多張看起來也一樣
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * 洗牌動畫：在放開的地方攤開幾張牌，一張一張交錯插進 pile。
 * 牌堆在畫面外，或使用者不要動畫時，直接結束
 */
export const shuffleInto = async (pile, { x, y }, { count, photo }) => {
  const target = pile.getBoundingClientRect()
  const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  if (still || !pile.animate || target.bottom < 80 || target.top > window.innerHeight) return

  const total = Math.min(MOST, count)
  const width = Math.min(200, target.width * 0.5)
  const height = width * 0.62
  const end = { x: target.left + target.width / 2 - width / 2, y: target.top + target.height / 2 - height / 2 }
  const middle = (total - 1) / 2

  const flights = Array.from({ length: total }, (_, i) => {
    const card = document.createElement('div')
    card.setAttribute('aria-hidden', 'true')
    const under = i % 2 === 0 // 一張從牌堆底下插進去，一張從上面蓋上去
    card.style.cssText = `position:fixed;left:0;top:0;width:${width}px;height:${height}px;z-index:${under ? 40 : 60 + i};border-radius:14px;`
      + 'border:1px solid rgba(255,255,255,.35);background:#33475f center/cover;box-shadow:0 8px 20px rgba(0,0,0,.28);pointer-events:none;'
    if (photo) card.style.backgroundImage = `url("${photo}")`
    document.body.append(card)

    const at = (px, py, turn, scale = 1) => `translate(${px}px, ${py}px) rotate(${turn}deg) scale(${scale})`
    const [sx, sy] = [x - width / 2, y - height / 2]
    const spread = i - middle
    const side = target.right - width * 0.35 // 先靠到牌堆右邊，再推進去
    return card.animate([
      { transform: at(sx, sy, 0), opacity: 1 },
      { transform: at(sx + spread * 26, sy + Math.abs(spread) * 5, spread * 7), opacity: 1, offset: 0.26, easing: 'ease-in-out' },
      { transform: at(side, end.y - 14 + i * 5, under ? 5 : -5), opacity: 1, offset: 0.68, easing: 'ease-in' },
      { transform: at(end.x, end.y, 0, under ? 0.95 : 0.8), opacity: under ? 1 : 0 }
    ], { duration: 1000, delay: i * 95, easing: 'ease-out', fill: 'both' }).finished.catch(() => {}).then(() => card.remove())
  })

  // 牌堆跟著一開一合
  const before = pile.style.zIndex
  pile.style.zIndex = 50
  await wait(600)
  const riffle = pile.animate([
    { transform: 'none' },
    { transform: 'translateX(-12px) rotate(-1.6deg)' },
    { transform: 'translateX(5px) rotate(0.7deg)' },
    { transform: 'none' }
  ], { duration: 260, iterations: Math.max(2, Math.ceil(total / 2)), easing: 'ease-in-out' })
  await Promise.all([...flights, riffle.finished.catch(() => {})])
  pile.style.zIndex = before
}
