-- Migration: 009_student_comments
-- Adds a soft-deleted student comments table (admin-only via RLS).

-- ============================================
-- student_comments
-- ============================================
CREATE TABLE IF NOT EXISTS student_comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID REFERENCES students(id) ON DELETE SET NULL,
  comment TEXT NOT NULL,
  created_by UUID REFERENCES profiles(id),
  created_at TIMESTAMPTZ DEFAULT now(),
  deleted_at TIMESTAMPTZ,
  deleted_by UUID REFERENCES profiles(id)
);

CREATE INDEX IF NOT EXISTS idx_student_comments_student_id ON student_comments(student_id);
CREATE INDEX IF NOT EXISTS idx_student_comments_created_at ON student_comments(created_at);

ALTER TABLE student_comments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins full access to student_comments" ON student_comments;
CREATE POLICY "Admins full access to student_comments"
  ON student_comments
  FOR ALL
  USING (public.is_admin_user());

-- Table-level grants (match other tables: authenticated full DML, service_role SELECT)
GRANT SELECT, INSERT, UPDATE ON student_comments TO authenticated;
GRANT SELECT ON student_comments TO service_role;
