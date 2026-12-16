-- Migration: 013_class_section_enforcement
-- Enforce that every section belongs to exactly one class (already enforced by
-- sections.class_id NOT NULL + unique(class_id, name)) and that students and
-- teacher assignments reference a valid class-section combination.

CREATE UNIQUE INDEX sections_class_id_id_key ON sections(class_id, id);

ALTER TABLE students ALTER COLUMN class_id SET NOT NULL;
ALTER TABLE students ALTER COLUMN section_id SET NOT NULL;

ALTER TABLE students
  ADD CONSTRAINT students_class_id_section_id_fkey
  FOREIGN KEY (class_id, section_id)
  REFERENCES sections(class_id, id);

ALTER TABLE teacher_assignments ALTER COLUMN class_id SET NOT NULL;
ALTER TABLE teacher_assignments ALTER COLUMN section_id SET NOT NULL;

ALTER TABLE teacher_assignments
  ADD CONSTRAINT teacher_assignments_class_id_section_id_fkey
  FOREIGN KEY (class_id, section_id)
  REFERENCES sections(class_id, id);
