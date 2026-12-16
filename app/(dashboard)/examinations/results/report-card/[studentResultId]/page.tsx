import { getStudentReportCard } from "@/app/(dashboard)/actions/results/report";
import { getReportSchoolInfo } from "@/app/(dashboard)/actions/settings/crud";
import { ReportActions } from "@/app/(dashboard)/examinations/results/components/ReportActions";
import { subjectObtainedLabel, subjectStatusLabel, fmtPct, overallStatusLabel } from "@/lib/pdf/reportPdf-isomorphic";
import { Badge } from "@/components/ui/badge";

export const dynamic = "force-dynamic";

export default async function ReportCardPage({
  params,
}: {
  params: Promise<{ studentResultId: string }>;
}) {
  const { studentResultId } = await params;
  const school = await getReportSchoolInfo();
  const { data, error } = await getStudentReportCard(studentResultId);

  if (error || !data) {
    return (
      <div className="space-y-4 p-6">
        <h1 className="text-2xl font-bold">Report Card</h1>
        <div className="rounded-md border border-destructive/20 bg-destructive/10 p-4 text-sm text-destructive">
          {error || "Report not found."}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 p-6 print:p-0">
      <ReportActions school={school} card={data} snapshotId={data.snapshot_id} backHref="/examinations/results" />

      <div className="report-print-area report-card-print bg-white p-6 text-black">
        <div className="text-center">
          {school.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={school.logoUrl} alt={school.name} className="mx-auto mb-2 h-16 object-contain" />
          ) : null}
          <h1 className="text-2xl font-bold">{school.name}</h1>
          {school.motto && <p className="text-sm italic">{school.motto}</p>}
          {school.address && <p className="text-sm">{school.address}</p>}
          {(school.phone || school.email) && (
            <p className="text-sm">{[school.phone, school.email].filter(Boolean).join(" | ")}</p>
          )}
          {school.principalName && <p className="text-sm">Principal: {school.principalName}</p>}
          <h2 className="mt-3 text-xl font-bold">Report Card</h2>
          <p className="text-sm">
            {[data.examination_title, data.class_name ? `Class: ${data.class_name}` : null, data.section_name ? `Section: ${data.section_name}` : null, data.session_name ? `Session: ${data.session_name}` : null]
              .filter(Boolean)
              .join("  |  ")}
          </p>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-x-8 gap-y-1 text-sm">
          <p><strong>Student Name:</strong> {data.student_name || "-"}</p>
          <p><strong>Roll No.:</strong> {data.roll_number || "-"}</p>
          <p><strong>Father Name:</strong> {data.father_name || "-"}</p>
          <p><strong>Admission No.:</strong> {data.admission_number || "-"}</p>
          <p><strong>Rank:</strong> {data.rank !== null ? `#${data.rank}` : "-"}</p>
          <p><strong>Result:</strong> {overallStatusLabel(data)}</p>
        </div>

        <table className="mt-6 w-full border-collapse text-sm">
          <thead>
            <tr className="border bg-neutral-100">
              <th className="border px-2 py-1 text-left">Subject</th>
              <th className="border px-2 py-1">Max Marks</th>
              <th className="border px-2 py-1">Pass Marks</th>
              <th className="border px-2 py-1">Obtained</th>
              <th className="border px-2 py-1">Percentage</th>
              <th className="border px-2 py-1">Grade</th>
              <th className="border px-2 py-1">Status</th>
            </tr>
          </thead>
          <tbody>
            {data.subject_results.map((sr) => (
              <tr key={sr.id} className="border">
                <td className="border px-2 py-1">{sr.subject_name || "-"}</td>
                <td className="border px-2 py-1 text-center">{sr.maximum_marks}</td>
                <td className="border px-2 py-1 text-center">{sr.passing_marks}</td>
                <td className="border px-2 py-1 text-center">{subjectObtainedLabel(sr)}</td>
                <td className="border px-2 py-1 text-center">
                  {sr.obtained_marks !== null && !sr.is_absent ? fmtPct(sr.percentage) : "-"}
                </td>
                <td className="border px-2 py-1 text-center">{sr.grade || "-"}</td>
                <td className="border px-2 py-1 text-center">{subjectStatusLabel(sr)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="mt-4 flex flex-wrap items-center gap-3 text-sm">
          <p className="font-bold">
            Total: {data.total_obtained_marks}/{data.total_maximum_marks} | Percentage: {fmtPct(data.overall_percentage)} | Result: {overallStatusLabel(data)}
          </p>
          <Badge variant="secondary">{overallStatusLabel(data)}</Badge>
        </div>
        <p className="mt-1 text-xs">
          Passed: {data.total_passed_subjects} | Failed: {data.total_failed_subjects} | Absent: {data.total_absent_subjects} | Pending: {data.total_pending_subjects} | Total Subjects: {data.total_subjects}
        </p>
        {data.published_at && (
          <p className="mt-4 text-xs text-neutral-500">
            Published: {new Date(data.published_at).toLocaleString()}
          </p>
        )}
        {school.footerNote && (
          <p className="mt-6 text-center text-xs text-neutral-500">{school.footerNote}</p>
        )}
      </div>
    </div>
  );
}
