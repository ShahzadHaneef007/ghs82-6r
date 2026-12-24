-- Make examination subjects section-specific so 3A and 3B can have their own
-- subject entries for the same examination/class.
ALTER TABLE examination_subjects
  ADD COLUMN IF NOT EXISTS section_id UUID REFERENCES sections(id);

UPDATE examination_subjects es
SET section_id = (
  SELECT ec.section_id
  FROM examination_classes ec
  JOIN sections s ON s.id = ec.section_id
  WHERE ec.examination_id = es.examination_id
    AND ec.class_id = es.class_id
  ORDER BY ec.created_at, s.name, ec.id
  LIMIT 1
)
WHERE es.section_id IS NULL;

ALTER TABLE examination_subjects
  ALTER COLUMN section_id SET NOT NULL;

ALTER TABLE examination_subjects
  DROP CONSTRAINT IF EXISTS examination_subjects_examination_id_class_id_subject_id_key;

ALTER TABLE examination_subjects
  ADD CONSTRAINT examination_subjects_examination_id_class_id_section_id_subject_id_key
  UNIQUE (examination_id, class_id, section_id, subject_id);

CREATE INDEX IF NOT EXISTS idx_examination_subjects_section_id
  ON examination_subjects(section_id);