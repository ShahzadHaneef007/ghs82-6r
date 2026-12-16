-- Migration: 019_examination_rls_recursion_fix
-- Fix infinite recursion in RLS policies for examinations, examination_classes,
-- examination_subjects, and marks tables.
--
-- Root cause:
--   examinations "Teachers read assigned examinations" queries examination_classes.
--   examination_classes "Teachers read assigned examination_classes" queries examinations
--     via subquery (SELECT academic_session_id FROM examinations WHERE id = ...).
--   This creates a cycle: examinations -> examination_classes -> examinations.
--   Same cycle exists via examination_subjects and marks.
--
-- Fix:
--   Replace recursive subqueries with SECURITY DEFINER helper functions that check
--   teacher assignment through teacher_assignments without re-entering protected
--   examinations RLS policies. Helper functions bypass RLS internally (owned by
--   superuser) but only return a boolean, so no data is exposed.

-- ============================================
-- Helper: check if authenticated teacher is assigned to a given examination.
-- SECURITY DEFINER so it bypasses RLS internally and avoids recursion.
-- Checks class, section, subject, and academic session via teacher_assignments.
-- ============================================
CREATE OR REPLACE FUNCTION public.is_teacher_assigned_to_examination(p_examination_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RETURN false;
  END IF;

  RETURN EXISTS (
    SELECT 1
    FROM public.examinations e
    JOIN public.examination_classes ec ON ec.examination_id = e.id
    JOIN public.examination_subjects es ON es.examination_id = e.id AND es.class_id = ec.class_id
    JOIN public.teacher_assignments ta ON ta.teacher_id = v_uid
      AND ta.class_id = ec.class_id
      AND ta.section_id = ec.section_id
      AND ta.subject_id = es.subject_id
      AND ta.academic_session_id = e.academic_session_id
      AND ta.status = 'ACTIVE'
    WHERE e.id = p_examination_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.is_teacher_assigned_to_examination(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_teacher_assigned_to_examination(uuid) TO authenticated;

-- ============================================
-- Helper: check if authenticated teacher is assigned to a given examination_subject.
-- SECURITY DEFINER so it bypasses RLS internally and avoids recursion.
-- ============================================
CREATE OR REPLACE FUNCTION public.is_teacher_assigned_to_examination_subject(p_examination_subject_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RETURN false;
  END IF;

  RETURN EXISTS (
    SELECT 1
    FROM public.examination_subjects es
    JOIN public.examinations e ON e.id = es.examination_id
    JOIN public.examination_classes ec ON ec.examination_id = e.id AND ec.class_id = es.class_id
    JOIN public.teacher_assignments ta ON ta.teacher_id = v_uid
      AND ta.class_id = es.class_id
      AND ta.section_id = ec.section_id
      AND ta.subject_id = es.subject_id
      AND ta.academic_session_id = e.academic_session_id
      AND ta.status = 'ACTIVE'
    WHERE es.id = p_examination_subject_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.is_teacher_assigned_to_examination_subject(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_teacher_assigned_to_examination_subject(uuid) TO authenticated;

-- ============================================
-- Replace recursive policies with helper-based policies
-- ============================================

-- examinations: teacher SELECT (was recursive via examination_classes)
DROP POLICY IF EXISTS "Teachers read assigned examinations" ON public.examinations;
CREATE POLICY "Teachers read assigned examinations"
  ON public.examinations
  FOR SELECT
  TO public
  USING (
    public.is_admin_user()
    OR public.is_teacher_assigned_to_examination(id)
  );

-- examination_classes: teacher SELECT (was recursive via examinations subquery)
DROP POLICY IF EXISTS "Teachers read assigned examination_classes" ON public.examination_classes;
CREATE POLICY "Teachers read assigned examination_classes"
  ON public.examination_classes
  FOR SELECT
  TO public
  USING (
    public.is_admin_user()
    OR public.is_teacher_assigned_to_examination(examination_id)
  );

-- examination_subjects: teacher SELECT (was recursive via examinations subquery)
DROP POLICY IF EXISTS "Teachers read assigned examination_subjects" ON public.examination_subjects;
CREATE POLICY "Teachers read assigned examination_subjects"
  ON public.examination_subjects
  FOR SELECT
  TO public
  USING (
    public.is_admin_user()
    OR public.is_teacher_assigned_to_examination(examination_id)
  );

-- marks: teacher SELECT/INSERT/UPDATE (were recursive via examinations subquery)
DROP POLICY IF EXISTS "Teachers read assigned marks" ON public.marks;
DROP POLICY IF EXISTS "Teachers insert/update assigned marks" ON public.marks;
DROP POLICY IF EXISTS "Teachers update assigned marks" ON public.marks;

CREATE POLICY "Teachers read assigned marks"
  ON public.marks
  FOR SELECT
  TO public
  USING (
    public.is_admin_user()
    OR public.is_teacher_assigned_to_examination_subject(examination_subject_id)
  );

CREATE POLICY "Teachers insert/update assigned marks"
  ON public.marks
  FOR INSERT
  TO public
  WITH CHECK (
    public.is_admin_user()
    OR public.is_teacher_assigned_to_examination_subject(examination_subject_id)
  );

CREATE POLICY "Teachers update assigned marks"
  ON public.marks
  FOR UPDATE
  TO public
  USING (
    public.is_admin_user()
    OR public.is_teacher_assigned_to_examination_subject(examination_subject_id)
  );
