-- Migration: practice and mock sittings
-- =============================================================================
-- An attempt is either 'mock' (timed, graded on submission) or 'practice' (no time
-- limit, each answer is checked at once, no result saved). A user still has at most
-- one open attempt per exam, whichever the mode; existing attempts are all timed.
--
-- p_mode defaults to 'mock', so a page loaded before this change keeps working.

ALTER TABLE public.exam_attempt
  ADD COLUMN IF NOT EXISTS mode text NOT NULL DEFAULT 'mock' CHECK (mode IN ('practice', 'mock'));


CREATE OR REPLACE FUNCTION public.exam_attempt_json(a public.exam_attempt)
RETURNS json
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT json_build_object(
    'id', a.id,
    'exam_id', a.exam_id,
    'mode', a.mode,
    'status', a.status,
    'question_ids', a.question_ids,
    'answers', a.answers,
    'flagged', a.flagged,
    'current_question_id', a.current_question_id,
    'elapsed_seconds', a.elapsed_seconds,
    'time_limit_seconds', a.time_limit_seconds,
    'started_at', a.started_at,
    'updated_at', a.updated_at
  );
$$;


-- Start an attempt, or return the one already open for this exam (it keeps its mode).
-- Dropped first: a second overload would make calls without p_mode ambiguous.
DROP FUNCTION IF EXISTS public.start_exam_attempt(bigint);

CREATE OR REPLACE FUNCTION public.start_exam_attempt(p_exam_id bigint, p_mode text DEFAULT 'mock')
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_exam public.exam;
  v_attempt public.exam_attempt;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501'; END IF;
  IF p_mode IS NULL OR p_mode NOT IN ('practice', 'mock') THEN
    RAISE EXCEPTION 'Unknown mode' USING ERRCODE = '22023';
  END IF;

  -- Same visibility as get_practice_exams: published, or the caller's own
  SELECT * INTO v_exam FROM public.exam
  WHERE id = p_exam_id AND (publish = true OR creator = v_uid);
  IF v_exam.id IS NULL THEN RAISE EXCEPTION 'Exam not found' USING ERRCODE = 'P0002'; END IF;

  INSERT INTO public.exam_attempt (user_id, exam_id, mode, question_ids, time_limit_seconds)
  VALUES (
    v_uid,
    p_exam_id,
    p_mode,
    COALESCE((SELECT array_agg(eq.question_id ORDER BY eq."order", eq.id)
              FROM public.exam_question eq WHERE eq.exam_id = p_exam_id), '{}'),
    CASE WHEN p_mode = 'mock' AND v_exam.time_limit > 0 THEN v_exam.time_limit * 60 END
  )
  ON CONFLICT (user_id, exam_id) WHERE status = 'in_progress' DO NOTHING;

  SELECT * INTO v_attempt FROM public.exam_attempt
  WHERE user_id = v_uid AND exam_id = p_exam_id AND status = 'in_progress';

  RETURN public.exam_attempt_json(v_attempt);
END;
$$;

REVOKE ALL ON FUNCTION public.start_exam_attempt(bigint, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.start_exam_attempt(bigint, text) TO authenticated;


-- get_my_exams: the open attempt says which mode it is.
CREATE OR REPLACE FUNCTION public.get_my_exams()
RETURNS json
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_result json;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501'; END IF;

  SELECT COALESCE(json_agg(row_to_json(t) ORDER BY t.created_at DESC, t.id DESC), '[]'::json)
  INTO v_result
  FROM (
    SELECT
      e.id,
      e.name,
      e.description,
      e.time_limit,
      e.publish,
      e.created_at,
      (e.creator = v_uid) AS is_owner,
      (SELECT count(*) FROM exam_question eq WHERE eq.exam_id = e.id)::int AS question_count,
      (
        SELECT json_build_object(
          'id', a.id,
          'mode', a.mode,
          'answered_count', (SELECT count(*) FROM jsonb_object_keys(a.answers))::int,
          'question_count', COALESCE(array_length(a.question_ids, 1), 0),
          'flagged_count', COALESCE(array_length(a.flagged, 1), 0),
          'current_position', COALESCE(array_position(a.question_ids, a.current_question_id), 1),
          'elapsed_seconds', a.elapsed_seconds,
          'time_limit_seconds', a.time_limit_seconds,
          'updated_at', a.updated_at
        )
        FROM exam_attempt a
        WHERE a.exam_id = e.id AND a.user_id = v_uid AND a.status = 'in_progress'
      ) AS open_attempt,
      (
        SELECT json_build_object(
          'id', r.id,
          'correct_count', r.correct_count,
          'total_count', r.total_count,
          'score', r.score,
          'duration_seconds', r.duration_seconds,
          'completed_at', r.completed_at
        )
        FROM exam_result r
        WHERE r.exam_id = e.id AND r.user_id = v_uid
        ORDER BY r.completed_at DESC, r.id DESC
        LIMIT 1
      ) AS last_result
    FROM exam e
    WHERE e.creator = v_uid
       OR EXISTS (SELECT 1 FROM exam_result r WHERE r.exam_id = e.id AND r.user_id = v_uid)
       OR EXISTS (SELECT 1 FROM exam_attempt a WHERE a.exam_id = e.id AND a.user_id = v_uid AND a.status = 'in_progress')
  ) t;

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.get_my_exams() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_exams() TO authenticated;
