-- Migration: 029_public_results_read
-- Grant public (anon) read access to published result data so the
-- /results landing page can be accessed without authentication.
-- RLS remains enabled; policies restrict anon to SELECT of published
-- snapshots and their related lookup rows only.

-- ============================================
-- 1. Grants to anon role
-- ============================================
GRANT SELECT ON public.examination_result_snapshot TO anon;
GRANT SELECT ON public.examination_student_result TO anon;
GRANT SELECT ON public.examination_subject_result TO anon;
GRANT SELECT ON public.examinations TO anon;
GRANT SELECT ON public.classes TO anon;
GRANT SELECT ON public.sections TO anon;
GRANT SELECT ON public.academic_sessions TO anon;
GRANT SELECT ON public.subjects TO anon;

-- ============================================
-- 2. RLS policies for anon (public read only)
-- ============================================

-- Published snapshots are readable by anyone
DROP POLICY IF EXISTS "Public read published result snapshots"
  ON public.examination_result_snapshot;
CREATE POLICY "Public read published result snapshots"
  ON public.examination_result_snapshot
  FOR SELECT
  TO anon
  USING (published_at IS NOT NULL);

-- Student/subject results are readable when their snapshot is published
DROP POLICY IF EXISTS "Public read published student results"
  ON public.examination_student_result;
CREATE POLICY "Public read published student results"
  ON public.examination_student_result
  FOR SELECT
  TO anon
  USING (
    EXISTS (
      SELECT 1 FROM public.examination_result_snapshot s
      WHERE s.id = examination_student_result.snapshot_id
        AND s.published_at IS NOT NULL
    )
  );

DROP POLICY IF EXISTS "Public read published subject results"
  ON public.examination_subject_result;
CREATE POLICY "Public read published subject results"
  ON public.examination_subject_result
  FOR SELECT
  TO anon
  USING (
    EXISTS (
      SELECT 1 FROM public.examination_student_result sr
      JOIN public.examination_result_snapshot s ON s.id = sr.snapshot_id
      WHERE sr.id = examination_subject_result.student_result_id
        AND s.published_at IS NOT NULL
    )
  );

-- Lookup tables readable by anyone (needed for the cascading selects)
DROP POLICY IF EXISTS "Public read examinations"
  ON public.examinations;
CREATE POLICY "Public read examinations"
  ON public.examinations
  FOR SELECT
  TO anon
  USING (true);

DROP POLICY IF EXISTS "Public read classes"
  ON public.classes;
CREATE POLICY "Public read classes"
  ON public.classes
  FOR SELECT
  TO anon
  USING (true);

DROP POLICY IF EXISTS "Public read sections"
  ON public.sections;
CREATE POLICY "Public read sections"
  ON public.sections
  FOR SELECT
  TO anon
  USING (true);

DROP POLICY IF EXISTS "Public read academic_sessions"
  ON public.academic_sessions;
CREATE POLICY "Public read academic_sessions"
  ON public.academic_sessions
  FOR SELECT
  TO anon
  USING (true);

DROP POLICY IF EXISTS "Public read subjects"
  ON public.subjects;
CREATE POLICY "Public read subjects"
  ON public.subjects
  FOR SELECT
  TO anon
  USING (true);
