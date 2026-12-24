"use server";

import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/auth/check-admin";
import { sortForReport } from "@/lib/reports/school-info";
import type {
  ClassResultSheetData,
  ExaminationStudentResultSnapshot,
  ExaminationSubjectResultSnapshot,
  OverallResultStatus,
  StudentReportCardData,
  SubjectResultStatus,
} from "@/types/index";

interface SnapshotMeta {
  snapshot_id: string;
  examination_id: string;
  class_id: string;
  section_id: string;
  academic_session_id: string;
  examination_title: string | null;
  examination_type: string | null;
  class_name: string | null;
  section_name: string | null;
  session_name: string | null;
  published_at: string | null;
  total_students: number;
  passed_students: number;
  failed_students: number;
  absent_students: number;
  incomplete_students: number;
  average_percentage: number | null;
  highest_percentage: number | null;
  lowest_percentage: number | null;
}

async function authorizeSnapshot(
  snapshotId: string,
): Promise<
  | { ok: true; meta: SnapshotMeta }
  | { ok: false; error: string }
> {
  const supabase = createClient();
  if (!supabase) return { ok: false, error: "Supabase is not configured." };

  const me = await getCurrentUser();
  if (!me) return { ok: false, error: "Authentication required." };

  const { data: snap, error: snapError } = await supabase
    .from("examination_result_snapshot")
    .select("*")
    .eq("id", snapshotId)
    .single();
  if (snapError || !snap) return { ok: false, error: "Published result not found." };

  const s = snap as Record<string, unknown>;

  if (me.role !== "ADMIN") {
    const { data: assignment } = await supabase
      .from("teacher_assignments")
      .select("id")
      .eq("teacher_id", me.id)
      .eq("status", "ACTIVE")
      .eq("class_id", String(s.class_id))
      .eq("section_id", String(s.section_id))
      .eq("academic_session_id", String(s.academic_session_id))
      .limit(1)
      .maybeSingle();
    if (!assignment) {
      return { ok: false, error: "You are not authorized to view this report." };
    }
  }

  const [{ data: exam }, { data: cls }, { data: sec }, { data: sess }] = await Promise.all([
    supabase.from("examinations").select("title, examination_type").eq("id", String(s.examination_id)).maybeSingle(),
    supabase.from("classes").select("name").eq("id", String(s.class_id)).maybeSingle(),
    supabase.from("sections").select("name").eq("id", String(s.section_id)).maybeSingle(),
    supabase.from("academic_sessions").select("name").eq("id", String(s.academic_session_id)).maybeSingle(),
  ]);

  const e = exam as Record<string, unknown> | null;
  const c = cls as Record<string, unknown> | null;
  const secR = sec as Record<string, unknown> | null;
  const sessR = sess as Record<string, unknown> | null;

  return {
    ok: true,
    meta: {
      snapshot_id: String(s.id),
      examination_id: String(s.examination_id),
      class_id: String(s.class_id),
      section_id: String(s.section_id),
      academic_session_id: String(s.academic_session_id),
      examination_title: e ? String(e.title || "") || null : null,
      examination_type: e ? String(e.examination_type || "") || null : null,
      class_name: c ? String(c.name || "") || null : null,
      section_name: secR ? String(secR.name || "") || null : null,
      session_name: sessR ? String(sessR.name || "") || null : null,
      published_at: s.published_at ? String(s.published_at) : null,
      total_students: Number(s.total_students || 0),
      passed_students: Number(s.passed_students || 0),
      failed_students: Number(s.failed_students || 0),
      absent_students: Number(s.absent_students || 0),
      incomplete_students: Number(s.incomplete_students || 0),
      average_percentage: s.average_percentage ? Number(s.average_percentage) : null,
      highest_percentage: s.highest_percentage ? Number(s.highest_percentage) : null,
      lowest_percentage: s.lowest_percentage ? Number(s.lowest_percentage) : null,
    },
  };
}

async function fetchStudentResults(
  snapshotId: string,
  studentResultId?: string,
): Promise<{ results: ExaminationStudentResultSnapshot[]; fatherByStudent: Map<string, string | null>; error: string | null }> {
  const supabase = createClient();
  if (!supabase) return { results: [], fatherByStudent: new Map(), error: "Supabase is not configured." };

  let query = supabase
    .from("examination_student_result")
    .select(
      "*, students!examination_student_result_student_id_fkey (first_name, last_name, father_name, roll_number, admission_number)",
    )
    .eq("snapshot_id", snapshotId);
  if (studentResultId) query = query.eq("id", studentResultId);

  const { data: srData, error: srError } = await query;
  if (srError) return { results: [], fatherByStudent: new Map(), error: srError.message };

  const sortedList = (srData || []).slice().sort((a, b) => {
    const ar = a as Record<string, unknown>;
    const br = b as Record<string, unknown>;
    const ast = (ar.students as Record<string, unknown> | null) || null;
    const bst = (br.students as Record<string, unknown> | null) || null;
    const ra = String(ar.roll_number || (ast && ast.roll_number) || "");
    const rb = String(br.roll_number || (bst && bst.roll_number) || "");
    const na = parseInt(ra, 10);
    const nb = parseInt(rb, 10);
    if (!Number.isNaN(na) && !Number.isNaN(nb) && na !== nb) return na - nb;
    return ra.localeCompare(rb, undefined, { numeric: true, sensitivity: "base" });
  });
  const list = sortedList as Array<Record<string, unknown>>;
  const ids = list.map((r) => String(r.id));
  const subjectMap = new Map<string, ExaminationSubjectResultSnapshot[]>();

  // Resolve subject names reliably: fetch examination_subjects with their
  // linked subjects.name in a separate query instead of relying on nested
  // embed paths that can silently return null when FK constraint names differ.
  const subjectNameByExamSubject = new Map<string, string>();
  if (ids.length > 0) {
    const { data: subjData, error: subjError } = await supabase
      .from("examination_subject_result")
      .select("*")
      .in("student_result_id", ids);
    if (subjError) return { results: [], fatherByStudent: new Map(), error: subjError.message };

    const examSubjectIds = Array.from(
      new Set((subjData || []).map((r) => String((r as Record<string, unknown>).examination_subject_id))),
    );

    if (examSubjectIds.length > 0) {
      const { data: esData } = await supabase
        .from("examination_subjects")
        .select(
          "id, subjects!examination_subjects_subject_id_fkey (name)",
        )
        .in("id", examSubjectIds);
      for (const es of esData || []) {
        const e = es as Record<string, unknown>;
        const subjectsRel = (e.subjects as Record<string, unknown> | null) ?? null;
        const name = subjectsRel ? String(subjectsRel.name || "") : null;
        if (name) subjectNameByExamSubject.set(String(e.id), name);
      }
    }

    for (const row of subjData || []) {
      const r = row as Record<string, unknown>;
      const columnName = (r.subject_name as string | null) || null;
      const resolvedName = columnName || subjectNameByExamSubject.get(String(r.examination_subject_id)) || null;
      const item: ExaminationSubjectResultSnapshot = {
        id: String(r.id),
        examination_subject_id: String(r.examination_subject_id),
        subject_name: resolvedName,
        maximum_marks: Number(r.maximum_marks),
        passing_marks: Number(r.passing_marks),
        obtained_marks: r.obtained_marks === null || r.obtained_marks === undefined ? null : Number(r.obtained_marks),
        is_absent: Boolean(r.is_absent),
        percentage: r.percentage ? Number(r.percentage) : null,
        result_status: r.result_status as SubjectResultStatus,
        grade: (r.grade as string | null) || null,
        grade_point: r.grade_point ? Number(r.grade_point) : null,
      };
      const key = String(r.student_result_id);
      if (!subjectMap.has(key)) subjectMap.set(key, []);
      subjectMap.get(key)!.push(item);
    }
  }

  const fatherByStudent = new Map<string, string | null>();
  const results: ExaminationStudentResultSnapshot[] = list.map((r) => {
    const st = r.students as Record<string, unknown> | null;
    const studentId = String(r.student_id);
    fatherByStudent.set(studentId, (st?.father_name as string | null) || null);
    return {
      id: String(r.id),
      snapshot_id: String(r.snapshot_id),
      student_id: studentId,
      student_name:
        (r.student_name as string | null) ||
        (st ? `${String(st.first_name || "")} ${String(st.last_name || "")}`.trim() || null : null),
      roll_number: (r.roll_number as string | null) || (st?.roll_number as string | null) || null,
      admission_number: (r.admission_number as string | null) || (st?.admission_number as string | null) || null,
      examination_id: String(r.examination_id),
      class_id: String(r.class_id),
      section_id: String(r.section_id),
      academic_session_id: String(r.academic_session_id),
      total_maximum_marks: Number(r.total_maximum_marks),
      total_obtained_marks: Number(r.total_obtained_marks),
      overall_percentage: r.overall_percentage ? Number(r.overall_percentage) : null,
      total_passed_subjects: Number(r.total_passed_subjects),
      total_failed_subjects: Number(r.total_failed_subjects),
      total_absent_subjects: Number(r.total_absent_subjects),
      total_pending_subjects: Number(r.total_pending_subjects),
      total_subjects: Number(r.total_subjects),
      overall_result_status: r.overall_result_status as OverallResultStatus,
      rank: r.rank ? Number(r.rank) : null,
      subject_results: subjectMap.get(String(r.id)) || [],
      father_name: fatherByStudent.get(studentId) || null,
    };
  });

  return { results, fatherByStudent, error: null };
}

function toReportCard(
  meta: SnapshotMeta,
  r: ExaminationStudentResultSnapshot,
  fatherName: string | null,
): StudentReportCardData {
  return {
    student_result_id: r.id,
    snapshot_id: r.snapshot_id,
    student_id: r.student_id,
    student_name: r.student_name,
    father_name: fatherName,
    roll_number: r.roll_number,
    admission_number: r.admission_number,
    examination_title: meta.examination_title,
    examination_type: meta.examination_type,
    class_name: meta.class_name,
    section_name: meta.section_name,
    session_name: meta.session_name,
    published_at: meta.published_at,
    total_maximum_marks: r.total_maximum_marks,
    total_obtained_marks: r.total_obtained_marks,
    overall_percentage: r.overall_percentage,
    overall_result_status: r.overall_result_status,
    rank: r.rank,
    total_subjects: r.total_subjects,
    total_passed_subjects: r.total_passed_subjects,
    total_failed_subjects: r.total_failed_subjects,
    total_absent_subjects: r.total_absent_subjects,
    total_pending_subjects: r.total_pending_subjects,
    subject_results: r.subject_results,
  };
}

export async function getStudentReportCard(studentResultId: string): Promise<{
  data: StudentReportCardData | null;
  error: string | null;
}> {
  const supabase = createClient();
  if (!supabase) return { data: null, error: "Supabase is not configured." };
  if (!studentResultId) return { data: null, error: "Report is required." };

  const { data: row, error } = await supabase
    .from("examination_student_result")
    .select("snapshot_id")
    .eq("id", studentResultId)
    .maybeSingle();
  if (error || !row) return { data: null, error: "Report not found." };

  const snapshotId = String((row as Record<string, unknown>).snapshot_id);
  const auth = await authorizeSnapshot(snapshotId);
  if (!auth.ok) return { data: null, error: auth.error };

  const { results, fatherByStudent, error: fetchError } = await fetchStudentResults(snapshotId, studentResultId);
  if (fetchError) return { data: null, error: fetchError };
  if (results.length === 0) return { data: null, error: "Report not found." };

  const r = results[0];
  return { data: toReportCard(auth.meta, r, fatherByStudent.get(r.student_id) || null), error: null };
}

export async function getClassResultSheet(snapshotId: string): Promise<{
  data: ClassResultSheetData | null;
  error: string | null;
}> {
  if (!snapshotId) return { data: null, error: "Snapshot is required." };
  const auth = await authorizeSnapshot(snapshotId);
  if (!auth.ok) return { data: null, error: auth.error };

  const { results, error } = await fetchStudentResults(snapshotId);
  if (error) return { data: null, error };

  const sorted = sortForReport(results);
  const subjectsSet = new Set<string>();
  for (const r of sorted) for (const sr of r.subject_results) if (sr.subject_name) subjectsSet.add(sr.subject_name);

  return {
    data: {
      snapshot_id: auth.meta.snapshot_id,
      examination_title: auth.meta.examination_title,
      examination_type: auth.meta.examination_type,
      class_name: auth.meta.class_name,
      section_name: auth.meta.section_name,
      session_name: auth.meta.session_name,
      published_at: auth.meta.published_at,
      total_students: auth.meta.total_students,
      passed_students: auth.meta.passed_students,
      failed_students: auth.meta.failed_students,
      absent_students: auth.meta.absent_students,
      incomplete_students: auth.meta.incomplete_students,
      average_percentage: auth.meta.average_percentage,
      highest_percentage: auth.meta.highest_percentage,
      lowest_percentage: auth.meta.lowest_percentage,
      subjects: [...subjectsSet],
      students: sorted,
    },
    error: null,
  };
}

export async function getBulkReportCards(snapshotId: string): Promise<{
  data: StudentReportCardData[];
  error: string | null;
}> {
  if (!snapshotId) return { data: [], error: "Snapshot is required." };
  const auth = await authorizeSnapshot(snapshotId);
  if (!auth.ok) return { data: [], error: auth.error };

  const { results, fatherByStudent, error } = await fetchStudentResults(snapshotId);
  if (error) return { data: [], error };

  const sorted = sortForReport(results);
  return {
    data: sorted.map((r) => toReportCard(auth.meta, r, fatherByStudent.get(r.student_id) || null)),
    error: null,
  };
}
