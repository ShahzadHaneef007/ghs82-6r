-- Migration: 027_stage3a_result_engine_hardening
-- Stage 3A hardening for migration 021 tables:
--   1. Table grants (021 enabled RLS but granted no privileges, so the
--      authenticated server client used by result actions was denied).
--   2. Single-active grading configuration enforcement.
--   3. Frozen student/subject identity columns on snapshot rows so later
--      renames/class/section changes never alter published results.
--   4. Immutability triggers: published snapshot rows cannot be UPDATE-ed
--      (DELETE stays allowed for ADMIN-authorized correction + republish
--      and for publication cleanup; children cascade from the snapshot).

-- ============================================
-- 1. Grants
-- ============================================
GRANT ALL ON public.examination_grading_config TO authenticated;
GRANT ALL ON public.examination_grade_boundaries TO authenticated;
GRANT ALL ON public.examination_result_snapshot TO authenticated;
GRANT ALL ON public.examination_student_result TO authenticated;
GRANT ALL ON public.examination_subject_result TO authenticated;

GRANT SELECT ON public.examination_grading_config TO service_role;
GRANT SELECT ON public.examination_grade_boundaries TO service_role;
GRANT SELECT ON public.examination_result_snapshot TO service_role;
GRANT SELECT ON public.examination_student_result TO service_role;
GRANT SELECT ON public.examination_subject_result TO service_role;

-- ============================================
-- 2. Single active grading configuration
-- ============================================
CREATE UNIQUE INDEX IF NOT EXISTS uq_examination_grading_config_single_active
ON public.examination_grading_config (is_active)
WHERE is_active = true;

-- ============================================
-- 3. Frozen identity columns
-- ============================================
ALTER TABLE public.examination_student_result
  ADD COLUMN IF NOT EXISTS student_name TEXT,
  ADD COLUMN IF NOT EXISTS roll_number TEXT,
  ADD COLUMN IF NOT EXISTS admission_number TEXT;

ALTER TABLE public.examination_subject_result
  ADD COLUMN IF NOT EXISTS subject_name TEXT;

-- ============================================
-- 4. Immutability triggers (block UPDATE on published snapshots)
-- ============================================
CREATE OR REPLACE FUNCTION public.prevent_result_snapshot_update()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
BEGIN
  RAISE EXCEPTION 'Published result snapshots are immutable (table: %)', TG_TABLE_NAME
    USING ERRCODE = '55000';
END;
$$;

DROP TRIGGER IF EXISTS trg_snapshot_no_update ON public.examination_result_snapshot;
CREATE TRIGGER trg_snapshot_no_update
BEFORE UPDATE ON public.examination_result_snapshot
FOR EACH ROW EXECUTE FUNCTION public.prevent_result_snapshot_update();

DROP TRIGGER IF EXISTS trg_student_result_no_update ON public.examination_student_result;
CREATE TRIGGER trg_student_result_no_update
BEFORE UPDATE ON public.examination_student_result
FOR EACH ROW EXECUTE FUNCTION public.prevent_result_snapshot_update();

DROP TRIGGER IF EXISTS trg_subject_result_no_update ON public.examination_subject_result;
CREATE TRIGGER trg_subject_result_no_update
BEFORE UPDATE ON public.examination_subject_result
FOR EACH ROW EXECUTE FUNCTION public.prevent_result_snapshot_update();

-- ============================================
-- 5. Index supporting publishable-group listing
-- ============================================
CREATE INDEX IF NOT EXISTS idx_examination_subjects_exam_class_status
ON public.examination_subjects(examination_id, class_id, mark_status);
