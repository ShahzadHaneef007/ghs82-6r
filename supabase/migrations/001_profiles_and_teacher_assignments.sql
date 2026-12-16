-- Migration: 001_profiles_and_teacher_assignments
-- Creates profiles and teacher_assignments tables with RLS policies.

-- Enable extensions
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================
-- Helper function: check if current user is admin
-- SECURITY DEFINER to avoid RLS recursion when querying profiles
-- ============================================
CREATE OR REPLACE FUNCTION public.is_admin_user()
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role text;
BEGIN
  SELECT role INTO v_role
  FROM public.profiles
  WHERE id = auth.uid() AND status = 'ACTIVE';

  RETURN v_role = 'ADMIN';
EXCEPTION WHEN OTHERS THEN
  RETURN false;
END;
$$;

-- ============================================
-- profiles table
-- ============================================
CREATE TABLE IF NOT EXISTS profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  full_name TEXT,
  role TEXT NOT NULL DEFAULT 'TEACHER' CHECK (role IN ('ADMIN', 'TEACHER')),
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'INACTIVE')),
  phone TEXT,
  avatar_url TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- ============================================
-- teacher_assignments table
-- ============================================
CREATE TABLE IF NOT EXISTS teacher_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  class_id UUID,
  section_id UUID,
  subject_id UUID,
  academic_session_id UUID,
  created_at TIMESTAMPTZ DEFAULT now(),
  created_by UUID REFERENCES profiles(id),
  UNIQUE (teacher_id, class_id, section_id, subject_id, academic_session_id)
);

-- ============================================
-- Enable Row Level Security
-- ============================================
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE teacher_assignments ENABLE ROW LEVEL SECURITY;

-- ============================================
-- profiles RLS policies
-- ============================================

-- Users can read their own profile
DROP POLICY IF EXISTS "Users can read own profile" ON profiles;
CREATE POLICY "Users can read own profile"
  ON profiles
  FOR SELECT
  USING (auth.uid() = id);

-- Admins can read all profiles
DROP POLICY IF EXISTS "Admins can read all profiles" ON profiles;
CREATE POLICY "Admins can read all profiles"
  ON profiles
  FOR SELECT
  USING (public.is_admin_user());

-- Admins can insert profiles (server-side only via service role in practice)
DROP POLICY IF EXISTS "Admins can insert profiles" ON profiles;
CREATE POLICY "Admins can insert profiles"
  ON profiles
  FOR INSERT
  WITH CHECK (public.is_admin_user());

-- Admins can update profiles
DROP POLICY IF EXISTS "Admins can update profiles" ON profiles;
CREATE POLICY "Admins can update profiles"
  ON profiles
  FOR UPDATE
  USING (public.is_admin_user());

-- ============================================
-- teacher_assignments RLS policies
-- ============================================

-- Admins full access to teacher_assignments
DROP POLICY IF EXISTS "Admins full access to teacher_assignments" ON teacher_assignments;
CREATE POLICY "Admins full access to teacher_assignments"
  ON teacher_assignments
  FOR ALL
  USING (public.is_admin_user());

-- Teachers can read their own assignments
DROP POLICY IF EXISTS "Teachers read own assignments" ON teacher_assignments;
CREATE POLICY "Teachers read own assignments"
  ON teacher_assignments
  FOR SELECT
  USING (auth.uid() = teacher_id);

-- Teachers cannot insert/update/delete assignments
DROP POLICY IF EXISTS "Teachers cannot modify assignments" ON teacher_assignments;
CREATE POLICY "Teachers cannot modify assignments"
  ON teacher_assignments
  FOR ALL
  USING (false)
  WITH CHECK (false);

-- ============================================
-- Indexes
-- ============================================
CREATE INDEX IF NOT EXISTS idx_profiles_role ON profiles(role);
CREATE INDEX IF NOT EXISTS idx_profiles_status ON profiles(status);
CREATE INDEX IF NOT EXISTS idx_teacher_assignments_teacher ON teacher_assignments(teacher_id);
CREATE INDEX IF NOT EXISTS idx_teacher_assignments_class ON teacher_assignments(class_id);
CREATE INDEX IF NOT EXISTS idx_teacher_assignments_subject ON teacher_assignments(subject_id);
CREATE INDEX IF NOT EXISTS idx_teacher_assignments_session ON teacher_assignments(academic_session_id);
