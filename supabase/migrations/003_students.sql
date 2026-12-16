-- Migration: 003_students
-- Creates students table with RLS.

-- ============================================
-- students
-- ============================================
CREATE TABLE IF NOT EXISTS students (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admission_number TEXT NOT NULL UNIQUE,
  roll_number TEXT,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  father_name TEXT,
  date_of_birth DATE,
  gender TEXT CHECK (gender IN ('MALE', 'FEMALE', 'OTHER')),
  sis_student_id TEXT,
  phone TEXT,
  address TEXT,
  class_id UUID REFERENCES classes(id) ON DELETE SET NULL,
  section_id UUID REFERENCES sections(id) ON DELETE SET NULL,
  academic_session_id UUID REFERENCES academic_sessions(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'ARCHIVED')),
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  created_by UUID REFERENCES profiles(id),
  updated_by UUID REFERENCES profiles(id)
);

-- ============================================
-- Enable Row Level Security
-- ============================================
ALTER TABLE students ENABLE ROW LEVEL SECURITY;

-- ============================================
-- students RLS policies
-- ============================================

-- Admins full access
DROP POLICY IF EXISTS "Admins full access to students" ON students;
CREATE POLICY "Admins full access to students"
  ON students
  FOR ALL
  USING (public.is_admin_user());

-- Teachers can read students in their assigned classes (current active session)
DROP POLICY IF EXISTS "Teachers read assigned students" ON students;
CREATE POLICY "Teachers read assigned students"
  ON students
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM teacher_assignments ta
      WHERE ta.teacher_id = auth.uid()
        AND ta.class_id = students.class_id
        AND ta.academic_session_id = students.academic_session_id
    )
    AND students.status = 'ACTIVE'
  );

-- ============================================
-- Indexes
-- ============================================
CREATE INDEX IF NOT EXISTS idx_students_admission_number ON students(admission_number);
CREATE INDEX IF NOT EXISTS idx_students_roll_number ON students(roll_number);
CREATE INDEX IF NOT EXISTS idx_students_class_id ON students(class_id);
CREATE INDEX IF NOT EXISTS idx_students_section_id ON students(section_id);
CREATE INDEX IF NOT EXISTS idx_students_session_id ON students(academic_session_id);
CREATE INDEX IF NOT EXISTS idx_students_status ON students(status);
CREATE INDEX IF NOT EXISTS idx_students_sis_id ON students(sis_student_id);
