-- Migration: 018_examination_teacher_rls_section
-- Tighten teacher RLS policies on examination tables so a teacher can only
-- access examination classes/subjects whose session, class AND section match
-- one of their active teacher_assignments (teacher_id, class_id, section_id,
-- teacher_id, class_id, section_id, subject_id, academic_session_id).
-- ADMIN policies are unchanged.

-- ============================================
-- examinations: teacher SELECT now requires section match via examination_classes
-- ============================================
DROP POLICY IF EXISTS "Teachers read assigned examinations" ON examinations;
CREATE POLICY "Teachers read assigned examinations"
  ON examinations
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1
      FROM examination_classes ec
      JOIN teacher_assignments ta ON (
        ta.teacher_id = auth.uid()
        AND ta.class_id = ec.class_id
        AND ta.section_id = ec.section_id
        AND ta.academic_session_id = examinations.academic_session_id
      )
      WHERE ec.examination_id = examinations.id
    )
  );

-- ============================================
-- examination_classes: teacher SELECT now requires section_id match
-- ============================================
DROP POLICY IF EXISTS "Teachers read assigned examination_classes" ON examination_classes;
CREATE POLICY "Teachers read assigned examination_classes"
  ON examination_classes
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1
      FROM teacher_assignments ta
      WHERE ta.teacher_id = auth.uid()
        AND ta.class_id = examination_classes.class_id
        AND ta.section_id = examination_classes.section_id
        AND ta.academic_session_id = (
          SELECT examinations.academic_session_id
          FROM examinations
          WHERE examinations.id = examination_classes.examination_id
        )
    )
  );

-- ============================================
-- examination_subjects: teacher SELECT now requires section match via examination_classes
-- ============================================
DROP POLICY IF EXISTS "Teachers read assigned examination_subjects" ON examination_subjects;
CREATE POLICY "Teachers read assigned examination_subjects"
  ON examination_subjects
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1
      FROM examination_classes ec
      JOIN teacher_assignments ta ON (
        ta.teacher_id = auth.uid()
        AND ta.class_id = ec.class_id
        AND ta.section_id = ec.section_id
        AND ta.subject_id = examination_subjects.subject_id
        AND ta.academic_session_id = (
          SELECT examinations.academic_session_id
          FROM examinations
          WHERE examinations.id = ec.examination_id
        )
      )
      WHERE ec.examination_id = examination_subjects.examination_id
        AND ec.class_id = examination_subjects.class_id
    )
  );
