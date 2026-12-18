import { createServiceClient } from "@/lib/supabase/server";
import {
  getSISReadToken,
  validateSISReadToken,
  unauthorizedResponse,
  jsonResponse,
  serverErrorResponse,
} from "@/lib/auth/sis/bearer-auth";

// ---------- small, testable helpers ----------

export function mapExamTypeToTerm(examinationType: string | null): string | null {
  switch (examinationType) {
    case "FIRST_TERM":
      return "FIRST";
    case "MID_TERM":
    case "SECOND_TERM":
      return "SECOND";
    case "FINAL_TERM":
    case "ANNUAL_EXAMINATION":
      return "FINAL";
    case "MONTHLY_TEST":
    case "OTHER":
      return null;
    default:
      return null;
  }
}

export function termLabel(term: string | null): string | null {
  switch (term) {
    case "FIRST":
      return "First Term";
    case "SECOND":
      return "Second Term";
    case "FINAL":
      return "Final Term";
    default:
      return null;
  }
}

export function normalizeTermParam(value: string): string | null {
  const v = value.trim().toUpperCase();
  switch (v) {
    case "FIRST":
    case "FIRST_TERM":
      return "FIRST";
    case "MID_TERM":
    case "SECOND":
    case "SECOND_TERM":
      return "SECOND";
    case "FINAL":
    case "FINAL_TERM":
    case "ANNUAL_EXAMINATION":
      return "FINAL";
    default:
      return null;
  }
}

export function normalizeFormB(value: string | null): string {
  return (value || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export function compareRollNumbers(a: string | null | undefined, b: string | null | undefined): number {
  if (!a && !b) return 0;
  if (!a) return 1;
  if (!b) return -1;
  const na = parseInt(a, 10);
  const nb = parseInt(b, 10);
  if (!Number.isNaN(na) && !Number.isNaN(nb) && na !== nb) return na - nb;
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
}

interface Issue {
  code: string;
  message: string;
  [key: string]: unknown;
}

function addIssue(issues: Issue[], code: Issue["code"], message: Issue["message"], extra: Record<string, unknown> = {}) {
  issues.push({ code, message, ...extra });
}

export async function GET(req: Request) {
  const headers = req.headers;
  const token = getSISReadToken(headers);
  if (!validateSISReadToken(token)) {
    return unauthorizedResponse();
  }

  const { searchParams } = new URL(req.url);
  const classParam = searchParams.get("class");
  const sectionParam = searchParams.get("section");
  const termParam = searchParams.get("term");
  const examinationIdParam = searchParams.get("examinationId");

  if (!classParam || classParam.trim() === "") {
    return jsonResponse({ error: "Missing required parameter: class" }, 400);
  }
  if (!sectionParam || sectionParam.trim() === "") {
    return jsonResponse({ error: "Missing required parameter: section" }, 400);
  }

  let normalizedTerm: string | null = null;
  if (termParam !== null && termParam !== "") {
    normalizedTerm = normalizeTermParam(termParam);
    if (normalizedTerm === null) {
      return jsonResponse(
        { error: `Invalid term parameter: "${termParam}". Use FIRST, SECOND, or FINAL.` },
        400,
      );
    }
  }

  let supabase;
  try {
    supabase = createServiceClient();
  } catch {
    return serverErrorResponse();
  }

  // 1. Resolve the active, non-archived academic session (newest created_at first).
  const { data: sessions, error: sessionError } = await supabase
    .from("academic_sessions")
    .select("id, name")
    .eq("is_active", true)
    .eq("archived", false)
    .order("created_at", { ascending: false })
    .limit(1);

  if (sessionError) {
    return serverErrorResponse("Failed to load academic session.");
  }

  const session = (sessions || [])[0];
  if (!session) {
    return jsonResponse({ error: "No active academic session found." }, 404);
  }

  // 2. Resolve class by name (case-insensitive, non-archived).
  const { data: classes, error: classesError } = await supabase
    .from("classes")
    .select("id, name")
    .eq("archived", false)
    .ilike("name", classParam.trim());

  if (classesError) {
    return serverErrorResponse("Failed to load classes.");
  }

  if (classes.length === 0) {
    return jsonResponse(
      { error: `Class not found: "${classParam.trim()}"` },
      404,
    );
  }

  const cls = { id: String(classes[0].id), name: String(classes[0].name) };

  // 3. Resolve section by name (case-insensitive, for this class, non-archived).
  const { data: sections, error: sectionsError } = await supabase
    .from("sections")
    .select("id, name")
    .eq("class_id", cls.id)
    .eq("archived", false)
    .ilike("name", sectionParam.trim());

  if (sectionsError) {
    return serverErrorResponse("Failed to load sections.");
  }

  if (sections.length === 0) {
    return jsonResponse(
      {
        error: `Section not found: "${sectionParam.trim()}" in class "${cls.name}"`,
      },
      404,
    );
  }

  const sec = { id: String(sections[0].id), name: String(sections[0].name) };

  // 4. Find examination_classes for this class+section, joined to examinations in the active session.
  const { data: examClasses, error: ecError } = await supabase
    .from("examination_classes")
    .select(`
      id,
      examination_id,
      examinations (
        id,
        title,
        examination_type,
        status,
        academic_session_id,
        start_date,
        end_date,
        updated_at,
        created_at
      )
    `)
    .eq("class_id", cls.id)
    .eq("section_id", sec.id)
    .eq("examinations.academic_session_id", session.id);

  if (ecError) {
    return serverErrorResponse("Failed to load examinations.");
  }

  type Candidate = {
    id: string;
    title: string;
    type: string | null;
    status: string | null;
    term: string | null;
    termLabel: string | null;
    startDate: string | null;
    endDate: string | null;
    updated_at: string | null;
    created_at: string | null;
  };

  const candidates: Candidate[] = [];
  (examClasses || []).forEach((ec) => {
    const r = ec as Record<string, unknown>;
    const exams = r.examinations as Record<string, unknown> | null;
    if (!exams) return;
    const examId = String(exams.id || "");
    const examType = (exams.examination_type as string | null) || null;
    const term = mapExamTypeToTerm(examType);

    if (examinationIdParam && examId !== examinationIdParam) return;
    if (normalizedTerm && term !== normalizedTerm) return;

    candidates.push({
      id: examId,
      title: String(exams.title || ""),
      type: examType,
      status: String(exams.status || "DRAFT"),
      term,
      termLabel: termLabel(term),
      startDate: (exams.start_date as string | null) || null,
      endDate: (exams.end_date as string | null) || null,
      updated_at: (exams.updated_at as string | null) || null,
      created_at: (exams.created_at as string | null) || null,
    });
  });

  // Order deterministically: updated_at desc, created_at desc, id.
  candidates.sort((a, b) => {
    if (b.updated_at && a.updated_at && b.updated_at !== a.updated_at) {
      return b.updated_at.localeCompare(a.updated_at);
    }
    if (b.created_at && a.created_at && b.created_at !== a.created_at) {
      return b.created_at.localeCompare(a.created_at);
    }
    return a.id.localeCompare(b.id);
  });

  if (candidates.length === 0) {
    let detail = "";
    if (examinationIdParam) {
      detail = `No examination found for id "${examinationIdParam}" in class "${cls.name}" / section "${sec.name}".`;
    } else if (normalizedTerm) {
      detail = `No ${normalizedTerm} examination found for class "${cls.name}" / section "${sec.name}" in session "${session.name}".`;
    } else {
      detail = `No examination found for class "${cls.name}" / section "${sec.name}" in session "${session.name}".`;
    }
    return jsonResponse({ error: detail }, 404);
  }

  if (candidates.length > 1) {
    return jsonResponse(
      {
        error: "Multiple examinations match. Please specify examinationId.",
        examinations: candidates.map((c) => ({
          id: c.id,
          title: c.title,
          type: c.type,
          status: c.status,
          term: c.term,
          termLabel: c.termLabel,
          startDate: c.startDate,
          endDate: c.endDate,
        })),
      },
      409,
    );
  }

  const exam = candidates[0];
  const examinationId = exam.id;

  // 5. Load examination_subjects for this exam + class, joined with subjects.
  const { data: examSubjects, error: esError } = await supabase
    .from("examination_subjects")
    .select(`
      id,
      examination_id,
      class_id,
      subject_id,
      maximum_marks,
      passing_marks,
      mark_status,
      subjects (
        id,
        name
      )
    `)
    .eq("examination_id", examinationId)
    .eq("class_id", cls.id);

  if (esError) {
    return serverErrorResponse("Failed to load examination subjects.");
  }

  // 6. Load active students for this class + section + session.
  const { data: students, error: studentsError } = await supabase
    .from("students")
    .select("id, first_name, last_name, father_name, roll_number, form_b, sis_student_id")
    .eq("class_id", cls.id)
    .eq("section_id", sec.id)
    .eq("academic_session_id", session.id)
    .eq("status", "ACTIVE");

  if (studentsError) {
    return serverErrorResponse("Failed to load students.");
  }

  // 7. Load class_subjects for the class and exam session.
  const { data: classSubjects, error: csError } = await supabase
    .from("class_subjects")
    .select("id, class_id, subject_id")
    .eq("class_id", cls.id)
    .eq("academic_session_id", session.id);

  if (csError) {
    return serverErrorResponse("Failed to load class subjects.");
  }

  // 8. Load student_subject_assignments for the exam session, active, restricted to active student ids.
  const studentIds = (students || []).map((s) => String(s.id));
  let studentAssignments: Array<Record<string, unknown>> = [];
  if (studentIds.length > 0) {
    const { data: assignments, error: saError } = await supabase
      .from("student_subject_assignments")
      .select("student_id, subject_id, assignment_type")
      .eq("academic_session_id", session.id)
      .eq("is_active", true)
      .in("student_id", studentIds);

    if (saError) {
      return serverErrorResponse("Failed to load student subject assignments.");
    }
    studentAssignments = (assignments || []) as Array<Record<string, unknown>>;
  }

  // 9. Load marks for the examination subject ids.
  const examSubjectIds = ((examSubjects || []) as Array<Record<string, unknown>>).map(
    (r) => String(r.id || ""),
  );
  let marksRows: Array<Record<string, unknown>> = [];
  if (examSubjectIds.length > 0) {
    const { data: marks, error: mError } = await supabase
      .from("marks")
      .select("examination_subject_id, student_id, obtained_marks, is_absent")
      .in("examination_subject_id", examSubjectIds);

    if (mError) {
      return serverErrorResponse("Failed to load marks.");
    }
    marksRows = (marks || []) as Array<Record<string, unknown>>;
  }

  // ---------- build lookup maps ----------

  const classSubjectSet = new Set<string>();
  (classSubjects || []).forEach((cs) => {
    const r = cs as Record<string, unknown>;
    classSubjectSet.add(`${String(r.class_id)}:${String(r.subject_id)}`);
  });

  // studentId -> subjectId -> assignment_type
  const studentAssignmentMap = new Map<string, Map<string, string>>();
  const conflictingAssignments: Array<{ studentId: string; subjectId: string }> = [];
  studentAssignments.forEach((a) => {
    const sid = String(a.student_id);
    const subjId = String(a.subject_id);
    const atype = String(a.assignment_type);
    if (!studentAssignmentMap.has(sid)) {
      studentAssignmentMap.set(sid, new Map());
    }
    const subjMap = studentAssignmentMap.get(sid)!;
    const existing = subjMap.get(subjId);
    if (existing !== undefined && existing !== atype) {
      conflictingAssignments.push({ studentId: sid, subjectId: subjId });
    } else {
      subjMap.set(subjId, atype);
    }
  });

  // examinationSubjectId:studentId -> { obtained_marks, is_absent }
  const marksMap = new Map<string, { obtained_marks: number | null; is_absent: boolean }>();
  marksRows.forEach((m) => {
    const key = `${String(m.examination_subject_id)}:${String(m.student_id)}`;
    marksMap.set(key, {
      obtained_marks: (m.obtained_marks as number | null) ?? null,
      is_absent: Boolean(m.is_absent),
    });
  });

  // ---------- build subjects array (all exam subjects for this exam+class) ----------

  interface SubjectEntry {
    id: string;
    subjectId: string;
    name: string;
    maximumMarks: number;
    passingMarks: number;
    markStatus: string;
    eligibleStudents: number;
  }

  const subjectsArray: SubjectEntry[] = [];
  (examSubjects || []).forEach((es) => {
    const r = es as Record<string, unknown>;
    const subjectsRel = r.subjects as Record<string, unknown> | null;
    const subjectId = String(r.subject_id || "");
    const subjectName = subjectsRel ? String(subjectsRel.name || "") : "";
    const maximumMarks = Number(r.maximum_marks) || 0;
    const passingMarks = Number(r.passing_marks) || 0;
    const markStatus = String(r.mark_status || "DRAFT");
    const esId = String(r.id || "");

    let eligibleCount = 0;
    (students || []).forEach((s) => {
      const sid = String(s.id);
      const assignmentType = studentAssignmentMap.get(sid)?.get(subjectId);
      const classHasSubject = classSubjectSet.has(`${cls.id}:${subjectId}`);
      if (assignmentType === "EXCLUDE") return;
      if (assignmentType === "ADD") {
        eligibleCount++;
        return;
      }
      if (classHasSubject) {
        eligibleCount++;
      }
    });

    subjectsArray.push({
      id: esId,
      subjectId,
      name: subjectName,
      maximumMarks,
      passingMarks,
      markStatus,
      eligibleStudents: eligibleCount,
    });
  });

  subjectsArray.sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { sensitivity: "base" }),
  );

  const subjectById = new Map<string, SubjectEntry>();
  subjectsArray.forEach((s) => subjectById.set(s.subjectId, s));

  // ---------- build student entries ----------

  const issues: Issue[] = [];
  const formBNormalizedMap = new Map<string, string[]>();

  const studentEntries: Array<{
    studentId: string;
    rollNumber: string | null;
    sisStudentId: string | null;
    name: string;
    fatherName: string;
    formB: string | null;
    subjects: Array<{
      examinationSubjectId: string;
      subjectId: string;
      subjectName: string;
      maximumMarks: number;
      passingMarks: number;
      markStatus: string;
      obtainedMarks: number | null;
      isAbsent: boolean;
      entered: boolean;
    }>;
  }> = [];

  (students || []).forEach((s) => {
    const sid = String(s.id);
    const firstName = String(s.first_name || "").trim();
    const lastName = String(s.last_name || "").trim();
    const name = `${firstName} ${lastName}`.trim();
    const fatherName = String(s.father_name || "");
    const rollNumber = (s.roll_number as string | null) || null;
    const formB = (s.form_b as string | null) || null;
    const sisStudentId = (s.sis_student_id as string | null) || null;

    if (firstName === "" && lastName === "") {
      addIssue(issues, "MISSING_STUDENT_NAME", `Student ${sid} has no first or last name.`, {
        studentId: sid,
      });
    }

    if (!formB || formB.trim() === "") {
      addIssue(issues, "MISSING_FORM_B", `Student ${sid} (${name}) has no Form-B number.`, {
        studentId: sid,
        rollNumber,
      });
    }

    const normFormB = normalizeFormB(formB);
    if (normFormB !== "") {
      if (!formBNormalizedMap.has(normFormB)) {
        formBNormalizedMap.set(normFormB, []);
      }
      formBNormalizedMap.get(normFormB)!.push(sid);
    }

    const studentSubjects: Array<{
      examinationSubjectId: string;
      subjectId: string;
      subjectName: string;
      maximumMarks: number;
      passingMarks: number;
      markStatus: string;
      obtainedMarks: number | null;
      isAbsent: boolean;
      entered: boolean;
    }> = [];

    subjectsArray.forEach((subj) => {
      const assignmentType = studentAssignmentMap.get(sid)?.get(subj.subjectId);
      const classHasSubject = classSubjectSet.has(`${cls.id}:${subj.subjectId}`);

      let isEffective = false;
      if (assignmentType === "EXCLUDE") {
        isEffective = false;
      } else if (assignmentType === "ADD") {
        isEffective = true;
      } else if (classHasSubject) {
        isEffective = true;
      }

      if (!isEffective) return;

      const markKey = `${subj.id}:${sid}`;
      const mark = marksMap.get(markKey);
      const obtainedMarks = mark ? mark.obtained_marks : null;
      const isAbsent = mark ? mark.is_absent : false;
      const entered = mark ? (Boolean(mark.is_absent) || mark.obtained_marks !== null) : false;

      studentSubjects.push({
        examinationSubjectId: subj.id,
        subjectId: subj.subjectId,
        subjectName: subj.name,
        maximumMarks: subj.maximumMarks,
        passingMarks: subj.passingMarks,
        markStatus: subj.markStatus,
        obtainedMarks,
        isAbsent,
        entered,
      });

      if (!entered) {
        addIssue(issues, "MISSING_MARK", `No mark entered for ${name} (roll ${rollNumber || "-"}) in ${subj.name}.`, {
          studentId: sid,
          rollNumber,
          subjectId: subj.subjectId,
          subjectName: subj.name,
        });
      }

      if (isAbsent && obtainedMarks !== null) {
        addIssue(issues, "ABSENT_WITH_MARKS", `${name} (roll ${rollNumber || "-"}) is marked absent but has obtained_marks ${obtainedMarks} in ${subj.name}.`, {
          studentId: sid,
          rollNumber,
          subjectId: subj.subjectId,
          subjectName: subj.name,
          obtainedMarks,
        });
      }

      if (!isAbsent && obtainedMarks !== null) {
        if (
          !Number.isInteger(obtainedMarks) ||
          obtainedMarks < 0 ||
          obtainedMarks > subj.maximumMarks
        ) {
          addIssue(issues, "MARK_OUT_OF_RANGE", `${name} (roll ${rollNumber || "-"}) mark ${obtainedMarks} out of range (0-${subj.maximumMarks}) for ${subj.name}.`, {
            studentId: sid,
            rollNumber,
            subjectId: subj.subjectId,
            subjectName: subj.name,
            obtainedMarks,
            maximumMarks: subj.maximumMarks,
          });
        }
      }
    });

    if (studentSubjects.length === 0) {
      addIssue(issues, "STUDENT_HAS_NO_SUBJECTS", `Student ${sid} (${name}) has no effective subjects.`, {
        studentId: sid,
        rollNumber,
      });
    }

    studentEntries.push({
      studentId: sid,
      rollNumber,
      sisStudentId,
      name,
      fatherName,
      formB,
      subjects: studentSubjects,
    });
  });

  // Form-B duplicate issues
  formBNormalizedMap.forEach((ids, normFormB) => {
    if (ids.length > 1) {
      ids.forEach((sid) => {
        const s = (students || []).find((x) => String(x.id) === sid);
        const rollNumber = s ? ((s.roll_number as string | null) || null) : null;
        const formB = s ? ((s.form_b as string | null) || null) : null;
        addIssue(
          issues,
          "DUPLICATE_FORM_B",
          `Form-B "${formB ?? ""}" (normalized "${normFormB}") is shared by ${ids.length} students.`,
          {
            studentId: sid,
            rollNumber,
            formB,
            normalizedFormB: normFormB,
            duplicateStudentIds: ids,
          },
        );
      });
    }
  });

  // Conflicting assignment issues
  conflictingAssignments.forEach(({ studentId, subjectId }) => {
    const subj = subjectsArray.find((x) => x.subjectId === subjectId);
    addIssue(
      issues,
      "CONFLICTING_ASSIGNMENT",
      `Student ${studentId} has conflicting active assignments for subject ${subjectId}.`,
      { studentId, subjectId, subjectName: subj?.name },
    );
  });

  // Subject-level issues
  subjectsArray.forEach((subj) => {
    if (subj.markStatus !== "PUBLISHED") {
      addIssue(
        issues,
        "SUBJECT_NOT_PUBLISHED",
        `Subject "${subj.name}" is not published (status: ${subj.markStatus}).`,
        {
          subjectId: subj.subjectId,
          subjectName: subj.name,
          markStatus: subj.markStatus,
        },
      );
    }

    if (subj.eligibleStudents === 0) {
      addIssue(
        issues,
        "SUBJECT_NO_ELIGIBLE_STUDENTS",
        `Subject "${subj.name}" has no eligible students.`,
        {
          subjectId: subj.subjectId,
          subjectName: subj.name,
        },
      );
    }
  });

  if (subjectsArray.length === 0) {
    addIssue(
      issues,
      "NO_EXAMINATION_SUBJECTS",
      `No examination subjects found for examination "${exam.title}" and class "${cls.name}".`,
      { examinationId, classId: cls.id },
    );
  }

  if ((students || []).length === 0) {
    addIssue(
      issues,
      "NO_ACTIVE_STUDENTS",
      `No active students found for class "${cls.name}" / section "${sec.name}" in session "${session.name}".`,
      { classId: cls.id, sectionId: sec.id, sessionId: session.id },
    );
  }

  if (exam.term === null) {
    addIssue(
      issues,
      "UNSUPPORTED_EXAM_TYPE",
      `Examination "${exam.title}" type "${exam.type}" does not map to a SIS term.`,
      { examinationId, type: exam.type },
    );
  }

  // ---------- counts ----------

  let effectiveSubjectEntries = 0;
  let enteredMarks = 0;
  let missingMarks = 0;
  let absentMarks = 0;

  studentEntries.forEach((st) => {
    st.subjects.forEach((sub) => {
      effectiveSubjectEntries++;
      if (sub.isAbsent || sub.obtainedMarks !== null) {
        enteredMarks++;
        if (sub.isAbsent) absentMarks++;
      } else {
        missingMarks++;
      }
    });
  });

  const ready =
    issues.length === 0 &&
    exam.term !== null &&
    subjectsArray.length > 0 &&
    (students || []).length > 0;

  return jsonResponse({
    ready,
    generatedAt: new Date().toISOString(),
    session: {
      id: session.id,
      name: session.name,
    },
    examination: {
      id: exam.id,
      title: exam.title,
      type: exam.type,
      status: exam.status,
      term: exam.term,
      termLabel: exam.termLabel,
      startDate: exam.startDate,
      endDate: exam.endDate,
    },
    class: {
      id: cls.id,
      name: cls.name,
    },
    section: {
      id: sec.id,
      name: sec.name,
    },
    subjects: subjectsArray.map((s) => ({
      id: s.id,
      subjectId: s.subjectId,
      name: s.name,
      maximumMarks: s.maximumMarks,
      passingMarks: s.passingMarks,
      markStatus: s.markStatus,
      eligibleStudents: s.eligibleStudents,
    })),
    students: studentEntries.map((st) => ({
      studentId: st.studentId,
      rollNumber: st.rollNumber,
      sisStudentId: st.sisStudentId,
      name: st.name,
      fatherName: st.fatherName,
      formB: st.formB,
      subjects: st.subjects.map((sub) => ({
        examinationSubjectId: sub.examinationSubjectId,
        subjectId: sub.subjectId,
        subjectName: sub.subjectName,
        maximumMarks: sub.maximumMarks,
        passingMarks: sub.passingMarks,
        markStatus: sub.markStatus,
        obtainedMarks: sub.obtainedMarks,
        isAbsent: sub.isAbsent,
        entered: sub.entered,
      })),
    })),
    counts: {
      students: (students || []).length,
      subjects: subjectsArray.length,
      effectiveSubjectEntries,
      enteredMarks,
      missingMarks,
      absentMarks,
    },
    issues,
  });
}
