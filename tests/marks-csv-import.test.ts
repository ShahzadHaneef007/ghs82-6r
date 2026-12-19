import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildMarksCsvTemplate,
  buildMarksImportPlan,
  parseCsvBuffer,
  parseMarksCell,
  parseMarksCsv,
  type ResolvedMarksContext,
} from "../lib/marks/marksCsvImport";

function makeContext(overrides: Partial<ResolvedMarksContext> = {}): ResolvedMarksContext {
  return {
    session: { id: "session-1", name: "2026-2027" },
    examination: { id: "exam-1", title: "Mid Term", type: "MID_TERM", status: "DRAFT" },
    class: { id: "class-1", name: "10" },
    section: { id: "section-1", name: "Iqbal" },
    subjects: [
      {
        examinationSubjectId: "es-math",
        subjectId: "sub-math",
        name: "Mathematics",
        maximumMarks: 100,
        passingMarks: 40,
        markStatus: "DRAFT",
      },
      {
        examinationSubjectId: "es-eng",
        subjectId: "sub-eng",
        name: "English",
        maximumMarks: 50,
        passingMarks: 20,
        markStatus: "RETURNED",
      },
      {
        examinationSubjectId: "es-isl",
        subjectId: "sub-isl",
        name: "Islamiat",
        maximumMarks: 100,
        passingMarks: 40,
        markStatus: "PUBLISHED",
      },
    ],
    students: [
      {
        id: "stu-1",
        rollNumber: "1",
        firstName: "Ali",
        lastName: "Khan",
        fatherName: null,
        sisStudentId: null,
      },
      {
        id: "stu-2",
        rollNumber: "2",
        firstName: "Sara",
        lastName: "Ahmed",
        fatherName: null,
        sisStudentId: null,
      },
      {
        id: "stu-3",
        rollNumber: "3",
        firstName: "Usman",
        lastName: "Raza",
        fatherName: null,
        sisStudentId: null,
      },
    ],
    eligibleSubjectIdsByStudent: {
      "stu-1": ["sub-math", "sub-eng", "sub-isl"],
      "stu-2": ["sub-math", "sub-eng", "sub-isl"],
      "stu-3": ["sub-math", "sub-eng"],
    },
    authorizedSubjectIds: null,
    isAdmin: true,
    ...overrides,
  };
}

function parse(csv: string) {
  const result = parseMarksCsv(csv);
  assert.ok(result.parsed, result.error);
  return result.parsed;
}

const HEADERS =
  "Academic Session,Exam / Term,Class,Section,Teacher Name,Roll Number,Student Name,Mathematics,English,Islamiat";

describe("parseCsvBuffer", () => {
  it("parses quoted fields, CRLF, and a BOM", () => {
    const csv = "\uFEFFRoll Number,Student Name,Marks\r\n1,\"Khan, Ali\",85\r\n2,Sara,90\r\n";
    const rows = parseCsvBuffer(csv);
    assert.deepEqual(rows[0], ["Roll Number", "Student Name", "Marks"]);
    assert.deepEqual(rows[1], ["1", "Khan, Ali", "85"]);
    assert.deepEqual(rows[2], ["2", "Sara", "90"]);
  });

  it("detects semicolon delimiters", () => {
    const rows = parseCsvBuffer("Roll Number;Student Name\n1;Ali\n");
    assert.deepEqual(rows[1], ["1", "Ali"]);
  });
});

describe("parseMarksCell", () => {
  it("treats blank as pending and A/Absent as absent", () => {
    assert.deepEqual(parseMarksCell("", 100), { kind: "pending" });
    assert.deepEqual(parseMarksCell("   ", 100), { kind: "pending" });
    assert.deepEqual(parseMarksCell("A", 100), { kind: "absent" });
    assert.deepEqual(parseMarksCell("absent", 100), { kind: "absent" });
  });

  it("parses whole numbers and enforces the maximum", () => {
    assert.deepEqual(parseMarksCell("85", 100), { kind: "numeric", value: 85 });
    assert.deepEqual(parseMarksCell("0", 100), { kind: "numeric", value: 0 });
    assert.equal(parseMarksCell("101", 100).kind, "invalid");
    assert.match((parseMarksCell("101", 100) as { error: string }).error, /exceed the maximum/);
  });

  it("rejects negatives, decimals, and text", () => {
    assert.match((parseMarksCell("-1", 100) as { error: string }).error, /negative/);
    assert.match((parseMarksCell("85.5", 100) as { error: string }).error, /whole number/);
    assert.match((parseMarksCell("abc", 100) as { error: string }).error, /whole number/);
  });
});

describe("parseMarksCsv", () => {
  it("requires the metadata and roll columns", () => {
    const result = parseMarksCsv("Roll Number,Mathematics\n1,85\n");
    assert.equal(result.parsed, null);
    assert.match(result.error || "", /Missing required column\(s\): Academic Session, Exam \/ Term, Class, Section/);
  });

  it("rejects duplicate columns", () => {
    const result = parseMarksCsv(
      `${HEADERS},Mathematics\n2026-2027,Mid Term,10,Iqbal,T,1,Ali,85,90,A,85\n`,
    );
    assert.equal(result.parsed, null);
    assert.match(result.error || "", /Duplicate column/);
  });

  it("rejects inconsistent metadata across rows", () => {
    const result = parseMarksCsv(
      `${HEADERS}\n2026-2027,Mid Term,10,Iqbal,T,1,Ali,85,90,A\n2026-2027,Mid Term,9,Iqbal,T,2,Sara,80,90,A\n`,
    );
    assert.equal(result.parsed, null);
    assert.match(result.error || "", /different metadata/);
  });
});

describe("buildMarksCsvTemplate", () => {
  it("includes students and empty subject columns", () => {
    const parsed = parse(buildMarksCsvTemplate(makeContext()));
    assert.deepEqual(parsed.headers, [
      "Academic Session",
      "Exam / Term",
      "Class",
      "Section",
      "Teacher Name",
      "Roll Number",
      "Student Name",
      "Mathematics",
      "English",
      "Islamiat",
    ]);
    const rows = parsed.rows.slice(1);
    assert.equal(rows.length, 3);
    assert.equal(parsed.metadata.examTerm, "Mid Term");
    assert.equal(parsed.metadata.className, "10");
    assert.equal(parsed.metadata.sectionName, "Iqbal");
    assert.equal(rows[0][5], "1");
    assert.equal(rows[0][6], "Ali Khan");
    for (const row of rows) {
      assert.deepEqual(row.slice(7), ["", "", ""]);
    }
  });

  it("filters subject columns to authorized subjects for teachers", () => {
    const csv = buildMarksCsvTemplate(
      makeContext({
        isAdmin: false,
        authorizedSubjectIds: ["sub-math", "sub-isl"],
      }),
    );
    const parsed = parse(csv);
    assert.deepEqual(parsed.headers.slice(7), ["Mathematics", "Islamiat"]);
    assert.equal(parsed.rows.length, 4);
  });

  it("omits students without roll numbers", () => {
    const base = makeContext();
    const parsed = parse(
      buildMarksCsvTemplate({
        ...base,
        students: [
          ...base.students,
          {
            id: "stu-4",
            rollNumber: null,
            firstName: "No",
            lastName: "Roll",
            fatherName: null,
            sisStudentId: null,
          },
        ],
      }),
    );
    assert.equal(parsed.rows.length, 4);
  });
});

describe("buildMarksImportPlan", () => {
  const csv = [
    HEADERS,
    "2026-2027,Mid Term,10,Iqbal,Ahmed Khan,1,Ali Khan,85,40,A",
    "2026-2027,Mid Term,10,Iqbal,Ahmed Khan,2,Sara Ahmed,90,,80",
    "2026-2027,Mid Term,10,Iqbal,Ahmed Khan,3,Usman Raza,70,30,90",
    "2026-2027,Mid Term,10,Iqbal,Ahmed Khan,4,Unknown Student,50,20,50",
    "2026-2027,Mid Term,10,Iqbal,Ahmed Khan,1,Ali Khan,10,10,10",
  ].join("\n");

  it("builds valid marks and reports row/cell issues", () => {
    const plan = buildMarksImportPlan(parse(csv), makeContext());
    assert.equal(plan.ok, true);

    assert.equal(plan.summary.totalRows, 5);
    assert.equal(plan.summary.validRows, 2);
    assert.equal(plan.summary.invalidRows, 3);
    assert.equal(plan.summary.marksToSave, 7);
    assert.equal(plan.summary.absentCells, 1);
    assert.equal(plan.summary.pendingCells, 1);
    assert.equal(plan.summary.matchedStudents, 3);
    assert.equal(plan.summary.unmatchedRolls, 1);
    assert.equal(plan.summary.duplicateRolls, 1);
    assert.equal(plan.summary.skippedCells, 7);

    const pairs = plan.validMarks.map(
      (mark) => `${mark.student_id}:${mark.examination_subject_id}:${mark.obtained_marks}:${mark.is_absent}`,
    );
    assert.deepEqual(pairs.sort(), [
      "stu-1:es-eng:40:false",
      "stu-1:es-isl:null:true",
      "stu-1:es-math:85:false",
      "stu-2:es-isl:80:false",
      "stu-2:es-math:90:false",
      "stu-3:es-eng:30:false",
      "stu-3:es-math:70:false",
    ].sort());

    const row3 = plan.rows.find((row) => row.rowNumber === 4);
    assert.ok(row3);
    assert.match(row3.cellErrors.Islamiat || "", /not eligible/);

    const row4 = plan.rows.find((row) => row.rowNumber === 5);
    assert.ok(row4);
    assert.equal(row4.errors.length, 1);
    assert.match(row4.errors[0], /No active student found/);

    const row5 = plan.rows.find((row) => row.rowNumber === 6);
    assert.ok(row5);
    assert.equal(row5.validMarks.length, 0);
    assert.match(row5.errors[0] || "", /Duplicate Roll Number 1/);
  });

  it("blocks locked subjects for non-admins", () => {
    const base = makeContext({
      isAdmin: false,
      authorizedSubjectIds: ["es-math", "es-eng", "es-isl"],
    });
    const context: ResolvedMarksContext = {
      ...base,
      subjects: base.subjects.map((subject) =>
        subject.examinationSubjectId === "es-isl"
          ? { ...subject, markStatus: "APPROVED" }
          : subject,
      ),
    };
    const plan = buildMarksImportPlan(
      parse(
        [
          HEADERS,
          "2026-2027,Mid Term,10,Iqbal,T,1,Ali Khan,85,40,70",
        ].join("\n"),
      ),
      context,
    );
    assert.equal(plan.ok, true);
    assert.equal(plan.validMarks.length, 2);
    const row = plan.rows[0];
    assert.match(row.cellErrors.Islamiat || "", /only an administrator/);
  });

  it("blocks unauthorized subjects for non-admins", () => {
    const context = makeContext({
      isAdmin: false,
      authorizedSubjectIds: ["es-math", "es-eng"],
    });
    const plan = buildMarksImportPlan(
      parse(
        [
          HEADERS,
          "2026-2027,Mid Term,10,Iqbal,T,1,Ali Khan,85,40,70",
        ].join("\n"),
      ),
      context,
    );
    assert.equal(plan.ok, true);
    assert.equal(plan.validMarks.length, 2);
    const row = plan.rows[0];
    assert.match(row.cellErrors.Islamiat || "", /not authorized/);
  });

  it("rejects missing subject columns", () => {
    const plan = buildMarksImportPlan(
      parse(
        [
          "Academic Session,Exam / Term,Class,Section,Roll Number,Student Name,Mathematics,English",
          "2026-2027,Mid Term,10,Iqbal,1,Ali Khan,85,90",
        ].join("\n"),
      ),
      makeContext(),
    );
    assert.equal(plan.ok, false);
    assert.match(plan.error || "", /Missing subject column\(s\)/);
  });

  it("rejects unknown subject columns", () => {
    const plan = buildMarksImportPlan(
      parse(
        [
          `${HEADERS},Geography`,
          "2026-2027,Mid Term,10,Iqbal,T,1,Ali Khan,85,90,80,50",
        ].join("\n"),
      ),
      makeContext(),
    );
    assert.equal(plan.ok, false);
    assert.match(plan.error || "", /Unknown subject column/);
  });
});