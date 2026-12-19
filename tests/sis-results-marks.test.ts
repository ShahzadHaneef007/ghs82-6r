import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildEffectiveSubjects,
  evaluateMarks,
  normalizeFormB,
  normalizeTerm,
  type SisMark,
  type SisStudent,
  type SisSubject,
} from "../lib/sis/results/marks";
import { compareRollNumbers } from "../lib/students/sort";

const SUBJECTS: SisSubject[] = [
  { id: "ethics", name: "Ethics", maximumMarks: 75, passingMarks: 25, markStatus: "PUBLISHED" },
  { id: "islamiat", name: "Islamiat", maximumMarks: 50, passingMarks: 17, markStatus: "PUBLISHED" },
  { id: "urdu", name: "Urdu", maximumMarks: 50, passingMarks: 17, markStatus: "PUBLISHED" },
  { id: "nazra", name: "Nazra", maximumMarks: 25, passingMarks: 9, markStatus: "PUBLISHED" },
  { id: "gk", name: "General Knowldge", maximumMarks: 50, passingMarks: 17, markStatus: "PUBLISHED" },
  { id: "english", name: "English", maximumMarks: 50, passingMarks: 17, markStatus: "PUBLISHED" },
  { id: "math", name: "Mathematics", maximumMarks: 50, passingMarks: 17, markStatus: "PUBLISHED" },
];

function buildFixture() {
  const students: SisStudent[] = [];
  const effectiveByStudent = new Map<string, Set<string>>();
  const marks: SisMark[] = [];

  for (let index = 1; index <= 40; index += 1) {
    const studentId = `student-${String(index).padStart(2, "0")}`;
    const effective = new Set<string>();

    if (index <= 39) {
      for (const subject of SUBJECTS) {
        if (subject.id !== "ethics") effective.add(subject.id);
      }
    } else {
      effective.add("ethics");
      effective.add("islamiat");
    }

    effectiveByStudent.set(studentId, effective);
    students.push({
      id: studentId,
      firstName: `First${index}`,
      lastName: `Last${index}`,
      fatherName: null,
      rollNumber: String(index),
      formB: `FB${String(index).padStart(3, "0")}`,
      sisStudentId: null,
    });

    for (const subjectId of effective) {
      marks.push({
        subjectId,
        studentId,
        obtainedMarks: null,
        isAbsent: false,
      });
    }
  }

  let absentCount = 0;
  for (const mark of marks) {
    if (absentCount < 5) {
      mark.isAbsent = true;
      mark.obtainedMarks = null;
      absentCount += 1;
    } else {
      const subject = SUBJECTS.find((item) => item.id === mark.subjectId)!;
      mark.obtainedMarks = subject.maximumMarks - 1;
    }
  }

  return { students, subjects: SUBJECTS, effectiveByStudent, marks };
}

function evaluate(fixture: ReturnType<typeof buildFixture>, conflicts: Array<{ studentId: string; subjectId: string }> = []) {
  return evaluateMarks({
    students: fixture.students,
    subjects: fixture.subjects,
    effectiveByStudent: fixture.effectiveByStudent,
    conflicts,
    marks: fixture.marks,
  });
}

describe("normalizeTerm", () => {
  it("maps examination types and canonical terms", () => {
    assert.equal(normalizeTerm("FIRST_TERM"), "FIRST");
    assert.equal(normalizeTerm("MID_TERM"), "SECOND");
    assert.equal(normalizeTerm("SECOND_TERM"), "SECOND");
    assert.equal(normalizeTerm("FINAL_TERM"), "FINAL");
    assert.equal(normalizeTerm("ANNUAL_EXAMINATION"), "FINAL");
    assert.equal(normalizeTerm("first"), "FIRST");
    assert.equal(normalizeTerm(" FIRST-TERM "), "FIRST");
    assert.equal(normalizeTerm("second"), "SECOND");
    assert.equal(normalizeTerm("final"), "FINAL");
  });

  it("returns null for monthly, other and unknown values", () => {
    assert.equal(normalizeTerm("MONTHLY_TEST"), null);
    assert.equal(normalizeTerm("OTHER"), null);
    assert.equal(normalizeTerm("UNKNOWN"), null);
    assert.equal(normalizeTerm(null), null);
    assert.equal(normalizeTerm(""), null);
  });
});

describe("normalizeFormB", () => {
  it("uppercases and strips non A-Z0-9 characters", () => {
    assert.equal(normalizeFormB(" a-b_c "), "ABC");
    assert.equal(normalizeFormB("fb-001"), "FB001");
    assert.equal(normalizeFormB(null), "");
    assert.equal(normalizeFormB(""), "");
    assert.equal(normalizeFormB("انگریزی"), "");
  });
});

describe("buildEffectiveSubjects", () => {
  it("applies class subjects, ADD and EXCLUDE", () => {
    const result = buildEffectiveSubjects({
      studentIds: ["s1", "s2", "s3"],
      classSubjectIds: ["a", "b"],
      assignments: [
        { studentId: "s1", subjectId: "c", assignmentType: "ADD" },
        { studentId: "s2", subjectId: "a", assignmentType: "EXCLUDE" },
      ],
      examSubjectIds: ["a", "b", "c"],
    });

    assert.deepEqual([...result.effectiveByStudent.get("s1")!].sort(), ["a", "b", "c"]);
    assert.deepEqual([...result.effectiveByStudent.get("s2")!].sort(), ["b"]);
    assert.deepEqual([...result.effectiveByStudent.get("s3")!].sort(), ["a", "b"]);
    assert.equal(result.conflicts.length, 0);
  });

  it("ignores assignments outside the examination and flags ADD+EXCLUDE conflicts", () => {
    const result = buildEffectiveSubjects({
      studentIds: ["s1", "s2"],
      classSubjectIds: ["a"],
      assignments: [
        { studentId: "s1", subjectId: "outside", assignmentType: "ADD" },
        { studentId: "s2", subjectId: "c", assignmentType: "ADD" },
        { studentId: "s2", subjectId: "c", assignmentType: "EXCLUDE" },
      ],
      examSubjectIds: ["a", "c"],
    });

    assert.deepEqual([...result.effectiveByStudent.get("s1")!].sort(), ["a"]);
    assert.deepEqual([...result.effectiveByStudent.get("s2")!].sort(), ["a"]);
    assert.equal(result.conflicts.length, 1);
    assert.equal(result.conflicts[0]!.studentId, "s2");
    assert.equal(result.conflicts[0]!.subjectId, "c");
  });
});

describe("evaluateMarks", () => {
  it("returns the expected production-shaped counts with no issues", () => {
    const fixture = buildFixture();
    const result = evaluate(fixture);

    assert.equal(result.counts.students, 40);
    assert.equal(result.counts.subjects, 7);
    assert.equal(result.counts.effectiveSubjectEntries, 236);
    assert.equal(result.counts.enteredMarks, 236);
    assert.equal(result.counts.absentMarks, 5);
    assert.equal(result.counts.missingMarks, 0);
    assert.equal(result.counts.pendingMarks, 0);
    assert.equal(result.counts.outOfRangeMarks, 0);
    assert.equal(result.counts.absentWithMarks, 0);
    assert.equal(result.counts.studentsWithoutSubjects, 0);
    assert.equal(result.counts.conflictingAssignments, 0);
    assert.equal(result.counts.duplicateFormBStudents, 0);
    assert.equal(result.counts.issues, 0);
    assert.equal(result.issues.length, 0);
    assert.equal(result.students.reduce((sum, student) => sum + student.marks.length, 0), 236);
  });

  it("reports missing marks without treating them as zero", () => {
    const fixture = buildFixture();
    fixture.marks.pop();

    const result = evaluate(fixture);

    assert.equal(result.counts.missingMarks, 1);
    assert.equal(result.counts.enteredMarks, 235);
    assert.equal(result.counts.issues, 1);
    assert.equal(result.issues[0]?.code, "MISSING_MARK");
    assert.equal(
      result.students.find((student) => student.marks.some((mark) => mark.status === "missing")) !== undefined,
      true,
    );
  });

  it("reports out-of-range marks", () => {
    const fixture = buildFixture();
    const target = fixture.marks.find((mark) => !mark.isAbsent && mark.obtainedMarks === 49)!;
    target.obtainedMarks = 51;

    const result = evaluate(fixture);

    assert.equal(result.counts.outOfRangeMarks, 1);
    assert.equal(result.counts.enteredMarks, 235);
    assert.equal(result.counts.issues, 1);
    assert.equal(result.issues[0]?.code, "MARK_OUT_OF_RANGE");
  });

  it("reports absent rows that contain marks", () => {
    const fixture = buildFixture();
    const target = fixture.marks.find((mark) => mark.isAbsent)!;
    target.obtainedMarks = 10;

    const result = evaluate(fixture);

    assert.equal(result.counts.absentWithMarks, 1);
    assert.equal(result.counts.absentMarks, 4);
    assert.equal(result.counts.enteredMarks, 235);
    assert.equal(result.counts.issues, 1);
    assert.equal(result.issues[0]?.code, "ABSENT_WITH_MARKS");
  });

  it("treats NULL marks as pending without an issue", () => {
    const fixture = buildFixture();
    const target = fixture.marks.find((mark) => !mark.isAbsent && mark.obtainedMarks === 49)!;
    target.obtainedMarks = null;

    const result = evaluate(fixture);

    assert.equal(result.counts.pendingMarks, 1);
    assert.equal(result.counts.enteredMarks, 235);
    assert.equal(result.counts.issues, 0);
  });

  it("skips unpublished subjects and reports them", () => {
    const fixture = buildFixture();
    const unpublished = SUBJECTS.find((subject) => subject.id === "math")!;
    unpublished.markStatus = "DRAFT";

    const result = evaluate(fixture);

    assert.equal(result.counts.effectiveSubjectEntries, 236);
    assert.equal(result.counts.enteredMarks, 197);
    assert.equal(result.counts.issues, 1);
    assert.equal(result.issues[0]?.code, "SUBJECT_NOT_PUBLISHED");
  });

  it("reports missing Form-B, duplicate Form-B and missing names", () => {
    const fixture = buildFixture();
    fixture.students[1]!.formB = null;
    fixture.students[2]!.formB = " fb-001 ";
    fixture.students[3]!.firstName = "";
    fixture.students[3]!.lastName = "";

    const result = evaluate(fixture);

    assert.ok(result.issues.some((issue) => issue.code === "MISSING_FORM_B"));
    assert.ok(result.issues.some((issue) => issue.code === "DUPLICATE_FORM_B"));
    assert.ok(result.issues.some((issue) => issue.code === "MISSING_STUDENT_NAME"));
    assert.equal(result.counts.duplicateFormBStudents, 2);
  });

  it("reports students with no effective subjects", () => {
    const fixture = buildFixture();
    fixture.students.push({
      id: "student-no-subjects",
      firstName: "No",
      lastName: "Subjects",
      fatherName: null,
      rollNumber: "41",
      formB: "FB041",
      sisStudentId: null,
    });
    fixture.effectiveByStudent.set("student-no-subjects", new Set());

    const result = evaluate(fixture);

    assert.equal(result.counts.students, 41);
    assert.equal(result.counts.studentsWithoutSubjects, 1);
    assert.ok(result.issues.some((issue) => issue.code === "STUDENT_HAS_NO_SUBJECTS"));
  });

  it("reports conflicting assignments", () => {
    const fixture = buildFixture();
    const result = evaluate(fixture, [{ studentId: "student-01", subjectId: "islamiat" }]);

    assert.equal(result.counts.conflictingAssignments, 1);
    assert.ok(result.issues.some((issue) => issue.code === "CONFLICTING_ASSIGNMENT"));
  });
});

describe("roll-number sorting", () => {
  it("orders numerically and puts nulls last", () => {
    assert.ok(compareRollNumbers("2", "10") < 0);
    assert.ok(compareRollNumbers("10", "2") > 0);
    assert.equal(compareRollNumbers(null, "1"), 1);
    assert.equal(compareRollNumbers("1", null), -1);
    assert.equal(compareRollNumbers(null, null), 0);
  });
});