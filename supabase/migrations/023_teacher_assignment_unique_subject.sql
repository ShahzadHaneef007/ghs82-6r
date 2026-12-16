-- Migration: 023_teacher_assignment_unique_subject
-- Fix: The original unique constraint (class_id, section_id, academic_session_id) WHERE status='ACTIVE'
-- prevented multiple subject assignments in the same class-section-session.
-- Change to include subject_id so different subjects can have different teachers.

-- Drop old constraint
DROP INDEX IF EXISTS public.teacher_assignments_active_class_section_session_key;

-- Create new constraint including subject_id
CREATE UNIQUE INDEX IF NOT EXISTS teacher_assignments_active_class_section_subject_session_key
ON public.teacher_assignments (class_id, section_id, subject_id, academic_session_id)
WHERE status = 'ACTIVE';
