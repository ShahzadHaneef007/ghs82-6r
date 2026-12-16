-- Migration: 016_attendance_rls_recursion_fix
-- Fixes "infinite recursion detected in policy for relation attendance".
-- The old "Teachers read assigned attendance" policy self-joined the
-- attendance table (FROM attendance a ... WHERE a.id = attendance.id),
-- which Postgres rejects because a policy on a table cannot query that
-- same table. Rewrite the policies to authorize through students +
-- teacher_assignments without referencing the policy's own table.

-- ============================================
-- attendance: SELECT policy (rewrite, no self-reference)
-- ============================================
DROP POLICY IF EXISTS "Teachers read assigned attendance" ON attendance;
CREATE POLICY "Teachers read assigned attendance"
  ON attendance
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1
      FROM students s
      JOIN teacher_assignments ta
        ON ta.teacher_id = auth.uid()
       AND ta.class_id = s.class_id
       AND ta.section_id = s.section_id
       AND ta.academic_session_id = attendance.academic_session_id
       AND ta.status = 'ACTIVE'
      WHERE s.id = attendance.student_id
        AND s.status = 'ACTIVE'
    )
  );

-- ============================================
-- attendance: INSERT policy (restore marked_by check + assignment match)
-- ============================================
DROP POLICY IF EXISTS "Teachers insert assigned attendance" ON attendance;
CREATE POLICY "Teachers insert assigned attendance"
  ON attendance
  FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM students s
      JOIN teacher_assignments ta
        ON ta.teacher_id = auth.uid()
       AND ta.class_id = s.class_id
       AND ta.section_id = s.section_id
       AND ta.academic_session_id = attendance.academic_session_id
       AND ta.status = 'ACTIVE'
      WHERE s.id = attendance.student_id
        AND s.status = 'ACTIVE'
        AND attendance.marked_by = auth.uid()
    )
  );

-- ============================================
-- attendance: UPDATE policy (must also be within the teacher's
-- current assignment; a teacher may only change rows they marked
-- that still belong to their active assignment)
-- ============================================
DROP POLICY IF EXISTS "Teachers update own attendance" ON attendance;
CREATE POLICY "Teachers update own attendance"
  ON attendance
  FOR UPDATE
  USING (
    attendance.marked_by = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM students s
      JOIN teacher_assignments ta
        ON ta.teacher_id = auth.uid()
       AND ta.class_id = s.class_id
       AND ta.section_id = s.section_id
       AND ta.academic_session_id = attendance.academic_session_id
       AND ta.status = 'ACTIVE'
      WHERE s.id = attendance.student_id
        AND s.status = 'ACTIVE'
    )
  )
  WITH CHECK (
    attendance.marked_by = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM students s
      JOIN teacher_assignments ta
        ON ta.teacher_id = auth.uid()
       AND ta.class_id = s.class_id
       AND ta.section_id = s.section_id
       AND ta.academic_session_id = attendance.academic_session_id
       AND ta.status = 'ACTIVE'
      WHERE s.id = attendance.student_id
        AND s.status = 'ACTIVE'
    )
  );

-- ============================================
-- attendance_audit: SELECT policy (add section match + active assignment)
-- ============================================
DROP POLICY IF EXISTS "Teachers read assigned attendance_audit" ON attendance_audit;
CREATE POLICY "Teachers read assigned attendance_audit"
  ON attendance_audit
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1
      FROM students s
      JOIN teacher_assignments ta
        ON ta.teacher_id = auth.uid()
       AND ta.class_id = s.class_id
       AND ta.section_id = s.section_id
       AND ta.academic_session_id = attendance_audit.academic_session_id
       AND ta.status = 'ACTIVE'
      WHERE s.id = attendance_audit.student_id
        AND s.status = 'ACTIVE'
    )
  );

-- ============================================
-- students: teacher SELECT policy (require section match +
-- active assignment so teachers only see assigned class-sections)
-- ============================================
DROP POLICY IF EXISTS "Teachers read assigned students" ON students;
CREATE POLICY "Teachers read assigned students"
  ON students
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM teacher_assignments ta
      WHERE ta.teacher_id = auth.uid()
        AND ta.class_id = students.class_id
        AND ta.section_id = students.section_id
        AND ta.academic_session_id = students.academic_session_id
        AND ta.status = 'ACTIVE'
    )
    AND students.status = 'ACTIVE'
  );

-- ============================================
-- Restrict EXECUTE on the SECURITY DEFINER helper so only
-- the required role (authenticated) can invoke it.
-- ============================================
REVOKE EXECUTE ON FUNCTION public.is_admin_user() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_admin_user() TO authenticated;
