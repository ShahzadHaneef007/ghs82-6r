-- Migration: 002_academic_structure
-- Creates academic_sessions, classes, sections, subjects, class_subjects tables with RLS.

-- Enable extensions
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================
-- academic_sessions
-- ============================================
CREATE TABLE IF NOT EXISTS academic_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  is_active BOOLEAN DEFAULT false,
  archived BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  CHECK (start_date <= end_date)
);

-- ============================================
-- classes
-- ============================================
CREATE TABLE IF NOT EXISTS classes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  sort_order INTEGER DEFAULT 0,
  archived BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- ============================================
-- sections
-- ============================================
CREATE TABLE IF NOT EXISTS sections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id UUID NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  sort_order INTEGER DEFAULT 0,
  archived BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE (class_id, name)
);

-- ============================================
-- subjects
-- ============================================
CREATE TABLE IF NOT EXISTS subjects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  code TEXT NOT NULL UNIQUE,
  archived BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- ============================================
-- class_subjects
-- ============================================
CREATE TABLE IF NOT EXISTS class_subjects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id UUID NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  subject_id UUID NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  academic_session_id UUID REFERENCES academic_sessions(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE (class_id, subject_id, academic_session_id)
);

-- ============================================
-- Enable Row Level Security
-- ============================================
ALTER TABLE academic_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE classes ENABLE ROW LEVEL SECURITY;
ALTER TABLE sections ENABLE ROW LEVEL SECURITY;
ALTER TABLE subjects ENABLE ROW LEVEL SECURITY;
ALTER TABLE class_subjects ENABLE ROW LEVEL SECURITY;

-- ============================================
-- academic_sessions RLS policies
-- ============================================

-- Everyone can read active/non-archived sessions
DROP POLICY IF EXISTS "Users can read academic sessions" ON academic_sessions;
CREATE POLICY "Users can read academic sessions"
  ON academic_sessions
  FOR SELECT
  USING (true);

-- Admins full access
DROP POLICY IF EXISTS "Admins full access to academic_sessions" ON academic_sessions;
CREATE POLICY "Admins full access to academic_sessions"
  ON academic_sessions
  FOR ALL
  USING (public.is_admin_user());

-- ============================================
-- classes RLS policies
-- ============================================

-- Everyone can read non-archived classes
DROP POLICY IF EXISTS "Users can read classes" ON classes;
CREATE POLICY "Users can read classes"
  ON classes
  FOR SELECT
  USING (NOT archived);

-- Admins full access
DROP POLICY IF EXISTS "Admins full access to classes" ON classes;
CREATE POLICY "Admins full access to classes"
  ON classes
  FOR ALL
  USING (public.is_admin_user());

-- ============================================
-- sections RLS policies
-- ============================================

-- Everyone can read non-archived sections
DROP POLICY IF EXISTS "Users can read sections" ON sections;
CREATE POLICY "Users can read sections"
  ON sections
  FOR SELECT
  USING (NOT archived);

-- Admins full access
DROP POLICY IF EXISTS "Admins full access to sections" ON sections;
CREATE POLICY "Admins full access to sections"
  ON sections
  FOR ALL
  USING (public.is_admin_user());

-- ============================================
-- subjects RLS policies
-- ============================================

-- Everyone can read non-archived subjects
DROP POLICY IF EXISTS "Users can read subjects" ON subjects;
CREATE POLICY "Users can read subjects"
  ON subjects
  FOR SELECT
  USING (NOT archived);

-- Admins full access
DROP POLICY IF EXISTS "Admins full access to subjects" ON subjects;
CREATE POLICY "Admins full access to subjects"
  ON subjects
  FOR ALL
  USING (public.is_admin_user());

-- ============================================
-- class_subjects RLS policies
-- ============================================

-- Everyone can read class_subjects
DROP POLICY IF EXISTS "Users can read class_subjects" ON class_subjects;
CREATE POLICY "Users can read class_subjects"
  ON class_subjects
  FOR SELECT
  USING (true);

-- Admins full access
DROP POLICY IF EXISTS "Admins full access to class_subjects" ON class_subjects;
CREATE POLICY "Admins full access to class_subjects"
  ON class_subjects
  FOR ALL
  USING (public.is_admin_user());

-- ============================================
-- Indexes
-- ============================================
CREATE INDEX IF NOT EXISTS idx_academic_sessions_is_active ON academic_sessions(is_active);
CREATE INDEX IF NOT EXISTS idx_academic_sessions_archived ON academic_sessions(archived);
CREATE INDEX IF NOT EXISTS idx_classes_archived ON classes(archived);
CREATE INDEX IF NOT EXISTS idx_classes_sort_order ON classes(sort_order);
CREATE INDEX IF NOT EXISTS idx_sections_class_id ON sections(class_id);
CREATE INDEX IF NOT EXISTS idx_sections_archived ON sections(archived);
CREATE INDEX IF NOT EXISTS idx_sections_sort_order ON sections(sort_order);
CREATE INDEX IF NOT EXISTS idx_subjects_archived ON subjects(archived);
CREATE INDEX IF NOT EXISTS idx_class_subjects_class_id ON class_subjects(class_id);
CREATE INDEX IF NOT EXISTS idx_class_subjects_subject_id ON class_subjects(subject_id);
CREATE INDEX IF NOT EXISTS idx_class_subjects_session_id ON class_subjects(academic_session_id);

-- ============================================
-- Prevent deleting a class if students are registered
-- ============================================
CREATE OR REPLACE FUNCTION public.prevent_delete_class_with_students()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.students s WHERE s.class_id = OLD.id LIMIT 1
  ) THEN
    RAISE EXCEPTION 'Cannot delete class "%" because students are registered in it.', OLD.name;
  END IF;
  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_delete_class_with_students ON public.classes;
CREATE TRIGGER trg_prevent_delete_class_with_students
  BEFORE DELETE ON public.classes
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_delete_class_with_students();

-- ============================================
-- Prevent deleting a section if students are registered
-- ============================================
CREATE OR REPLACE FUNCTION public.prevent_delete_section_with_students()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.students s WHERE s.section_id = OLD.id LIMIT 1
  ) THEN
    RAISE EXCEPTION 'Cannot delete section "%" because students are registered in it.', OLD.name;
  END IF;
  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_delete_section_with_students ON public.sections;
CREATE TRIGGER trg_prevent_delete_section_with_students
  BEFORE DELETE ON public.sections
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_delete_section_with_students();
