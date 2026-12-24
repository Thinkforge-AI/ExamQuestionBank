import leader1 from '@/assets/exam-cards/leader-1.webp'
import leader2 from '@/assets/exam-cards/leader-2.webp'
import leader3 from '@/assets/exam-cards/leader-3.webp'
import guide1 from '@/assets/exam-cards/guide-1.webp'
import guide2 from '@/assets/exam-cards/guide-2.webp'
import guide3 from '@/assets/exam-cards/guide-3.webp'
import law1 from '@/assets/exam-cards/law-1.webp'
import law2 from '@/assets/exam-cards/law-2.webp'
import law3 from '@/assets/exam-cards/law-3.webp'

// 卡片背景照片。都來自 Pexels，可免費使用、不需標註（https://www.pexels.com/license/）：
// leader: 3939833、1547726、12720523；guide: 2873649（九份）、18477444（台北）、5656454（日月潭文武廟）；
// law: 5668473、8112199、5669619
const PHOTOS = [
  { match: /領隊/, photos: [leader1, leader3, leader2] },
  { match: /導遊/, photos: [guide1, guide3, guide2] },
  { match: /律師|司法官/, photos: [law1, law2, law3] }
]

// 年度、類科和科目都寫在考卷名稱裡，例如「114年 華語領隊人員-觀光資源概要」。
// 不是這種格式的，類科是空的，標題就是整個名稱
export const parseExamName = (name = '') => {
  const [, year, category, subject] = name.match(/^\s*(\d{2,3})\s*年\s*(.+?)\s*[-－]\s*(.+)$/) || []
  return category ? { year: Number(year), category, title: subject } : { year: 0, category: '', title: name }
}

// 同一個類科，每個年度輪流用一張。沒有對應照片的類科是 undefined，畫面改用漸層色塊
export const examPhoto = (category = '', year = 0) => {
  const photos = PHOTOS.find(({ match }) => match.test(category))?.photos
  return photos?.[year % photos.length]
}
