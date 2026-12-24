-- Migration: 考卷管理與標籤
-- =============================================================================
-- 考卷：登入的人可以組自己的考卷，管理員可以管理全部。公開給所有人看只有管理員能做。
-- 標籤：只有管理員能新增、改名、刪除，以及替題目貼標籤。

-- ---- 考卷 -------------------------------------------------------------------

-- 看得到的考卷：已公開的、自己的；管理員看得到全部。沒登入也能用。
CREATE OR REPLACE FUNCTION public.get_exams()
RETURNS json
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT COALESCE(json_agg(json_build_object(
    'id', e.id,
    'name', e.name,
    'description', e.description,
    'time_limit', e.time_limit,
    'publish', e.publish,
    'is_owner', COALESCE(e.creator = auth.uid(), false),
    'updated_at', COALESCE(e.updated_at, e.created_at),
    'question_ids', (
      SELECT COALESCE(json_agg(eq.question_id ORDER BY eq."order"), '[]'::json)
      FROM public.exam_question eq WHERE eq.exam_id = e.id
    )
  ) ORDER BY COALESCE(e.updated_at, e.created_at) DESC, e.id DESC), '[]'::json)
  FROM public.exam e
  WHERE e.publish OR e.creator = auth.uid() OR public.is_admin();
$$;

-- 一次存好整份考卷。p_id 是空的就新增；p_question_ids 的順序就是題號。
CREATE OR REPLACE FUNCTION public.save_exam(
  p_id bigint,
  p_name text,
  p_description text,
  p_time_limit integer,
  p_publish boolean,
  p_question_ids bigint[]
)
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_id bigint := p_id;
  v_ids bigint[] := COALESCE(p_question_ids, '{}');
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;
  IF COALESCE(btrim(p_name), '') = '' THEN
    RAISE EXCEPTION 'Name is required' USING ERRCODE = '22023';
  END IF;

  IF v_id IS NULL THEN
    INSERT INTO public.exam (name, description, time_limit, publish, creator)
    VALUES (btrim(p_name), NULLIF(btrim(p_description), ''), p_time_limit, p_publish, auth.uid())
    RETURNING id INTO v_id;
  ELSE
    UPDATE public.exam
    SET name = btrim(p_name), description = NULLIF(btrim(p_description), ''),
        time_limit = p_time_limit, publish = p_publish, updated_at = now()
    WHERE id = v_id AND (creator = auth.uid() OR public.is_admin());
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Exam not found or access denied' USING ERRCODE = '42501';
    END IF;
    DELETE FROM public.exam_question WHERE exam_id = v_id AND question_id <> ALL (v_ids);
  END IF;

  INSERT INTO public.exam_question (exam_id, question_id, "order")
  SELECT v_id, t.qid, t.n FROM unnest(v_ids) WITH ORDINALITY AS t(qid, n)
  ON CONFLICT (exam_id, question_id) DO UPDATE SET "order" = EXCLUDED."order";
  RETURN v_id;
END;
$$;

-- 擋在資料表上，直接寫 exam 或走舊的 create_exam、update_exam 也一樣
CREATE OR REPLACE FUNCTION public.guard_exam_publish()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NEW.publish AND (TG_OP = 'INSERT' OR NOT OLD.publish) AND auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Only admins can publish exams' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS guard_exam_publish ON public.exam;
CREATE TRIGGER guard_exam_publish BEFORE INSERT OR UPDATE ON public.exam
  FOR EACH ROW EXECUTE FUNCTION public.guard_exam_publish();

-- 以前給編號就回傳內容，別人沒公開的考卷也看得到。只加上可見範圍，其他不變。
DO $migration$
DECLARE
  v_def text := pg_get_functiondef('public.get_exam_detail(bigint)'::regprocedure);
  v_old constant text := 'WHERE e.id = p_id;';
BEGIN
  IF strpos(v_def, 'e.publish OR') > 0 THEN RETURN; END IF;
  IF strpos(v_def, v_old) = 0 THEN
    RAISE EXCEPTION 'get_exam_detail 和預期的不一樣，請先確認';
  END IF;
  EXECUTE replace(v_def, v_old, 'WHERE e.id = p_id AND (e.publish OR e.creator = auth.uid() OR public.is_admin());');
END
$migration$;

-- ---- 標籤 -------------------------------------------------------------------

-- 有同名的標籤就直接用那一個
CREATE OR REPLACE FUNCTION public.create_tag(p_name text)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_row public.tag;
BEGIN
  PERFORM public.assert_admin();
  IF COALESCE(btrim(p_name), '') = '' THEN
    RAISE EXCEPTION 'Name is required' USING ERRCODE = '22023';
  END IF;
  INSERT INTO public.tag (name) VALUES (btrim(p_name))
  ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name
  RETURNING * INTO v_row;
  RETURN json_build_object('id', v_row.id, 'name', v_row.name);
END;
$$;

CREATE OR REPLACE FUNCTION public.update_tag(p_id bigint, p_name text)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM public.assert_admin();
  IF COALESCE(btrim(p_name), '') = '' THEN
    RAISE EXCEPTION 'Name is required' USING ERRCODE = '22023';
  END IF;
  UPDATE public.tag SET name = btrim(p_name) WHERE id = p_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Tag not found';
  END IF;
  RETURN json_build_object('id', p_id, 'name', btrim(p_name));
END;
$$;

CREATE OR REPLACE FUNCTION public.delete_tag(p_id bigint)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM public.assert_admin();
  DELETE FROM public.tag WHERE id = p_id;
  RETURN json_build_object('success', FOUND, 'id', p_id);
END;
$$;

-- 替一批題目加上、拿掉標籤
CREATE OR REPLACE FUNCTION public.tag_questions(p_question_ids bigint[], p_add bigint[], p_remove bigint[])
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM public.assert_admin();
  DELETE FROM public.question_tag
  WHERE question_id = ANY (p_question_ids) AND tag_id = ANY (COALESCE(p_remove, '{}'));
  INSERT INTO public.question_tag (question_id, tag_id)
  SELECT q, t FROM unnest(p_question_ids) q CROSS JOIN unnest(COALESCE(p_add, '{}')) t
  ON CONFLICT DO NOTHING;
END;
$$;

-- ---- 權限 -------------------------------------------------------------------

DO $migration$
DECLARE
  f record;
BEGIN
  -- 這四個只打算給伺服器用，但建立時沒有收回預設權限，沒登入的人也能改題目的標籤
  FOR f IN SELECT p.oid::regprocedure AS sig FROM pg_proc p
    WHERE p.pronamespace = 'public'::regnamespace
      AND p.proname IN ('set_question_tags', 'add_question_tags', 'remove_question_tags', 'add_tag_questions', 'guard_exam_publish')
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f.sig);
  END LOOP;

  FOR f IN SELECT p.oid::regprocedure AS sig FROM pg_proc p
    WHERE p.pronamespace = 'public'::regnamespace
      AND p.proname IN ('save_exam', 'create_tag', 'update_tag', 'delete_tag', 'tag_questions')
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon', f.sig);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated, service_role', f.sig);
  END LOOP;
END
$migration$;

REVOKE ALL ON FUNCTION public.get_exams() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_exams() TO anon, authenticated, service_role;
