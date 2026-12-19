import { createServiceClient } from "@/lib/supabase/server";
import {
  getSISReadToken,
  validateSISReadToken,
  unauthorizedResponse,
  jsonResponse,
  serverErrorResponse,
} from "@/lib/auth/sis/bearer-auth";
import { resolveEffectiveSubjectsByStudent } from "@/lib/marks/eligibility";
import { compareRollNumbers } from "@/lib/students/sort";
import {
  evaluateMarks,
  emptyMarksCounts,
  isSupportedExamType,
  normalizeTerm,
  termLabel,
  type MarksCounts,
  type SisIssue,
  type SisMark,
  type SisStudent,
  type SisSubject,
} from "@/lib/sis/results/marks";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isUuid(value: string): boolean {
  return UUID_REGEX.test(value);
}

interface ExamRow {
  id: string;
  class_id: string;
  section_id: string;
  classes: { id: string; name: string } | null;
  sections: { id: string; name: string } | null;
  examinations: {
    id: string;
    title: string;
    examination_type: string | null;
    status: string | null;
    start_date: string | null;
    end_date: string | null;
    updated_at: string | null;
    created_at: string | null;
    academic_session_id: string;
    academic_sessions: { id: string; name: string } | null;
  } | null;
}

interface SubjectDetail {
  id: string;
  subjectId: string;
  name: string;
  maximumMarks: number;
  passingMarks: number;
  markStatus: string;
}

interface MarksResponseOptions {
  ready: boolean;
  session: { id: string; name: string } | null;
  examination: Record<string, unknown> | null;
  class: { id: string; name: string } | null;
  section: { id: string; name: string } | null;
  subjects: unknown[];
  students: unknown[];
  counts: MarksCounts;
  issues: SisIssue[];
  extra?: Record<string, unknown>;
}

function issue(
  code: string,
  message: string,
  extra: Omit<SisIssue, "code" | "message"> = {},
): SisIssue {
  return { code, message, ...extra };
}

function buildResponse(options: MarksResponseOptions) {
  return jsonResponse({
    ready: options.ready,
    generatedAt: new Date().toISOString(),
    session: options.session,
    examination: options.examination,
    class: options.class,
    section: options.section,
    subjects: options.subjects,
    students: options.students,
    counts: options.counts,
    issues: options.issues,
    ...options.extra,
  });
}

function toSubjectResponses(
  details: SubjectDetail[],
  eligibleCounts?: Map<string, number>,
) {
  return details.map((detail) => ({
    id: detail.id,
    subjectId: detail.subjectId,
    examinationSubjectId: detail.id,
    name: detail.name,
    maximumMarks: detail.maximumMarks,
    passingMarks: detail.passingMarks,
    markStatus: detail.markStatus,
    published: detail.markStatus === "PUBLISHED",
    eligibleStudents: eligibleCounts?.get(detail.subjectId) ?? 0,
    eligibleStudentCount: eligibleCounts?.get(detail.subjectId) ?? 0,
  }));
}

function examinationPayload(exam: ExamRow["examinations"]) {
  const term = normalizeTerm(exam?.examination_type);
  return {
    id: exam?.id ?? "",
    title: exam?.title ?? "",
    type: exam?.examination_type ?? null,
    status: exam?.status ?? null,
    term,
    termLabel: termLabel(term),
    startDate: exam?.start_date ?? null,
    endDate: exam?.end_date ?? null,
    updatedAt: exam?.updated_at ?? null,
    createdAt: exam?.created_at ?? null,
    academicSessionId: exam?.academic_session_id ?? "",
  };
}

export async function GET(req: Request) {
  const token = getSISReadToken(req.headers);
  if (!validateSISReadToken(token)) return unauthorizedResponse();

  const { searchParams } = new URL(req.url);
  const examinationId = searchParams.get("examinationId");
  const classId = searchParams.get("classId");
  const sectionId = searchParams.get("sectionId");
  const classParam = searchParams.get("class");
  const sectionParam = searchParams.get("section");
  const term = searchParams.get("term");

  if (examinationId && !isUuid(examinationId)) {
    return jsonResponse({ error: "Invalid examinationId." }, 400);
  }
  if (classId && !isUuid(classId)) {
    return jsonResponse({ error: "Invalid classId." }, 400);
  }
  if (sectionId && !isUuid(sectionId)) {
    return jsonResponse({ error: "Invalid sectionId." }, 400);
  }
  if (Boolean(classId) !== Boolean(sectionId)) {
    return jsonResponse(
      { error: "classId and sectionId must be provided together." },
      400,
    );
  }
  if (classParam !== null || sectionParam !== null) {
    if (!classParam?.trim() || !sectionParam?.trim()) {
      return jsonResponse(
        { error: "class and section must be provided together." },
        400,
      );
    }
  }
  if (term && !normalizeTerm(term)) {
    return jsonResponse(
      { error: "Invalid term. Use FIRST, SECOND, or FINAL." },
      400,
    );
  }

  let supabase: ReturnType<typeof createServiceClient>;
  try {
    supabase = createServiceClient();
  } catch {
    return serverErrorResponse();
  }

  const { data: sessions, error: sessionError } = await supabase
    .from("academic_sessions")
    .select("id, name")
    .eq("is_active", true)
    .eq("archived", false)
    .order("created_at", { ascending: false })
    .limit(1);
  if (sessionError) return serverErrorResponse("Failed to load academic session.");

  const session = (sessions || [])[0];
  if (!session) {
    return jsonResponse({ error: "No active academic session found." }, 404);
  }
  const sessionId = String(session.id);
  const sessionName = String(session.name);

  const { data: rows, error: rowsError } = await supabase
    .from("examination_classes")
    .select(`
      id,
      class_id,
      section_id,
      classes!examination_classes_class_id_fkey (id, name),
      sections!examination_classes_section_id_fkey (id, name),
      examinations (
        id, title, examination_type, status, start_date, end_date, updated_at, created_at,
        academic_session_id, academic_sessions (id, name)
      )
    `);
  if (rowsError) return serverErrorResponse("Failed to load examinations.");

  const examRows = ((rows || []) as unknown as ExamRow[]).filter(
    (row) => row.examinations?.academic_session_id === sessionId,
  );

  let candidates = examRows;
  if (examinationId) {
    candidates = candidates.filter(
      (row) => row.examinations?.id === examinationId,
    );
  }
  if (term && !examinationId) {
    const wanted = normalizeTerm(term);
    candidates = candidates.filter(
      (row) => normalizeTerm(row.examinations?.examination_type) === wanted,
    );
  }
  if (classId && sectionId) {
    candidates = candidates.filter(
      (row) => row.class_id === classId && row.section_id === sectionId,
    );
  } else if (classParam && sectionParam) {
    const wantedClass = classParam.trim().toLowerCase();
    const wantedSection = sectionParam.trim().toLowerCase();
    candidates = candidates.filter(
      (row) =>
        (row.classes?.name ?? "").trim().toLowerCase() === wantedClass &&
        (row.sections?.name ?? "").trim().toLowerCase() === wantedSection,
    );
  }

  if (candidates.length === 0) {
    const filterLabel =
      classId && sectionId
        ? `class ${classId} / section ${sectionId}`
        : classParam && sectionParam
          ? `class "${classParam}" / section "${sectionParam}"`
          : "the selected filters";
    return buildResponse({
      ready: false,
      session: { id: sessionId, name: sessionName },
      examination: null,
      class: classId && sectionId ? { id: classId, name: "" } : null,
      section: classId && sectionId ? { id: sectionId, name: "" } : null,
      subjects: [],
      students: [],
      counts: emptyMarksCounts(),
      issues: [
        issue(
          "EXAMINATION_NOT_FOUND",
          `No examination matches ${filterLabel} in the active academic session.`,
        ),
      ],
    });
  }

  const examMap = new Map<string, ExamRow[]>();
  for (const row of candidates) {
    if (!row.examinations) continue;
    const list = examMap.get(row.examinations.id) ?? [];
    list.push(row);
    examMap.set(row.examinations.id, list);
  }

  const exams = [...examMap.entries()].map(([, examRowsForExam]) => ({
    exam: examRowsForExam[0].examinations!,
    rows: examRowsForExam,
  }));

  exams.sort((a, b) => {
    const aUpdated = a.exam.updated_at ?? "";
    const bUpdated = b.exam.updated_at ?? "";
    if (aUpdated !== bUpdated) return aUpdated < bUpdated ? 1 : -1;
    const aCreated = a.exam.created_at ?? "";
    const bCreated = b.exam.created_at ?? "";
    if (aCreated !== bCreated) return aCreated < bCreated ? 1 : -1;
    return a.exam.id.localeCompare(b.exam.id);
  });

  if (exams.length > 1) {
    return buildResponse({
      ready: false,
      session: { id: sessionId, name: sessionName },
      examination: null,
      class: null,
      section: null,
      subjects: [],
      students: [],
      counts: emptyMarksCounts(),
      issues: [
        issue(
          "MULTIPLE_EXAMINATIONS",
          `Multiple examinations match (${exams.length}). Provide examinationId.`,
        ),
      ],
      extra: {
        examinations: exams.map(({ exam, rows: examRowsForExam }) => ({
          id: exam.id,
          title: exam.title,
          type: exam.examination_type,
          term: normalizeTerm(exam.examination_type),
          termLabel: termLabel(normalizeTerm(exam.examination_type)),
          startDate: exam.start_date,
          endDate: exam.end_date,
          classId: examRowsForExam[0].class_id,
          className: examRowsForExam[0].classes?.name ?? null,
          sectionId: examRowsForExam[0].section_id,
          sectionName: examRowsForExam[0].sections?.name ?? null,
        })),
      },
    });
  }

  const { exam, rows: examClassRows } = exams[0];

  const filteredByClassSection = Boolean(
    (classId && sectionId) || (classParam && sectionParam),
  );

  if (!filteredByClassSection && examClassRows.length > 1) {
    return buildResponse({
      ready: false,
      session: { id: sessionId, name: sessionName },
      examination: examinationPayload(exam),
      class: null,
      section: null,
      subjects: [],
      students: [],
      counts: emptyMarksCounts(),
      issues: [
        issue(
          "MULTIPLE_EXAMINATION_CLASSES",
          "Multiple class/sections found for this examination. Provide class, section, classId or sectionId.",
        ),
      ],
      extra: {
        examinationClasses: examClassRows.map((row) => ({
          id: row.id,
          classId: row.class_id,
          className: row.classes?.name ?? null,
          sectionId: row.section_id,
          sectionName: row.sections?.name ?? null,
        })),
      },
    });
  }

  if (examClassRows.length === 0) {
    return buildResponse({
      ready: false,
      session: { id: sessionId, name: sessionName },
      examination: examinationPayload(exam),
      class: classId && sectionId
        ? { id: classId, name: "" }
        : classParam && sectionParam
          ? { id: "", name: classParam }
          : null,
      section: classId && sectionId
        ? { id: sectionId, name: "" }
        : classParam && sectionParam
          ? { id: "", name: sectionParam }
          : null,
      subjects: [],
      students: [],
      counts: emptyMarksCounts(),
      issues: [
        issue(
          "EXAMINATION_CLASS_NOT_FOUND",
          "No examination class/section found for the provided class/section.",
        ),
      ],
    });
  }

  const selected = examClassRows[0];
  const selectedClassId = selected.class_id;
  const selectedSectionId = selected.section_id;
  const className = selected.classes?.name ?? "";
  const sectionName = selected.sections?.name ?? "";

  if (!isSupportedExamType(exam.examination_type)) {
    return buildResponse({
      ready: false,
      session: { id: sessionId, name: sessionName },
      examination: examinationPayload(exam),
      class: { id: selectedClassId, name: className },
      section: { id: selectedSectionId, name: sectionName },
      subjects: [],
      students: [],
      counts: emptyMarksCounts(),
      issues: [
        issue(
          "UNSUPPORTED_EXAM_TYPE",
          `Examination type ${exam.examination_type ?? "unknown"} is not supported for marks retrieval.`,
        ),
      ],
    });
  }

  const { data: subjectRows, error: subjectError } = await supabase
    .from("examination_subjects")
    .select(`
      id,
      subject_id,
      maximum_marks,
      passing_marks,
      mark_status,
      subjects!examination_subjects_subject_id_fkey (id, name)
    `)
    .eq("examination_id", exam.id)
    .eq("class_id", selectedClassId)
    .eq("section_id", selectedSectionId);
  if (subjectError) {
    return serverErrorResponse("Failed to load examination subjects.");
  }

  const subjectDetails: SubjectDetail[] = (subjectRows || []).map((row) => {
    const item = row as unknown as {
      id: string;
      subject_id: string;
      maximum_marks: number;
      passing_marks: number;
      mark_status: string;
      subjects:
        | { id: string; name: string }
        | { id: string; name: string }[]
        | null;
    };
    const relation = item.subjects;
    const subject = Array.isArray(relation) ? relation[0] ?? null : relation;
    return {
      id: item.id,
      subjectId: item.subject_id,
      name: subject?.name ?? "",
      maximumMarks: Number(item.maximum_marks),
      passingMarks: Number(item.passing_marks),
      markStatus: item.mark_status,
    };
  });

  if (subjectDetails.length === 0) {
    return buildResponse({
      ready: false,
      session: { id: sessionId, name: sessionName },
      examination: examinationPayload(exam),
      class: { id: selectedClassId, name: className },
      section: { id: selectedSectionId, name: sectionName },
      subjects: [],
      students: [],
      counts: emptyMarksCounts(),
      issues: [
        issue(
          "NO_EXAMINATION_SUBJECTS",
          "This examination/class has no examination subjects.",
        ),
      ],
    });
  }

  const { data: studentRows, error: studentError } = await supabase
    .from("students")
    .select(
      "id, first_name, last_name, father_name, roll_number, form_b, sis_student_id",
    )
    .eq("class_id", selectedClassId)
    .eq("section_id", selectedSectionId)
    .eq("academic_session_id", sessionId)
    .eq("status", "ACTIVE");
  if (studentError) return serverErrorResponse("Failed to load students.");

  const students: SisStudent[] = (studentRows || []).map((row) => {
    const item = row as {
      id: string;
      first_name: string | null;
      last_name: string | null;
      father_name: string | null;
      roll_number: string | null;
      form_b: string | null;
      sis_student_id: string | null;
    };
    return {
      id: item.id,
      firstName: item.first_name,
      lastName: item.last_name,
      fatherName: item.father_name,
      rollNumber: item.roll_number,
      formB: item.form_b,
      sisStudentId: item.sis_student_id,
    };
  });

  students.sort((a, b) => {
    const byRoll = compareRollNumbers(a.rollNumber, b.rollNumber);
    if (byRoll !== 0) return byRoll;
    return `${a.firstName ?? ""} ${a.lastName ?? ""}`.localeCompare(
      `${b.firstName ?? ""} ${b.lastName ?? ""}`,
    );
  });

  if (students.length === 0) {
    return buildResponse({
      ready: false,
      session: { id: sessionId, name: sessionName },
      examination: examinationPayload(exam),
      class: { id: selectedClassId, name: className },
      section: { id: selectedSectionId, name: sectionName },
      subjects: toSubjectResponses(subjectDetails),
      students: [],
      counts: {
        ...emptyMarksCounts(),
        students: 0,
        subjects: subjectDetails.length,
        issues: 1,
      },
      issues: [
        issue(
          "NO_ACTIVE_STUDENTS",
          "No active students found for this class/section/session.",
        ),
      ],
    });
  }

  const examinationSubjectIds = subjectDetails.map((detail) => detail.id);
  const studentIds = students.map((student) => student.id);

  let markRows: Array<{
    examination_subject_id: string;
    student_id: string;
    obtained_marks: number | null;
    is_absent: boolean;
  }> = [];

  if (examinationSubjectIds.length > 0 && studentIds.length > 0) {
    const { data: marks, error: marksError } = await supabase
      .from("marks")
      .select("examination_subject_id, student_id, obtained_marks, is_absent")
      .in("examination_subject_id", examinationSubjectIds)
      .in("student_id", studentIds);
    if (marksError) return serverErrorResponse("Failed to load marks.");
    markRows = (marks || []) as typeof markRows;
  }

  const effective = await resolveEffectiveSubjectsByStudent(supabase, {
    classId: selectedClassId,
    sectionId: selectedSectionId,
    academicSessionId: sessionId,
    studentIds,
    subjectIds: subjectDetails.map((detail) => detail.subjectId),
  });
  if (effective.error) {
    return serverErrorResponse("Failed to resolve effective subjects.");
  }

  const examinationSubjectToSubjectId = new Map<string, string>();
  for (const detail of subjectDetails) {
    examinationSubjectToSubjectId.set(detail.id, detail.subjectId);
  }

  const marks: SisMark[] = markRows.map((row) => ({
    subjectId:
      examinationSubjectToSubjectId.get(row.examination_subject_id) ??
      row.examination_subject_id,
    studentId: row.student_id,
    obtainedMarks: row.obtained_marks,
    isAbsent: Boolean(row.is_absent),
  }));

  const evaluation = evaluateMarks({
    students,
    subjects: subjectDetails.map(
      (detail): SisSubject => ({
        id: detail.subjectId,
        name: detail.name,
        maximumMarks: detail.maximumMarks,
        passingMarks: detail.passingMarks,
        markStatus: detail.markStatus,
      }),
    ),
    effectiveByStudent: effective.effectiveByStudent,
    conflicts: effective.conflicts,
    marks,
  });

  const eligibleCounts = new Map<string, number>();
  for (const student of students) {
    for (const subjectId of effective.effectiveByStudent.get(student.id) ?? []) {
      eligibleCounts.set(subjectId, (eligibleCounts.get(subjectId) ?? 0) + 1);
    }
  }

  const subjectById = new Map(subjectDetails.map((detail) => [detail.subjectId, detail]));

  const studentResponses = evaluation.students.map((student) => {
    const marks = student.marks.map((mark) => {
      const detail = subjectById.get(mark.subjectId);
      return {
        studentId: mark.studentId,
        subjectId: mark.subjectId,
        examinationSubjectId: detail?.id ?? mark.subjectId,
        subjectName: mark.subjectName,
        maximumMarks: mark.maximumMarks,
        passingMarks: detail?.passingMarks ?? 0,
        markStatus: detail?.markStatus ?? "PUBLISHED",
        obtainedMarks: mark.obtainedMarks,
        isAbsent: mark.isAbsent,
        status: mark.status,
        entered: mark.status === "entered" || mark.status === "absent",
      };
    });

    return {
      ...student,
      marks,
      subjects: marks,
    };
  });

  return buildResponse({
    ready: evaluation.issues.length === 0,
    session: { id: sessionId, name: sessionName },
    examination: examinationPayload(exam),
    class: { id: selectedClassId, name: className },
    section: { id: selectedSectionId, name: sectionName },
    subjects: toSubjectResponses(subjectDetails, eligibleCounts),
    students: studentResponses,
    counts: evaluation.counts,
    issues: evaluation.issues,
  });
}