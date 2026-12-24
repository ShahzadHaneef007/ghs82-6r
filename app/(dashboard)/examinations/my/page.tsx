import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import Link from "next/link";
import { unstable_noStore as noStore } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/auth/check-admin";
import { getTeacherExaminationSubjects } from "@/app/(dashboard)/actions/examinations/teacher";
import { getMarksSummary } from "@/app/(dashboard)/actions/marks/crud";
import SubjectMarksCsvImport from "@/app/(dashboard)/examinations/my/SubjectMarksCsvImport";

interface Option {
  value: string;
  label: string;
}

interface SubjectWithStatus {
  id: string;
  examination_id: string;
  examination_title: string;
  examination_type: string;
  academic_session_id: string;
  session_name: string | null;
  class_id: string;
  class_name: string | null;
  section_id: string;
  section_name: string | null;
  subject_id: string;
  subject_name: string | null;
  maximum_marks: number;
  passing_marks: number;
  status: "DRAFT" | "PUBLISHED" | "CLOSED";
  markStatus: string;
  start_date: string | null;
  end_date: string | null;
  totalStudents: number;
  marksEntered: number;
  marksPending: number;
}

async function getSessions(): Promise<Option[]> {
  const supabase = createClient();
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("academic_sessions")
    .select("id, name")
    .eq("archived", false)
    .order("name");
  if (error || !data) return [];
  return data.map((s: { id: string; name: string }) => ({ value: s.id, label: s.name }));
}

export default async function MyExaminationsPage({
  searchParams,
}: {
  searchParams?: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  noStore();
  const user = await getCurrentUser();
  const params = await searchParams;
  const sessionFilter = typeof params?.session === "string" ? params.session : "";

  if (!user) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold">My Examinations</h1>
        </div>
        <div className="p-4 rounded-md text-sm text-destructive bg-destructive/10 border border-destructive/20">
          You must be signed in to view your examinations.
        </div>
      </div>
    );
  }

  const { subjects, error } = await getTeacherExaminationSubjects({
    sessionId: sessionFilter || undefined,
  });
  const sessions = await getSessions();

  // Enrich each subject with student count and marks entry status
  const subjectsWithStatus: SubjectWithStatus[] = await Promise.all(
    subjects.map(async (s) => {
      const { totalStudents, marksEntered, marksPending, error: summaryError } =
        await getMarksSummary({ examinationSubjectId: s.id });
      return {
        ...s,
        totalStudents: summaryError ? 0 : totalStudents,
        marksEntered: summaryError ? 0 : marksEntered,
        marksPending: summaryError ? 0 : marksPending,
      };
    }),
  );

  const currentParams = new URLSearchParams();
  if (typeof params?.session === "string") currentParams.set("session", params.session);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold">My Examinations</h1>
          <p className="text-muted-foreground">
            Examination subjects assigned to you for marks entry.
          </p>
        </div>
        <Link href="/marks/import">
          <Button>Import Marks from CSV</Button>
        </Link>
      </div>

      {subjectsWithStatus.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Bulk CSV Import — All Assigned Subjects</CardTitle>
            <CardDescription>
              Import marks from CSV for each assigned examination subject.
              Download the template, fill in roll numbers and marks, then
              import per subject. One CSV file per subject.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {subjectsWithStatus.map((s) => (
              <SubjectMarksCsvImport
                key={s.id}
                subject={{
                  id: s.id,
                  examination_title: s.examination_title,
                  examination_type: s.examination_type,
                  session_name: s.session_name,
                  class_name: s.class_name,
                  section_name: s.section_name,
                  subject_name: s.subject_name,
                  maximum_marks: s.maximum_marks,
                  passing_marks: s.passing_marks,
                  markStatus: s.markStatus,
                }}
              />
            ))}
          </CardContent>
        </Card>
      )}

      {error && (
        <div className="p-4 rounded-md text-sm text-destructive bg-destructive/10 border border-destructive/20">
          {error}
        </div>
      )}

      <form
        method="get"
        action="/examinations/my"
        className="flex flex-row items-end gap-2 w-full lg:w-auto max-w-2xl"
      >
        <div className="flex items-center gap-2">
          <Label htmlFor="session" className="whitespace-nowrap">Academic Session</Label>
          <select
            id="session"
            name="session"
            defaultValue={sessionFilter}
            className="border-input bg-background rounded-md px-3 py-2 text-sm"
          >
            <option value="">All Sessions</option>
            {sessions.map((s) => (
              <option key={s.value} value={s.value}>{s.label}</option>
            ))}
          </select>
        </div>
        <Button type="submit">Filter</Button>
      </form>

      <Card>
        <CardHeader>
          <CardTitle>Assigned Examination Subjects</CardTitle>
          <CardDescription>
            {subjectsWithStatus.length} subject(s) found
          </CardDescription>
        </CardHeader>
        <CardContent>
          {subjectsWithStatus.length === 0 ? (
            <div className="p-8 text-center text-muted-foreground">
              <p>No examination subjects are assigned to you.</p>
              <p className="text-xs text-muted-foreground mt-2">
                Ask an administrator to assign you to a class, section, subject
                and academic session.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border">
                    <th className="text-left pb-2 font-medium">Examination</th>
                    <th className="text-left pb-2 font-medium">Session</th>
                    <th className="text-left pb-2 font-medium">Class</th>
                    <th className="text-left pb-2 font-medium">Section</th>
                    <th className="text-left pb-2 font-medium">Subject</th>
                    <th className="text-right pb-2 font-medium">Max Marks</th>
                    <th className="text-right pb-2 font-medium">Pass Marks</th>
                    <th className="text-center pb-2 font-medium">Students</th>
                    <th className="text-center pb-2 font-medium">Entry Status</th>
                    <th className="text-left pb-2 font-medium">Status</th>
                    <th className="text-left pb-2 font-medium">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {subjectsWithStatus.map((s) => {
                    const entryPct =
                      s.totalStudents > 0
                        ? Math.round((s.marksEntered / s.totalStudents) * 100)
                        : 0;
                    return (
                      <tr key={s.id} className="border-b border-border hover:bg-accent/50">
                        <td className="py-3 font-medium">{s.examination_title}</td>
                        <td className="py-3">{s.session_name || "-"}</td>
                        <td className="py-3">{s.class_name || "-"}</td>
                        <td className="py-3">{s.section_name || "-"}</td>
                        <td className="py-3">{s.subject_name || "-"}</td>
                        <td className="py-3 text-right">{s.maximum_marks}</td>
                        <td className="py-3 text-right">{s.passing_marks}</td>
                        <td className="py-3 text-center">{s.totalStudents}</td>
                        <td className="py-3 text-center">
                          <span className="text-xs font-medium">
                            {s.marksEntered}/{s.totalStudents}
                          </span>
                          <br />
                          <span className="text-[10px] text-muted-foreground block">
                            {entryPct}%
                          </span>
                        </td>
                        <td className="py-3">
                          <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                            s.markStatus === "PUBLISHED"
                              ? "border-green-100 text-green-800 bg-green-100"
                              : s.markStatus === "APPROVED"
                                ? "border-blue-100 text-blue-800 bg-blue-100"
                                : s.markStatus === "RETURNED"
                                  ? "border-orange-100 text-orange-800 bg-orange-100"
                                  : s.markStatus === "SUBMITTED"
                                    ? "border-purple-100 text-purple-800 bg-purple-100"
                                    : "border-amber-100 text-amber-800 bg-amber-100"
                          }`}>
                            {s.markStatus}
                          </span>
                        </td>
                        <td className="py-3">
                          <Link href={`/marks/entry/${s.id}`}>
                            <Button size="sm" variant="outline">
                              Enter Marks
                            </Button>
                          </Link>
                          <Link
                            href={`/marks/import?examinationSubjectId=${encodeURIComponent(
                              s.id,
                            )}`}
                            className="ml-2"
                          >
                            <Button size="sm" variant="ghost">
                              CSV
                            </Button>
                          </Link>
                          <Link
                            href={`/api/marks/import/template?examinationSubjectId=${encodeURIComponent(
                              s.id,
                            )}`}
                            className="ml-2"
                          >
                            <Button size="sm" variant="ghost">
                              Template
                            </Button>
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
        <CardFooter>
          <Link href="/examinations">
            <Button variant="outline">Back to Examinations</Button>
          </Link>
        </CardFooter>
      </Card>
    </div>
  );
}
