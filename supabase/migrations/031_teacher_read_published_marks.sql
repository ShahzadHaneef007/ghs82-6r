-- Migration: 031_teacher_read_published_marks
-- Allow teachers to READ marks even after mark_status reaches PUBLISHED.
-- Before this fix, the "Teachers read assigned marks" RLS policy only
-- permitted SELECT when mark_status was DRAFT, SUBMITTED, or RETURNED.
-- Once an admin published a subject (mark_status = PUBLISHED), the policy
-- returned zero rows to teachers, so the teacher-side My Examinations page
-- showed Entry Status 0/40 and the marks-entry page appeared empty,
-- even though admin-side queries (service role, bypasses RLS) showed the marks.
--
-- Fix: add 'PUBLISHED' to the permitted mark_status array for teacher SELECT.
-- INSERT/UPDATE policies remain unchanged: teachers may still only insert/update
-- when mark_status is DRAFT or RETURNED, so published marks stay read-only
-- for teachers. ADMIN full access is unaffected.

DROP POLICY IF EXISTS "Teachers read assigned marks" ON public.marks;
CREATE POLICY "Teachers read assigned marks"
  ON public.marks
  FOR SELECT
  TO public
  USING (
    public.is_admin_user()
    OR (
      public.is_teacher_assigned_to_examination_subject(examination_subject_id)
      AND EXISTS (
        SELECT 1 FROM public.examination_subjects es
        WHERE es.id = marks.examination_subject_id
          AND es.mark_status IN ('DRAFT', 'SUBMITTED', 'RETURNED', 'PUBLISHED')
      )
    )
  );