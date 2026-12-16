-- Migration: 004_attendance
-- Creates attendance and attendance_audit tables with RLS.

-- ============================================
-- attendance
-- ============================================
CREATE TABLE IF NOT EXISTS attendance (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  academic_session_id UUID NOT NULL REFERENCES academic_sessions(id) ON DELETE CASCADE,
  attendance_date DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'PRESENT' CHECK (status IN ('PRESENT', 'ABSENT', 'LEAVE')),
  marked_by UUID NOT NULL REFERENCES profiles(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE (student_id, academic_session_id, attendance_date)
);

-- ============================================
-- attendance_correction_rules
-- ============================================
CREATE TABLE IF NOT EXISTS attendance_correction_rules (
  id TEXT PRIMARY KEY DEFAULT 'default',
  max_days_back INTEGER NOT NULL DEFAULT 7,
  enabled BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- ============================================
-- attendance_audit
-- ============================================
CREATE TABLE IF NOT EXISTS attendance_audit (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  attendance_id UUID REFERENCES attendance(id) ON DELETE CASCADE,
  student_id UUID NOT NULL,
  academic_session_id UUID NOT NULL,
  attendance_date DATE NOT NULL,
  old_status TEXT,
  new_status TEXT NOT NULL CHECK (new_status IN ('PRESENT', 'ABSENT', 'LEAVE')),
  changed_by UUID NOT NULL REFERENCES profiles(id) ON DELETE SET NULL,
  changed_at TIMESTAMPTZ DEFAULT now(),
  reason TEXT
);

-- ============================================
-- Enable Row Level Security
-- ============================================
ALTER TABLE attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE attendance_audit ENABLE ROW LEVEL SECURITY;

-- ============================================
-- attendance RLS policies
-- ============================================

-- Admins full access
DROP POLICY IF EXISTS "Admins full access to attendance" ON attendance;
CREATE POLICY "Admins full access to attendance"
  ON attendance
  FOR ALL
  USING (public.is_admin_user());

-- Teachers can read attendance for their assigned classes (current active session)
DROP POLICY IF EXISTS "Teachers read assigned attendance" ON attendance;
CREATE POLICY "Teachers read assigned attendance"
  ON attendance
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM attendance a
      JOIN students s ON s.id = a.student_id
      JOIN teacher_assignments ta ON ta.teacher_id = auth.uid()
        AND ta.class_id = s.class_id
        AND ta.academic_session_id = a.academic_session_id
      WHERE a.id = attendance.id
    )
  );

-- Teachers can insert attendance for their assigned classes
DROP POLICY IF EXISTS "Teachers insert assigned attendance" ON attendance;
CREATE POLICY "Teachers insert assigned attendance"
  ON attendance
  FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM students s
      JOIN teacher_assignments ta ON ta.teacher_id = auth.uid()
        AND ta.class_id = s.class_id
        AND ta.academic_session_id = attendance.academic_session_id
      WHERE s.id = attendance.student_id
        AND attendance.marked_by = auth.uid()
    )
  );

-- Teachers can update attendance they marked (within correction period handled server-side)
DROP POLICY IF EXISTS "Teachers update own attendance" ON attendance;
CREATE POLICY "Teachers update own attendance"
  ON attendance
  FOR UPDATE
  USING (
    attendance.marked_by = auth.uid()
  )
  WITH CHECK (
    attendance.marked_by = auth.uid()
  );

-- ============================================
-- attendance_audit RLS policies
-- ============================================

-- Admins full access
DROP POLICY IF EXISTS "Admins full access to attendance_audit" ON attendance_audit;
CREATE POLICY "Admins full access to attendance_audit"
  ON attendance_audit
  FOR ALL
  USING (public.is_admin_user());

-- Teachers can read audit for their assigned classes
DROP POLICY IF EXISTS "Teachers read assigned attendance_audit" ON attendance_audit;
CREATE POLICY "Teachers read assigned attendance_audit"
  ON attendance_audit
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM students s
      JOIN teacher_assignments ta ON ta.teacher_id = auth.uid()
        AND ta.class_id = s.class_id
        AND ta.academic_session_id = attendance_audit.academic_session_id
      WHERE s.id = attendance_audit.student_id
    )
  );

-- ============================================
-- attendance_correction_rules RLS policies
-- ============================================

-- Admins full access
DROP POLICY IF EXISTS "Admins full access to attendance_correction_rules" ON attendance_correction_rules;
CREATE POLICY "Admins full access to attendance_correction_rules"
  ON attendance_correction_rules
  FOR ALL
  USING (public.is_admin_user());

-- Everyone can read correction rules
DROP POLICY IF EXISTS "Everyone can read correction rules" ON attendance_correction_rules;
CREATE POLICY "Everyone can read correction rules"
  ON attendance_correction_rules
  FOR SELECT
  USING (true);

-- ============================================
-- Indexes
-- ============================================
CREATE INDEX IF NOT EXISTS idx_attendance_student_id ON attendance(student_id);
CREATE INDEX IF NOT EXISTS idx_attendance_session_id ON attendance(academic_session_id);
CREATE INDEX IF NOT EXISTS idx_attendance_date ON attendance(attendance_date);
CREATE INDEX IF NOT EXISTS idx_attendance_status ON attendance(status);
CREATE INDEX IF NOT EXISTS idx_attendance_unique ON attendance(student_id, academic_session_id, attendance_date);
CREATE INDEX IF NOT EXISTS idx_attendance_audit_attendance_id ON attendance_audit(attendance_id);
CREATE INDEX IF NOT EXISTS idx_attendance_audit_student_id ON attendance_audit(student_id);
CREATE INDEX IF NOT EXISTS idx_attendance_audit_changed_at ON attendance_audit(changed_at);
