-- Migration: 030_public_students_read
-- Allow anon to read students table (needed for public result page joins)

GRANT SELECT ON public.students TO anon;

DROP POLICY IF EXISTS "Public read students" ON public.students;
CREATE POLICY "Public read students"
  ON public.students
  FOR SELECT
  TO anon
  USING (true);
