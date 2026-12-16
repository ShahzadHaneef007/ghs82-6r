-- Migration: 021_examination_result_calculation
-- Adds grading configuration, result snapshots, and result detail tables
-- for centralized examination result calculation.

-- ============================================
-- Grading configuration (ADMIN-managed)
-- ============================================
CREATE TABLE IF NOT EXISTS public.examination_grading_config (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  version INTEGER NOT NULL DEFAULT 1,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_examination_grading_config_active ON public.examination_grading_config(is_active);

-- ============================================
-- Grade boundaries within a grading config
-- ============================================
CREATE TABLE IF NOT EXISTS public.examination_grade_boundaries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  grading_config_id UUID NOT NULL REFERENCES public.examination_grading_config(id) ON DELETE CASCADE,
  grade TEXT NOT NULL,
  min_percentage DECIMAL(5,2) NOT NULL,
  max_percentage DECIMAL(5,2) NOT NULL,
  grade_point DECIMAL(3,2),
  is_pass BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (min_percentage >= 0 AND min_percentage <= 100),
  CHECK (max_percentage >= 0 AND max_percentage <= 100),
  CHECK (min_percentage <= max_percentage)
);

CREATE INDEX IF NOT EXISTS idx_examination_grade_boundaries_config ON public.examination_grade_boundaries(grading_config_id);

-- ============================================
-- Published result snapshots (immutable)
-- One per examination + class + section combination.
-- ============================================
CREATE TABLE IF NOT EXISTS public.examination_result_snapshot (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  examination_id UUID NOT NULL REFERENCES public.examinations(id) ON DELETE CASCADE,
  class_id UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  section_id UUID NOT NULL REFERENCES public.sections(id) ON DELETE CASCADE,
  academic_session_id UUID NOT NULL REFERENCES public.academic_sessions(id) ON DELETE CASCADE,
  grading_config_id UUID REFERENCES public.examination_grading_config(id) ON DELETE SET NULL,
  grading_config_version INTEGER NOT NULL,
  calculation_version TEXT NOT NULL DEFAULT '1.0',
  published_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  published_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  total_students INTEGER NOT NULL DEFAULT 0,
  passed_students INTEGER NOT NULL DEFAULT 0,
  failed_students INTEGER NOT NULL DEFAULT 0,
  absent_students INTEGER NOT NULL DEFAULT 0,
  incomplete_students INTEGER NOT NULL DEFAULT 0,
  average_percentage DECIMAL(5,2),
  highest_percentage DECIMAL(5,2),
  lowest_percentage DECIMAL(5,2),
  UNIQUE (examination_id, class_id, section_id)
);

CREATE INDEX IF NOT EXISTS idx_examination_result_snapshot_exam ON public.examination_result_snapshot(examination_id);
CREATE INDEX IF NOT EXISTS idx_examination_result_snapshot_class_section ON public.examination_result_snapshot(class_id, section_id);

-- ============================================
-- Student-level result within a snapshot
-- ============================================
CREATE TABLE IF NOT EXISTS public.examination_student_result (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  snapshot_id UUID NOT NULL REFERENCES public.examination_result_snapshot(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  examination_id UUID NOT NULL REFERENCES public.examinations(id) ON DELETE CASCADE,
  class_id UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  section_id UUID NOT NULL REFERENCES public.sections(id) ON DELETE CASCADE,
  academic_session_id UUID NOT NULL REFERENCES public.academic_sessions(id) ON DELETE CASCADE,
  total_maximum_marks INTEGER NOT NULL,
  total_obtained_marks INTEGER NOT NULL,
  overall_percentage DECIMAL(5,2),
  total_passed_subjects INTEGER NOT NULL DEFAULT 0,
  total_failed_subjects INTEGER NOT NULL DEFAULT 0,
  total_absent_subjects INTEGER NOT NULL DEFAULT 0,
  total_pending_subjects INTEGER NOT NULL DEFAULT 0,
  total_subjects INTEGER NOT NULL DEFAULT 0,
  overall_result_status TEXT NOT NULL CHECK (overall_result_status IN ('PASS', 'FAIL', 'ABSENT_ALL', 'INCOMPLETE')),
  rank INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_examination_student_result_snapshot ON public.examination_student_result(snapshot_id);
CREATE INDEX IF NOT EXISTS idx_examination_student_result_student ON public.examination_student_result(student_id);
CREATE INDEX IF NOT EXISTS idx_examination_student_result_rank ON public.examination_student_result(rank);

-- ============================================
-- Subject-level result within a student result
-- ============================================
CREATE TABLE IF NOT EXISTS public.examination_subject_result (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_result_id UUID NOT NULL REFERENCES public.examination_student_result(id) ON DELETE CASCADE,
  examination_subject_id UUID NOT NULL REFERENCES public.examination_subjects(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  maximum_marks INTEGER NOT NULL,
  passing_marks INTEGER NOT NULL,
  obtained_marks INTEGER,
  is_absent BOOLEAN NOT NULL DEFAULT false,
  percentage DECIMAL(5,2),
  result_status TEXT NOT NULL CHECK (result_status IN ('PASS', 'FAIL', 'ABSENT', 'PENDING')),
  grade TEXT,
  grade_point DECIMAL(3,2),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_examination_subject_result_student_result ON public.examination_subject_result(student_result_id);
CREATE INDEX IF NOT EXISTS idx_examination_subject_result_exam_subject ON public.examination_subject_result(examination_subject_id);

-- ============================================
-- RLS policies
-- ============================================

ALTER TABLE public.examination_grading_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.examination_grade_boundaries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.examination_result_snapshot ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.examination_student_result ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.examination_subject_result ENABLE ROW LEVEL SECURITY;

-- Grading config: ADMIN full, everyone read active
DROP POLICY IF EXISTS "Admins full access to grading config" ON public.examination_grading_config;
CREATE POLICY "Admins full access to grading config"
  ON public.examination_grading_config
  FOR ALL
  TO public
  USING (public.is_admin_user());

DROP POLICY IF EXISTS "Users can read active grading config" ON public.examination_grading_config;
CREATE POLICY "Users can read active grading config"
  ON public.examination_grading_config
  FOR SELECT
  TO public
  USING (is_active = true);

-- Grade boundaries: ADMIN full, everyone read
DROP POLICY IF EXISTS "Admins full access to grade boundaries" ON public.examination_grade_boundaries;
CREATE POLICY "Admins full access to grade boundaries"
  ON public.examination_grade_boundaries
  FOR ALL
  TO public
  USING (public.is_admin_user());

DROP POLICY IF EXISTS "Users can read grade boundaries" ON public.examination_grade_boundaries;
CREATE POLICY "Users can read grade boundaries"
  ON public.examination_grade_boundaries
  FOR SELECT
  TO public
  USING (true);

-- Result snapshots: ADMIN full, TEACHER read for assigned subjects
DROP POLICY IF EXISTS "Admins full access to result snapshots" ON public.examination_result_snapshot;
CREATE POLICY "Admins full access to result snapshots"
  ON public.examination_result_snapshot
  FOR ALL
  TO public
  USING (public.is_admin_user());

DROP POLICY IF EXISTS "Teachers read result snapshots" ON public.examination_result_snapshot;
CREATE POLICY "Teachers read result snapshots"
  ON public.examination_result_snapshot
  FOR SELECT
  TO public
  USING (
    EXISTS (
      SELECT 1
      FROM public.examination_subjects es
      JOIN public.examinations e ON e.id = es.examination_id
      JOIN public.examination_classes ec ON ec.examination_id = e.id AND ec.class_id = es.class_id
      JOIN public.teacher_assignments ta ON ta.teacher_id = auth.uid()
        AND ta.class_id = es.class_id
        AND ta.section_id = ec.section_id
        AND ta.subject_id = es.subject_id
        AND ta.academic_session_id = e.academic_session_id
        AND ta.status = 'ACTIVE'
      WHERE es.examination_id = examination_result_snapshot.examination_id
        AND es.class_id = examination_result_snapshot.class_id
    )
  );

-- Student results: ADMIN full, TEACHER read for assigned subjects
DROP POLICY IF EXISTS "Admins full access to student results" ON public.examination_student_result;
CREATE POLICY "Admins full access to student results"
  ON public.examination_student_result
  FOR ALL
  TO public
  USING (public.is_admin_user());

DROP POLICY IF EXISTS "Teachers read student results" ON public.examination_student_result;
CREATE POLICY "Teachers read student results"
  ON public.examination_student_result
  FOR SELECT
  TO public
  USING (
    EXISTS (
      SELECT 1
      FROM public.examination_subjects es
      JOIN public.examinations e ON e.id = es.examination_id
      JOIN public.examination_classes ec ON ec.examination_id = e.id AND ec.class_id = es.class_id
      JOIN public.teacher_assignments ta ON ta.teacher_id = auth.uid()
        AND ta.class_id = es.class_id
        AND ta.section_id = ec.section_id
        AND ta.subject_id = es.subject_id
        AND ta.academic_session_id = e.academic_session_id
        AND ta.status = 'ACTIVE'
      WHERE es.examination_id = examination_student_result.examination_id
        AND es.class_id = examination_student_result.class_id
    )
  );

-- Subject results: ADMIN full, TEACHER read for assigned subjects
DROP POLICY IF EXISTS "Admins full access to subject results" ON public.examination_subject_result;
CREATE POLICY "Admins full access to subject results"
  ON public.examination_subject_result
  FOR ALL
  TO public
  USING (public.is_admin_user());

DROP POLICY IF EXISTS "Teachers read subject results" ON public.examination_subject_result;
CREATE POLICY "Teachers read subject results"
  ON public.examination_subject_result
  FOR SELECT
  TO public
  USING (
    EXISTS (
      SELECT 1
      FROM public.examination_subjects es
      WHERE es.id = examination_subject_result.examination_subject_id
        AND public.is_teacher_assigned_to_examination(es.examination_id)
    )
  );
