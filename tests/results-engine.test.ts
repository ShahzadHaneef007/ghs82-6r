import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  evaluateSubject,
  determineOverallStatus,
  calculateGrade,
  applyCompetitionRanking,
  round2,
} from "../app/(dashboard)/actions/results/engine";
import type { ExaminationGradeBoundary } from "../types/index";

const boundaries: ExaminationGradeBoundary[] = [
  { id: "1", grading_config_id: "c1", grade: "A+", min_percentage: 90, max_percentage: 100, grade_point: 4, is_pass: true, created_at: "" },
  { id: "2", grading_config_id: "c1", grade: "A", min_percentage: 80, max_percentage: 89.99, grade_point: 3.7, is_pass: true, created_at: "" },
  { id: "3", grading_config_id: "c1", grade: "F", min_percentage: 0, max_percentage: 32.99, grade_point: 0, is_pass: false, created_at: "" },
];

describe("evaluateSubject", () => {
  it("passes at exactly the passing marks boundary", () => {
    const r = evaluateSubject({ maximum_marks: 100, passing_marks: 33, obtained_marks: 33, is_absent: false });
    assert.equal(r.result_status, "PASS");
    assert.equal(r.percentage, 33);
    assert.equal(r.valid, true);
  });

  it("fails below passing marks", () => {
    const r = evaluateSubject({ maximum_marks: 100, passing_marks: 33, obtained_marks: 32, is_absent: false });
    assert.equal(r.result_status, "FAIL");
    assert.equal(r.percentage, 32);
  });

  it("treats zero as a valid numeric mark, not pending", () => {
    const r = evaluateSubject({ maximum_marks: 100, passing_marks: 33, obtained_marks: 0, is_absent: false });
    assert.equal(r.result_status, "FAIL");
    assert.equal(r.percentage, 0);
    assert.equal(r.valid, true);
  });

  it("treats zero obtained with zero passing marks as PASS", () => {
    const r = evaluateSubject({ maximum_marks: 50, passing_marks: 0, obtained_marks: 0, is_absent: false });
    assert.equal(r.result_status, "PASS");
  });

  it("keeps ABSENT distinct from zero and pending", () => {
    const r = evaluateSubject({ maximum_marks: 100, passing_marks: 33, obtained_marks: null, is_absent: true });
    assert.equal(r.result_status, "ABSENT");
    assert.equal(r.percentage, null);
  });

  it("keeps NULL (pending) distinct from zero", () => {
    const r = evaluateSubject({ maximum_marks: 100, passing_marks: 33, obtained_marks: null, is_absent: false });
    assert.equal(r.result_status, "PENDING");
    assert.equal(r.percentage, null);
  });

  it("rejects obtained marks above maximum", () => {
    const r = evaluateSubject({ maximum_marks: 100, passing_marks: 33, obtained_marks: 101, is_absent: false });
    assert.equal(r.valid, false);
    assert.ok(r.validation_error);
  });

  it("rejects negative obtained marks", () => {
    const r = evaluateSubject({ maximum_marks: 100, passing_marks: 33, obtained_marks: -1, is_absent: false });
    assert.equal(r.valid, false);
  });

  it("rounds percentages to 2 decimals", () => {
    const r = evaluateSubject({ maximum_marks: 3, passing_marks: 1, obtained_marks: 1, is_absent: false });
    assert.equal(r.percentage, 33.33);
  });
});

describe("determineOverallStatus", () => {
  it("is INCOMPLETE when any subject is pending", () => {
    assert.equal(
      determineOverallStatus({ total_subjects: 5, pending_subjects: 1, absent_subjects: 0, failed_subjects: 0 }),
      "INCOMPLETE",
    );
  });

  it("is ABSENT_ALL when every subject is absent", () => {
    assert.equal(
      determineOverallStatus({ total_subjects: 5, pending_subjects: 0, absent_subjects: 5, failed_subjects: 0 }),
      "ABSENT_ALL",
    );
  });

  it("is PASS when one subject is absent and the rest pass (absent does not fail)", () => {
    assert.equal(
      determineOverallStatus({ total_subjects: 5, pending_subjects: 0, absent_subjects: 1, failed_subjects: 0 }),
      "PASS",
    );
  });

  it("is FAIL when any numeric subject failed", () => {
    assert.equal(
      determineOverallStatus({ total_subjects: 5, pending_subjects: 0, absent_subjects: 0, failed_subjects: 1 }),
      "FAIL",
    );
  });

  it("is INCOMPLETE for a student with no eligible subjects", () => {
    assert.equal(
      determineOverallStatus({ total_subjects: 0, pending_subjects: 0, absent_subjects: 0, failed_subjects: 0 }),
      "INCOMPLETE",
    );
  });
});

describe("applyCompetitionRanking", () => {
  it("assigns 1, 1, 3 for tied top percentages", () => {
    const ranks = applyCompetitionRanking([
      { overall_percentage: 90, overall_result_status: "PASS" },
      { overall_percentage: 90, overall_result_status: "PASS" },
      { overall_percentage: 80, overall_result_status: "PASS" },
      { overall_percentage: 70, overall_result_status: "FAIL" },
    ]);
    assert.deepEqual(ranks, [1, 1, 3, 4]);
  });

  it("keeps ranks aligned with input order regardless of sorting", () => {
    const ranks = applyCompetitionRanking([
      { overall_percentage: 70, overall_result_status: "PASS" },
      { overall_percentage: 95, overall_result_status: "PASS" },
      { overall_percentage: 80, overall_result_status: "PASS" },
    ]);
    assert.deepEqual(ranks, [3, 1, 2]);
  });

  it("gives no rank to INCOMPLETE results", () => {
    const ranks = applyCompetitionRanking([
      { overall_percentage: 99, overall_result_status: "INCOMPLETE" },
      { overall_percentage: 80, overall_result_status: "PASS" },
    ]);
    assert.deepEqual(ranks, [null, 1]);
  });

  it("gives no rank to ABSENT_ALL results (no percentage)", () => {
    const ranks = applyCompetitionRanking([
      { overall_percentage: null, overall_result_status: "ABSENT_ALL" },
      { overall_percentage: 80, overall_result_status: "PASS" },
    ]);
    assert.deepEqual(ranks, [null, 1]);
  });

  it("treats percentages equal after 2-dp rounding as tied", () => {
    const ranks = applyCompetitionRanking([
      { overall_percentage: round2((45 / 50) * 100), overall_result_status: "PASS" },
      { overall_percentage: round2((90 / 100) * 100), overall_result_status: "PASS" },
      { overall_percentage: 85, overall_result_status: "PASS" },
    ]);
    assert.deepEqual(ranks, [1, 1, 3]);
  });
});

describe("composed section scenario", () => {
  it("ranks two sections independently when scoped per section", () => {
    const sectionA = [
      { overall_percentage: 88, overall_result_status: "PASS" as const },
      { overall_percentage: 77, overall_result_status: "PASS" as const },
    ];
    const sectionB = [
      { overall_percentage: 99, overall_result_status: "PASS" as const },
      { overall_percentage: 60, overall_result_status: "FAIL" as const },
    ];
    assert.deepEqual(applyCompetitionRanking(sectionA), [1, 2]);
    assert.deepEqual(applyCompetitionRanking(sectionB), [1, 2]);
  });
});

describe("calculateGrade", () => {
  it("returns the grade whose range contains the percentage", () => {
    assert.deepEqual(calculateGrade(95, boundaries), { grade: "A+", grade_point: 4 });
    assert.deepEqual(calculateGrade(85, boundaries), { grade: "A", grade_point: 3.7 });
    assert.deepEqual(calculateGrade(10, boundaries), { grade: "F", grade_point: 0 });
  });

  it("returns null grade for null percentage (absent/pending)", () => {
    assert.deepEqual(calculateGrade(null, boundaries), { grade: null, grade_point: null });
  });

  it("returns null grade when percentage falls in a gap", () => {
    assert.deepEqual(calculateGrade(50, boundaries), { grade: null, grade_point: null });
  });
});
