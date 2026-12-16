-- Migration: 017_examination_classes_section_not_null
-- Section is mandatory for every examination class entry.
-- Existing data was inspected: no examination_classes rows exist, so no
-- records need manual correction.

ALTER TABLE public.examination_classes
  ALTER COLUMN section_id SET NOT NULL;
