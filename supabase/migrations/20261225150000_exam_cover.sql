-- 自訂考卷的背景圖片：網站內建照片的代號（例如 law-1），或使用者上傳、已在瀏覽器縮小過的 JPEG。
-- 讀寫權限沿用 exam 原本的規則：只有建立的人能改，沒公開的只有自己看得到。
ALTER TABLE public.exam ADD COLUMN IF NOT EXISTS cover text
  CONSTRAINT exam_cover_format CHECK (
    cover ~ '^[a-z]+-[0-9]+$'
    OR (cover LIKE 'data:image/jpeg;base64,%' AND char_length(cover) <= 200000)
  );
