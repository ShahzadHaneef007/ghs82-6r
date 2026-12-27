-- Migration: 043_class_subjects_section
-- Add section-level subject assignment to class_subjects while preserving
-- existing class-wide assignments (section_id NULL).

ALTER TABLE public.class_subjects
  ADD COLUMN IF NOT EXISTS section_id UUID REFERENCES public.sections(id) ON DELETE CASCADE;

-- Replace the old unique constraint with a section-aware one.
ALTER TABLE public.class_subjects
  DROP CONSTRAINT IF EXISTS class_subjects_class_id_subject_id_academic_session_id_key;

ALTER TABLE public.class_subjects
  ADD CONSTRAINT class_subjects_class_subject_session_section_key
  UNIQUE (class_id, subject_id, academic_session_id, section_id);

CREATE INDEX IF NOT EXISTS idx_class_subjects_section_id
  ON public.class_subjects(section_id);

-- Replicate existing class-wide assignments to every section of that class,
-- keeping the original row (section_id NULL) as a class-wide fallback.
INSERT INTO public.class_subjects (class_id, subject_id, academic_session_id, section_id, created_at)
SELECT cs.class_id, cs.subject_id, cs.academic_session_id, s.id, cs.created_at
FROM public.class_subjects cs
JOIN public.sections s ON s.class_id = cs.class_id AND s.archived = false
WHERE cs.section_id IS NULL
  AND NOT EXISTS (
    SELECT 1 FROM public.class_subjects cs2
    WHERE cs2.class_id = cs.class_id
      AND cs2.subject_id = cs.subject_id
      AND cs2.academic_session_id IS NOT DISTINCT FROM cs.academic_session_id
      AND cs2.section_id = s.id
  );
