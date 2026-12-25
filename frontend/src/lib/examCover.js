import leader1 from '@/assets/exam-cards/leader-1.webp'
import leader2 from '@/assets/exam-cards/leader-2.webp'
import leader3 from '@/assets/exam-cards/leader-3.webp'
import guide1 from '@/assets/exam-cards/guide-1.webp'
import guide2 from '@/assets/exam-cards/guide-2.webp'
import guide3 from '@/assets/exam-cards/guide-3.webp'
import law1 from '@/assets/exam-cards/law-1.webp'
import law2 from '@/assets/exam-cards/law-2.webp'
import law3 from '@/assets/exam-cards/law-3.webp'

// 自訂考卷的背景。資料庫存代號，所以代號不能改
export const COVERS = {
  'law-1': law1, 'law-2': law2, 'law-3': law3,
  'guide-1': guide1, 'guide-2': guide2, 'guide-3': guide3,
  'leader-1': leader1, 'leader-2': leader2, 'leader-3': leader3
}

const UPLOAD = 'data:image/jpeg;base64,'
export const isUpload = (cover) => !!cover?.startsWith(UPLOAD)

// 沒有背景，或看不懂的內容是 undefined，畫面改用漸層色塊
export const coverSrc = (cover) => (isUpload(cover) ? cover : COVERS[cover])

const WIDTH = 960
const HEIGHT = 540
const MAX_LENGTH = 200000 // 和資料庫的限制一樣

// 上傳的圖片裁成卡片的比例並縮小，直接存成文字
export const fileToCover = async (file) => {
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    const canvas = Object.assign(document.createElement('canvas'), { width: WIDTH, height: HEIGHT })
    const scale = Math.max(WIDTH / image.naturalWidth, HEIGHT / image.naturalHeight)
    const [w, h] = [image.naturalWidth * scale, image.naturalHeight * scale]
    const context = canvas.getContext('2d')
    context.fillStyle = '#fff' // 透明的地方
    context.fillRect(0, 0, WIDTH, HEIGHT)
    context.drawImage(image, (WIDTH - w) / 2, (HEIGHT - h) / 2, w, h)
    for (const quality of [0.8, 0.6, 0.4, 0.2]) {
      const cover = canvas.toDataURL('image/jpeg', quality)
      if (isUpload(cover) && cover.length <= MAX_LENGTH) return cover
    }
    throw new Error('Image is too large')
  } finally {
    URL.revokeObjectURL(url)
  }
}
