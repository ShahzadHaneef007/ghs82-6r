-- Migration: 024_attendance_teacher_assignment_subject_optional
-- Attendance teacher assignment should only depend on class + section + session, not subject.
-- Subject is optional (NULL) for attendance assignments.
-- Two separate unique constraints:
--   1. Attendance (subject_id IS NULL): one teacher per class-section-session
--   2. Subject teaching (subject_id IS NOT NULL): one teacher per class-section-subject-session

-- Drop the constraint from migration 023
DROP INDEX IF EXISTS public.teacher_assignments_active_class_section_subject_session_key;

-- Attendance: one active teacher per class-section-session (subject_id IS NULL)
CREATE UNIQUE INDEX IF NOT EXISTS teacher_assignments_attendance_teacher_key
ON public.teacher_assignments (class_id, section_id, academic_session_id)
WHERE status = 'ACTIVE' AND subject_id IS NULL;

-- Subject teaching: one active teacher per class-section-subject-session (subject_id IS NOT NULL)
CREATE UNIQUE INDEX IF NOT EXISTS teacher_assignments_subject_teacher_key
ON public.teacher_assignments (class_id, section_id, subject_id, academic_session_id)
WHERE status = 'ACTIVE' AND subject_id IS NOT NULL;
