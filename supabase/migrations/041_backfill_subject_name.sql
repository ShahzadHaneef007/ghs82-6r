-- Migration: 030_backfill_subject_name
-- Backfill subject_name on examination_subject_result rows that were
-- published before the column existed or before it was populated.
-- Joins examination_subjects -> subjects to recover the subject name.

UPDATE public.examination_subject_result esr
SET subject_name = s.name
FROM public.examination_subjects es
JOIN public.subjects s ON s.id = es.subject_id
WHERE esr.examination_subject_id = es.id
  AND (esr.subject_name IS NULL OR esr.subject_name = '');
