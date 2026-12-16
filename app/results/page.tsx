import Link from "next/link";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { getPublishedResultsPublic, getPublishedExaminationsPublic } from "@/app/(dashboard)/actions/results/public";
import {
  Award,
  BookOpen,
  CalendarCheck,
  CalendarDays,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  Clock,
  FileText,
  GraduationCap,
  LayoutGrid,
  School,
  Settings,
  User,
  UserCheck,
  UserPlus,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { ExaminationSubjectResultSnapshot } from "@/types/index";
import { subjectObtainedLabel, subjectStatusLabel, overallStatusLabel, fmtPct } from "@/lib/pdf/reportPdf-isomorphic";

export const dynamic = "force-dynamic";

interface PublishedExam {
  id: string;
  title: string;
  examination_type: string;
  academic_session_id: string;
  session_name: string | null;
  class_id: string;
  class_name: string | null;
  section_id: string;
  section_name: string | null;
  published_at: string;
}

function getStatusBadge(status: string) {
  const variants: Record<string, "default" | "destructive" | "secondary" | "outline"> = {
    PASS: "default",
    FAIL: "destructive",
    INCOMPLETE: "secondary",
    ABSENT_ALL: "destructive",
    PENDING: "outline",
  };
  return variants[status] || "outline";
}

interface StudentResult {
  id: string;
  student_name: string | null;
  roll_number: string | null;
  admission_number: string | null;
  examination_title: string | null;
  class_name: string | null;
  section_name: string | null;
  session_name: string | null;
  subject_results: ExaminationSubjectResultSnapshot[];
  total_obtained_marks: number;
  total_maximum_marks: number;
  overall_percentage: number | null;
  overall_result_status: string;
  total_passed_subjects: number;
  total_failed_subjects: number;
  total_absent_subjects: number;
  total_pending_subjects: number;
  total_subjects: number;
  published_at: string | null;
  rank: number | null;
}

function subjectObtainedLabelLocal(sr: ExaminationSubjectResultSnapshot): string {
  if (sr.is_absent || sr.result_status === "ABSENT") return "Absent";
  if (sr.obtained_marks === null || sr.result_status === "PENDING") return "-";
  return String(sr.obtained_marks);
}

function subjectStatusLabelLocal(sr: ExaminationSubjectResultSnapshot): string {
  if (sr.is_absent || sr.result_status === "ABSENT") return "ABSENT";
  if (sr.result_status === "PENDING") return "PENDING";
  return sr.result_status;
}

function overallStatusLabelLocal(student: StudentResult): string {
  return student.overall_result_status === "ABSENT_ALL" ? "ABSENT" : student.overall_result_status;
}

function ResultCard({ student, schoolName }: { student: StudentResult; schoolName: string }) {
  return (
    <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-4 md:p-6">
      <div className="text-center mb-4">
        <h3 className="text-xl font-bold text-gray-900 dark:text-white">{schoolName}</h3>
        <p className="text-sm text-gray-600 dark:text-gray-400">Published Result Card</p>
        <hr className="my-2 border-gray-200 dark:border-gray-700" />
        <h4 className="text-lg font-semibold text-gray-900 dark:text-white">
          {student.examination_title || "Examination"}
        </h4>
        <p className="text-sm text-gray-600 dark:text-gray-400">
          Class: {student.class_name || "-"} &nbsp;|&nbsp;
          Section: {student.section_name || "-"} &nbsp;|&nbsp;
          Session: {student.session_name || "-"}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-2 text-sm mb-4">
        <p><strong>Student:</strong> {student.student_name || "-"}</p>
        <p><strong>Roll No:</strong> {student.roll_number || "-"}</p>
        <p><strong>Admission No:</strong> {student.admission_number || "-"}</p>
        <p><strong>Rank:</strong> {student.rank !== null ? `#${student.rank}` : "-"}</p>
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
            {student.subject_results.map((sr, idx) => (
              <tr
                key={idx}
                className={
                  idx % 2 === 0
                    ? "bg-white dark:bg-gray-800"
                    : "bg-gray-50 dark:bg-gray-900"
                }
              >
                <td className="border px-2 py-1">{sr.subject_name || "-"}</td>
                <td className="border px-2 py-1 text-center">{sr.maximum_marks}</td>
                <td className="border px-2 py-1 text-center">{sr.passing_marks}</td>
                <td className="border px-2 py-1 text-center">{subjectObtainedLabelLocal(sr)}</td>
                <td className="border px-2 py-1 text-center">
                  {sr.obtained_marks !== null && !sr.is_absent ? fmtPct(sr.percentage) : "-"}
                </td>
                <td className="border px-2 py-1 text-center">{sr.grade || "-"}</td>
                <td className="border px-2 py-1 text-center">
                  <Badge variant={getStatusBadge(subjectStatusLabelLocal(sr))} className="text-xs">
                    {subjectStatusLabelLocal(sr)}
                  </Badge>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="border-t pt-3">
        <p className="font-semibold">
          Total: {student.total_obtained_marks}/{student.total_maximum_marks} |
          Percentage: {fmtPct(student.overall_percentage)} |
          Result:{' '}
          <Badge variant={getStatusBadge(overallStatusLabelLocal(student))}>
            {overallStatusLabelLocal(student)}
          </Badge>
        </p>
        <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
          Passed: {student.total_passed_subjects} | Failed: {student.total_failed_subjects} |
          Absent: {student.total_absent_subjects} | Pending: {student.total_pending_subjects} |
          Total Subjects: {student.total_subjects}
        </p>
        {student.published_at && (
          <p className="text-xs text-gray-500 dark:text-gray-500 mt-2">
            Published: {new Date(student.published_at).toLocaleString()}
          </p>
        )}
      </div>
    </div>
  );
}

export default async function PublicResultsLandingPage({
  searchParams,
}: {
  searchParams: Promise<{ exam?: string }>;
}) {
  const { exam } = await searchParams;

  const { examinations, error: examsError } = await getPublishedExaminationsPublic();

  if (examsError) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-900">
        <div className="text-center p-8">
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white mb-4">
            Unable to load published results
          </h1>
          <p className="text-gray-600 dark:text-gray-400">{examsError}</p>
        </div>
      </div>
    );
  }

  const exams = examinations || [];
  const latestExam = exam
    ? exams.find((e) => e.id === exam) || exams[0]
    : exams[0];

  let resultsData: {
    overview: { students: StudentResult[] } | null;
    error: string | null;
    school: { name: string; motto: string | null; address: string | null; phone: string | null; email: string | null; principalName: string | null } | null;
  } = { overview: null, error: null, school: null };
  if (latestExam) {
    resultsData = await getPublishedResultsPublic({
      examination_id: latestExam.id,
      class_id: latestExam.class_id,
      section_id: latestExam.section_id,
      academic_session_id: latestExam.academic_session_id,
    });
  }

  const schoolName = resultsData.school?.name || "School Management System";

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      <header className="bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700">
        <div className="max-w-7xl mx-auto px-4 py-6 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <School className="h-8 w-8 text-primary" />
              <div>
                <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
                  {schoolName}
                </h1>
                <p className="text-sm text-gray-600 dark:text-gray-400">
                  Published Examination Results
                </p>
              </div>
            </div>
            <Link
              href="/login"
              className="px-4 py-2 bg-primary text-primary-foreground rounded-lg text-sm font-medium hover:bg-primary/90 transition-colors"
            >
              Admin / Teacher Login
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-8 sm:px-6 lg:px-8">
        <section className="mb-8">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xl font-bold text-gray-900 dark:text-white">Published Results</h2>
            {exams.length > 1 && (
              <select
                className="border border-gray-300 dark:border-gray-600 rounded-md px-3 py-2 text-sm bg-white dark:bg-gray-800"
                onChange={(e) => {
                  window.location.href = `/results?exam=${e.target.value}`;
                }}
                value={latestExam?.id || ""}
              >
                {exams.map((exam) => (
                  <option key={exam.id} value={exam.id}>
                    {exam.title} - {exam.class_name || ""} {exam.section_name ? `Section: ${exam.section_name}` : ""} ({exam.session_name || ""}) - {new Date(exam.published_at).toLocaleDateString()}
                  </option>
                ))}
              </select>
            )}
          </div>

          {latestExam ? (
            <>
              <div className="mb-4 p-4 bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700">
                <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-2">
                  {latestExam.title}
                </h3>
                <p className="text-sm text-gray-600 dark:text-gray-400">
                  {latestExam.examination_type} &nbsp;|&nbsp;
                  Class: {latestExam.class_name || "-"} {latestExam.section_name ? `, Section: ${latestExam.section_name}` : ""} &nbsp;|&nbsp;
                  Session: {latestExam.session_name || "-"} &nbsp;|&nbsp;
                  Published: {new Date(latestExam.published_at).toLocaleString()}
                </p>
              </div>

              {resultsData.error ? (
                <div className="p-4 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg">
                  <p className="text-red-700 dark:text-red-400">{resultsData.error}</p>
                </div>
              ) : resultsData.overview?.students?.length ? (
                <div className="space-y-4">
                  {resultsData.overview.students.map((student: StudentResult) => (
                    <ResultCard key={student.id} student={student} schoolName={schoolName} />
                  ))}
                </div>
              ) : (
                <div className="text-center py-12">
                  <p className="text-gray-600 dark:text-gray-400">
                    No student results found for this examination.
                  </p>
                </div>
              )}
            </>
          ) : (
            <div className="text-center py-12">
              <p className="text-gray-600 dark:text-gray-400">
                No examination results have been published yet.
              </p>
            </div>
          )}
        </section>

        <section>
          <h2 className="text-xl font-bold text-gray-900 dark:text-white mb-4">
            All Published Examinations
          </h2>
          {exams.length > 0 ? (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {exams.map((exam) => (
                <Link
                  key={exam.id}
                  href={`/results?exam=${exam.id}`}
                  className="block p-4 bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 hover:border-primary/50 transition-colors"
                >
                  <h3 className="font-semibold text-gray-900 dark:text-white mb-1">
                    {exam.title}
                  </h3>
                  <p className="text-sm text-gray-600 dark:text-gray-400 mb-1">
                    {exam.examination_type}
                  </p>
                  <p className="text-sm text-gray-500 dark:text-gray-500 mb-2">
                    Class: {exam.class_name || "-"} {exam.section_name ? `, Section: ${exam.section_name}` : ""}
                  </p>
                  <p className="text-xs text-gray-500 dark:text-gray-500">
                    Session: {exam.session_name || "-"}
                  </p>
                  <p className="text-xs text-primary mt-2">
                    Published: {new Date(exam.published_at).toLocaleString()}
                  </p>
                </Link>
              ))}
            </div>
          ) : (
            <div className="text-center py-8">
              <p className="text-gray-600 dark:text-gray-400">
                No published examinations available.
              </p>
            </div>
          )}
        </section>
      </main>

      <footer className="bg-white dark:bg-gray-800 border-t border-gray-200 dark:border-gray-700 mt-12">
        <div className="max-w-7xl mx-auto px-4 py-6 sm:px-6 lg:px-8 text-center">
          <p className="text-sm text-gray-600 dark:text-gray-400">
            &copy; {new Date().getFullYear()} {schoolName}. All rights reserved.
          </p>
        </div>
      </footer>
    </div>
  );
}
