import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardHeader,
} from "@/components/ui/card";
import type { PublicStudentResult } from "@/app/(dashboard)/actions/results/public";

export interface ExaminationSubjectResultSnapshotLocal {
  subject_name: string | null;
  maximum_marks: number;
  passing_marks: number;
  obtained_marks: number | null;
  is_absent: boolean;
  percentage: number | null;
  grade: string | null;
  result_status: string;
}

function statusVariant(status: string) {
  switch (status) {
    case "PASS":
      return "default";
    case "FAIL":
      return "destructive";
    case "INCOMPLETE":
      return "secondary";
    case "ABSENT_ALL":
      return "destructive";
    default:
      return "outline";
  }
}

function subjectLabel(sr: ExaminationSubjectResultSnapshotLocal): string {
  if (sr.is_absent || sr.result_status === "ABSENT") return "Absent";
  if (sr.obtained_marks === null || sr.result_status === "PENDING") return "-";
  return String(sr.obtained_marks);
}

function subjectStatus(sr: ExaminationSubjectResultSnapshotLocal): string {
  if (sr.is_absent || sr.result_status === "ABSENT") return "ABSENT";
  if (sr.result_status === "PENDING") return "PENDING";
  return sr.result_status;
}

export function ResultCard({
  student,
  schoolName,
}: {
  student: PublicStudentResult;
  schoolName: string;
}) {
  return (
    <Card className="max-w-2xl mx-auto">
      <CardHeader className="text-center">
        <div className="flex items-center justify-center gap-2 mb-2">
          <div className="h-8 w-8 rounded-md bg-primary flex items-center justify-center">
            <span className="text-primary-foreground font-bold text-sm">S</span>
          </div>
          <h2 className="text-xl font-bold text-gray-900 dark:text-white">
            {schoolName}
          </h2>
        </div>
        <p className="text-sm text-gray-600 dark:text-gray-400">
          Published Result Card
        </p>
        <hr className="my-3 border-gray-200 dark:border-gray-700" />
        <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
          {student.examination_title || "Examination"}
        </h3>
        <p className="text-sm text-gray-600 dark:text-gray-400">
          Class: {student.class_name || "-"} &nbsp;|&nbsp;
          Section: {student.section_name || "-"} &nbsp;|&nbsp;
          Session: {student.session_name || "-"}
        </p>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-2 gap-2 text-sm mb-4">
          <p>
            <strong>Student:</strong> {student.student_name || "-"}
          </p>
          <p>
            <strong>Roll No:</strong> {student.roll_number || "-"}
          </p>
          <p>
            <strong>Admission No:</strong> {student.admission_number || "-"}
          </p>
          <p>
            <strong>Total:</strong>{" "}
            {student.total_obtained_marks}/{student.total_maximum_marks}
          </p>
        </div>

        <div className="overflow-x-auto mb-4">
          <table className="w-full text-sm border border-gray-200 dark:border-gray-700">
            <thead>
              <tr className="bg-gray-50 dark:bg-gray-800">
                <th className="border px-2 py-1 text-left">Subject</th>
                <th className="border px-2 py-1 text-center">Max</th>
                <th className="border px-2 py-1 text-center">Pass</th>
                <th className="border px-2 py-1 text-center">Obtained</th>
                <th className="border px-2 py-1 text-center">%</th>
                <th className="border px-2 py-1 text-center">Grade</th>
                <th className="border px-2 py-1 text-center">Status</th>
              </tr>
            </thead>
            <tbody>
              {student.subject_results.map(
                (sr: ExaminationSubjectResultSnapshotLocal, idx: number) => (
                  <tr
                    key={idx}
                    className={
                      idx % 2 === 0
                        ? "bg-white dark:bg-gray-800"
                        : "bg-gray-50 dark:bg-gray-900"
                    }
                  >
                    <td className="border px-2 py-1">
                      {sr.subject_name || "-"}
                    </td>
                    <td className="border px-2 py-1 text-center">
                      {sr.maximum_marks}
                    </td>
                    <td className="border px-2 py-1 text-center">
                      {sr.passing_marks}
                    </td>
                    <td className="border px-2 py-1 text-center">
                      {subjectLabel(sr)}
                    </td>
                    <td className="border px-2 py-1 text-center">
                      {sr.obtained_marks !== null && !sr.is_absent
                        ? (sr.percentage ?? 0).toFixed(1) + "%"
                        : "-"}
                    </td>
                    <td className="border px-2 py-1 text-center">
                      {sr.grade || "-"}
                    </td>
                    <td className="border px-2 py-1 text-center">
                      <Badge
                        variant={statusVariant(subjectStatus(sr))}
                        className="text-xs"
                      >
                        {subjectStatus(sr)}
                      </Badge>
                    </td>
                  </tr>
                ),
              )}
            </tbody>
          </table>
        </div>

        <div className="border-t pt-3">
          <p className="font-semibold">
            Percentage:{" "}
            {student.overall_percentage !== null
              ? student.overall_percentage.toFixed(2) + "%"
              : "-"}
            &nbsp;|&nbsp;
            Result:{" "}
            <Badge variant={statusVariant(student.overall_result_status)}>
              {student.overall_result_status}
            </Badge>
          </p>
          <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
            Passed: {student.total_passed_subjects} | Failed:
            {student.total_failed_subjects} | Absent:{" "}
            {student.total_absent_subjects} | Pending:
            {student.total_pending_subjects} | Total Subjects:{" "}
            {student.total_subjects}
          </p>
          {student.published_at && (
            <p className="text-xs text-gray-500 dark:text-gray-500 mt-2">
              Published: {new Date(student.published_at).toLocaleString()}
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}