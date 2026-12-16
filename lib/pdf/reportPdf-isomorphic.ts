import type {
  ExaminationSubjectResultSnapshot,
  StudentReportCardData,
} from "@/types/index";

export function subjectObtainedLabel(sr: ExaminationSubjectResultSnapshot): string {
  if (sr.is_absent || sr.result_status === "ABSENT") return "Absent";
  if (sr.obtained_marks === null || sr.result_status === "PENDING") return "-";
  return String(sr.obtained_marks);
}

export function subjectStatusLabel(sr: ExaminationSubjectResultSnapshot): string {
  if (sr.is_absent || sr.result_status === "ABSENT") return "ABSENT";
  if (sr.result_status === "PENDING") return "PENDING";
  return sr.result_status;
}

export function overallStatusLabel(card: StudentReportCardData): string {
  return card.overall_result_status === "ABSENT_ALL" ? "ABSENT" : card.overall_result_status;
}

export function fmtPct(v: number | null): string {
  return v === null ? "-" : `${v.toFixed(2)}%`;
}
