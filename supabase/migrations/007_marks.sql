-- Migration: 007_marks
-- Creates marks table with RLS for examination marks entry.

-- ============================================
-- marks
-- ============================================
CREATE TABLE IF NOT EXISTS marks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  examination_subject_id UUID NOT NULL REFERENCES examination_subjects(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  obtained_marks INTEGER CHECK (obtained_marks >= 0),
  is_absent BOOLEAN NOT NULL DEFAULT false,
  entered_by UUID NOT NULL REFERENCES profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE (examination_subject_id, student_id)
);

-- ============================================
-- Enable Row Level Security
-- ============================================
ALTER TABLE marks ENABLE ROW LEVEL SECURITY;

-- ============================================
-- marks RLS policies
-- ============================================

-- Admins full access
DROP POLICY IF EXISTS "Admins full access to marks" ON marks;
CREATE POLICY "Admins full access to marks"
  ON marks
  FOR ALL
  USING (public.is_admin_user());

-- Teachers can read marks for their assigned classes and subjects
DROP POLICY IF EXISTS "Teachers read assigned marks" ON marks;
CREATE POLICY "Teachers read assigned marks"
  ON marks
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM examination_subjects es
      JOIN teacher_assignments ta ON ta.class_id = es.class_id
        AND ta.subject_id = es.subject_id
        AND ta.academic_session_id = (
          SELECT academic_session_id FROM examinations WHERE id = es.examination_id
        )
      WHERE es.id = marks.examination_subject_id
        AND ta.teacher_id = auth.uid()
    )
  );

-- Teachers can insert/update marks for their assigned classes and subjects
DROP POLICY IF EXISTS "Teachers insert/update assigned marks" ON marks;
CREATE POLICY "Teachers insert/update assigned marks"
  ON marks
  FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM examination_subjects es
      JOIN teacher_assignments ta ON ta.class_id = es.class_id
        AND ta.subject_id = es.subject_id
        AND ta.academic_session_id = (
          SELECT academic_session_id FROM examinations WHERE id = es.examination_id
        )
      WHERE es.id = marks.examination_subject_id
        AND ta.teacher_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Teachers update assigned marks" ON marks;
CREATE POLICY "Teachers update assigned marks"
  ON marks
  FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM examination_subjects es
      JOIN teacher_assignments ta ON ta.class_id = es.class_id
        AND ta.subject_id = es.subject_id
        AND ta.academic_session_id = (
          SELECT academic_session_id FROM examinations WHERE id = es.examination_id
        )
      WHERE es.id = marks.examination_subject_id
        AND ta.teacher_id = auth.uid()
    )
  );

-- ============================================
-- Indexes
-- ============================================
CREATE INDEX IF NOT EXISTS idx_marks_examination_subject_id ON marks(examination_subject_id);
CREATE INDEX IF NOT EXISTS idx_marks_student_id ON marks(student_id);
CREATE INDEX IF NOT EXISTS idx_marks_entered_by ON marks(entered_by);
CREATE INDEX IF NOT EXISTS idx_marks_exam_subject_student ON marks(examination_subject_id, student_id);
