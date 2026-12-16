-- Migration: 020_examination_marks_workflow
-- Adds mark_status workflow tracking to examination_subjects and a history table.
-- Statuses: DRAFT, SUBMITTED, RETURNED, APPROVED, PUBLISHED

-- ============================================
-- Add mark workflow columns to examination_subjects
-- ============================================
ALTER TABLE public.examination_subjects
  ADD COLUMN IF NOT EXISTS mark_status TEXT NOT NULL DEFAULT 'DRAFT'
    CHECK (mark_status IN ('DRAFT', 'SUBMITTED', 'RETURNED', 'APPROVED', 'PUBLISHED'));

ALTER TABLE public.examination_subjects
  ADD COLUMN IF NOT EXISTS submitted_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL;

ALTER TABLE public.examination_subjects
  ADD COLUMN IF NOT EXISTS submitted_at TIMESTAMPTZ;

ALTER TABLE public.examination_subjects
  ADD COLUMN IF NOT EXISTS returned_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL;

ALTER TABLE public.examination_subjects
  ADD COLUMN IF NOT EXISTS returned_at TIMESTAMPTZ;

ALTER TABLE public.examination_subjects
  ADD COLUMN IF NOT EXISTS return_reason TEXT;

ALTER TABLE public.examination_subjects
  ADD COLUMN IF NOT EXISTS approved_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL;

ALTER TABLE public.examination_subjects
  ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ;

ALTER TABLE public.examination_subjects
  ADD COLUMN IF NOT EXISTS published_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL;

ALTER TABLE public.examination_subjects
  ADD COLUMN IF NOT EXISTS published_at TIMESTAMPTZ;

-- Index on mark_status for filtering
CREATE INDEX IF NOT EXISTS idx_examination_subjects_mark_status ON public.examination_subjects(mark_status);
CREATE INDEX IF NOT EXISTS idx_examination_subjects_exam_mark_status ON public.examination_subjects(examination_id, mark_status);

-- ============================================
-- Marks workflow history table
-- ============================================
CREATE TABLE IF NOT EXISTS public.marks_workflow_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  examination_subject_id UUID NOT NULL REFERENCES public.examination_subjects(id) ON DELETE CASCADE,
  from_status TEXT,
  to_status TEXT NOT NULL CHECK (to_status IN ('DRAFT', 'SUBMITTED', 'RETURNED', 'APPROVED', 'PUBLISHED')),
  changed_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  change_reason TEXT,
  changed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.marks_workflow_history ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_marks_workflow_history_subject ON public.marks_workflow_history(examination_subject_id);
CREATE INDEX IF NOT EXISTS idx_marks_workflow_history_changed_at ON public.marks_workflow_history(changed_at);

-- ============================================
-- RLS policies for marks_workflow_history
-- ============================================

-- ADMIN: full access
DROP POLICY IF EXISTS "Admins full access to marks workflow history" ON public.marks_workflow_history;
CREATE POLICY "Admins full access to marks workflow history"
  ON public.marks_workflow_history
  FOR ALL
  TO public
  USING (public.is_admin_user());

-- TEACHER: read history for their assigned subjects
DROP POLICY IF EXISTS "Teachers read marks workflow history" ON public.marks_workflow_history;
CREATE POLICY "Teachers read marks workflow history"
  ON public.marks_workflow_history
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
      WHERE es.id = marks_workflow_history.examination_subject_id
    )
  );

-- ============================================
-- Update examination_subjects RLS policies
-- ============================================

-- ADMIN: full access (unchanged)
DROP POLICY IF EXISTS "Admins full access to examination_subjects" ON public.examination_subjects;
CREATE POLICY "Admins full access to examination_subjects"
  ON public.examination_subjects
  FOR ALL
  TO public
  USING (public.is_admin_user());

-- TEACHER: read assigned examination_subjects (helper-based, no recursion)
DROP POLICY IF EXISTS "Teachers read assigned examination_subjects" ON public.examination_subjects;
CREATE POLICY "Teachers read assigned examination_subjects"
  ON public.examination_subjects
  FOR SELECT
  TO public
  USING (
    public.is_admin_user()
    OR public.is_teacher_assigned_to_examination(examination_id)
  );

-- ============================================
-- Update marks RLS policies to respect mark_status
-- ============================================

-- ADMIN: full access (unchanged)
DROP POLICY IF EXISTS "Admins full access to marks" ON public.marks;
CREATE POLICY "Admins full access to marks"
  ON public.marks
  FOR ALL
  TO public
  USING (public.is_admin_user());

-- TEACHER: read assigned marks only when not APPROVED/PUBLISHED (read-only after approval)
DROP POLICY IF EXISTS "Teachers read assigned marks" ON public.marks;
CREATE POLICY "Teachers read assigned marks"
  ON public.marks
  FOR SELECT
  TO public
  USING (
    public.is_admin_user()
    OR (
      public.is_teacher_assigned_to_examination_subject(examination_subject_id)
      AND EXISTS (
        SELECT 1 FROM public.examination_subjects es
        WHERE es.id = marks.examination_subject_id
          AND es.mark_status IN ('DRAFT', 'SUBMITTED', 'RETURNED')
      )
    )
  );

-- TEACHER: insert/update marks only when DRAFT or RETURNED (not after SUBMITTED/APPROVED/PUBLISHED)
DROP POLICY IF EXISTS "Teachers insert/update assigned marks" ON public.marks;
CREATE POLICY "Teachers insert/update assigned marks"
  ON public.marks
  FOR INSERT
  TO public
  WITH CHECK (
    public.is_admin_user()
    OR (
      public.is_teacher_assigned_to_examination_subject(examination_subject_id)
      AND EXISTS (
        SELECT 1 FROM public.examination_subjects es
        WHERE es.id = marks.examination_subject_id
          AND es.mark_status IN ('DRAFT', 'RETURNED')
      )
    )
  );

DROP POLICY IF EXISTS "Teachers update assigned marks" ON public.marks;
CREATE POLICY "Teachers update assigned marks"
  ON public.marks
  FOR UPDATE
  TO public
  USING (
    public.is_admin_user()
    OR (
      public.is_teacher_assigned_to_examination_subject(examination_subject_id)
      AND EXISTS (
        SELECT 1 FROM public.examination_subjects es
        WHERE es.id = marks.examination_subject_id
          AND es.mark_status IN ('DRAFT', 'RETURNED')
      )
    )
  );
