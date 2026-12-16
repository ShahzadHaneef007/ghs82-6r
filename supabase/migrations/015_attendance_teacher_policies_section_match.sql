-- Migration: 015_attendance_teacher_policies_section_match
-- Tighten teacher RLS policies on attendance so a teacher can only see/insert
-- attendance for students in their assigned class-section for the session.

DROP POLICY IF EXISTS "Teachers read assigned attendance" ON attendance;
CREATE POLICY "Teachers read assigned attendance"
  ON attendance
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM attendance a
      JOIN students s ON s.id = a.student_id
      JOIN teacher_assignments ta ON ta.teacher_id = auth.uid()
        AND ta.class_id = s.class_id
        AND ta.section_id = s.section_id
        AND ta.academic_session_id = a.academic_session_id
      WHERE a.id = attendance.id
    )
  );

DROP POLICY IF EXISTS "Teachers insert assigned attendance" ON attendance;
CREATE POLICY "Teachers insert assigned attendance"
  ON attendance
  FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM students s
      JOIN teacher_assignments ta ON ta.teacher_id = auth.uid()
        AND ta.class_id = s.class_id
        AND ta.section_id = s.section_id
        AND ta.academic_session_id = attendance.academic_session_id
      WHERE s.id = attendance.student_id
    )
  );
