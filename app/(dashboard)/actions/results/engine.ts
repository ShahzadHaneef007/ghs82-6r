import type {
  OverallResultStatus,
  SubjectResultStatus,
  ExaminationGradeBoundary,
} from "@/types/index";

/**
 * Pure result-calculation helpers (no database / server dependencies).
 * Shared by the centralized calculation engine and unit tests so every
 * page and report uses identical rules.
 *
 * Documented rules:
 * - Zero is a valid numeric mark.
 * - ABSENT is distinct from zero and from pending (NULL) marks.
 * - Pending (NULL) marks are never treated as zero.
 * - A subject is PASS when obtained_marks >= passing_marks.
 * - Overall status:
 *   - INCOMPLETE when any eligible subject mark is pending.
 *   - ABSENT_ALL when every eligible subject is ABSENT.
 *   - FAIL when any numeric subject failed.
 *   - PASS otherwise (absent subjects do not fail the student;
 *     totals/percentage are computed from numeric subjects only).
 * - Totals (maximum/obtained) accumulate numeric subjects only;
 *   ABSENT and PENDING subjects contribute to neither total, so they
 *   are never silently treated as zero.
 * - Ranking: competition ranking (1, 1, 3) within one
 *   examination + class + section, by overall percentage rounded to
 *   2 decimal places (matching DECIMAL(5,2) storage). INCOMPLETE
 *   results and results without a percentage (ABSENT_ALL) get no rank.
 */

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export interface SubjectEvaluation {
  percentage: number | null;
  result_status: SubjectResultStatus;
  valid: boolean;
  validation_error?: string;
}

export function evaluateSubject(input: {
  maximum_marks: number;
  passing_marks: number;
  obtained_marks: number | null;
  is_absent: boolean;
}): SubjectEvaluation {
  const { maximum_marks, passing_marks, obtained_marks, is_absent } = input;

  if (is_absent) {
    return { percentage: null, result_status: "ABSENT", valid: true };
  }

  if (obtained_marks === null) {
    return { percentage: null, result_status: "PENDING", valid: true };
  }

  if (obtained_marks < 0) {
    return {
      percentage: null,
      result_status: "FAIL",
      valid: false,
      validation_error: `Obtained marks ${obtained_marks} are negative.`,
    };
  }

  if (obtained_marks > maximum_marks) {
    return {
      percentage: null,
      result_status: "FAIL",
      valid: false,
      validation_error: `Obtained marks ${obtained_marks} exceed maximum marks ${maximum_marks}.`,
    };
  }

  const percentage = maximum_marks > 0 ? round2((obtained_marks / maximum_marks) * 100) : null;
  return {
    percentage,
    result_status: obtained_marks >= passing_marks ? "PASS" : "FAIL",
    valid: true,
  };
}

export function determineOverallStatus(input: {
  total_subjects: number;
  pending_subjects: number;
  absent_subjects: number;
  failed_subjects: number;
}): OverallResultStatus {
  const { total_subjects, pending_subjects, absent_subjects, failed_subjects } = input;

  if (total_subjects === 0 || pending_subjects > 0) {
    return "INCOMPLETE";
  }
  if (absent_subjects === total_subjects) {
    return "ABSENT_ALL";
  }
  if (failed_subjects > 0 || absent_subjects > 0) {
    return "FAIL";
  }
  return "PASS";
}

export function calculateGrade(
  percentage: number | null,
  boundaries: ExaminationGradeBoundary[],
): { grade: string | null; grade_point: number | null } {
  if (percentage === null) {
    return { grade: null, grade_point: null };
  }
  for (const b of boundaries) {
    if (percentage >= b.min_percentage && percentage <= b.max_percentage) {
      return { grade: b.grade, grade_point: b.grade_point };
    }
  }
  return { grade: null, grade_point: null };
}

export interface RankableResult {
  overall_percentage: number | null;
  overall_result_status: OverallResultStatus;
}

/**
 * Competition ranking (1, 1, 3): tied percentages share a rank and the
 * next rank skips the tied positions. Returns ranks aligned with the
 * input order (null for ineligible results). Input must already be
 * scoped to a single examination + class + section.
 */
export function applyCompetitionRanking<T extends RankableResult>(results: T[]): Array<number | null> {
  const ranks: Array<number | null> = results.map(() => null);

  const eligible = results
    .map((r, index) => ({ r, index }))
    .filter((x) => x.r.overall_result_status !== "INCOMPLETE" && x.r.overall_percentage !== null)
    .sort((a, b) => (b.r.overall_percentage as number) - (a.r.overall_percentage as number));

  let prevPercentage: number | null = null;
  let prevRank = 0;

  eligible.forEach((entry, position) => {
    const pct = round2(entry.r.overall_percentage as number);
    let rank: number;
    if (prevPercentage !== null && pct === prevPercentage) {
      rank = prevRank;
    } else {
      rank = position + 1;
      prevRank = rank;
      prevPercentage = pct;
    }
    ranks[entry.index] = rank;
  });

  return ranks;
}
