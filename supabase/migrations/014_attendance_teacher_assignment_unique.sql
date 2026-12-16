-- Migration: 014_attendance_teacher_assignment_unique
-- Enforce exactly one responsible attendance teacher per class-section per academic session.
-- Only ACTIVE assignments count; ENDED (historical) assignments do not block reuse.

CREATE UNIQUE INDEX teacher_assignments_active_class_section_session_key
  ON teacher_assignments (class_id, section_id, academic_session_id)
  WHERE status = 'ACTIVE';
