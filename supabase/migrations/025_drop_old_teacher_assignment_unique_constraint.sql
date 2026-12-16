-- Migration: 025_drop_old_teacher_assignment_unique_constraint
-- The original unique constraint on (teacher_id, class_id, section_id, subject_id, academic_session_id)
-- blocks re-assigning a teacher after a previous assignment was ENDED.
-- The partial unique indexes from migration 024 (ACTIVE only) are sufficient.
ALTER TABLE teacher_assignments
  DROP CONSTRAINT IF EXISTS teacher_assignments_teacher_id_class_id_section_id_subject__key;
