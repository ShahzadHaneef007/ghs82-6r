import { createClient } from "@/lib/supabase/server";
import type {
  MarksCsvMetadata,
  MarksCsvStudent,
  MarksCsvSubject,
  ResolvedMarksContext,
} from "@/lib/marks/marksCsvImport";

type SupabaseClient = NonNullable<ReturnType<typeof createClient>>;

interface ExamCandidate {
  id: string;
  label: string;
}

type ExamResolution =
  | { ok: true; exam: Record<string, unknown> }
  | {
      ok: false;
      status: number;
      error: string;
      candidates?: ExamCandidate[];
    };

type ResolutionResult =
  | { ok: true; context: ResolvedMarksContext }
  | { ok: false; status: number; error: string; candidates?: ExamCandidate[] };

function mapExamTermToType(value: string): string | null {
  const normalized = value.trim().toUpperCase().replace(/[\s-]+/g, "_");
  switch (normalized) {
    case "FIRST_TERM":
    case "FIRST":
      return "FIRST_TERM";
    case "MID_TERM":
    case "MID":
      return "MID_TERM";
    case "SECOND_TERM":
    case "SECOND":
      return "SECOND_TERM";
    case "FINAL_TERM":
    case "FINAL":
      return "FINAL_TERM";
    case "ANNUAL_EXAMINATION":
    case "ANNUAL":
      return "ANNUAL_EXAMINATION";
    case "MONTHLY_TEST":
    case "MONTHLY":
      return "MONTHLY_TEST";
    case "OTHER":
      return "OTHER";
    default:
      return null;
  }
}

function resolveExam(
  exams: Array<Record<string, unknown>>,
  examTerm: string,
): ExamResolution {
  const trimmed = examTerm.trim();
  const lower = trimmed.toLowerCase();

  const exactTitle = exams.filter(
    (exam) => String(exam.title || "").trim().toLowerCase() === lower,
  );
  if (exactTitle.length === 1) return { ok: true, exam: exactTitle[0] };
  if (exactTitle.length > 1) {
    return {
      ok: false,
      status: 409,
      error: `Multiple examinations match "${examTerm}". Please be more specific.`,
      candidates: exactTitle.map((exam) => ({
        id: String(exam.id),
        label: String(exam.title),
      })),
    };
  }

  const type = mapExamTermToType(examTerm);
  if (type) {
    const typeMatches = exams.filter((exam) => exam.examination_type === type);
    if (typeMatches.length === 1) return { ok: true, exam: typeMatches[0] };
    if (typeMatches.length > 1) {
      return {
        ok: false,
        status: 409,
        error: `Multiple examinations of type "${type}" match "${examTerm}". Please specify the examination title.`,
        candidates: typeMatches.map((exam) => ({
          id: String(exam.id),
          label: String(exam.title),
        })),
      };
    }
  }

  const contains = exams.filter((exam) =>
    String(exam.title || "").toLowerCase().includes(lower),
  );
  if (contains.length === 1) return { ok: true, exam: contains[0] };
  if (contains.length > 1) {
    return {
      ok: false,
      status: 409,
      error: `Multiple examinations match "${examTerm}". Please be more specific.`,
      candidates: contains.map((exam) => ({
        id: String(exam.id),
        label: String(exam.title),
      })),
    };
  }

  return {
    ok: false,
    status: 404,
    error: `Examination not found: "${examTerm}" in this academic session.`,
  };
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

function asString(value: unknown, fallback = ""): string {
  return value === null || value === undefined ? fallback : String(value);
}

function asStringOrNull(value: unknown): string | null {
  return value === null || value === undefined ? null : String(value);
}

export interface MarksCsvSubjectScope {
  examinationSubjectId: string;
  session: { id: string; name: string };
  examination: { id: string; title: string; type: string; status: string };
  class: { id: string; name: string };
  section: { id: string; name: string };
  subject: { id: string; name: string };
}

export async function resolveMarksCsvSubjectScope(params: {
  supabase: SupabaseClient;
  examinationSubjectId: string;
}): Promise<
  | { ok: true; scope: MarksCsvSubjectScope }
  | { ok: false; status: number; error: string }
> {
  const { supabase, examinationSubjectId } = params;
  const { data: subject, error: subjectError } = await supabase
    .from("examination_subjects")
    .select(
      `
      id,
      examination_id,
      class_id,
      section_id,
      subject_id,
      examinations!examination_subjects_examination_id_fkey (
        id,
        academic_session_id,
        title,
        examination_type,
        status,
        academic_sessions!examinations_academic_session_id_fkey (name)
      ),
      subjects!examination_subjects_subject_id_fkey (name),
      classes!examination_subjects_class_id_fkey (name)
    `,
    )
    .eq("id", examinationSubjectId)
    .single();

  if (subjectError || !subject) {
    return { ok: false, status: 404, error: "Examination subject not found." };
  }

  const record = subject as Record<string, unknown>;
  const examinationId = asString(record.examination_id);
  const classId = asString(record.class_id);
  const sectionId = asString(record.section_id);

  const { data: examClass, error: examClassError } = await supabase
    .from("examination_classes")
    .select("section_id, sections!examination_classes_section_id_fkey (name)")
    .eq("examination_id", examinationId)
    .eq("class_id", classId)
    .eq("section_id", sectionId)
    .maybeSingle();

  if (examClassError) {
    return { ok: false, status: 500, error: "Failed to load examination class." };
  }
  if (!examClass) {
    return { ok: false, status: 404, error: "Examination class/section not found." };
  }

  const exam = asRecord(record.examinations);
  const examClassRecord = asRecord(examClass);
  const section = asRecord(examClassRecord.sections);

  return {
    ok: true,
    scope: {
      examinationSubjectId: asString(record.id),
      session: {
        id: asString(exam.academic_session_id),
        name: asString(asRecord(exam.academic_sessions).name),
      },
      examination: {
        id: examinationId,
        title: asString(exam.title),
        type: asString(exam.examination_type),
        status: asString(exam.status),
      },
      class: {
        id: classId,
        name: asString(asRecord(record.classes).name),
      },
      section: {
        id: sectionId,
        name: asString(section.name),
      },
      subject: {
        id: asString(record.subject_id),
        name: asString(asRecord(record.subjects).name),
      },
    },
  };
}

export async function resolveMarksCsvContext(params: {
  supabase: SupabaseClient;
  user: { id: string; role: "ADMIN" | "TEACHER" };
  metadata: MarksCsvMetadata;
}): Promise<ResolutionResult> {
  const { supabase, user, metadata } = params;
  const sessionName = metadata.sessionName.trim();
  const examTerm = metadata.examTerm.trim();
  const className = metadata.className.trim();
  const sectionName = metadata.sectionName.trim();

  const { data: sessions, error: sessionError } = await supabase
    .from("academic_sessions")
    .select("id, name")
    .eq("archived", false)
    .ilike("name", sessionName);

  if (sessionError) {
    return { ok: false, status: 500, error: "Failed to load academic sessions." };
  }
  if (!sessions || sessions.length === 0) {
    return {
      ok: false,
      status: 404,
      error: `Academic session not found: "${sessionName}".`,
    };
  }
  if (sessions.length > 1) {
    return {
      ok: false,
      status: 409,
      error: `Multiple academic sessions match "${sessionName}".`,
      candidates: sessions.map((session) => ({
        id: String(asRecord(session).id),
        label: asString(asRecord(session).name),
      })),
    };
  }
  const session = asRecord(sessions[0]);
  const sessionId = asString(session.id);
  const sessionNameValue = asString(session.name);

  const { data: exams, error: examsError } = await supabase
    .from("examinations")
    .select("id, title, examination_type, status, academic_session_id")
    .eq("academic_session_id", sessionId);

  if (examsError) {
    return { ok: false, status: 500, error: "Failed to load examinations." };
  }

  const examResolution = resolveExam(
    (exams || []).map((exam) => asRecord(exam)),
    examTerm,
  );
  if (!examResolution.ok) return examResolution;
  const exam = examResolution.exam;
  const examId = asString(exam.id);

  const { data: classes, error: classesError } = await supabase
    .from("classes")
    .select("id, name")
    .eq("archived", false)
    .ilike("name", className);

  if (classesError) {
    return { ok: false, status: 500, error: "Failed to load classes." };
  }
  if (!classes || classes.length === 0) {
    return { ok: false, status: 404, error: `Class not found: "${className}".` };
  }
  if (classes.length > 1) {
    return {
      ok: false,
      status: 409,
      error: `Multiple classes match "${className}". Please be more specific.`,
      candidates: classes.map((classRow) => ({
        id: String(asRecord(classRow).id),
        label: asString(asRecord(classRow).name),
      })),
    };
  }
  const classRow = asRecord(classes[0]);
  const classId = asString(classRow.id);
  const classNameValue = asString(classRow.name);

  const { data: sections, error: sectionsError } = await supabase
    .from("sections")
    .select("id, name")
    .eq("class_id", classId)
    .eq("archived", false)
    .ilike("name", sectionName);

  if (sectionsError) {
    return { ok: false, status: 500, error: "Failed to load sections." };
  }
  if (!sections || sections.length === 0) {
    return {
      ok: false,
      status: 404,
      error: `Section not found: "${sectionName}" in class "${asString(classRow.name)}".`,
    };
  }
  if (sections.length > 1) {
    return {
      ok: false,
      status: 409,
      error: `Multiple sections match "${sectionName}" in class "${asString(classRow.name)}".`,
      candidates: sections.map((section) => ({
        id: String(asRecord(section).id),
        label: asString(asRecord(section).name),
      })),
    };
  }
  const section = asRecord(sections[0]);
  const sectionId = asString(section.id);
  const sectionNameValue = asString(section.name);

  const { data: examClasses, error: examClassesError } = await supabase
    .from("examination_classes")
    .select("id, section_id, sections!examination_classes_section_id_fkey(id, name)")
    .eq("examination_id", examId)
    .eq("class_id", classId);

  if (examClassesError) {
    return { ok: false, status: 500, error: "Failed to load examination classes." };
  }

  const examClassRows = (examClasses || []).map((row) => asRecord(row));
  if (examClassRows.length === 0) {
    return {
      ok: false,
      status: 404,
      error: `Examination "${asString(exam.title)}" does not include class "${asString(classRow.name)}" / section "${asString(section.name)}".`,
    };
  }

  const matchingExamClass = examClassRows.filter(
    (row) => asStringOrNull(row.section_id) === asString(sectionId),
  );
  if (matchingExamClass.length === 0) {
    const available = [
      ...new Set(
        examClassRows
          .map((row) => asString(asRecord(row.sections).name))
          .filter(Boolean),
      ),
    ];
    return {
      ok: false,
      status: 404,
      error: `Examination "${asString(exam.title)}" does not include section "${asString(section.name)}" for class "${asString(classRow.name)}". Available sections: ${available.join(", ") || "none"}.`,
    };
  }
  if (matchingExamClass.length > 1) {
    return {
      ok: false,
      status: 409,
      error: `Multiple examination class rows found for "${asString(exam.title)}" / "${asString(classRow.name)}" / "${asString(section.name)}".`,
    };
  }

  const { data: examSubjects, error: examSubjectsError } = await supabase
    .from("examination_subjects")
    .select(
      "id, subject_id, section_id, maximum_marks, passing_marks, mark_status, subjects(id, name)",
    )
    .eq("examination_id", examId)
    .eq("class_id", classId)
    .eq("section_id", sectionId);

  if (examSubjectsError) {
    return { ok: false, status: 500, error: "Failed to load examination subjects." };
  }
  if (!examSubjects || examSubjects.length === 0) {
    return {
      ok: false,
      status: 404,
      error: `No examination subjects found for "${asString(exam.title)}" / class "${asString(classRow.name)}".`,
    };
  }

  const subjects: MarksCsvSubject[] = examSubjects.map((row) => {
    const record = asRecord(row);
    const subject = asRecord(record.subjects);
    return {
      examinationSubjectId: asString(record.id),
      subjectId: asString(record.subject_id),
      name: asString(subject.name),
      maximumMarks: Number(record.maximum_marks) || 0,
      passingMarks: Number(record.passing_marks) || 0,
      markStatus: asString(record.mark_status, "DRAFT"),
    };
  });

  const { data: students, error: studentsError } = await supabase
    .from("students")
    .select(
      "id, first_name, last_name, father_name, roll_number, sis_student_id",
    )
    .eq("class_id", classId)
    .eq("section_id", sectionId)
    .eq("academic_session_id", sessionId)
    .eq("status", "ACTIVE");

  if (studentsError) {
    return { ok: false, status: 500, error: "Failed to load students." };
  }
  if (!students || students.length === 0) {
    return {
      ok: false,
      status: 404,
      error: `No active students found for class "${asString(classRow.name)}" / section "${asString(section.name)}" in session "${asString(session.name)}".`,
    };
  }

  const studentList: MarksCsvStudent[] = students.map((row) => {
    const record = asRecord(row);
    return {
      id: asString(record.id),
      rollNumber: asStringOrNull(record.roll_number),
      firstName: asString(record.first_name),
      lastName: asString(record.last_name),
      fatherName: asStringOrNull(record.father_name),
      sisStudentId: asStringOrNull(record.sis_student_id),
    };
  });

  const { data: classSubjects, error: classSubjectsError } = await supabase
    .from("class_subjects")
    .select("subject_id")
    .eq("class_id", classId)
    .eq("academic_session_id", sessionId);

  if (classSubjectsError) {
    return { ok: false, status: 500, error: "Failed to load class subjects." };
  }
  const classSubjectIds = new Set(
    (classSubjects || []).map((row) => asString(asRecord(row).subject_id)),
  );

  const studentIds = studentList.map((student) => student.id);
  const { data: assignments, error: assignmentsError } = await supabase
    .from("student_subject_assignments")
    .select("student_id, subject_id, assignment_type")
    .eq("academic_session_id", sessionId)
    .eq("is_active", true)
    .in("student_id", studentIds);

  if (assignmentsError) {
    return {
      ok: false,
      status: 500,
      error: "Failed to load student subject assignments.",
    };
  }

  const assignmentMap = new Map<string, Map<string, string>>();
  for (const row of assignments || []) {
    const record = asRecord(row);
    const studentId = asString(record.student_id);
    const subjectId = asString(record.subject_id);
    if (!assignmentMap.has(studentId)) assignmentMap.set(studentId, new Map());
    assignmentMap.get(studentId)!.set(subjectId, asString(record.assignment_type));
  }

  const eligibleSubjectIdsByStudent: Record<string, string[]> = {};
  for (const student of studentList) {
    const studentAssignments = assignmentMap.get(student.id);
    const eligible: string[] = [];
    for (const subject of subjects) {
      const assignmentType = studentAssignments?.get(subject.subjectId);
      if (assignmentType === "EXCLUDE") continue;
      if (assignmentType === "ADD" || classSubjectIds.has(subject.subjectId)) {
        eligible.push(subject.subjectId);
      }
    }
    eligibleSubjectIdsByStudent[student.id] = eligible;
  }

  let authorizedSubjectIds: string[] | null = null;
  if (user.role !== "ADMIN") {
    let teacherAssignmentsQuery = supabase
      .from("teacher_assignments")
      .select("subject_id")
      .eq("teacher_id", user.id)
      .eq("class_id", classId)
      .eq("academic_session_id", sessionId)
      .in(
        "subject_id",
        subjects.map((subject) => subject.subjectId),
      );

    if (sectionId) {
      teacherAssignmentsQuery = teacherAssignmentsQuery.eq("section_id", sectionId);
    } else {
      teacherAssignmentsQuery = teacherAssignmentsQuery.is("section_id", null);
    }

    const { data: teacherAssignments, error: teacherAssignmentsError } =
      await teacherAssignmentsQuery;

    if (teacherAssignmentsError) {
      return {
        ok: false,
        status: 500,
        error: "Failed to load teacher assignments.",
      };
    }

    authorizedSubjectIds = (teacherAssignments || []).map((row) =>
      asString(asRecord(row).subject_id),
    );
    if (authorizedSubjectIds.length === 0) {
      return {
        ok: false,
        status: 403,
        error: `You are not assigned to any subject in "${asString(exam.title)}" / class "${asString(classRow.name)}" / section "${asString(section.name)}". Ask an administrator to assign you.`,
      };
    }
  }

  return {
    ok: true,
    context: {
      session: { id: sessionId, name: sessionNameValue },
      examination: {
        id: examId,
        title: asString(exam.title),
        type: asString(exam.examination_type),
        status: asString(exam.status),
      },
      class: { id: classId, name: classNameValue },
      section: { id: sectionId, name: sectionNameValue },
      subjects,
      students: studentList,
      eligibleSubjectIdsByStudent,
      authorizedSubjectIds,
      isAdmin: user.role === "ADMIN",
    },
  };
}