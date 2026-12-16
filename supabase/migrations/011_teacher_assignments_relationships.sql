-- Migration: 011_teacher_assignments_relationships
-- Add missing foreign keys on teacher_assignments so the Supabase
-- relationship hints in listTeacherAssignments resolve correctly.

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'teacher_assignments_class_id_fkey'
  ) THEN
    ALTER TABLE teacher_assignments
      ADD CONSTRAINT teacher_assignments_class_id_fkey
      FOREIGN KEY (class_id) REFERENCES classes(id) ON DELETE SET NULL;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'teacher_assignments_section_id_fkey'
  ) THEN
    ALTER TABLE teacher_assignments
      ADD CONSTRAINT teacher_assignments_section_id_fkey
      FOREIGN KEY (section_id) REFERENCES sections(id) ON DELETE SET NULL;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'teacher_assignments_subject_id_fkey'
  ) THEN
    ALTER TABLE teacher_assignments
      ADD CONSTRAINT teacher_assignments_subject_id_fkey
      FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE SET NULL;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'teacher_assignments_academic_session_id_fkey'
  ) THEN
    ALTER TABLE teacher_assignments
      ADD CONSTRAINT teacher_assignments_academic_session_id_fkey
      FOREIGN KEY (academic_session_id) REFERENCES academic_sessions(id) ON DELETE SET NULL;
  END IF;
END $$;
