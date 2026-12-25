import { COVERS } from './examCover'

// 卡片背景照片。都來自 Pexels，可免費使用、不需標註（https://www.pexels.com/license/）：
// leader: 3939833、1547726、12720523；guide: 2873649（九份）、18477444（台北）、5656454（日月潭文武廟）；
// law: 5668473、8112199、5669619
const PHOTOS = [
  { match: /領隊/, photos: [COVERS['leader-1'], COVERS['leader-3'], COVERS['leader-2']] },
  { match: /導遊/, photos: [COVERS['guide-1'], COVERS['guide-3'], COVERS['guide-2']] },
  // 較早匯入的題目類科寫「各類科」，要靠科目名稱裡的「法」認出來。領隊導遊的「法規」在前面就先對到了
  { match: /律師|司法官|法/, photos: [COVERS['law-1'], COVERS['law-2'], COVERS['law-3']] }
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
