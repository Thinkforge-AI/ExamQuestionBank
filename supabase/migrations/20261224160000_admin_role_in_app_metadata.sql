-- Migration: 管理員身分改存 app_metadata
-- =============================================================================
-- 以前管理員是看 user_metadata.is_admin。user_metadata 是使用者自己能改的欄位
-- (supabase.auth.updateUser),所以任何註冊的人都能把自己變成管理員,再改題、刪題、
-- 讀所有人的信箱。app_metadata 只有伺服器端能寫,改用它。
--
-- 套用後,會把「現在」標成管理員的人搬過去。請接著確認名單:
--   select email from auth.users where raw_app_meta_data->>'is_admin' = 'true';
-- 不該在裡面的,移除方式:
--   update auth.users set raw_app_meta_data = raw_app_meta_data - 'is_admin' where email = '...';

-- 只搬一次：is_admin() 已經存在就代表搬過了，之後 user_metadata 裡寫什麼都不算數
DO $migration$
BEGIN
  IF to_regprocedure('public.is_admin()') IS NULL THEN
    UPDATE auth.users
    SET raw_app_meta_data = COALESCE(raw_app_meta_data, '{}'::jsonb) || '{"is_admin": true}'::jsonb
    WHERE raw_user_meta_data->>'is_admin' = 'true';
  END IF;

  UPDATE auth.users
  SET raw_user_meta_data = raw_user_meta_data - 'is_admin'
  WHERE raw_user_meta_data ? 'is_admin';
END
$migration$;

-- 直接查資料表而不是看 JWT:撤掉管理員後立刻生效,不必等 token 過期
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT COALESCE(
    (SELECT u.raw_app_meta_data->>'is_admin' = 'true' FROM auth.users u WHERE u.id = auth.uid()),
    false
  );
$$;

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.assert_admin()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin only' USING ERRCODE = '42501';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_users_admin()
RETURNS TABLE (id uuid, email text, created_at timestamptz, is_admin boolean)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM public.assert_admin();
  RETURN QUERY
  SELECT u.id, u.email::text, u.created_at, COALESCE(u.raw_app_meta_data->>'is_admin' = 'true', false)
  FROM auth.users u
  ORDER BY u.created_at DESC;
END;
$$;

CREATE OR REPLACE FUNCTION public.set_user_admin(p_user_id uuid, p_is_admin boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM public.assert_admin();
  UPDATE auth.users
  SET raw_app_meta_data = COALESCE(raw_app_meta_data, '{}'::jsonb) || jsonb_build_object('is_admin', p_is_admin)
  WHERE id = p_user_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'User not found';
  END IF;
END;
$$;

-- 題目與考卷的函式本體不變,只把裡面讀 JWT user_metadata 的判斷換成 is_admin()
DO $migration$
DECLARE
  f record;
  v_old constant text := '(auth.jwt()->''user_metadata''->>''is_admin'')::boolean';
BEGIN
  FOR f IN
    SELECT p.oid, pg_get_functiondef(p.oid) AS def
    FROM pg_proc p
    WHERE p.pronamespace = 'public'::regnamespace AND p.prokind = 'f'
      AND strpos(p.prosrc, v_old) > 0
  LOOP
    EXECUTE replace(f.def, v_old, 'public.is_admin()');
  END LOOP;

  -- 換漏了就整個退回,不要留下半套權限
  IF EXISTS (
    SELECT 1 FROM pg_proc p
    WHERE p.pronamespace = 'public'::regnamespace AND p.prokind = 'f'
      AND p.prosrc ~ 'user_meta_?data[^;]*is_admin'
  ) THEN
    RAISE EXCEPTION '還有函式用 user_metadata 判斷管理員,請先處理:%', (
      SELECT string_agg(p.proname, ', ') FROM pg_proc p
      WHERE p.pronamespace = 'public'::regnamespace AND p.prokind = 'f'
        AND p.prosrc ~ 'user_meta_?data[^;]*is_admin'
    );
  END IF;
END
$migration$;

-- 標籤的寫入函式沒有檢查身分,任何登入的人都能改名或刪除。網站已經不用標籤,直接收回。
-- 個人檔案的兩個函式接受任意 p_user_id,沒登入也能查到別人的信箱、改別人的名稱;
-- 改成只能操作自己(assert_caller_is 來自 20260928130100)。
DO $migration$
DECLARE
  f record;
BEGIN
  FOR f IN
    SELECT p.oid::regprocedure AS sig FROM pg_proc p
    WHERE p.pronamespace = 'public'::regnamespace AND p.proname IN ('create_tag', 'update_tag', 'delete_tag')
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f.sig);
  END LOOP;

  FOR f IN
    SELECT p.oid::regprocedure AS sig, pg_get_functiondef(p.oid) AS def, p.prosrc FROM pg_proc p
    WHERE p.pronamespace = 'public'::regnamespace AND p.proname IN ('get_user_profile', 'update_user_display_name')
  LOOP
    IF strpos(f.prosrc, 'assert_caller_is') = 0 THEN
      EXECUTE regexp_replace(f.def, '\mBEGIN\M', E'BEGIN\n  PERFORM public.assert_caller_is(p_user_id);');
    END IF;
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon', f.sig);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated, service_role', f.sig);
  END LOOP;
END
$migration$;
