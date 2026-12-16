import { getClassResultSheet } from "@/app/(dashboard)/actions/results/report";
import { getReportSchoolInfo } from "@/app/(dashboard)/actions/settings/crud";
import { ReportActions } from "@/app/(dashboard)/examinations/results/components/ReportActions";
import { subjectObtainedLabel, fmtPct } from "@/lib/pdf/reportPdf-isomorphic";

export const dynamic = "force-dynamic";

export default async function ClassResultSheetPage({
  searchParams,
}: {
  searchParams: Promise<{ snapshot?: string }>;
}) {
  const { snapshot } = await searchParams;
  const school = await getReportSchoolInfo();

  if (!snapshot) {
    return (
      <div className="space-y-4 p-6">
        <h1 className="text-2xl font-bold">Class Result Sheet</h1>
        <div className="rounded-md border border-destructive/20 bg-destructive/10 p-4 text-sm text-destructive">
          Missing snapshot parameter.
        </div>
      </div>
    );
  }

  const { data, error } = await getClassResultSheet(snapshot);

  if (error || !data) {
    return (
      <div className="space-y-4 p-6">
        <h1 className="text-2xl font-bold">Class Result Sheet</h1>
        <div className="rounded-md border border-destructive/20 bg-destructive/10 p-4 text-sm text-destructive">
          {error || "Result sheet not found."}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 p-6 print:p-0">
      <ReportActions school={school} sheet={data} snapshotId={data.snapshot_id} backHref="/examinations/results" />

      <div className="report-print-area report-sheet-print bg-white p-4 text-black">
        <div className="text-center">
          {school.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={school.logoUrl} alt={school.name} className="mx-auto mb-2 h-14 object-contain" />
          ) : null}
          <h1 className="text-xl font-bold">{school.name}</h1>
          {school.motto && <p className="text-xs italic">{school.motto}</p>}
          {school.address && <p className="text-xs">{school.address}</p>}
          {(school.phone || school.email) && (
            <p className="text-xs">{[school.phone, school.email].filter(Boolean).join(" | ")}</p>
          )}
          {school.principalName && <p className="text-xs">Principal: {school.principalName}</p>}
          <h2 className="mt-2 text-lg font-bold">Class Result Sheet</h2>
          <p className="text-sm">
            {[data.examination_title, data.class_name ? `Class: ${data.class_name}` : null, data.section_name ? `Section: ${data.section_name}` : null, data.session_name ? `Session: ${data.session_name}` : null]
              .filter(Boolean)
              .join("  |  ")}
          </p>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="border bg-neutral-100">
                <th className="border px-1 py-1">Rank</th>
                <th className="border px-1 py-1">Roll No.</th>
                <th className="border px-1 py-1 text-left">Student</th>
                <th className="border px-1 py-1 text-left">Father Name</th>
                {data.subjects.map((s) => (
                  <th key={s} className="border px-1 py-1">{s}</th>
                ))}
                <th className="border px-1 py-1">Total</th>
                <th className="border px-1 py-1">%</th>
                <th className="border px-1 py-1">Status</th>
              </tr>
            </thead>
            <tbody>
              {data.students.map((s) => {
                const bySubject = new Map(s.subject_results.map((sr) => [sr.subject_name || "", sr]));
                return (
                  <tr key={s.id} className="border">
                    <td className="border px-1 py-1 text-center">{s.rank !== null ? s.rank : "-"}</td>
                    <td className="border px-1 py-1 text-center">{s.roll_number || "-"}</td>
                    <td className="border px-1 py-1">{s.student_name || "-"}</td>
                    <td className="border px-1 py-1">{s.father_name || "-"}</td>
                    {data.subjects.map((name) => {
                      const sr = bySubject.get(name);
                      return (
                        <td key={name} className="border px-1 py-1 text-center">
                          {sr ? subjectObtainedLabel(sr) : "-"}
                        </td>
                      );
                    })}
                    <td className="border px-1 py-1 text-center">{s.total_obtained_marks}/{s.total_maximum_marks}</td>
                    <td className="border px-1 py-1 text-center">{fmtPct(s.overall_percentage)}</td>
                    <td className="border px-1 py-1 text-center">
                      {s.overall_result_status === "ABSENT_ALL" ? "ABSENT" : s.overall_result_status}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="mt-3 text-xs">
          <p className="font-bold">
            Students: {data.total_students} | Passed: {data.passed_students} | Failed: {data.failed_students} | Absent: {data.absent_students} | Incomplete: {data.incomplete_students}
          </p>
          <p>
            Average: {fmtPct(data.average_percentage)} | Highest: {fmtPct(data.highest_percentage)} | Lowest: {fmtPct(data.lowest_percentage)}
          </p>
          {data.published_at && <p className="text-neutral-500">Published: {new Date(data.published_at).toLocaleString()}</p>}
          {school.footerNote && <p className="mt-2 text-center text-neutral-500">{school.footerNote}</p>}
        </div>
      </div>
    </div>
  );
}
