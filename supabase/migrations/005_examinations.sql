-- Migration: 005_examinations
-- Creates examinations, examination_classes, examination_subjects tables with RLS.

-- ============================================
-- examinations
-- ============================================
CREATE TABLE IF NOT EXISTS examinations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  examination_type TEXT NOT NULL CHECK (examination_type IN ('FIRST_TERM', 'MID_TERM', 'SECOND_TERM', 'FINAL_TERM', 'MONTHLY_TEST', 'ANNUAL_EXAMINATION', 'OTHER')),
  academic_session_id UUID NOT NULL REFERENCES academic_sessions(id) ON DELETE CASCADE,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'PUBLISHED', 'CLOSED')),
  created_by UUID NOT NULL REFERENCES profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  CHECK (end_date >= start_date)
);

-- ============================================
-- examination_classes
-- ============================================
CREATE TABLE IF NOT EXISTS examination_classes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  examination_id UUID NOT NULL REFERENCES examinations(id) ON DELETE CASCADE,
  class_id UUID NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  section_id UUID REFERENCES sections(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE (examination_id, class_id, section_id)
);

-- ============================================
-- examination_subjects
-- ============================================
CREATE TABLE IF NOT EXISTS examination_subjects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  examination_id UUID NOT NULL REFERENCES examinations(id) ON DELETE CASCADE,
  class_id UUID NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  subject_id UUID NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  maximum_marks INTEGER NOT NULL CHECK (maximum_marks > 0),
  passing_marks INTEGER NOT NULL CHECK (passing_marks >= 0 AND passing_marks <= maximum_marks),
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE (examination_id, class_id, subject_id)
);

-- ============================================
-- Enable Row Level Security
-- ============================================
ALTER TABLE examinations ENABLE ROW LEVEL SECURITY;
ALTER TABLE examination_classes ENABLE ROW LEVEL SECURITY;
ALTER TABLE examination_subjects ENABLE ROW LEVEL SECURITY;

-- ============================================
-- examinations RLS policies
-- ============================================

-- Admins full access
DROP POLICY IF EXISTS "Admins full access to examinations" ON examinations;
CREATE POLICY "Admins full access to examinations"
  ON examinations
  FOR ALL
  USING (public.is_admin_user());

-- Teachers can read examinations for their assigned classes (current active session)
DROP POLICY IF EXISTS "Teachers read assigned examinations" ON examinations;
CREATE POLICY "Teachers read assigned examinations"
  ON examinations
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM examination_classes ec
      JOIN teacher_assignments ta ON ta.class_id = ec.class_id
        AND ta.teacher_id = auth.uid()
      WHERE ec.examination_id = examinations.id
        AND ta.academic_session_id = examinations.academic_session_id
    )
  );

-- ============================================
-- examination_classes RLS policies
-- ============================================

-- Admins full access
DROP POLICY IF EXISTS "Admins full access to examination_classes" ON examination_classes;
CREATE POLICY "Admins full access to examination_classes"
  ON examination_classes
  FOR ALL
  USING (public.is_admin_user());

-- Teachers can read examination classes for their assignments
DROP POLICY IF EXISTS "Teachers read assigned examination_classes" ON examination_classes;
CREATE POLICY "Teachers read assigned examination_classes"
  ON examination_classes
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM teacher_assignments ta
      WHERE ta.teacher_id = auth.uid()
        AND ta.class_id = examination_classes.class_id
        AND ta.academic_session_id = (
          SELECT academic_session_id FROM examinations WHERE id = examination_classes.examination_id
        )
    )
  );

-- ============================================
-- examination_subjects RLS policies
-- ============================================

-- Admins full access
DROP POLICY IF EXISTS "Admins full access to examination_subjects" ON examination_subjects;
CREATE POLICY "Admins full access to examination_subjects"
  ON examination_subjects
  FOR ALL
  USING (public.is_admin_user());

-- Teachers can read examination subjects for their assignments
DROP POLICY IF EXISTS "Teachers read assigned examination_subjects" ON examination_subjects;
CREATE POLICY "Teachers read assigned examination_subjects"
  ON examination_subjects
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM teacher_assignments ta
      WHERE ta.teacher_id = auth.uid()
        AND ta.class_id = examination_subjects.class_id
        AND ta.subject_id = examination_subjects.subject_id
        AND ta.academic_session_id = (
          SELECT academic_session_id FROM examinations WHERE id = examination_subjects.examination_id
        )
    )
  );

-- ============================================
-- Indexes
-- ============================================
CREATE INDEX IF NOT EXISTS idx_examinations_session_id ON examinations(academic_session_id);
CREATE INDEX IF NOT EXISTS idx_examinations_status ON examinations(status);
CREATE INDEX IF NOT EXISTS idx_examinations_type ON examinations(examination_type);
CREATE INDEX IF NOT EXISTS idx_examinations_created_by ON examinations(created_by);
CREATE INDEX IF NOT EXISTS idx_examination_classes_examination_id ON examination_classes(examination_id);
CREATE INDEX IF NOT EXISTS idx_examination_classes_class_id ON examination_classes(class_id);
CREATE INDEX IF NOT EXISTS idx_examination_subjects_examination_id ON examination_subjects(examination_id);
CREATE INDEX IF NOT EXISTS idx_examination_subjects_class_id ON examination_subjects(class_id);
CREATE INDEX IF NOT EXISTS idx_examination_subjects_subject_id ON examination_subjects(subject_id);
