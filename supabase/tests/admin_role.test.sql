-- 管理員身分只看 app_metadata（migration 20261224160000）。執行：supabase test db
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path = public, extensions;
SELECT plan(8);

INSERT INTO auth.users (id, email, aud, role, raw_user_meta_data, raw_app_meta_data) VALUES
  ('11111111-1111-1111-1111-111111111111', 'admin@example.test', 'authenticated', 'authenticated', '{}', '{"is_admin": true}'),
  ('22222222-2222-2222-2222-222222222222', 'user@example.test', 'authenticated', 'authenticated', '{"is_admin": true}', '{}');

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated","user_metadata":{"is_admin":true}}';
SELECT is(public.is_admin(), false, '自己寫的 user_metadata 不算數');
SELECT throws_ok($$ SELECT public.add_question(p_content => 'x') $$, NULL, 'Admin access required', '不能新增題目');
SELECT throws_ok($$ SELECT * FROM public.get_users_admin() $$, '42501', NULL, '不能看使用者名單');
SELECT throws_ok($$ SELECT public.delete_tag(1) $$, '42501', NULL, '不能刪標籤');
SELECT throws_ok($$ SELECT public.get_user_profile('11111111-1111-1111-1111-111111111111') $$, '42501', NULL, '不能看別人的檔案');

SET LOCAL request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
SELECT is(public.is_admin(), true, '管理員不必等 JWT 更新');
SELECT lives_ok($$ SELECT public.add_question(p_content => 'x') $$, '管理員可以新增題目');

SET LOCAL ROLE anon;
SET LOCAL request.jwt.claims = '{"role":"anon"}';
SELECT throws_ok($$ SELECT public.get_user_profile('11111111-1111-1111-1111-111111111111') $$, '42501', NULL, '沒登入不能看任何人的檔案');

SELECT * FROM finish();
ROLLBACK;
