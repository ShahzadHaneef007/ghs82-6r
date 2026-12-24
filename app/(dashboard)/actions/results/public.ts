"use server";

import { createClient, createServiceClient } from "@/lib/supabase/server";
import { getReportSchoolInfo } from "@/app/(dashboard)/actions/settings/crud";
import type { ExaminationSubjectResultSnapshot } from "@/types/index";

interface SchoolInfo {
  name: string | null;
  motto: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  principalName: string | null;
}

export interface PublicSession {
  id: string;
  name: string;
}

export interface PublicExamination {
  id: string;
  title: string;
  examination_type: string;
  published_at: string;
}

export interface PublicClass {
  id: string;
  name: string;
}

export interface PublicSection {
  id: string;
  name: string;
}

export interface PublicStudentResult {
  id: string;
  student_name: string | null;
  roll_number: string | null;
  admission_number: string | null;
  examination_title: string | null;
  class_name: string | null;
  section_name: string | null;
  session_name: string | null;
  subject_results: ExaminationSubjectResultSnapshot[];
  total_obtained_marks: number;
  total_maximum_marks: number;
  overall_percentage: number | null;
  overall_result_status: string;
  total_passed_subjects: number;
  total_failed_subjects: number;
  total_absent_subjects: number;
  total_pending_subjects: number;
  total_subjects: number;
  published_at: string | null;
}

const emptySchool: SchoolInfo = {
  name: null,
  motto: null,
  address: null,
  phone: null,
  email: null,
  principalName: null,
};

function normalizeStudent(
  students:
    | Record<string, unknown>
    | Array<Record<string, unknown>>
    | null
    | undefined,
): Record<string, unknown> | null {
  if (!students) return null;
  const arr = Array.isArray(students) ? students : [students];
  return arr[0] ?? null;
}

async function resolveSubjectNames(
  supabase: ReturnType<typeof createClient>,
  examinationSubjectIds: string[],
): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  if (!supabase) return result;
  if (examinationSubjectIds.length === 0) return result;
  const { data } = await supabase
    .from("examination_subjects")
    .select("id, subjects!examination_subjects_subject_id_fkey (name)")
    .in("id", examinationSubjectIds);
  for (const es of data || []) {
    const e = es as Record<string, unknown>;
    const subjectsRel = (e.subjects as Record<string, unknown> | null) ?? null;
    const name = subjectsRel ? String(subjectsRel.name || "") : null;
    if (name) result.set(String(e.id), name);
  }
  return result;
}

async function getSchool(): Promise<SchoolInfo | null> {
  const school = await getReportSchoolInfo().catch(() => null);
  if (!school) return null;
  return {
    name: school.name,
    motto: school.motto ?? null,
    address: school.address,
    phone: school.phone,
    email: school.email,
    principalName: school.principalName ?? null,
  };
}

export async function getPublishedSessionsPublic(): Promise<{
  sessions: PublicSession[];
  error: string | null;
  school: SchoolInfo | null;
}> {
  const supabase = createServiceClient();
  if (!supabase) {
    return { sessions: [], error: "Supabase is not configured.", school: null };
  }

  const school = await getSchool();

  // Sessions that have at least one published snapshot
  const { data, error } = await supabase
    .from("academic_sessions")
    .select("id, name")
    .eq("archived", false)
    .order("name");

  if (error) {
    return { sessions: [], error: error.message, school };
  }

  // Only keep sessions that have published snapshots
  const sessionIds = (data || []).map((s) => s.id);
  let sessions = (data || []) as PublicSession[];
  let publishedSessionIds = new Set<string>();
  if (sessionIds.length > 0) {
    const { data: snapshots } = await supabase
      .from("examination_result_snapshot")
      .select("academic_session_id, examination_id")
      .not("published_at", "is", null);
    // Resolve session ids from snapshots, falling back to examination lookup
    const examIds = (snapshots || []).map((s) => s.examination_id).filter(Boolean);
    let examSessionMap = new Map<string, string>();
    if (examIds.length > 0) {
      const { data: exams } = await supabase
        .from("examinations")
        .select("id, academic_session_id")
        .in("id", examIds);
      (exams || []).forEach((e) => {
        if (e.academic_session_id) examSessionMap.set(String(e.id), String(e.academic_session_id));
      });
    }
    for (const s of snapshots || []) {
      const sid = s.academic_session_id || examSessionMap.get(String(s.examination_id));
      if (sid) publishedSessionIds.add(String(sid));
    }
    sessions = sessions.filter((s) => publishedSessionIds.has(s.id));
  }

  return { sessions, error: null, school };
}

export async function getPublishedExaminationsForSession({
  academic_session_id,
}: {
  academic_session_id: string;
}): Promise<{
  examinations: PublicExamination[];
  error: string | null;
}> {
  const supabase = createServiceClient();
  if (!supabase) {
    return { examinations: [], error: "Supabase is not configured." };
  }

  const { data, error } = await supabase
    .from("examination_result_snapshot")
    .select(
      `
      examination_id,
      examinations (title, examination_type),
      published_at
    `,
    )
    .eq("academic_session_id", academic_session_id)
    .not("published_at", "is", null)
    .order("published_at", { ascending: false });

  if (error) {
    return { examinations: [], error: error.message };
  }

  const seen = new Set<string>();
  const examinations: PublicExamination[] = [];
  for (const s of (data || []) as Array<Record<string, unknown>>) {
    const exams =
      (s.examinations as Array<{ title: string; examination_type: string }> |
        null) ?? null;
    const exam = exams?.[0];
    if (!exam || seen.has(exam.title)) continue;
    seen.add(exam.title);
    examinations.push({
      id: String(s.examination_id),
      title: exam.title || "",
      examination_type: exam.examination_type || "",
      published_at: String(s.published_at || ""),
    });
  }

  return { examinations, error: null };
}

export async function getClassesForExamination({
  examination_id,
}: {
  examination_id: string;
}): Promise<{
  classes: PublicClass[];
  error: string | null;
}> {
  const supabase = createServiceClient();
  if (!supabase) {
    return { classes: [], error: "Supabase is not configured." };
  }

  const { data, error } = await supabase
    .from("examination_result_snapshot")
    .select(
      `
      class_id,
      classes (name)
    `,
    )
    .eq("examination_id", examination_id)
    .not("published_at", "is", null);

  if (error) {
    return { classes: [], error: error.message };
  }

  const seen = new Set<string>();
  const classes: PublicClass[] = [];
  for (const s of (data || []) as Array<Record<string, unknown>>) {
    const classesArr =
      (s.classes as Array<{ name: string }> | null) ?? null;
    const c = classesArr?.[0];
    if (!c || seen.has(c.name)) continue;
    seen.add(c.name);
    classes.push({ id: String(s.class_id), name: c.name });
  }

  return { classes, error: null };
}

export async function getSectionsForClassAndExam({
  examination_id,
  class_id,
}: {
  examination_id: string;
  class_id: string;
}): Promise<{
  sections: PublicSection[];
  error: string | null;
}> {
  const supabase = createServiceClient();
  if (!supabase) {
    return { sections: [], error: "Supabase is not configured." };
  }

  const { data, error } = await supabase
    .from("examination_result_snapshot")
    .select(
      `
      section_id,
      sections (name)
    `,
    )
    .eq("examination_id", examination_id)
    .eq("class_id", class_id)
    .not("published_at", "is", null);

  if (error) {
    return { sections: [], error: error.message };
  }

  const seen = new Set<string>();
  const sections: PublicSection[] = [];
  for (const s of (data || []) as Array<Record<string, unknown>>) {
    const sectionsArr =
      (s.sections as Array<{ name: string }> | null) ?? null;
    const sec = sectionsArr?.[0];
    if (!sec || seen.has(sec.name)) continue;
    seen.add(sec.name);
    sections.push({ id: String(s.section_id), name: sec.name });
  }

  return { sections, error: null };
}

export async function getStudentsForSectionAndExam({
  examination_id,
  class_id,
  section_id,
}: {
  examination_id: string;
  class_id: string;
  section_id: string;
}): Promise<{
  students: PublicStudentResult[];
  error: string | null;
}> {
  const supabase = createServiceClient();
  if (!supabase) {
    return { students: [], error: "Supabase is not configured." };
  }

  // Find the published snapshot for this exam+class+section
  const { data: snapshots, error: snapError } = await supabase
    .from("examination_result_snapshot")
    .select(
      `
      id,
      examinations (title, examination_type),
      classes (name),
      sections (name),
      academic_sessions (name),
      published_at
    `,
    )
    .eq("examination_id", examination_id)
    .eq("class_id", class_id)
    .eq("section_id", section_id)
    .not("published_at", "is", null)
    .order("published_at", { ascending: false })
    .limit(1);

  if (snapError) {
    return { students: [], error: snapError.message };
  }

  const snapshot = (snapshots || [])[0] as Record<string, unknown> | undefined;
  if (!snapshot) {
    return { students: [], error: null };
  }

  const snapshotId = String(snapshot.id);
  const exams =
    (snapshot.examinations as Array<{ title: string }> | null) ?? null;
  const classes =
    (snapshot.classes as Array<{ name: string }> | null) ?? null;
  const sections =
    (snapshot.sections as Array<{ name: string }> | null) ?? null;
  const sessions =
    (snapshot.academic_sessions as Array<{ name: string }> | null) ?? null;

  const examination_title = exams?.[0]?.title || null;
  const class_name = classes?.[0]?.name || null;
  const section_name = sections?.[0]?.name || null;
  const session_name = sessions?.[0]?.name || null;
  const published_at = (snapshot.published_at as string) || null;

  // Get student results for this snapshot
  const { data: studentResults, error: srError } = await supabase
    .from("examination_student_result")
    .select(
      `
      id,
      total_obtained_marks,
      total_maximum_marks,
      overall_percentage,
      overall_result_status,
      total_passed_subjects,
      total_failed_subjects,
      total_absent_subjects,
      total_pending_subjects,
      total_subjects,
      students!examination_student_result_student_id_fkey (
        first_name, last_name, roll_number, admission_number
      )
    `,
    )
    .eq("snapshot_id", snapshotId);

  if (srError) {
    return { students: [], error: srError.message };
  }

  const studentResultIds = (studentResults || []).map(
    (r) => String((r as Record<string, unknown>).id),
  );

  // Get subject results for all students in parallel
  const subjectsByStudent: Record<string, ExaminationSubjectResultSnapshot[]> =
    {};
  if (studentResultIds.length > 0) {
    const { data: subjectResults, error: subError } = await supabase
      .from("examination_subject_result")
      .select("*")
      .in("student_result_id", studentResultIds);

    if (!subError && subjectResults) {
      const esIds = Array.from(
        new Set(
          (subjectResults as Array<Record<string, unknown>>).map((r) =>
            String(r.examination_subject_id),
          ),
        ),
      );
      const subjectNameMap = await resolveSubjectNames(supabase, esIds);
      for (const sr of subjectResults as Array<Record<string, unknown>>) {
        const sid = String(sr.student_result_id);
        const isAbsent = Boolean(sr.is_absent);
        const obtainedMarks =
          sr.obtained_marks === null || sr.obtained_marks === undefined
            ? null
            : Number(sr.obtained_marks);
        const columnName = (sr.subject_name as string | null) || null;
        subjectsByStudent[sid] = [
          ...(subjectsByStudent[sid] || []),
          {
            id: String(sr.id || ""),
            examination_subject_id: String(sr.examination_subject_id || ""),
            subject_name:
              columnName || subjectNameMap.get(String(sr.examination_subject_id)) || null,
            maximum_marks: Number(sr.maximum_marks) || 0,
            passing_marks: Number(sr.passing_marks) || 0,
            obtained_marks: obtainedMarks,
            is_absent: isAbsent,
            percentage:
              sr.percentage === null || sr.percentage === undefined
                ? null
                : Number(sr.percentage),
            result_status: isAbsent
              ? "ABSENT"
              : obtainedMarks === null
                ? "PENDING"
                : obtainedMarks >= Number(sr.passing_marks || 0)
                  ? "PASS"
                  : "FAIL",
            grade: (sr.grade as string) || null,
            grade_point:
              sr.grade_point === null || sr.grade_point === undefined
                ? null
                : Number(sr.grade_point),
          },
        ];
      }
    }
  }

  const students: PublicStudentResult[] = [];
  for (const r of (studentResults || []) as Array<Record<string, unknown>>) {
    const student = normalizeStudent(
      r.students as
        | Record<string, unknown>
        | Array<Record<string, unknown>>
        | null
        | undefined,
    );
    const sid = String(r.id || "");
    students.push({
      id: sid,
      student_name:
        student && typeof student.first_name === "string"
          ? `${student.first_name} ${student.last_name || ""}`.trim()
          : null,
      roll_number: student ? (student.roll_number as string | null) : null,
      admission_number: student
        ? (student.admission_number as string | null)
        : null,
      examination_title,
      class_name,
      section_name,
      session_name,
      subject_results: subjectsByStudent[sid] || [],
      total_obtained_marks: Number(r.total_obtained_marks) || 0,
      total_maximum_marks: Number(r.total_maximum_marks) || 0,
      overall_percentage:
        r.overall_percentage === null || r.overall_percentage === undefined
          ? null
          : Number(r.overall_percentage),
      overall_result_status: String(r.overall_result_status || ""),
      total_passed_subjects: Number(r.total_passed_subjects) || 0,
      total_failed_subjects: Number(r.total_failed_subjects) || 0,
      total_absent_subjects: Number(r.total_absent_subjects) || 0,
      total_pending_subjects: Number(r.total_pending_subjects) || 0,
      total_subjects: Number(r.total_subjects) || 0,
      published_at,
    });
  }

  return { students, error: null };
}

export async function getStudentResultPublic({
  snapshot_id,
  student_result_id,
}: {
  snapshot_id: string;
  student_result_id: string;
}): Promise<{
  student: PublicStudentResult | null;
  error: string | null;
}> {
  const supabase = createServiceClient();
  if (!supabase) {
    return { student: null, error: "Supabase is not configured." };
  }

  const { data: snapshots, error: snapError } = await supabase
    .from("examination_result_snapshot")
    .select(
      `
      id,
      examinations (title, examination_type),
      classes (name),
      sections (name),
      academic_sessions (name),
      published_at
    `,
    )
    .eq("id", snapshot_id)
    .not("published_at", "is", null)
    .limit(1);

  if (snapError) {
    return { student: null, error: snapError.message };
  }

  const snapshot = (snapshots || [])[0] as Record<string, unknown> | undefined;
  if (!snapshot) {
    return { student: null, error: "Result not found or not published." };
  }

  const exams =
    (snapshot.examinations as Array<{ title: string }> | null) ?? null;
  const classes =
    (snapshot.classes as Array<{ name: string }> | null) ?? null;
  const sections =
    (snapshot.sections as Array<{ name: string }> | null) ?? null;
  const sessions =
    (snapshot.academic_sessions as Array<{ name: string }> | null) ?? null;

  const examination_title = exams?.[0]?.title || null;
  const class_name = classes?.[0]?.name || null;
  const section_name = sections?.[0]?.name || null;
  const session_name = sessions?.[0]?.name || null;
  const published_at = (snapshot.published_at as string) || null;

  const { data: studentResults, error: srError } = await supabase
    .from("examination_student_result")
    .select(
      `
      id,
      total_obtained_marks,
      total_maximum_marks,
      overall_percentage,
      overall_result_status,
      total_passed_subjects,
      total_failed_subjects,
      total_absent_subjects,
      total_pending_subjects,
      total_subjects,
      students!examination_student_result_student_id_fkey (
        first_name, last_name, roll_number, admission_number
      )
    `,
    )
    .eq("snapshot_id", snapshot_id)
    .eq("id", student_result_id)
    .limit(1);

  if (srError) {
    return { student: null, error: srError.message };
  }

  const result = (studentResults || [])[0] as
    | Record<string, unknown>
    | undefined;
  if (!result) {
    return { student: null, error: null };
  }

  const student = normalizeStudent(
    result.students as
      | Record<string, unknown>
      | Array<Record<string, unknown>>
      | null
      | undefined,
  );
  const sid = String(result.id || "");

  const { data: subjectResults, error: subError } = await supabase
    .from("examination_subject_result")
    .select("*")
    .eq("student_result_id", sid);

  const subjects: ExaminationSubjectResultSnapshot[] = [];
  if (!subError && subjectResults) {
    const esIds = Array.from(
      new Set(
        (subjectResults as Array<Record<string, unknown>>).map((r) =>
          String(r.examination_subject_id),
        ),
      ),
    );
    const subjectNameMap = await resolveSubjectNames(supabase, esIds);
    for (const sr of subjectResults as Array<Record<string, unknown>>) {
      const isAbsent = Boolean(sr.is_absent);
      const obtainedMarks =
        sr.obtained_marks === null || sr.obtained_marks === undefined
          ? null
          : Number(sr.obtained_marks);
      const columnName = (sr.subject_name as string | null) || null;
      subjects.push({
        id: String(sr.id || ""),
        examination_subject_id: String(sr.examination_subject_id || ""),
        subject_name:
          columnName || subjectNameMap.get(String(sr.examination_subject_id)) || null,
        maximum_marks: Number(sr.maximum_marks) || 0,
        passing_marks: Number(sr.passing_marks) || 0,
        obtained_marks: obtainedMarks,
        is_absent: isAbsent,
        percentage:
          sr.percentage === null || sr.percentage === undefined
            ? null
            : Number(sr.percentage),
        result_status: isAbsent
          ? "ABSENT"
          : obtainedMarks === null
            ? "PENDING"
            : obtainedMarks >= Number(sr.passing_marks || 0)
              ? "PASS"
              : "FAIL",
        grade: (sr.grade as string) || null,
        grade_point:
          sr.grade_point === null || sr.grade_point === undefined
            ? null
            : Number(sr.grade_point),
      });
    }
  }

  return {
    student: {
      id: sid,
      student_name:
        student && typeof student.first_name === "string"
          ? `${student.first_name} ${student.last_name || ""}`.trim()
          : null,
      roll_number: student ? (student.roll_number as string | null) : null,
      admission_number: student
        ? (student.admission_number as string | null)
        : null,
      examination_title,
      class_name,
      section_name,
      session_name,
      subject_results: subjects,
      total_obtained_marks: Number(result.total_obtained_marks) || 0,
      total_maximum_marks: Number(result.total_maximum_marks) || 0,
      overall_percentage:
        result.overall_percentage === null ||
        result.overall_percentage === undefined
          ? null
          : Number(result.overall_percentage),
      overall_result_status: String(result.overall_result_status || ""),
      total_passed_subjects: Number(result.total_passed_subjects) || 0,
      total_failed_subjects: Number(result.total_failed_subjects) || 0,
      total_absent_subjects: Number(result.total_absent_subjects) || 0,
      total_pending_subjects: Number(result.total_pending_subjects) || 0,
      total_subjects: Number(result.total_subjects) || 0,
      published_at,
    },
    error: null,
  };
}
