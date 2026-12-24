-- 考卷與標籤的權限（migration 20261224170000）。執行：supabase test db
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path = public, extensions;
SELECT plan(12);

INSERT INTO auth.users (id, email, aud, role, raw_user_meta_data, raw_app_meta_data) VALUES
  ('11111111-1111-1111-1111-111111111111', 'admin@example.test', 'authenticated', 'authenticated', '{}', '{"is_admin": true}'),
  ('22222222-2222-2222-2222-222222222222', 'user@example.test', 'authenticated', 'authenticated', '{}', '{}');
INSERT INTO public.question (id, content) VALUES (900001, 'a'), (900002, 'b'), (900003, 'c');
CREATE TEMP TABLE made (who text, id bigint);
GRANT ALL ON made TO authenticated, anon;

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';
SELECT lives_ok($$ INSERT INTO made VALUES ('user', public.save_exam(NULL, '我的', '', 30, false, '{900003,900001}')) $$, '使用者可以建立考卷');
SELECT is(
  (SELECT x->>'question_ids' FROM json_array_elements(public.get_exams()) x WHERE (x->>'id')::bigint = (SELECT id FROM made WHERE who = 'user'))::jsonb,
  '[900003, 900001]'::jsonb, '題目順序照存的順序');
SELECT throws_ok($$ SELECT public.save_exam(NULL, '公開', '', 30, true, '{900001}') $$, '42501', NULL, '使用者不能公開考卷');
SELECT throws_ok($$ UPDATE public.exam SET publish = true WHERE id = (SELECT id FROM made WHERE who = 'user') $$, '42501', NULL, '直接改資料表也不能公開');
SELECT throws_ok($$ SELECT public.create_tag('x') $$, '42501', NULL, '使用者不能新增標籤');
SELECT throws_ok($$ SELECT public.tag_questions('{900001}', '{1}', NULL) $$, '42501', NULL, '使用者不能貼標籤');

SET LOCAL request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
SELECT lives_ok($$ INSERT INTO made VALUES ('admin', public.save_exam(NULL, '管理員私人', '', 30, false, '{900002}')) $$, '管理員可以建立考卷');
SELECT lives_ok($$ SELECT public.save_exam((SELECT id FROM made WHERE who = 'user'), '公開', '', 30, true, '{900001}') $$, '管理員可以公開別人的考卷');
SELECT lives_ok($$ SELECT public.tag_questions('{900001}', ARRAY[(public.create_tag('pgtap')->>'id')::bigint], NULL) $$, '管理員可以貼標籤');

SET LOCAL ROLE anon;
SET LOCAL request.jwt.claims = '{"role":"anon"}';
SELECT is((SELECT count(*) FROM json_array_elements(public.get_exams()) x WHERE (x->>'id')::bigint IN (SELECT id FROM made)), 1::bigint, '沒登入只看得到公開的');
SELECT is(public.get_exam_detail((SELECT id FROM made WHERE who = 'admin')) IS NULL, true, '沒登入看不到私人考卷的內容');
SELECT throws_ok($$ SELECT public.set_question_tags(900001, '{}') $$, '42501', NULL, '沒登入不能改標籤');

SELECT * FROM finish();
ROLLBACK;
