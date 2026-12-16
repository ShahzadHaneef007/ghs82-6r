-- Migration: 012_teacher_assignment_history
-- Add status, effective dating, and change-tracking columns to teacher_assignments.

ALTER TABLE teacher_assignments
  ADD COLUMN status text NOT NULL DEFAULT 'ACTIVE';

ALTER TABLE teacher_assignments
  ADD COLUMN effective_start_date timestamp with time zone NOT NULL DEFAULT now();

ALTER TABLE teacher_assignments
  ADD COLUMN effective_end_date timestamp with time zone;

ALTER TABLE teacher_assignments
  ADD COLUMN change_reason text;

ALTER TABLE teacher_assignments
  ADD COLUMN changed_by uuid REFERENCES profiles(id);

ALTER TABLE teacher_assignments
  ADD COLUMN change_date timestamp with time zone DEFAULT now();

ALTER TABLE teacher_assignments
  ADD CONSTRAINT teacher_assignments_status_check
  CHECK (status IN ('ACTIVE', 'ENDED'));

UPDATE teacher_assignments SET effective_start_date = created_at;
