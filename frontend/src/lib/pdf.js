// 考選部的試題與答案 PDF → 題目。解析全部在瀏覽器裡做，檔案不會上傳。
import { cleanText } from './questions'

/** 讀出每一頁的文字片段:[{ text, x, y }] */
export async function readPdf(file) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.min.mjs')
  const worker = await import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url')
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) })
  const doc = await task.promise
  const pages = []
  for (let n = 1; n <= doc.numPages; n++) {
    const content = await (await doc.getPage(n)).getTextContent()
    pages.push(content.items
      .filter(it => it.str?.trim())
      .map(it => ({ text: it.str.trim(), x: it.transform[4], y: it.transform[5] })))
  }
  await task.destroy()
  return pages
}

/** 由上到下、由左到右。同一行的高度可能差不到 2pt,要先併成一行 */
function readingOrder(items) {
  const lines = []
  for (const it of [...items].sort((a, b) => b.y - a.y)) {
    const line = lines.at(-1)
    if (line && line[0].y - it.y < 2) line.push(it)
    else lines.push([it])
  }
  return lines.map(line => line.sort((a, b) => a.x - b.x))
}

// 試題 PDF 用私有區字元畫圈起來的 A B C D
const OPTION_GLYPHS = '\ue18c\ue18d\ue18e\ue18f'
const NUMBER_MARGIN = 55 // 題號印在最左邊；內文裡的數字不會這麼靠左

const isJunk = (t) =>
  /^(代號[:\uff1a]\s*\d+|頁次[:\uff1a]\s*\d+\s*[-\uff0d]\s*\d+|\d+\s*[-\uff0d]\s*\d+|座號[:\uff1a]?.*|第.試|.*試題)$/.test(t)

export function parseQuestions(pages) {
  const meta = { year: null, category: '', subject: '' }
  const questions = []
  let current = null
  let option = -1

  for (const [pageIndex, page] of pages.entries()) {
    for (const line of readingOrder(page)) {
      if (pageIndex === 0 && !current) readHeader(line.map(it => it.text).join(''), meta)
      for (const { text, x } of line) {
        if (isJunk(text)) continue
        // 題號必須接續上一題，免得把靠左的其他數字當成新題目
        if (x < NUMBER_MARGIN && Number(text) === questions.length + 1 && /^\d{1,3}$/.test(text)) {
          current = { content: '', options: ['', '', '', ''], answers: [], explanation: '' }
          questions.push(current)
          option = -1
          continue
        }
        if (!current) continue
        // 一個片段裡可能連著好幾個選項
        for (const part of text.split(new RegExp(`(?=[${OPTION_GLYPHS}])`))) {
          const glyph = OPTION_GLYPHS.indexOf(part[0])
          if (glyph >= 0) option = glyph
          const body = glyph >= 0 ? part.slice(1) : part
          if (option < 0) current.content += body
          else current.options[option] += body
        }
      }
    }
  }
  for (const q of questions) {
    q.content = cleanText(q.content)
    q.options = q.options.map(cleanText)
  }
  return { ...meta, questions }
}

function readHeader(line, meta) {
  const text = line.replace(/\s+/g, '')
  let m
  if (!meta.year && (m = text.match(/(\d{2,3})年/))) meta.year = Number(m[1])
  if ((m = text.match(/類科[^:\uff1a]*[:\uff1a](.+)$/))) meta.category ||= m[1]
  if ((m = text.match(/科目[^:\uff1a]*[:\uff1a](.+)$/))) meta.subject ||= m[1]
}

// 全形的 A 到 E 和 # 轉成半形
const half = (t) => t.replace(/[\uff21-\uff25\uff03]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xfee0))

/**
 * 答案 PDF → 每題的正確選項。更正過的題目在表格裡印「#」，真正的給分方式寫在備註:
 *   第1題一律給分。第40題答A或C或AC者均給分。
 * 「#」一定要佔一格。以前直接跳過它，後面每一題的答案都往前錯一位。
 */
export function parseAnswers(pages) {
  const cells = []
  let all = ''
  for (const line of pages.flatMap(readingOrder)) {
    const text = half(line.map(it => it.text).join('')).replace(/\s/g, '')
    all += text
    // 只收表格裡整列都是答案的。表頭說明「答案標註 # 者」和備註裡的 A、B 有時會自成一個片段，不能算進來
    const row = text.replace(/^答案/, '')
    if (all.includes('第1題') && /^[A-E#]+$/.test(row)) cells.push(...row)
  }
  const answers = cells.map(c => (c === '#' ? [] : ['ABCDE'.indexOf(c)]))
  const corrected = cells.flatMap((c, i) => (c === '#' ? [i + 1] : []))

  // 表頭也有一句「其更正內容詳見備註」，真正的備註是最後那段「備註：」
  const parts = all.split(/備註[:\uff1a]/)
  const notes = parts.length > 1 ? parts.at(-1) : ''
  for (const m of notes.matchAll(/第([\d、,\uff0c及和]+)題(.*?)(?=第[\d、,\uff0c及和]+題|$)/g)) {
    const everyone = /一律給分|均給分|送分/.test(m[2]) && !/[A-E]/.test(m[2])
    const letters = [...new Set(m[2].match(/[A-E]/g) || [])].map(c => 'ABCDE'.indexOf(c)).sort()
    for (const n of m[1].match(/\d+/g) || []) {
      if (cells[n - 1] === '#') answers[n - 1] = everyone ? [0, 1, 2, 3] : letters
    }
  }
  return { answers, corrected }
}

/** 匯入前要人看過的題目，回傳原因；沒問題是空字串 */
export function needsLook(q) {
  if (!q.content) return '沒有讀到題目'
  if (q.options.some(o => !o)) return '有選項是空的'
  if (!q.answers.length) return '沒有答案'
  if (/[附下上右左]圖|席位圖|圖中|圖示/.test(q.content)) return '題目提到圖片，匯入後不會有圖'
  if (q.answers.length > 1) return '多個答案給分'
  return ''
}
