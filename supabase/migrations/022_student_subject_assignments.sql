-- Migration: 022_student_subject_assignments
-- Adds student-wise subject assignment alongside existing class-wise subject assignment.
-- Preserves existing class_subjects functionality entirely.

-- ============================================
-- student_subject_assignments
-- ============================================
CREATE TABLE IF NOT EXISTS public.student_subject_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  subject_id UUID NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  academic_session_id UUID NOT NULL REFERENCES public.academic_sessions(id) ON DELETE CASCADE,
  assignment_type TEXT NOT NULL DEFAULT 'ADD' CHECK (assignment_type IN ('ADD', 'EXCLUDE')),
  assigned_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  effective_start_date TIMESTAMPTZ NOT NULL DEFAULT now(),
  effective_end_date TIMESTAMPTZ,
  is_active BOOLEAN NOT NULL DEFAULT true,
  change_reason TEXT,
  change_date TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (student_id, subject_id, academic_session_id, is_active)
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_student_subject_assignments_student ON public.student_subject_assignments(student_id);
CREATE INDEX IF NOT EXISTS idx_student_subject_assignments_subject ON public.student_subject_assignments(subject_id);
CREATE INDEX IF NOT EXISTS idx_student_subject_assignments_session ON public.student_subject_assignments(academic_session_id);
CREATE INDEX IF NOT EXISTS idx_student_subject_assignments_active ON public.student_subject_assignments(student_id, academic_session_id, is_active);

-- ============================================
-- Enable RLS
-- ============================================
ALTER TABLE public.student_subject_assignments ENABLE ROW LEVEL SECURITY;

-- ============================================
-- RLS policies
-- ============================================

-- Everyone can read (needed for effective subject resolution)
DROP POLICY IF EXISTS "Users can read student_subject_assignments" ON public.student_subject_assignments;
CREATE POLICY "Users can read student_subject_assignments"
  ON public.student_subject_assignments
  FOR SELECT
  USING (true);

-- Admins full access
DROP POLICY IF EXISTS "Admins full access to student_subject_assignments" ON public.student_subject_assignments;
CREATE POLICY "Admins full access to student_subject_assignments"
  ON public.student_subject_assignments
  FOR ALL
  USING (public.is_admin_user());

-- Teachers can read assignments for their assigned students
DROP POLICY IF EXISTS "Teachers read assigned student_subject_assignments" ON public.student_subject_assignments;
CREATE POLICY "Teachers read assigned student_subject_assignments"
  ON public.student_subject_assignments
  FOR SELECT
  USING (
    public.is_admin_user()
    OR EXISTS (
      SELECT 1 FROM public.students s
      JOIN public.teacher_assignments ta ON ta.class_id = s.class_id
        AND ta.academic_session_id = s.academic_session_id
        AND ta.status = 'ACTIVE'
      WHERE s.id = student_subject_assignments.student_id
        AND ta.teacher_id = auth.uid()
    )
  );

-- ============================================
-- Grants
-- ============================================
GRANT SELECT, INSERT, UPDATE, DELETE ON public.student_subject_assignments TO authenticated;
GRANT SELECT ON public.student_subject_assignments TO service_role;
