# 國考題庫

歷屆國家考試選擇題的練習網站：<https://examprep.axilo.online/>

- **練習**：選完馬上看對錯，做到一半離開會保留進度，不登入也能用。
- **計時考**：交卷後才顯示答案，可以標記不確定的題目。
- **複習**：登入後，答錯的題目自動進錯題本，答對就移出；另有收藏和歷次成績。
- **查題**：用關鍵字搜尋整個題庫。
- **我的考卷**：登入後可以從題庫挑題、排順序、設時間，組成自己的考卷。
- **標籤**：題目可以貼標籤，首頁、查題和組卷都能依標籤篩選。
- **管理**：管理員可以增刪改題目、管理標籤、公開考卷，或用考選部的試題、答案 PDF 匯入整份考卷。

## 架構

| 部分 | 內容 |
| --- | --- |
| `frontend/` | Vue 3 + Vite，沒有 UI 框架。整個題庫一次載入，篩選和組卷都在瀏覽器裡做 |
| `supabase/migrations/` | 資料表、RLS 與 RPC |
| `supabase/functions/` | `ai-chat`、`embed-note`。網站本身沒有用到，保留給共用同一個資料庫的瀏覽器擴充功能 |

## 開發

需要 Node.js 22.13 以上。在 `frontend/.env.local` 填入：

```
VITE_SUPABASE_URL=https://<project>.supabase.co
VITE_SUPABASE_ANON_KEY=<anon key>
```

```
cd frontend
npm install
npm run dev
npm test
```

推到 `chore/supabase-migration` 會自動測試、建置並部署到 GitHub Pages。資料庫的變更不會自動套用，要自己執行 `supabase db push`。

## 管理員

管理員身分存在 `auth.users.raw_app_meta_data`，只能從伺服器端修改。在 Supabase 的 SQL Editor 執行：

```sql
update auth.users
set raw_app_meta_data = coalesce(raw_app_meta_data, '{}') || '{"is_admin": true}'
where email = '<信箱>';
```

不要用 `user_metadata` 判斷權限，那個欄位使用者自己就能改。

只有管理員能公開考卷、改標籤，由資料庫檢查（`20261224170000_exam_and_tag_management.sql`）。

## 匯入考卷

1. 到[考選部考畢試題查詢平臺](https://wwwq.moex.gov.tw/exam/wFrmExamQandASearch.aspx)下載試題和答案；114 年起的導遊、領隊評量在[觀光署](https://register-exam.tad.gov.tw/tourism/ExamQandAh)。有「更正答案」就用更正版。
2. 用管理員帳號開「管理題目」裡的「匯入考卷 PDF」，選兩個檔案。
3. 看過標紅字的題目再匯入。圖片不會匯入；英文克漏字這種共用一段文章的題目，要自己把文章補進題幹。

答案表裡的「#」代表這題更正過，給分方式寫在最下面的備註。`frontend/src/lib/pdf.js` 會讓它佔一格並套用備註。

## 擴充功能的登入

瀏覽器擴充功能透過 `/auth/callback?source=precedent_extension&local_user_id=…` 登入，結果經由 BroadcastChannel `precedent_auth` 和 localStorage `precedent_auth_success` 傳回。改 `AuthCallbackView.vue` 時要保留這個約定。
