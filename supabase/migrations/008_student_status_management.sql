-- Migration: 008_student_status_management
-- Adds VOIDED status to students and audit tables for status changes and deletions.

-- ============================================
-- students: allow VOIDED status
-- ============================================
ALTER TABLE students DROP CONSTRAINT IF EXISTS students_status_check;
ALTER TABLE students ADD CONSTRAINT students_status_check
  CHECK (status IN ('ACTIVE', 'ARCHIVED', 'VOIDED'));

-- ============================================
-- student_status_history
-- ============================================
CREATE TABLE IF NOT EXISTS student_status_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES students(id) ON DELETE SET NULL,
  previous_status TEXT NOT NULL,
  new_status TEXT NOT NULL,
  action_type TEXT NOT NULL,
  action_reason TEXT,
  leaving_date DATE,
  remarks TEXT,
  performed_by UUID REFERENCES profiles(id),
  performed_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_student_status_history_student_id ON student_status_history(student_id);
CREATE INDEX IF NOT EXISTS idx_student_status_history_performed_at ON student_status_history(performed_at);

ALTER TABLE student_status_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins full access to student_status_history" ON student_status_history;
CREATE POLICY "Admins full access to student_status_history"
  ON student_status_history
  FOR ALL
  USING (public.is_admin_user());

-- Table-level grants (match other tables: authenticated full DML, service_role SELECT)
GRANT SELECT, INSERT, UPDATE, DELETE ON student_status_history TO authenticated;
GRANT SELECT ON student_status_history TO service_role;

-- ============================================
-- student_deletion_logs
-- ============================================
CREATE TABLE IF NOT EXISTS student_deletion_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  original_student_id TEXT NOT NULL,
  student_name_snapshot TEXT NOT NULL,
  roll_number_snapshot TEXT,
  deletion_reason TEXT NOT NULL,
  deleted_by UUID REFERENCES profiles(id),
  deleted_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_student_deletion_logs_deleted_at ON student_deletion_logs(deleted_at);

ALTER TABLE student_deletion_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins full access to student_deletion_logs" ON student_deletion_logs;
CREATE POLICY "Admins full access to student_deletion_logs"
  ON student_deletion_logs
  FOR ALL
  USING (public.is_admin_user());

GRANT SELECT, INSERT ON student_deletion_logs TO authenticated;
GRANT SELECT ON student_deletion_logs TO service_role;
