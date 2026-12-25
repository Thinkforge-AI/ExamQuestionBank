-- Migration: one AI explanation per essay question, shared by all users
-- =============================================================================
-- Written once by the essay-grade edge function, then read by everyone, so each
-- question is only paid for once. content is null while it is being written.

CREATE TABLE IF NOT EXISTS public.essay_explanation (
  question_id bigint PRIMARY KEY REFERENCES public.question(id) ON DELETE CASCADE,
  content     text,
  laws        jsonb NOT NULL DEFAULT '[]',
  model       text,
  created_at  timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.essay_explanation ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Signed-in users can read essay explanations" ON public.essay_explanation;
CREATE POLICY "Signed-in users can read essay explanations" ON public.essay_explanation
  FOR SELECT TO authenticated USING (true);

REVOKE ALL ON public.essay_explanation FROM anon, authenticated;
GRANT SELECT ON public.essay_explanation TO authenticated;
GRANT ALL ON public.essay_explanation TO service_role;
