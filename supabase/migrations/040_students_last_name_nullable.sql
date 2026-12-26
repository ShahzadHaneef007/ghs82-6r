-- Migration: 040_students_last_name_nullable
-- Allows last_name to be null so students with only a first name can be imported.

ALTER TABLE students ALTER COLUMN last_name DROP NOT NULL;
