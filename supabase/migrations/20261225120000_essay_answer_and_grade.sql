-- Migration: written answers to essay questions, and their AI grades
-- =============================================================================
-- essay_answer holds one draft per user and question; the page autosaves into it.
-- essay_grade holds every grading. Only the essay-grade edge function (service role)
-- writes it, so users cannot change scores or reset the daily limit. A row without a
-- score is a grading still in progress.

CREATE TABLE IF NOT EXISTS public.essay_answer (
  user_id     uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  question_id bigint NOT NULL REFERENCES public.question(id) ON DELETE CASCADE,
  content     text NOT NULL DEFAULT '' CHECK (char_length(content) <= 20000),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, question_id)
);
CREATE INDEX IF NOT EXISTS idx_essay_answer_question ON public.essay_answer(question_id);

ALTER TABLE public.essay_answer ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users can manage own essay answers" ON public.essay_answer;
CREATE POLICY "Users can manage own essay answers" ON public.essay_answer
  FOR ALL TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE TABLE IF NOT EXISTS public.essay_grade (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  question_id bigint NOT NULL REFERENCES public.question(id) ON DELETE CASCADE,
  answer      text NOT NULL,
  score       numeric(5,1),
  max_score   numeric(5,1) NOT NULL,
  feedback    jsonb,
  model       text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  CHECK (score IS NULL OR score BETWEEN 0 AND max_score)
);
CREATE INDEX IF NOT EXISTS idx_essay_grade_user ON public.essay_grade(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_essay_grade_question ON public.essay_grade(question_id);

ALTER TABLE public.essay_grade ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users can read own essay grades" ON public.essay_grade;
CREATE POLICY "Users can read own essay grades" ON public.essay_grade
  FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = user_id);

REVOKE ALL ON public.essay_answer, public.essay_grade FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.essay_answer TO authenticated;
GRANT SELECT ON public.essay_grade TO authenticated;
GRANT ALL ON public.essay_answer, public.essay_grade TO service_role;
