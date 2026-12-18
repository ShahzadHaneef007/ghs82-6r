"use server";

import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/auth/check-admin";
import { unstable_noStore as noStore } from "next/cache";

export interface TeacherExaminationSubject {
  id: string;
  examination_id: string;
  examination_title: string;
  examination_type: string;
  academic_session_id: string;
  session_name: string | null;
  class_id: string;
  class_name: string | null;
  section_id: string;
  section_name: string | null;
  subject_id: string;
  subject_name: string | null;
  maximum_marks: number;
  passing_marks: number;
  status: "DRAFT" | "PUBLISHED" | "CLOSED";
  markStatus: string;
  start_date: string | null;
  end_date: string | null;
}

interface UserContext {
  supabase: NonNullable<ReturnType<typeof createClient>>;
  user: { id: string; role: "ADMIN" | "TEACHER" };
}

async function requireAuth(): Promise<UserContext> {
  const supabase = createClient();
  if (!supabase) {
    throw new Error("Supabase is not configured.");
  }
  const user = await getCurrentUser();
  if (!user) {
    throw new Error("Not authenticated.");
  }
  return { supabase, user };
}

type RawRow = Record<string, unknown>;

function str(row: RawRow | null, key: string): string | null {
  if (!row) return null;
  const v = row[key];
  return typeof v === "string" ? v : null;
}

function num(row: RawRow | null, key: string): number {
  if (!row) return 0;
  const v = row[key];
  return typeof v === "number" ? v : 0;
}

export async function assertTeacherExaminationAccess({
  examinationId,
  subjectId,
}: {
  examinationId: string;
  subjectId: string;
}): Promise<{
  ok: boolean;
  error?: string;
  role?: "ADMIN" | "TEACHER";
}> {
  const { supabase, user } = await requireAuth();

  // ADMIN retains full access.
  if (user.role === "ADMIN") {
    return { ok: true, role: "ADMIN" };
  }

  // TEACHER: verify the assignment matches all five values.
  // Fetch the examination subject with its examination (for the session).
  const { data: subjectData, error: subjectError } = await supabase
    .from("examination_subjects")
    .select(
      `
      id,
      examination_id,
      class_id,
      subject_id,
      maximum_marks,
      passing_marks,
      examinations!examination_subjects_examination_id_fkey (
        id,
        academic_session_id
      )
    `)
    .eq("id", subjectId)
    .eq("examination_id", examinationId)
    .maybeSingle<RawRow>();

  if (subjectError || !subjectData) {
    return { ok: false, error: "Examination subject not found." };
  }

  const row = subjectData as RawRow;
  const examinations = row.examinations as RawRow | null;
  const examinationSessionId = str(examinations, "academic_session_id");
  const subjectClassId = str(row, "class_id");
  const subjectSubjectId = str(row, "subject_id");

  if (!examinationSessionId || !subjectClassId || !subjectSubjectId) {
    return { ok: false, error: "Examination subject is incomplete." };
  }

  // Fetch the section for this examination + class via examination_classes.
  const { data: examClassData } = await supabase
    .from("examination_classes")
    .select("section_id")
    .eq("examination_id", examinationId)
    .eq("class_id", subjectClassId)
    .maybeSingle<RawRow>();

  const sectionId = str((examClassData as RawRow | null), "section_id");
  if (!sectionId) {
    return { ok: false, error: "Examination class-section not found." };
  }

  const { data: assignment } = await supabase
    .from("teacher_assignments")
    .select("id")
    .eq("teacher_id", user.id)
    .eq("class_id", subjectClassId)
    .eq("section_id", sectionId)
    .eq("subject_id", subjectSubjectId)
    .eq("academic_session_id", examinationSessionId)
    .maybeSingle();

  if (!assignment) {
    return {
      ok: false,
      error: "You are not assigned to teach this subject for this class-section and session.",
    };
  }

  return { ok: true, role: "TEACHER" };
}

export async function getTeacherExaminationSubjects({
  sessionId,
}: {
  sessionId?: string;
}): Promise<{
  subjects: TeacherExaminationSubject[];
  error: string | null;
}> {
  noStore();
  const { supabase } = await requireAuth();
  const user = await getCurrentUser();
  if (!user) {
    return { subjects: [], error: "Not authenticated." };
  }

  const subjectsQuery = supabase
    .from("examination_subjects")
    .select(
      `
      id,
      examination_id,
      class_id,
      subject_id,
      maximum_marks,
      passing_marks,
      mark_status,
      created_at,
      examinations!examination_subjects_examination_id_fkey (
        id,
        title,
        examination_type,
        academic_session_id,
        status,
        start_date,
        end_date,
        academic_sessions!examinations_academic_session_id_fkey (name)
      ),
      classes!examination_subjects_class_id_fkey (name),
      subjects!examination_subjects_subject_id_fkey (name)
    `)
    .order("created_at", { ascending: false });

  const classesQuery = supabase
    .from("examination_classes")
    .select(
      `
      id,
      examination_id,
      class_id,
      section_id,
      sections!examination_classes_section_id_fkey (name)
    `
    );

  // Get teacher assignments for this user
  const assignmentsQuery = supabase
    .from("teacher_assignments")
    .select("class_id, section_id, subject_id, academic_session_id")
    .eq("teacher_id", user.id)
    .eq("status", "ACTIVE");

  const [subjectsResult, classesResult, assignmentsResult] = await Promise.all([
    subjectsQuery,
    classesQuery,
    assignmentsQuery,
  ]);

  if (subjectsResult.error) {
    return { subjects: [], error: subjectsResult.error.message };
  }

  const subjectsRows = (subjectsResult.data as RawRow[] | null) || [];
  const classesRows = (classesResult.data as RawRow[] | null) || [];
  const assignments = (assignmentsResult.data as RawRow[] | null) || [];

  // Build a set of assignment keys for quick lookup
  const assignmentKeys = new Set<string>();
  for (const a of assignments) {
    const classId = str(a, "class_id");
    const sectionId = str(a, "section_id");
    const subjectId = str(a, "subject_id");
    const sessionId = str(a, "academic_session_id");
    if (classId && subjectId && sessionId) {
      assignmentKeys.add(`${classId}:${sectionId || ""}:${subjectId}:${sessionId}`);
    }
  }

  // Build section lookup keyed by examination_id + class_id.
  const sectionByExamClass = new Map<string, { section_id: string; section_name: string | null }>();
  for (const row of classesRows) {
    const examination_id = str(row, "examination_id");
    const class_id = str(row, "class_id");
    if (!examination_id || !class_id) continue;
    sectionByExamClass.set(`${examination_id}:${class_id}`, {
      section_id: str(row, "section_id") || "",
      section_name: (() => {
        const sections = row.sections as RawRow | null;
        return str(sections, "name");
      })(),
    });
  }

  const subjects: TeacherExaminationSubject[] = [];
  for (const row of subjectsRows) {
    const examinations = row.examinations as RawRow | null;
    if (!examinations) continue;
    const examAcademicSessionId = str(examinations, "academic_session_id");
    if (sessionId && examAcademicSessionId !== sessionId) continue;

    const classes = row.classes as RawRow | null;
    const subjectsRel = row.subjects as RawRow | null;
    const markStatus = str(row, "mark_status") || "DRAFT";

    const classId = str(row, "class_id") || "";
    const subjectId = str(row, "subject_id") || "";
    const examinationId = str(row, "examination_id") || "";

    const section = sectionByExamClass.get(`${examinationId}:${classId}`);
    const sectionId = section?.section_id || "";

    // For teachers, verify they are assigned to this subject
    if (user.role === "TEACHER") {
      const key = `${classId}:${sectionId}:${subjectId}:${examAcademicSessionId}`;
      if (!assignmentKeys.has(key)) {
        continue; // Teacher not assigned to this subject
      }
    }

    subjects.push({
      id: str(row, "id") || "",
      examination_id: examinationId,
      examination_title: str(examinations, "title") || "",
      examination_type: (str(examinations, "examination_type") || "") as TeacherExaminationSubject["examination_type"],
      academic_session_id: examAcademicSessionId || "",
      session_name: (() => {
        const sessions = examinations.academic_sessions as RawRow | null;
        return str(sessions, "name");
      })(),
      class_id: classId,
      class_name: str(classes, "name") || null,
      section_id: sectionId,
      section_name: section?.section_name || null,
      subject_id: subjectId,
      subject_name: str(subjectsRel, "name") || null,
      maximum_marks: num(row, "maximum_marks"),
      passing_marks: num(row, "passing_marks"),
      status: (str(examinations, "status") || "DRAFT") as TeacherExaminationSubject["status"],
      markStatus,
      start_date: str(examinations, "start_date"),
      end_date: str(examinations, "end_date"),
    });
  }

  return { subjects, error: null };
}
