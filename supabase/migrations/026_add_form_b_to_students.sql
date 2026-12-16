-- Migration: 026_add_form_b_to_students
-- Add Form-B (B-Form/ID document reference) column to students table
ALTER TABLE students
  ADD COLUMN IF NOT EXISTS form_b TEXT;

CREATE INDEX IF NOT EXISTS idx_students_form_b ON students(form_b);
