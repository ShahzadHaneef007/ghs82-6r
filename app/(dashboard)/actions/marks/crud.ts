"use server";

import { createClient } from "@/lib/supabase/server";
import { resolveEligibleStudentIds } from "@/lib/marks/eligibility";
import { revalidatePath, unstable_noStore as noStore } from "next/cache";

export interface MarkEntryRow {
  id: string;
  examination_subject_id: string;
  student_id: string;
  obtained_marks: number | null;
  is_absent: boolean;
  entered_by: string | null;
  created_at: string;
  updated_at: string;
  student_name?: string | null;
  roll_number?: string | null;
  father_name?: string | null;
  sis_student_id?: string | null;
}

export interface MarkEntryInput {
  examination_subject_id: string;
  student_id: string;
  obtained_marks: number | null;
  is_absent: boolean;
}

export interface MarkEntryWithStudent extends MarkEntryInput {
  student_name: string;
  roll_number: string | null;
  father_name: string | null;
  sis_student_id: string | null;
}

interface MarkRowWithRelations {
  id: string;
  examination_subject_id: string;
  student_id: string;
  obtained_marks: number | null;
  is_absent: boolean;
  entered_by: string | null;
  created_at: string;
  updated_at: string;
  students?: { id: string; first_name: string | null; last_name: string | null; father_name: string | null; roll_number: string | null; sis_student_id: string | null }[] | null;
}

async function countEnteredMarks(
  supabase: NonNullable<ReturnType<typeof createClient>>,
  examinationSubjectId: string,
  eligibleIds: string[],
): Promise<number> {
  if (eligibleIds.length === 0) return 0;
  const { data: marks } = await supabase
    .from("marks")
    .select("obtained_marks, is_absent")
    .eq("examination_subject_id", examinationSubjectId)
    .in("student_id", eligibleIds);
  return (marks || []).filter((m) => {
    const r = m as Record<string, unknown>;
    return Boolean(r.is_absent) || r.obtained_marks !== null;
  }).length;
}

/**
 * Get students with their existing marks for a given examination subject.
 * Used for the marks entry form.
 */
export async function getStudentsForMarkEntry({
  examinationSubjectId,
}: {
  examinationSubjectId: string;
}): Promise<{
  students: MarkEntryWithStudent[];
  error: string | null;
  examinationSubject?: {
    id: string;
    class_id: string;
    subject_id: string;
    maximum_marks: number;
    passing_marks: number;
    examination_id: string;
    examination_title: string | null;
    session_name: string | null;
    class_name: string | null;
    section_name: string | null;
    subject_name: string | null;
  } | null;
}> {
  noStore();
  const supabase = createClient();

  if (!supabase) {
    return { students: [], error: "Supabase is not configured." };
  }

  // Get the examination subject details
  const { data: examSubject, error: esError } = await supabase
    .from("examination_subjects")
    .select(
      `
      id,
      examination_id,
      class_id,
      section_id,
      subject_id,
      maximum_marks,
      passing_marks,
      examinations!examination_subjects_examination_id_fkey (
        title,
        academic_session_id,
        academic_sessions!examinations_academic_session_id_fkey (name)
      ),
      subjects!examination_subjects_subject_id_fkey (name),
      classes!examination_subjects_class_id_fkey (name),
      sections!examination_subjects_section_id_fkey (name)
    `)
    .eq("id", examinationSubjectId)
    .single();

  if (esError || !examSubject) {
    return { students: [], error: "Examination subject not found.", examinationSubject: null };
  }

  // Get the examination's academic session
  const { data: examinationData, error: examError } = await supabase
    .from("examinations")
    .select("academic_session_id")
    .eq("id", examSubject.examination_id)
    .single();

  if (examError || !examinationData) {
    return { students: [], error: "Examination not found.", examinationSubject: null };
  }

  const academicSessionId = examinationData.academic_session_id;
  const sectionId = String((examSubject as Record<string, unknown>).section_id || "") || null;

  // Get all students for this exact class-section and session (exclude archived/voided)
  let studentQuery = supabase
    .from("students")
    .select("id, roll_number, first_name, last_name, father_name, sis_student_id, class_id, section_id, academic_session_id")
    .eq("class_id", examSubject.class_id)
    .eq("academic_session_id", academicSessionId)
    .eq("status", "ACTIVE");

  if (sectionId) {
    studentQuery = studentQuery.eq("section_id", sectionId);
  }

  const { data: students, error: studentError } = await studentQuery;

  if (studentError) {
    return { students: [], error: studentError.message };
  }

  // Helper: numeric-aware roll number comparison (nulls last)
  const compareRollNumbers = (a: string | null | undefined, b: string | null | undefined): number => {
    if (!a && !b) return 0;
    if (!a) return 1;
    if (!b) return -1;
    const na = parseInt(a, 10);
    const nb = parseInt(b, 10);
    if (!Number.isNaN(na) && !Number.isNaN(nb) && na !== nb) return na - nb;
    return a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
  };

  // Filter students by effective subject eligibility
  // Effective subjects = class subjects + student ADD - student EXCLUDE
  // Check if this subject is assigned to the class
  const { data: classSubject } = await supabase
    .from("class_subjects")
    .select("id")
    .eq("class_id", examSubject.class_id)
    .eq("subject_id", examSubject.subject_id)
    .eq("academic_session_id", academicSessionId)
    .maybeSingle();

  const classHasSubject = !!classSubject;

  // Get student-specific assignments for this subject in this session
  const studentIds = (students || []).map((s) => (s as Record<string, unknown>).id as string);
  const { data: studentAssignments } = await supabase
    .from("student_subject_assignments")
    .select("student_id, assignment_type")
    .eq("subject_id", examSubject.subject_id)
    .eq("academic_session_id", academicSessionId)
    .eq("is_active", true)
    .in("student_id", studentIds.length > 0 ? studentIds : ["00000000-0000-0000-0000-000000000000"]);

  const assignmentMap = new Map<string, string>();
  (studentAssignments || []).forEach((a) => {
    const r = a as Record<string, unknown>;
    assignmentMap.set(String(r.student_id), String(r.assignment_type));
  });

  // Filter: student is eligible if:
  // - class has subject AND student doesn't have EXCLUDE for it, OR
  // - student has ADD for it
  // Collect students who already have marks for this examination subject
  const { data: existingMarkRows } = await supabase
    .from("marks")
    .select("student_id")
    .eq("examination_subject_id", examinationSubjectId);
  const studentsWithMarks = new Set((existingMarkRows || []).map((m) => String((m as Record<string, unknown>).student_id)));

  const eligibleStudents = (students || []).filter((s) => {
    const st = s as Record<string, unknown>;
    const sid = String(st.id);
    const assignmentType = assignmentMap.get(sid);
    if (assignmentType === "EXCLUDE") return false;
    if (assignmentType === "ADD") return true;
    if (studentsWithMarks.has(sid)) return true;
    // No student-specific assignment - eligible only if class has the subject
    return classHasSubject;
  });

  // Sort eligible students by roll number ascending (numeric-aware)
  eligibleStudents.sort((a, b) => {
    const stA = a as Record<string, unknown>;
    const stB = b as Record<string, unknown>;
    return compareRollNumbers(
      (stA.roll_number as string | null) || null,
      (stB.roll_number as string | null) || null
    );
  });

  const marksMap = new Map<string, { obtained_marks: number | null; is_absent: boolean }>();
  if (eligibleStudents.length > 0) {
    const eligibleStudentIds = eligibleStudents.map((s) => (s as Record<string, unknown>).id as string);
    const { data: marks, error: marksError } = await supabase
      .from("marks")
      .select("student_id, obtained_marks, is_absent")
      .eq("examination_subject_id", examinationSubjectId)
      .in("student_id", eligibleStudentIds);

    if (marksError) {
      return { students: [], error: marksError.message };
    }

    (marks || []).forEach((m) => {
      const mark = m as Record<string, unknown>;
      marksMap.set(String(mark.student_id), {
        obtained_marks: (mark.obtained_marks as number | null) ?? null,
        is_absent: (mark.is_absent as boolean) ?? false,
      });
    });
  }

  const result: MarkEntryWithStudent[] = eligibleStudents.map((s) => {
    const st = s as Record<string, unknown>;
    const studentId = String(st.id || "");
    const mark = marksMap.get(studentId);
    return {
      examination_subject_id: examinationSubjectId,
      student_id: studentId,
      obtained_marks: mark?.obtained_marks ?? null,
      is_absent: mark?.is_absent ?? false,
      student_name: `${String(st.first_name || "")} ${String(st.last_name || "")}`.trim(),
      roll_number: (st.roll_number as string | null) || null,
      father_name: (st.father_name as string | null) || null,
      sis_student_id: (st.sis_student_id as string | null) || null,
    };
  });

  return {
    students: result,
    error: null,
    examinationSubject: {
      id: examSubject.id,
      examination_id: examSubject.examination_id,
      class_id: examSubject.class_id,
      subject_id: examSubject.subject_id,
      maximum_marks: examSubject.maximum_marks,
      passing_marks: examSubject.passing_marks,
      examination_title: (() => {
        const exams = examSubject.examinations as Record<string, unknown>[] | Record<string, unknown> | null;
        const arr = Array.isArray(exams) ? exams : exams ? [exams] : null;
        const first = arr && arr.length > 0 ? arr[0] : null;
        return first ? String(first.title || "") : null;
      })(),
      session_name: (() => {
        const exams = examSubject.examinations as Record<string, unknown>[] | Record<string, unknown> | null;
        const examsArr = Array.isArray(exams) ? exams : exams ? [exams] : null;
        const first = examsArr && examsArr.length > 0 ? examsArr[0] : null;
        if (!first) return null;
        const sessions = first.academic_sessions as Record<string, unknown>[] | Record<string, unknown> | null;
        const sessionsArr = Array.isArray(sessions) ? sessions : sessions ? [sessions] : null;
        const sessionFirst = sessionsArr && sessionsArr.length > 0 ? sessionsArr[0] : null;
        return sessionFirst ? String(sessionFirst.name || "") : null;
      })(),
      class_name: (() => {
        const classes = examSubject.classes as Record<string, unknown>[] | Record<string, unknown> | null;
        const arr = Array.isArray(classes) ? classes : classes ? [classes] : null;
        const first = arr && arr.length > 0 ? arr[0] : null;
        return first ? String(first.name || "") : null;
      })(),
      section_name: (() => {
        const sections = examSubject.sections as Record<string, unknown>[] | Record<string, unknown> | null;
        const arr = Array.isArray(sections) ? sections : sections ? [sections] : null;
        const first = arr && arr.length > 0 ? arr[0] : null;
        return first ? String(first.name || "") : null;
      })(),
      subject_name: (() => {
        const subjects = examSubject.subjects as Record<string, unknown>[] | Record<string, unknown> | null;
        const arr = Array.isArray(subjects) ? subjects : subjects ? [subjects] : null;
        const first = arr && arr.length > 0 ? arr[0] : null;
        return first ? String(first.name || "") : null;
      })(),
    },
  };
}

/**
 * Batch create or update marks for multiple students.
 */
export async function batchSaveMarks(
  marks: MarkEntryInput[],
  enteredBy?: string,
): Promise<{ success: boolean; error?: string; savedCount?: number }> {
  const supabase = createClient();

  if (!supabase) {
    return { success: false, error: "Supabase is not configured." };
  }

  // Resolve the authenticated user's ID if not provided explicitly
  let resolvedEnteredBy = enteredBy;
  if (!resolvedEnteredBy) {
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();
    if (authError || !user) {
      return { success: false, error: "Authentication required." };
    }
    resolvedEnteredBy = user.id;
  }

  if (marks.length === 0) {
    return { success: false, error: "No marks to save." };
  }

  // All marks must belong to the same examination subject
  const examinationSubjectId = marks[0].examination_subject_id;

  // Fetch maximum marks for validation
  const { data: examSubject, error: esError } = await supabase
    .from("examination_subjects")
    .select("id, maximum_marks, examination_id, class_id, section_id, subject_id")
    .eq("id", examinationSubjectId)
    .single();

  if (esError || !examSubject) {
    return { success: false, error: "Examination subject not found." };
  }

  const maximumMarks = examSubject.maximum_marks as number;

  // Server-side authorization: verify teacher assignment matches
  const {
    data: { user: authUser },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !authUser) {
    return { success: false, error: "Authentication required." };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, role")
    .eq("id", authUser.id)
    .single();

  if (profile?.role !== "ADMIN") {
    // TEACHER: verify assignment matches examination subject's class, subject, session
    const { data: examination } = await supabase
      .from("examinations")
      .select("academic_session_id")
      .eq("id", examSubject.examination_id)
      .single();

    if (!examination) {
      return { success: false, error: "Examination not found." };
    }

    // Get section from the examination subject itself
    const sectionId = String((examSubject as Record<string, unknown>).section_id || "") || null;

    // Fetch teacher assignments for this teacher/class/subject/session (section may be null in DB)
    const { data: assignments } = await supabase
      .from("teacher_assignments")
      .select("section_id")
      .eq("teacher_id", authUser.id)
      .eq("class_id", examSubject.class_id)
      .eq("subject_id", examSubject.subject_id)
      .eq("academic_session_id", examination.academic_session_id);

    const hasAssignment = (assignments || []).some((a) => {
      const aSection = String((a as Record<string, unknown>).section_id || "") || null;
      return aSection === sectionId;
    });

    if (!hasAssignment) {
      return {
        success: false,
        error: "You are not authorized to enter marks for this subject and class-section.",
      };
    }
  }

  // Validate: obtained_marks must be non-negative and not exceed maximum
  for (const mark of marks) {
    if (!mark.is_absent && mark.obtained_marks !== null) {
      if (mark.obtained_marks < 0) {
        return {
          success: false,
          error: `Obtained marks cannot be negative for student ${mark.student_id}.`,
        };
      }
      if (mark.obtained_marks > maximumMarks) {
        const { data: offender } = await supabase
          .from("students")
          .select("first_name, last_name, roll_number")
          .eq("id", mark.student_id)
          .maybeSingle();
        const o = offender as Record<string, unknown> | null;
        const label = o
          ? `${o.roll_number ? `Roll ${String(o.roll_number)} ` : ""}${String(o.first_name || "")} ${String(o.last_name || "")}`.trim()
          : mark.student_id;
        return {
          success: false,
          error: `Obtained marks (${mark.obtained_marks}) cannot exceed maximum marks (${maximumMarks}) for ${label}.`,
        };
      }
    }
  }

  // Check mark_status: teachers cannot edit APPROVED or PUBLISHED marks.
  // ADMIN can always correct (bypasses this check via RLS + server-side role check above).
  const isAdmin = profile?.role === "ADMIN";
  if (!isAdmin) {
    const { data: examSubjectStatus, error: esStatusError } = await supabase
      .from("examination_subjects")
      .select("mark_status")
      .eq("id", examinationSubjectId)
      .single();

    if (esStatusError || !examSubjectStatus) {
      return { success: false, error: "Examination subject not found." };
    }

    const currentStatus = (examSubjectStatus as Record<string, unknown>).mark_status as string | null;
    if (currentStatus === "APPROVED" || currentStatus === "PUBLISHED") {
      return {
        success: false,
        error: `Cannot edit marks that are ${currentStatus.toLowerCase()}. Only an administrator can modify ${currentStatus.toLowerCase()} marks.`,
      };
    }
    if (currentStatus === "SUBMITTED") {
      return {
        success: false,
        error: "Cannot edit marks that have been submitted for review. Wait for admin approval or return.",
      };
    }
  }

  const now = new Date().toISOString();

  const seenMarks = new Set<string>();
  const uniqueMarks: MarkEntryInput[] = [];
  for (const m of marks) {
    const key = `${m.examination_subject_id}|${m.student_id}`;
    if (seenMarks.has(key)) continue;
    seenMarks.add(key);
    uniqueMarks.push(m);
  }

  const { error } = await supabase
    .from("marks")
    .upsert(
      uniqueMarks.map((m) => ({
        examination_subject_id: m.examination_subject_id,
        student_id: m.student_id,
        obtained_marks: m.obtained_marks,
        is_absent: m.is_absent,
        entered_by: resolvedEnteredBy,
        updated_at: now,
      })),
      {
        onConflict: "examination_subject_id, student_id",
      },
    );

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath(`/marks/entry/${examinationSubjectId}`);

  return { success: true, savedCount: uniqueMarks.length };
}

/**
 * Get marks summary for an examination subject (how many students have marks entered).
 */
export async function getMarksSummary({
  examinationSubjectId,
}: {
  examinationSubjectId: string;
}): Promise<{
  totalStudents: number;
  marksEntered: number;
  marksPending: number;
  error: string | null;
}> {
  noStore();
  const supabase = createClient();

  if (!supabase) {
    return { totalStudents: 0, marksEntered: 0, marksPending: 0, error: "Supabase is not configured." };
  }

  // Count students in the class
  const { data: examSubject, error: esError } = await supabase
    .from("examination_subjects")
    .select(
      `
      class_id,
      section_id,
      subject_id,
      examinations!examination_subjects_examination_id_fkey (
        academic_session_id
      )
    `)
    .eq("id", examinationSubjectId)
    .single();

  if (esError || !examSubject) {
    return { totalStudents: 0, marksEntered: 0, marksPending: 0, error: "Examination subject not found." };
  }

  const examination = (examSubject as Record<string, unknown>).examinations as Record<string, unknown> | null;
  const academicSessionId = examination?.academic_session_id as string | null;
  const classId = String((examSubject as Record<string, unknown>).class_id);
  const sectionId =
    String((examSubject as Record<string, unknown>).section_id || "") || null;

  // Total = students eligible for THIS subject (effective subjects), not the
  // whole class-section: e.g. Ethics students are not counted for Islamiat.
  const { ids: eligibleIds, error: eligibleError } = await resolveEligibleStudentIds(
    supabase,
    {
      classId,
      sectionId,
      academicSessionId,
      subjectId: String((examSubject as Record<string, unknown>).subject_id),
    },
  );
  if (eligibleError) {
    return { totalStudents: 0, marksEntered: 0, marksPending: 0, error: eligibleError };
  }

  let effectiveIds = eligibleIds;
  if (effectiveIds.length === 0) {
    const { data: markRows } = await supabase
      .from("marks")
      .select("student_id")
      .eq("examination_subject_id", examinationSubjectId);
    effectiveIds = Array.from(new Set((markRows || []).map((m) => String((m as Record<string, unknown>).student_id))));
  }
  const totalStudents = Math.max(eligibleIds.length, effectiveIds.length);
  const marksEntered = await countEnteredMarks(supabase, examinationSubjectId, effectiveIds);

  return {
    totalStudents,
    marksEntered,
    marksPending: Math.max(0, totalStudents - marksEntered),
    error: null,
  };
}

/**
 * Teacher submits draft marks for ADMIN review.
 * Requires mark_status to be DRAFT or RETURNED.
 */
export async function submitMarks({
  examinationSubjectId,
  submittedBy,
}: {
  examinationSubjectId: string;
  submittedBy: string;
}): Promise<{ success: boolean; error?: string }> {
  const supabase = createClient();

  if (!supabase) {
    return { success: false, error: "Supabase is not configured." };
  }

  // Resolve authenticated user
  const {
    data: { user: authUser },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !authUser) {
    return { success: false, error: "Authentication required." };
  }

  // Verify the user is a TEACHER (not ADMIN)
  const { data: profile } = await supabase
    .from("profiles")
    .select("id, role")
    .eq("id", authUser.id)
    .single();

  if (!profile || profile.role !== "TEACHER") {
    return { success: false, error: "Only teachers can submit marks for review." };
  }

  // Fetch the examination subject with its examination for session
  const { data: examSubject, error: esError } = await supabase
    .from("examination_subjects")
    .select(
      `
      id,
      examination_id,
      class_id,
      section_id,
      subject_id,
      mark_status,
      examinations!examination_subjects_examination_id_fkey (
        academic_session_id
      )
    `)
    .eq("id", examinationSubjectId)
    .single();

  if (esError || !examSubject) {
    return { success: false, error: "Examination subject not found." };
  }

  const es = examSubject as Record<string, unknown>;
  const examinations = es.examinations as Record<string, unknown> | null;
  const academicSessionId = examinations?.academic_session_id as string | null;
  const currentStatus = (es.mark_status as string | null) || "DRAFT";

  // Only DRAFT or RETURNED can be submitted
  if (currentStatus !== "DRAFT" && currentStatus !== "RETURNED") {
    return {
      success: false,
      error: `Cannot submit marks with status "${currentStatus}". Marks must be in DRAFT or RETURNED state.`,
    };
  }

  // Verify teacher assignment matches (section comes from the subject row)
  const sectionId = String((es as Record<string, unknown>).section_id || "") || null;

  let assignmentQuery = supabase
    .from("teacher_assignments")
    .select("id")
    .eq("teacher_id", authUser.id)
    .eq("class_id", es.class_id as string)
    .eq("subject_id", es.subject_id as string)
    .eq("academic_session_id", academicSessionId || "")
    .eq("status", "ACTIVE");

  if (sectionId) {
    assignmentQuery = assignmentQuery.eq("section_id", sectionId);
  } else {
    assignmentQuery = assignmentQuery.is("section_id", null);
  }

  const { data: assignment } = await assignmentQuery.maybeSingle();

  if (!assignment) {
    return {
      success: false,
      error: "You are not assigned to teach this subject for this class-section and session.",
    };
  }

  // Check completeness: every eligible student in the class-section must have a mark entered
  // Eligibility = effective subjects (class subjects + student ADD - student EXCLUDE)
  const { ids: eligibleStudentIds, error: eligibleError } = await resolveEligibleStudentIds(
    supabase,
    {
      classId: es.class_id as string,
      sectionId,
      academicSessionId,
      subjectId: es.subject_id as string,
    },
  );
  if (eligibleError) {
    return { success: false, error: eligibleError };
  }

  let effectiveStudentIds = eligibleStudentIds;
  if (effectiveStudentIds.length === 0) {
    const { data: markRows } = await supabase
      .from("marks")
      .select("student_id")
      .eq("examination_subject_id", examinationSubjectId);
    effectiveStudentIds = Array.from(new Set((markRows || []).map((m) => String((m as Record<string, unknown>).student_id))));
  }

  let pendingCount = 0;
  if (effectiveStudentIds.length > 0) {
    const { data: marks, error: marksError } = await supabase
      .from("marks")
      .select("student_id, obtained_marks, is_absent")
      .eq("examination_subject_id", examinationSubjectId)
      .in("student_id", effectiveStudentIds);

    if (marksError) {
      return { success: false, error: marksError.message };
    }

    const enteredStudentIds = new Set(
      (marks || [])
        .filter((m) => {
          const r = m as Record<string, unknown>;
          return Boolean(r.is_absent) || r.obtained_marks !== null;
        })
        .map((m) => String((m as Record<string, unknown>).student_id)),
    );

    pendingCount = effectiveStudentIds.filter(
      (sid) => !enteredStudentIds.has(String(sid)),
    ).length;
  }

  if (pendingCount > 0 || effectiveStudentIds.length === 0) {
    return {
      success: false,
      error: effectiveStudentIds.length === 0
        ? "All students must have marks entered before submission. Please complete mark entry for every student."
        : `${pendingCount} of ${effectiveStudentIds.length} eligible student(s) still have pending marks (no marks entered and not marked absent). Complete mark entry for every student before submission. Entered marks are kept — pending students are highlighted in the entry form.`,
    };
  }

  const now = new Date().toISOString();

  // Update the examination subject status to SUBMITTED
  const { error: updateError } = await supabase
    .from("examination_subjects")
    .update({
      mark_status: "SUBMITTED",
      submitted_by: submittedBy || authUser.id,
      submitted_at: now,
    })
    .eq("id", examinationSubjectId);

  if (updateError) {
    return { success: false, error: updateError.message };
  }

  // Record workflow history
  await supabase.from("marks_workflow_history").insert({
    examination_subject_id: examinationSubjectId,
    from_status: currentStatus,
    to_status: "SUBMITTED",
    changed_by: authUser.id,
    change_reason: "Teacher submitted marks for admin review.",
    changed_at: now,
  });

  revalidatePath("/examinations/my");
  revalidatePath(`/marks/entry/${examinationSubjectId}`);
  revalidatePath("/examinations/approval");
  return { success: true };
}

/**
 * ADMIN returns submitted marks to the teacher with a required correction reason.
 * Requires mark_status to be SUBMITTED.
 */
export async function returnMarks({
  examinationSubjectId,
  reason,
  returnedBy,
}: {
  examinationSubjectId: string;
  reason: string;
  returnedBy: string;
}): Promise<{ success: boolean; error?: string }> {
  const supabase = createClient();

  if (!supabase) {
    return { success: false, error: "Supabase is not configured." };
  }

  // Verify ADMIN role
  const {
    data: { user: authUser },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !authUser) {
    return { success: false, error: "Authentication required." };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, role")
    .eq("id", authUser.id)
    .single();

  if (!profile || profile.role !== "ADMIN") {
    return { success: false, error: "Only administrators can return marks." };
  }

  if (!reason || reason.trim().length === 0) {
    return { success: false, error: "A correction reason is required when returning marks." };
  }

  // Fetch the examination subject
  const { data: examSubject, error: esError } = await supabase
    .from("examination_subjects")
    .select("id, mark_status")
    .eq("id", examinationSubjectId)
    .single();

  if (esError || !examSubject) {
    return { success: false, error: "Examination subject not found." };
  }

  const es = examSubject as Record<string, unknown>;
  const currentStatus = (es.mark_status as string | null) || "DRAFT";

  if (currentStatus !== "SUBMITTED") {
    return {
      success: false,
      error: `Cannot return marks with status "${currentStatus}". Marks must be in SUBMITTED state.`,
    };
  }

  const now = new Date().toISOString();

  // Update status to RETURNED
  const { error: updateError } = await supabase
    .from("examination_subjects")
    .update({
      mark_status: "RETURNED",
      returned_by: returnedBy || authUser.id,
      returned_at: now,
      return_reason: reason.trim(),
    })
    .eq("id", examinationSubjectId);

  if (updateError) {
    return { success: false, error: updateError.message };
  }

  // Record workflow history
  await supabase.from("marks_workflow_history").insert({
    examination_subject_id: examinationSubjectId,
    from_status: currentStatus,
    to_status: "RETURNED",
    changed_by: authUser.id,
    change_reason: reason.trim(),
    changed_at: now,
  });

  revalidatePath("/examinations/my");
  revalidatePath(`/marks/entry/${examinationSubjectId}`);
  return { success: true };
}

/**
 * ADMIN approves submitted marks.
 * Requires mark_status to be SUBMITTED.
 */
export async function approveMarks({
  examinationSubjectId,
  approvedBy,
}: {
  examinationSubjectId: string;
  approvedBy: string;
}): Promise<{ success: boolean; error?: string }> {
  const supabase = createClient();

  if (!supabase) {
    return { success: false, error: "Supabase is not configured." };
  }

  // Verify ADMIN role
  const {
    data: { user: authUser },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !authUser) {
    return { success: false, error: "Authentication required." };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, role")
    .eq("id", authUser.id)
    .single();

  if (!profile || profile.role !== "ADMIN") {
    return { success: false, error: "Only administrators can approve marks." };
  }

  // Fetch the examination subject with student count
  const { data: examSubject, error: esError } = await supabase
    .from("examination_subjects")
    .select(
      `
      id,
      mark_status,
      class_id,
      section_id,
      subject_id,
      examination_id,
      examinations!examination_subjects_examination_id_fkey (
        academic_session_id
      )
    `)
    .eq("id", examinationSubjectId)
    .single();

  if (esError || !examSubject) {
    return { success: false, error: "Examination subject not found." };
  }

   const es = examSubject as Record<string, unknown>;
   const examinations = es.examinations as Record<string, unknown> | null;
   const academicSessionId = examinations?.academic_session_id as string | null;
   const classId = es.class_id as string;
   const currentStatus = (es.mark_status as string | null) || "DRAFT";

   if (currentStatus !== "SUBMITTED") {
     return {
       success: false,
       error: `Cannot approve marks with status "${currentStatus}". Marks must be in SUBMITTED state.`,
     };
   }

  // Get section from the examination subject itself
  const sectionId = String((es as Record<string, unknown>).section_id || "") || null;

   // Verify completeness: every ELIGIBLE student must have a mark.
   // Eligibility = effective subjects (class subjects + ADD - EXCLUDE), so
   // e.g. a student excluded from Islamiat (taking Ethics instead) is not
   // counted as pending for Islamiat.
   const { ids: studentIds, error: eligibleError } = await resolveEligibleStudentIds(
     supabase,
     {
       classId,
       sectionId,
       academicSessionId,
       subjectId: es.subject_id as string,
     },
   );
  if (eligibleError) {
    return { success: false, error: eligibleError };
  }

  // If the subject was removed from class_subjects, fall back to students
  // who already have marks so approval isn't blocked.
  let effectiveStudentIds = studentIds;
  if (effectiveStudentIds.length === 0) {
    const { data: markRows } = await supabase
      .from("marks")
      .select("student_id")
      .eq("examination_subject_id", examinationSubjectId);
    effectiveStudentIds = Array.from(new Set((markRows || []).map((m) => String((m as Record<string, unknown>).student_id))));
  }

  let pendingCount = 0;
  if (effectiveStudentIds.length > 0) {
    const { data: marks, error: marksError } = await supabase
      .from("marks")
      .select("student_id, obtained_marks, is_absent")
      .eq("examination_subject_id", examinationSubjectId)
      .in("student_id", effectiveStudentIds);

    if (marksError) {
      return { success: false, error: marksError.message };
    }

    const enteredStudentIds = new Set(
      (marks || [])
        .filter((m) => {
          const r = m as Record<string, unknown>;
          return Boolean(r.is_absent) || r.obtained_marks !== null;
        })
        .map((m) => String((m as Record<string, unknown>).student_id)),
    );

    pendingCount = effectiveStudentIds.filter(
      (sid) => !enteredStudentIds.has(String(sid)),
    ).length;
  }

  if (pendingCount > 0 || effectiveStudentIds.length === 0) {
    return {
      success: false,
      error: effectiveStudentIds.length === 0
        ? "All students must have marks entered before approval."
        : `Cannot approve: ${pendingCount} of ${effectiveStudentIds.length} student(s) still have pending marks (no marks entered and not marked absent). Return the marks for correction or complete them as ADMIN.`,
    };
  }

  const now = new Date().toISOString();

  // Update status to APPROVED
  const { error: updateError } = await supabase
    .from("examination_subjects")
    .update({
      mark_status: "APPROVED",
      approved_by: approvedBy || authUser.id,
      approved_at: now,
    })
    .eq("id", examinationSubjectId);

  if (updateError) {
    return { success: false, error: updateError.message };
  }

  // Record workflow history
  await supabase.from("marks_workflow_history").insert({
    examination_subject_id: examinationSubjectId,
    from_status: currentStatus,
    to_status: "APPROVED",
    changed_by: authUser.id,
    change_reason: "Admin approved marks.",
    changed_at: now,
  });

  revalidatePath("/examinations/my");
  revalidatePath(`/marks/entry/${examinationSubjectId}`);
  return { success: true };
}

/**
 * ADMIN publishes approved results.
 * Requires mark_status to be APPROVED.
 * Does NOT allow publication before approval.
 */
export async function publishMarks({
  examinationSubjectId,
  publishedBy,
}: {
  examinationSubjectId: string;
  publishedBy: string;
}): Promise<{ success: boolean; error?: string }> {
  const supabase = createClient();

  if (!supabase) {
    return { success: false, error: "Supabase is not configured." };
  }

  // publishedBy is kept for call-site compatibility; the acting ADMIN's
  // id is always used server-side and never trusted from the client.
  void publishedBy;

  // Verify ADMIN role
  const {
    data: { user: authUser },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !authUser) {
    return { success: false, error: "Authentication required." };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, role")
    .eq("id", authUser.id)
    .single();

  if (!profile || profile.role !== "ADMIN") {
    return { success: false, error: "Only administrators can publish results." };
  }

  // Fetch the examination subject
  const { data: examSubject, error: esError } = await supabase
    .from("examination_subjects")
    .select("id, mark_status")
    .eq("id", examinationSubjectId)
    .single();

  if (esError || !examSubject) {
    return { success: false, error: "Examination subject not found." };
  }

  const es = examSubject as Record<string, unknown>;
  const currentStatus = (es.mark_status as string | null) || "DRAFT";

  if (currentStatus !== "APPROVED") {
    return {
      success: false,
      error: `Cannot publish marks with status "${currentStatus}". Marks must be APPROVED before publication.`,
    };
  }

  // Fetch examination subject details for validation
  const { data: examSubjectDetail, error: esDetailError } = await supabase
    .from("examination_subjects")
    .select(
      `
      id,
      maximum_marks,
      class_id,
      section_id,
      subject_id,
      examination_id
    `,
    )
    .eq("id", examinationSubjectId)
    .single();

  if (esDetailError || !examSubjectDetail) {
    return { success: false, error: "Examination subject not found." };
  }

  const esDetail = examSubjectDetail as Record<string, unknown>;
  const maximumMarks = Number(esDetail.maximum_marks);
  const classId = String(esDetail.class_id);
  const examinationId = String(esDetail.examination_id);

  // Get the section from the examination subject itself
  const sectionId = String((esDetail as Record<string, unknown>).section_id || "") || null;

  // Get the academic session from the examination
  const { data: examination } = await supabase
    .from("examinations")
    .select("academic_session_id")
    .eq("id", examinationId)
    .single();

  const academicSessionId = (examination as Record<string, unknown> | null)?.academic_session_id as string | null;

  // Validate completeness: every eligible student must have a mark entered.
  // Eligibility follows effective subjects (class subjects + student ADD -
  // student EXCLUDE), mirroring submitMarks.
  const subjectId = String(esDetail.subject_id);

  const { ids: studentIds, error: eligibleError } = await resolveEligibleStudentIds(
    supabase,
    {
      classId,
      sectionId,
      academicSessionId,
      subjectId,
    },
  );
  if (eligibleError) {
    return { success: false, error: eligibleError };
  }

  let effectiveStudentIds = studentIds;
  if (effectiveStudentIds.length === 0) {
    const { data: markRows } = await supabase
      .from("marks")
      .select("student_id")
      .eq("examination_subject_id", examinationSubjectId);
    effectiveStudentIds = Array.from(new Set((markRows || []).map((m) => String((m as Record<string, unknown>).student_id))));
  }

  let pendingCount = 0;
  if (effectiveStudentIds.length > 0) {
    const { data: marks, error: marksError } = await supabase
      .from("marks")
      .select("student_id, obtained_marks, is_absent")
      .eq("examination_subject_id", examinationSubjectId)
      .in("student_id", effectiveStudentIds);

    if (marksError) {
      return { success: false, error: marksError.message };
    }

    const enteredStudentIds = new Set(
      (marks || [])
        .filter((m) => {
          const r = m as Record<string, unknown>;
          return Boolean(r.is_absent) || r.obtained_marks !== null;
        })
        .map((m) => String((m as Record<string, unknown>).student_id)),
    );

    pendingCount = effectiveStudentIds.filter(
      (sid) => !enteredStudentIds.has(String(sid)),
    ).length;
  }

  if (pendingCount > 0 || effectiveStudentIds.length === 0) {
    return {
      success: false,
      error: effectiveStudentIds.length === 0
        ? "Cannot publish: not all students have marks entered for this subject."
        : `Cannot publish: ${pendingCount} of ${effectiveStudentIds.length} eligible student(s) still have pending marks for this subject (no marks entered and not marked absent). Complete them before publishing.`,
    };
  }

  // Validate: no obtained marks exceed maximum marks
  if (effectiveStudentIds.length > 0) {
    const { data: allMarks, error: allMarksError } = await supabase
      .from("marks")
      .select("obtained_marks, is_absent, student_id")
      .eq("examination_subject_id", examinationSubjectId)
      .in("student_id", effectiveStudentIds);

    if (allMarksError) {
      return { success: false, error: allMarksError.message };
    }

    for (const mark of (allMarks || [])) {
      const m = mark as Record<string, unknown>;
      const obtained = m.obtained_marks as number | null;
      const isAbsent = m.is_absent as boolean;
      if (!isAbsent && obtained !== null && obtained > maximumMarks) {
        return {
          success: false,
          error: `Marks for student ${String(m.student_id)} exceed maximum marks (${maximumMarks}).`,
        };
      }
    }
  }

  const now = new Date().toISOString();

  // Update status to PUBLISHED
  const { error: updateError } = await supabase
    .from("examination_subjects")
    .update({
      mark_status: "PUBLISHED",
      published_by: authUser.id,
      published_at: now,
    })
    .eq("id", examinationSubjectId);

  if (updateError) {
    return { success: false, error: updateError.message };
  }

  // Record workflow history
  await supabase.from("marks_workflow_history").insert({
    examination_subject_id: examinationSubjectId,
    from_status: currentStatus,
    to_status: "PUBLISHED",
    changed_by: authUser.id,
    change_reason: "Admin published results.",
    changed_at: now,
  });

  revalidatePath("/examinations/my");
  revalidatePath(`/marks/entry/${examinationSubjectId}`);
  return { success: true };
}

/**
 * ADMIN unpublishes published marks, reverting to RETURNED so the teacher
 * can correct and resubmit. Requires a reason. Also deletes any final
 * result snapshot for this examination+class+section so republish is
 * required after correction.
 */
export async function unpublishMarks({
  examinationSubjectId,
  reason,
  unpublishedBy,
}: {
  examinationSubjectId: string;
  reason: string;
  unpublishedBy: string;
}): Promise<{ success: boolean; error?: string }> {
  const supabase = createClient();

  if (!supabase) {
    return { success: false, error: "Supabase is not configured." };
  }

  void unpublishedBy;

  // Verify ADMIN role
  const {
    data: { user: authUser },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !authUser) {
    return { success: false, error: "Authentication required." };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, role")
    .eq("id", authUser.id)
    .single();

  if (!profile || profile.role !== "ADMIN") {
    return { success: false, error: "Only administrators can unpublish marks." };
  }

  if (!reason || reason.trim().length === 0) {
    return { success: false, error: "A correction reason is required when unpublishing marks." };
  }

  // Fetch the examination subject
  const { data: examSubject, error: esError } = await supabase
    .from("examination_subjects")
    .select("id, mark_status, examination_id, class_id, section_id")
    .eq("id", examinationSubjectId)
    .single();

  if (esError || !examSubject) {
    return { success: false, error: "Examination subject not found." };
  }

  const es = examSubject as Record<string, unknown>;
  const currentStatus = (es.mark_status as string | null) || "DRAFT";

  if (currentStatus !== "PUBLISHED") {
    return {
      success: false,
      error: `Cannot unpublish marks with status "${currentStatus}". Marks must be PUBLISHED.`,
    };
  }

  const now = new Date().toISOString();
  const examinationId = String(es.examination_id);
  const classId = String(es.class_id);
  const sectionId = String(es.section_id);

  // Update status to RETURNED
  const { error: updateError } = await supabase
    .from("examination_subjects")
    .update({
      mark_status: "RETURNED",
      returned_by: authUser.id,
      returned_at: now,
      return_reason: reason.trim(),
      published_by: null,
      published_at: null,
    })
    .eq("id", examinationSubjectId);

  if (updateError) {
    return { success: false, error: updateError.message };
  }

  // Record workflow history
  await supabase.from("marks_workflow_history").insert({
    examination_subject_id: examinationSubjectId,
    from_status: "PUBLISHED",
    to_status: "RETURNED",
    changed_by: authUser.id,
    change_reason: reason.trim(),
    changed_at: now,
  });

  // Delete any final result snapshot for this examination+class+section
  // so republish is required after correction.
  await supabase
    .from("examination_result_snapshot")
    .delete()
    .eq("examination_id", examinationId)
    .eq("class_id", classId)
    .eq("section_id", sectionId);

  revalidatePath("/examinations/my");
  revalidatePath("/examinations/approval");
  revalidatePath(`/marks/entry/${examinationSubjectId}`);
  return { success: true };
}

/**
 * Get the workflow status and history for an examination subject.
 */
export async function getMarksWorkflowStatus({
  examinationSubjectId,
}: {
  examinationSubjectId: string;
}): Promise<{
  mark_status: string | null;
  submitted_by: string | null;
  submitted_at: string | null;
  returned_by: string | null;
  returned_at: string | null;
  return_reason: string | null;
  approved_by: string | null;
  approved_at: string | null;
  published_by: string | null;
  published_at: string | null;
  history: Array<{
    from_status: string | null;
    to_status: string;
    changed_by: string | null;
    change_reason: string | null;
    changed_at: string;
    changed_by_name: string | null;
  }>;
  error: string | null;
}> {
  noStore();
  const supabase = createClient();

  if (!supabase) {
    return {
      mark_status: null,
      submitted_by: null,
      submitted_at: null,
      returned_by: null,
      returned_at: null,
      return_reason: null,
      approved_by: null,
      approved_at: null,
      published_by: null,
      published_at: null,
      history: [],
      error: "Supabase is not configured.",
    };
  }

  const { data: examSubject, error: esError } = await supabase
    .from("examination_subjects")
    .select(
      `
      mark_status,
      submitted_by,
      submitted_at,
      returned_by,
      returned_at,
      return_reason,
      approved_by,
      approved_at,
      published_by,
      published_at
    `)
    .eq("id", examinationSubjectId)
    .single();

  if (esError || !examSubject) {
    return {
      mark_status: null,
      submitted_by: null,
      submitted_at: null,
      returned_by: null,
      returned_at: null,
      return_reason: null,
      approved_by: null,
      approved_at: null,
      published_by: null,
      published_at: null,
      history: [],
      error: esError?.message || "Examination subject not found.",
    };
  }

  const es = examSubject as Record<string, unknown>;

  // Get workflow history
  const { data: history, error: historyError } = await supabase
    .from("marks_workflow_history")
    .select(
      `
      from_status,
      to_status,
      changed_by,
      change_reason,
      changed_at,
      profiles!marks_workflow_history_changed_by_fkey (full_name)
    `)
    .eq("examination_subject_id", examinationSubjectId)
    .order("changed_at", { ascending: true });

  if (historyError) {
    return {
      mark_status: (es.mark_status as string | null) || null,
      submitted_by: (es.submitted_by as string | null) || null,
      submitted_at: (es.submitted_at as string | null) || null,
      returned_by: (es.returned_by as string | null) || null,
      returned_at: (es.returned_at as string | null) || null,
      return_reason: (es.return_reason as string | null) || null,
      approved_by: (es.approved_by as string | null) || null,
      approved_at: (es.approved_at as string | null) || null,
      published_by: (es.published_by as string | null) || null,
      published_at: (es.published_at as string | null) || null,
      history: [],
      error: historyError.message,
    };
  }

  const resultHistory = ((history || []) as unknown[]).map((h) => {
    const hr = h as Record<string, unknown>;
    const profiles = hr.profiles as Record<string, unknown> | null;
    return {
      from_status: (hr.from_status as string | null) || null,
      to_status: hr.to_status as string,
      changed_by: (hr.changed_by as string | null) || null,
      change_reason: (hr.change_reason as string | null) || null,
      changed_at: hr.changed_at as string,
      changed_by_name: profiles ? String(profiles.full_name || "") : null,
    };
  });

  return {
    mark_status: (es.mark_status as string | null) || null,
    submitted_by: (es.submitted_by as string | null) || null,
    submitted_at: (es.submitted_at as string | null) || null,
    returned_by: (es.returned_by as string | null) || null,
    returned_at: (es.returned_at as string | null) || null,
    return_reason: (es.return_reason as string | null) || null,
    approved_by: (es.approved_by as string | null) || null,
    approved_at: (es.approved_at as string | null) || null,
    published_by: (es.published_by as string | null) || null,
    published_at: (es.published_at as string | null) || null,
    history: resultHistory,
    error: null,
  };
}

/**
 * List all examination subjects for ADMIN approval dashboard with filters.
 */
export async function listExaminationSubjectsForApproval({
  sessionId,
  classId,
  sectionId,
  examinationId,
  markStatus,
}: {
  sessionId?: string;
  classId?: string;
  sectionId?: string;
  examinationId?: string;
  markStatus?: string;
}): Promise<{
  subjects: Array<{
    id: string;
    examination_id: string;
    examination_title: string;
    examination_type: string;
    academic_session_id: string;
    session_name: string | null;
    class_id: string;
    class_name: string | null;
    section_id: string | null;
    section_name: string | null;
    subject_id: string;
    subject_name: string | null;
    maximum_marks: number;
    passing_marks: number;
    mark_status: string;
    submitted_by: string | null;
    submitted_by_name: string | null;
    submitted_at: string | null;
    returned_by: string | null;
    returned_at: string | null;
    return_reason: string | null;
    approved_by: string | null;
    approved_at: string | null;
    published_by: string | null;
    published_at: string | null;
    totalStudents: number;
    marksEntered: number;
    marksPending: number;
  }>;
  error: string | null;
}> {
  const supabase = createClient();

  if (!supabase) {
    return { subjects: [], error: "Supabase is not configured." };
  }

  let query = supabase
    .from("examination_subjects")
    .select(
      `
      id,
      examination_id,
      class_id,
      section_id,
      subject_id,
      maximum_marks,
      passing_marks,
      mark_status,
      submitted_by,
      submitted_at,
      returned_by,
      returned_at,
      return_reason,
      approved_by,
      approved_at,
      published_by,
      published_at,
      examinations!examination_subjects_examination_id_fkey (
        id,
        title,
        examination_type,
        academic_session_id,
        academic_sessions!examinations_academic_session_id_fkey (name)
      ),
      subjects!examination_subjects_subject_id_fkey (name),
      classes!examination_subjects_class_id_fkey (name),
      sections!examination_subjects_section_id_fkey (name)
    `,
  );

  if (sessionId) {
    query = query.eq("examinations.academic_session_id", sessionId);
  }
  if (classId) {
    query = query.eq("class_id", classId);
  }
  if (sectionId) {
    query = query.eq("section_id", sectionId);
  }
  if (examinationId) {
    query = query.eq("examination_id", examinationId);
  }
  if (markStatus) {
    query = query.eq("mark_status", markStatus);
  }

  const { data, error } = await query;

  if (error) {
    return { subjects: [], error: error.message };
  }

  // Resolve submitted_by teacher names (never show raw profile UUIDs).
  const submittedByName = new Map<string, string>();
  {
    const ids = new Set<string>();
    for (const row of (data || [])) {
      const v = (row as Record<string, unknown>).submitted_by;
      if (typeof v === "string" && v) ids.add(v);
    }
    if (ids.size > 0) {
      const { data: actors } = await supabase
        .from("profiles")
        .select("id, full_name, email")
        .in("id", [...ids]);
      for (const p of (actors || []) as Array<Record<string, unknown>>) {
        const name =
          typeof p.full_name === "string" && p.full_name.trim()
            ? p.full_name
            : typeof p.email === "string" && p.email.trim()
              ? p.email
              : null;
        if (name) submittedByName.set(String(p.id), name);
      }
    }
  }

  const subjects: Array<{
    id: string;
    examination_id: string;
    examination_title: string;
    examination_type: string;
    academic_session_id: string;
    session_name: string | null;
    class_id: string;
    class_name: string | null;
    section_id: string | null;
    section_name: string | null;
    subject_id: string;
    subject_name: string | null;
    maximum_marks: number;
    passing_marks: number;
    mark_status: string;
    submitted_by: string | null;
    submitted_by_name: string | null;
    submitted_at: string | null;
    returned_by: string | null;
    returned_at: string | null;
    return_reason: string | null;
    approved_by: string | null;
    approved_at: string | null;
    published_by: string | null;
    published_at: string | null;
    totalStudents: number;
    marksEntered: number;
    marksPending: number;
  }> = [];

  for (const row of (data || [])) {
    const r = row as Record<string, unknown>;
    const exams = r.examinations as Record<string, unknown> | null;
    const subjectsRel = r.subjects as Record<string, unknown> | null;
    const classesRel = r.classes as Record<string, unknown> | null;
    const sectionsRel = r.sections as Record<string, unknown> | null;
    const examId = String(exams?.id || "");
    const classIdVal = String(r.class_id || "");
    const sectionIdVal = String(r.section_id || "") || null;
    const sectionName = sectionsRel ? String(sectionsRel.name || "") : null;

    // Count eligible students and entered marks for THIS subject.
    // Eligibility = effective subjects (class subject + ADD - EXCLUDE), so
    // progress is per-subject (e.g. Ethics 1/1 = 100%, not 1/3 of the class).
    const sessionIdVal = exams?.academic_session_id as string | null;

    const { ids: eligibleIds } = await resolveEligibleStudentIds(supabase, {
      classId: classIdVal,
      sectionId: sectionIdVal,
      academicSessionId: sessionIdVal,
      subjectId: String(r.subject_id || ""),
    });
    const totalStudents = eligibleIds.length;
    // If the subject was removed from class_subjects, fall back to students
    // who already have marks for this examination subject so progress isn't 0.
    let effectiveIds = eligibleIds;
    if (effectiveIds.length === 0) {
      const { data: markRows } = await supabase
        .from("marks")
        .select("student_id")
        .eq("examination_subject_id", String(r.id || ""));
      effectiveIds = Array.from(new Set((markRows || []).map((m) => String((m as Record<string, unknown>).student_id))));
    }
    const marksEntered = await countEnteredMarks(
      supabase,
      String(r.id || ""),
      effectiveIds,
    );
    const finalTotal = Math.max(totalStudents, effectiveIds.length);

    subjects.push({
      id: String(r.id || ""),
      examination_id: examId,
      examination_title: String(exams?.title || ""),
      examination_type: String(exams?.examination_type || ""),
      academic_session_id: String(exams?.academic_session_id || ""),
      session_name: (() => {
        const sessions = exams?.academic_sessions as Record<string, unknown> | null;
        return sessions ? String(sessions.name || "") : null;
      })(),
      class_id: classIdVal,
      class_name: classesRel ? String(classesRel.name || "") : null,
      section_id: sectionIdVal,
      section_name: sectionName,
      subject_id: String(r.subject_id || ""),
      subject_name: subjectsRel ? String(subjectsRel.name || "") : null,
      maximum_marks: Number(r.maximum_marks) || 0,
      passing_marks: Number(r.passing_marks) || 0,
      mark_status: String(r.mark_status || "DRAFT"),
      submitted_by: (r.submitted_by as string | null) || null,
      submitted_by_name: r.submitted_by
        ? submittedByName.get(String(r.submitted_by)) || null
        : null,
      submitted_at: (r.submitted_at as string | null) || null,
      returned_by: (r.returned_by as string | null) || null,
      returned_at: (r.returned_at as string | null) || null,
      return_reason: (r.return_reason as string | null) || null,
      approved_by: (r.approved_by as string | null) || null,
      approved_at: (r.approved_at as string | null) || null,
      published_by: (r.published_by as string | null) || null,
      published_at: (r.published_at as string | null) || null,
      totalStudents: finalTotal,
      marksEntered: marksEntered || 0,
      marksPending: Math.max(0, finalTotal - (marksEntered || 0)),
    });
  }

  subjects.sort((a, b) => a.examination_title.localeCompare(b.examination_title));

  return { subjects, error: null };
}

/**
 * List all marks for a given examination subject with student details.
 */
export async function listMarks({
  examinationSubjectId,
}: {
  examinationSubjectId: string;
}): Promise<{
  marks: MarkEntryRow[];
  error: string | null;
}> {
  const supabase = createClient();

  if (!supabase) {
    return { marks: [], error: "Supabase is not configured." };
  }

  const { data, error } = await supabase
    .from("marks")
    .select(
      `
      *,
      students!inner (
        first_name,
        last_name,
        father_name,
        roll_number,
        sis_student_id
      )
    `,
    )
    .eq("examination_subject_id", examinationSubjectId)
    .order("created_at", { ascending: false });

  if (error) {
    return { marks: [], error: error.message };
  }

  const result: MarkEntryRow[] = ((data || []) as unknown as MarkRowWithRelations[]).map(
    (row: MarkRowWithRelations) => {
      const students = (row.students as Record<string, unknown> | null) || {};
      return {
        id: row.id,
        examination_subject_id: row.examination_subject_id,
        student_id: row.student_id,
        obtained_marks: row.obtained_marks,
        is_absent: row.is_absent,
        entered_by: row.entered_by,
        created_at: row.created_at,
        updated_at: row.updated_at,
        student_name: `${String(students.first_name || "")} ${String(students.last_name || "")}`.trim(),
        roll_number: (students.roll_number as string | null) || null,
        father_name: (students.father_name as string | null) || null,
        sis_student_id: (students.sis_student_id as string | null) || null,
      };
    },
  );

  return { marks: result, error: null };
}
