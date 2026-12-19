export type NormalizedTerm = "FIRST" | "SECOND" | "FINAL" | null;

const SUPPORTED_EXAM_TYPES = new Set([
  "FIRST_TERM",
  "MID_TERM",
  "SECOND_TERM",
  "FINAL_TERM",
  "ANNUAL_EXAMINATION",
]);

/**
 * Canonicalize a term or examination type. Supports FIRST, FIRST_TERM,
 * SECOND, MID_TERM, SECOND_TERM, FINAL, FINAL_TERM and ANNUAL_EXAMINATION.
 * MONTHLY_TEST, OTHER and unknown values return null.
 */
export function normalizeTerm(input: string | null | undefined): NormalizedTerm {
  const value = String(input ?? "").trim().toUpperCase().replace(/[\s-]+/g, "_");
  if (value === "FIRST" || value === "FIRST_TERM") return "FIRST";
  if (value === "SECOND" || value === "MID_TERM" || value === "SECOND_TERM") return "SECOND";
  if (value === "FINAL" || value === "FINAL_TERM" || value === "ANNUAL_EXAMINATION") return "FINAL";
  return null;
}

export function isSupportedExamType(type: string | null | undefined): boolean {
  return SUPPORTED_EXAM_TYPES.has(String(type ?? "").trim().toUpperCase());
}

export function termLabel(term: NormalizedTerm): string | null {
  if (term === "FIRST") return "First Term";
  if (term === "SECOND") return "Second Term";
  if (term === "FINAL") return "Final Term";
  return null;
}

/** Form-B is uppercased and stripped to A-Z0-9 for matching/deduplication. */
export function normalizeFormB(value: string | null | undefined): string {
  return String(value ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export interface EffectiveSubjectAssignment {
  studentId: string;
  subjectId: string;
  assignmentType: string;
}

export interface BuildEffectiveSubjectsInput {
  studentIds: Iterable<string>;
  classSubjectIds: Iterable<string>;
  assignments: Iterable<EffectiveSubjectAssignment>;
  examSubjectIds: Iterable<string>;
}

export interface EffectiveSubjectsResult {
  effectiveByStudent: Map<string, Set<string>>;
  conflicts: Array<{ studentId: string; subjectId: string }>;
}

/**
 * Resolve effective subjects per student: class subjects for the session,
 * plus active ADD assignments, minus active EXCLUDE assignments. Only exam
 * subjects are included. ADD+EXCLUDE for the same subject is reported as a
 * conflict and the subject is excluded from the effective set.
 */
export function buildEffectiveSubjects(
  input: BuildEffectiveSubjectsInput,
): EffectiveSubjectsResult {
  const examSubjects = new Set(input.examSubjectIds);
  const classSubjects = new Set(
    [...input.classSubjectIds].filter((id) => examSubjects.has(id)),
  );

  const adds = new Map<string, Set<string>>();
  const excludes = new Map<string, Set<string>>();

  for (const assignment of input.assignments) {
    if (!examSubjects.has(assignment.subjectId)) continue;
    if (assignment.assignmentType === "ADD") {
      const set = adds.get(assignment.studentId) ?? new Set<string>();
      set.add(assignment.subjectId);
      adds.set(assignment.studentId, set);
    } else if (assignment.assignmentType === "EXCLUDE") {
      const set = excludes.get(assignment.studentId) ?? new Set<string>();
      set.add(assignment.subjectId);
      excludes.set(assignment.studentId, set);
    }
  }

  const effectiveByStudent = new Map<string, Set<string>>();
  const conflicts: Array<{ studentId: string; subjectId: string }> = [];

  for (const studentId of input.studentIds) {
    const add = adds.get(studentId) ?? new Set<string>();
    const exclude = excludes.get(studentId) ?? new Set<string>();

    for (const subjectId of add) {
      if (exclude.has(subjectId)) conflicts.push({ studentId, subjectId });
    }

    const effective = new Set<string>();
    for (const subjectId of classSubjects) effective.add(subjectId);
    for (const subjectId of add) effective.add(subjectId);
    for (const subjectId of exclude) effective.delete(subjectId);
    effectiveByStudent.set(studentId, effective);
  }

  return { effectiveByStudent, conflicts };
}

export interface SisStudent {
  id: string;
  firstName: string | null;
  lastName: string | null;
  fatherName: string | null;
  rollNumber: string | null;
  formB: string | null;
  sisStudentId: string | null;
}

export interface SisSubject {
  id: string;
  name: string;
  maximumMarks: number;
  passingMarks: number;
  markStatus: string;
}

export interface SisMark {
  subjectId: string;
  studentId: string;
  obtainedMarks: number | null;
  isAbsent: boolean;
}

export type MarkEntryStatus =
  | "entered"
  | "absent"
  | "pending"
  | "missing"
  | "out_of_range"
  | "absent_with_marks";

export interface StudentMark {
  studentId: string;
  subjectId: string;
  subjectName: string;
  maximumMarks: number;
  obtainedMarks: number | null;
  isAbsent: boolean;
  status: MarkEntryStatus;
}

export interface SisIssue {
  code: string;
  message: string;
  studentId?: string;
  studentName?: string;
  rollNumber?: string | null;
  subjectId?: string;
  subjectName?: string;
}

export interface EvaluatedStudent {
  studentId: string;
  firstName: string;
  lastName: string;
  name: string;
  fatherName: string | null;
  rollNumber: string | null;
  formB: string | null;
  sisStudentId: string | null;
  marks: StudentMark[];
}

export interface MarksCounts {
  students: number;
  subjects: number;
  effectiveSubjectEntries: number;
  enteredMarks: number;
  absentMarks: number;
  pendingMarks: number;
  missingMarks: number;
  outOfRangeMarks: number;
  absentWithMarks: number;
  studentsWithoutSubjects: number;
  conflictingAssignments: number;
  duplicateFormBStudents: number;
  issues: number;
}

export interface MarksEvaluation {
  students: EvaluatedStudent[];
  counts: MarksCounts;
  issues: SisIssue[];
}

export function emptyMarksCounts(): MarksCounts {
  return {
    students: 0,
    subjects: 0,
    effectiveSubjectEntries: 0,
    enteredMarks: 0,
    absentMarks: 0,
    pendingMarks: 0,
    missingMarks: 0,
    outOfRangeMarks: 0,
    absentWithMarks: 0,
    studentsWithoutSubjects: 0,
    conflictingAssignments: 0,
    duplicateFormBStudents: 0,
    issues: 0,
  };
}

/**
 * Evaluate stored marks for a class/section. Only PUBLISHED subjects are
 * evaluated; absent rows with marks, missing rows, NULL rows and out-of-range
 * values are reported as issues without overwriting stored data.
 */
export function evaluateMarks(input: {
  students: SisStudent[];
  subjects: SisSubject[];
  effectiveByStudent: Map<string, Set<string>>;
  conflicts: Array<{ studentId: string; subjectId: string }>;
  marks: SisMark[];
}): MarksEvaluation {
  const counts: MarksCounts = {
    ...emptyMarksCounts(),
    students: input.students.length,
    subjects: input.subjects.length,
    conflictingAssignments: input.conflicts.length,
  };

  const issues: SisIssue[] = [];
  const marksByKey = new Map<string, SisMark>();
  for (const mark of input.marks) {
    marksByKey.set(`${mark.studentId}\u0000${mark.subjectId}`, mark);
  }

  const subjectById = new Map(input.subjects.map((subject) => [subject.id, subject]));

  for (const subject of input.subjects) {
    if (subject.markStatus !== "PUBLISHED") {
      issues.push({
        code: "SUBJECT_NOT_PUBLISHED",
        message: `Marks for ${subject.name} are ${subject.markStatus}; only PUBLISHED subjects are available.`,
        subjectId: subject.id,
        subjectName: subject.name,
      });
    }

    const hasEligibleStudent = input.students.some((student) =>
      input.effectiveByStudent.get(student.id)?.has(subject.id),
    );
    if (!hasEligibleStudent) {
      issues.push({
        code: "SUBJECT_NO_ELIGIBLE_STUDENTS",
        message: `No active student is eligible for ${subject.name}.`,
        subjectId: subject.id,
        subjectName: subject.name,
      });
    }
  }

  const formBGroups = new Map<string, string[]>();
  for (const student of input.students) {
    const normalized = normalizeFormB(student.formB);
    if (!normalized) continue;
    const ids = formBGroups.get(normalized) ?? [];
    ids.push(student.id);
    formBGroups.set(normalized, ids);
  }

  const duplicateFormBStudents = new Set<string>();
  for (const ids of formBGroups.values()) {
    if (ids.length > 1) for (const id of ids) duplicateFormBStudents.add(id);
  }
  counts.duplicateFormBStudents = duplicateFormBStudents.size;

  const evaluatedStudents: EvaluatedStudent[] = input.students.map((student) => {
    const firstName = (student.firstName ?? "").trim();
    const lastName = (student.lastName ?? "").trim();
    const name = `${firstName} ${lastName}`.trim();
    const effective = input.effectiveByStudent.get(student.id) ?? new Set<string>();
    const normalizedFormB = normalizeFormB(student.formB);

    if (effective.size === 0) {
      issues.push({
        code: "STUDENT_HAS_NO_SUBJECTS",
        message: "Student has no effective subjects for this examination/class.",
        studentId: student.id,
        studentName: name,
        rollNumber: student.rollNumber,
      });
      counts.studentsWithoutSubjects++;
    }

    if (normalizedFormB === "") {
      issues.push({
        code: "MISSING_FORM_B",
        message: "Student Form-B is missing.",
        studentId: student.id,
        studentName: name,
        rollNumber: student.rollNumber,
      });
    } else if (duplicateFormBStudents.has(student.id)) {
      issues.push({
        code: "DUPLICATE_FORM_B",
        message: `Student Form-B ${normalizedFormB} is duplicated within the class/section.`,
        studentId: student.id,
        studentName: name,
        rollNumber: student.rollNumber,
      });
    }

    if (firstName === "" && lastName === "") {
      issues.push({
        code: "MISSING_STUDENT_NAME",
        message: "Student first and last name are missing.",
        studentId: student.id,
        studentName: name,
        rollNumber: student.rollNumber,
      });
    }

    for (const conflict of input.conflicts) {
      if (conflict.studentId !== student.id) continue;
      const subject = subjectById.get(conflict.subjectId);
      issues.push({
        code: "CONFLICTING_ASSIGNMENT",
        message: `Conflicting subject assignment for ${subject?.name ?? "a subject"}.`,
        studentId: student.id,
        studentName: name,
        rollNumber: student.rollNumber,
        subjectId: conflict.subjectId,
        subjectName: subject?.name,
      });
    }

    const marks: StudentMark[] = [];

    for (const subject of input.subjects) {
      if (!effective.has(subject.id)) continue;
      counts.effectiveSubjectEntries++;

      if (subject.markStatus !== "PUBLISHED") continue;

      const mark = marksByKey.get(`${student.id}\u0000${subject.id}`);

      if (!mark) {
        issues.push({
          code: "MISSING_MARK",
          message: `Missing mark for ${name || "student"} in ${subject.name}.`,
          studentId: student.id,
          studentName: name,
          rollNumber: student.rollNumber,
          subjectId: subject.id,
          subjectName: subject.name,
        });
        counts.missingMarks++;
        marks.push({
          studentId: student.id,
          subjectId: subject.id,
          subjectName: subject.name,
          maximumMarks: subject.maximumMarks,
          obtainedMarks: null,
          isAbsent: false,
          status: "missing",
        });
        continue;
      }

      if (mark.isAbsent && mark.obtainedMarks !== null) {
        issues.push({
          code: "ABSENT_WITH_MARKS",
          message: `Absent row has marks for ${name || "student"} in ${subject.name}.`,
          studentId: student.id,
          studentName: name,
          rollNumber: student.rollNumber,
          subjectId: subject.id,
          subjectName: subject.name,
        });
        counts.absentWithMarks++;
        marks.push({
          studentId: student.id,
          subjectId: subject.id,
          subjectName: subject.name,
          maximumMarks: subject.maximumMarks,
          obtainedMarks: mark.obtainedMarks,
          isAbsent: true,
          status: "absent_with_marks",
        });
        continue;
      }

      if (mark.isAbsent) {
        counts.absentMarks++;
        counts.enteredMarks++;
        marks.push({
          studentId: student.id,
          subjectId: subject.id,
          subjectName: subject.name,
          maximumMarks: subject.maximumMarks,
          obtainedMarks: null,
          isAbsent: true,
          status: "absent",
        });
        continue;
      }

      if (mark.obtainedMarks === null) {
        counts.pendingMarks++;
        marks.push({
          studentId: student.id,
          subjectId: subject.id,
          subjectName: subject.name,
          maximumMarks: subject.maximumMarks,
          obtainedMarks: null,
          isAbsent: false,
          status: "pending",
        });
        continue;
      }

      if (mark.obtainedMarks < 0 || mark.obtainedMarks > subject.maximumMarks) {
        issues.push({
          code: "MARK_OUT_OF_RANGE",
          message: `Mark ${mark.obtainedMarks} for ${name || "student"} in ${subject.name} is outside 0-${subject.maximumMarks}.`,
          studentId: student.id,
          studentName: name,
          rollNumber: student.rollNumber,
          subjectId: subject.id,
          subjectName: subject.name,
        });
        counts.outOfRangeMarks++;
        marks.push({
          studentId: student.id,
          subjectId: subject.id,
          subjectName: subject.name,
          maximumMarks: subject.maximumMarks,
          obtainedMarks: mark.obtainedMarks,
          isAbsent: false,
          status: "out_of_range",
        });
        continue;
      }

      counts.enteredMarks++;
      marks.push({
        studentId: student.id,
        subjectId: subject.id,
        subjectName: subject.name,
        maximumMarks: subject.maximumMarks,
        obtainedMarks: mark.obtainedMarks,
        isAbsent: false,
        status: "entered",
      });
    }

    return {
      studentId: student.id,
      firstName,
      lastName,
      name,
      fatherName: student.fatherName,
      rollNumber: student.rollNumber,
      formB: normalizedFormB || null,
      sisStudentId: student.sisStudentId,
      marks,
    };
  });

  counts.issues = issues.length;

  return { students: evaluatedStudents, counts, issues };
}