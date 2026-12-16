import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  subjectObtainedLabel,
  subjectStatusLabel,
  overallStatusLabel,
  fmtPct,
} from "../lib/pdf/reportPdf-isomorphic";
import { sanitizeFilename, sortForReport } from "../lib/reports/school-info";
import type { ExaminationSubjectResultSnapshot, StudentReportCardData } from "../types/index";

function sr(partial: Partial<ExaminationSubjectResultSnapshot>): ExaminationSubjectResultSnapshot {
  return {
    id: "1",
    examination_subject_id: "es1",
    subject_name: "Math",
    maximum_marks: 100,
    passing_marks: 33,
    obtained_marks: 80,
    is_absent: false,
    percentage: 80,
    result_status: "PASS",
    grade: "A",
    grade_point: 3.7,
    ...partial,
  };
}

describe("subject labels", () => {
  it("shows obtained marks for pass/fail", () => {
    assert.equal(subjectObtainedLabel(sr({ obtained_marks: 0, result_status: "FAIL", percentage: 0 })), "0");
    assert.equal(subjectObtainedLabel(sr({ obtained_marks: 45 })), "45");
  });

  it("shows Absent for absent rows", () => {
    assert.equal(subjectObtainedLabel(sr({ obtained_marks: null, is_absent: true, result_status: "ABSENT", percentage: null })), "Absent");
    assert.equal(subjectStatusLabel(sr({ result_status: "ABSENT" })), "ABSENT");
  });

  it("shows dash for pending (null, not absent)", () => {
    assert.equal(subjectObtainedLabel(sr({ obtained_marks: null, is_absent: false, result_status: "PENDING", percentage: null })), "-");
    assert.equal(subjectStatusLabel(sr({ result_status: "PENDING" })), "PENDING");
  });
});

describe("overall status + pct", () => {
  it("maps ABSENT_ALL to ABSENT", () => {
    const card = { overall_result_status: "ABSENT_ALL" } as StudentReportCardData;
    assert.equal(overallStatusLabel(card), "ABSENT");
    assert.equal(overallStatusLabel({ overall_result_status: "PASS" } as StudentReportCardData), "PASS");
    assert.equal(overallStatusLabel({ overall_result_status: "INCOMPLETE" } as StudentReportCardData), "INCOMPLETE");
  });

  it("formats percentage", () => {
    assert.equal(fmtPct(null), "-");
    assert.equal(fmtPct(0), "0.00%");
    assert.equal(fmtPct(85.5), "85.50%");
  });
});

describe("sanitizeFilename", () => {
  it("sanitizes unsafe characters", () => {
    assert.equal(sanitizeFilename("Ali Khan / Final: Term?"), "Ali_Khan_Final_Term");
    assert.equal(sanitizeFilename(""), "report");
    assert.equal(sanitizeFilename(null), "report");
    assert.equal(sanitizeFilename("  Class 5 -- A  "), "Class_5_A");
  });
});

describe("sortForReport", () => {
  it("sorts rank asc nulls last then roll numeric", () => {
    const rows = [
      { rank: null, roll_number: "2", student_name: "B" },
      { rank: 2, roll_number: "10", student_name: "C" },
      { rank: 1, roll_number: "5", student_name: "A" },
      { rank: null, roll_number: "1", student_name: "D" },
      { rank: 2, roll_number: "3", student_name: "E" },
    ];
    const sorted = sortForReport(rows);
    assert.deepEqual(sorted.map((r) => r.student_name), ["A", "E", "C", "D", "B"]);
  });

  it("does not mutate input", () => {
    const rows = [
      { rank: 2, roll_number: "1", student_name: "B" },
      { rank: 1, roll_number: "2", student_name: "A" },
    ];
    const copy = [...rows];
    sortForReport(rows);
    assert.deepEqual(rows, copy);
  });
});
