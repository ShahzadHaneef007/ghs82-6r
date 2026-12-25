import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { listExaminations } from "@/app/(dashboard)/actions/examinations/crud";
import { Search } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/auth/require-admin";

interface Option {
  value: string;
  label: string;
}

async function getUserRole(): Promise<string | null> {
  const supabase = createClient();
  if (!supabase) return null;
  const { data } = await supabase.auth.getUser();
  if (!data.user) return null;
  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", data.user.id)
    .single();
  return profile?.role || null;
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

export default async function ExaminationsPage({
  searchParams,
}: {
  searchParams?: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  await requireAdmin();
  const params = await searchParams;
  const sessionFilter = typeof params?.session === "string" ? params.session : "";
  const statusFilter = typeof params?.status === "string" ? params.status : "";
  const typeFilter = typeof params?.type === "string" ? params.type : "";
  const search = typeof params?.search === "string" ? params.search : "";

  const [examinationsResult, sessions, userRole] = await Promise.all([
    listExaminations({
      sessionId: sessionFilter || undefined,
      status: (statusFilter as "DRAFT" | "PUBLISHED" | "CLOSED") || undefined,
      examinationType: (typeFilter as
        | "FIRST_TERM"
        | "MID_TERM"
        | "SECOND_TERM"
        | "FINAL_TERM"
        | "MONTHLY_TEST"
        | "ANNUAL_EXAMINATION"
        | "OTHER") || undefined,
    }),
    getSessions(),
    getUserRole(),
  ]);

  const { examinations, error } = examinationsResult;
  const isAdmin = userRole === "ADMIN";

  const statusOptions: Option[] = [
    { value: "DRAFT", label: "Draft" },
    { value: "PUBLISHED", label: "Published" },
    { value: "CLOSED", label: "Closed" },
  ];

  const typeOptions: Option[] = [
    { value: "FIRST_TERM", label: "First Term" },
    { value: "MID_TERM", label: "Mid Term" },
    { value: "SECOND_TERM", label: "Second Term" },
    { value: "FINAL_TERM", label: "Final Term" },
    { value: "MONTHLY_TEST", label: "Monthly Test" },
    { value: "ANNUAL_EXAMINATION", label: "Annual Examination" },
    { value: "OTHER", label: "Other" },
  ];

  const currentParams = new URLSearchParams();
  if (typeof params?.session === "string") currentParams.set("session", params.session);
  if (typeof params?.status === "string") currentParams.set("status", params.status);
  if (typeof params?.type === "string") currentParams.set("type", params.type);
  if (typeof params?.search === "string") currentParams.set("search", params.search);

  const filteredExaminations = search
    ? examinations.filter(
        (e) =>
          e.title.toLowerCase().includes(search.toLowerCase()) ||
          e.examination_type.toLowerCase().includes(search.toLowerCase()),
      )
    : examinations;

  return (
    <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold">Examinations</h1>
            <p className="text-muted-foreground">
              Manage examinations, terms, and subject marks.
            </p>
          </div>
          {isAdmin && (
            <Link href="/examinations/add">
              <Button>Create Examination</Button>
            </Link>
          )}
        </div>

      {error && (
        <div className="p-4 rounded-md text-sm text-destructive bg-destructive/10 border border-destructive/20">
          {error}
        </div>
      )}

      <div className="flex flex-col lg:flex-row gap-4 items-start lg:items-center justify-between">
        <form
          method="get"
          action="/examinations"
          className="flex flex-col lg:flex-row gap-2 w-full lg:w-auto max-w-2xl"
        >
          <div className="relative w-full">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <input
              type="text"
              name="search"
              placeholder="Search by title or type..."
              defaultValue={search}
              className="peer block w-full pl-9 pr-3 py-2 text-sm border border-input rounded-md shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
            />
          </div>
          <select
            name="session"
            defaultValue={sessionFilter}
            className="border-input bg-background hover:bg-accent/50 data-[state=open]:bg-accent border rounded-md px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            <option value="">All Sessions</option>
            {sessions.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
          <select
            name="status"
            defaultValue={statusFilter}
            className="border-input bg-background hover:bg-accent/50 data-[state=open]:bg-accent border rounded-md px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            <option value="">All Statuses</option>
            {statusOptions.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
          <select
            name="type"
            defaultValue={typeFilter}
            className="border-input bg-background hover:bg-accent/50 data-[state=open]:bg-accent border rounded-md px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            <option value="">All Types</option>
            {typeOptions.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
          <Button type="submit">Search</Button>
        </form>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Examination List</CardTitle>
          <CardDescription>
            {filteredExaminations.length} examination(s) found
          </CardDescription>
        </CardHeader>
        <CardContent>
          {filteredExaminations.length === 0 ? (
            <div className="p-8 text-center text-muted-foreground">
              No examinations found. Create your first examination.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border">
                    <th className="text-left pb-2 font-medium">Title</th>
                    <th className="text-left pb-2 font-medium">Type</th>
                    <th className="text-left pb-2 font-medium">Session</th>
                    <th className="text-left pb-2 font-medium">Date Range</th>
                    <th className="text-left pb-2 font-medium">Status</th>
                    <th className="text-right pb-2 font-medium">Classes</th>
                    <th className="text-right pb-2 font-medium">Subjects</th>
                    <th className="text-right pb-2 font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredExaminations.map((exam) => (
                    <tr key={exam.id} className="border-b border-border hover:bg-accent/50">
                      <td className="py-3 font-medium">
                        <Link href={`/examinations/${exam.id}`}>
                          {exam.title}
                        </Link>
                      </td>
                      <td className="py-3">
                        <span className="inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold border-transparent">
                          {exam.examination_type.replace(/_/g, " ")}
                        </span>
                      </td>
                      <td className="py-3">{exam.session_name || "-"}</td>
                      <td className="py-3">
                        {exam.start_date} to {exam.end_date}
                      </td>
                      <td className="py-3">
                        <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                          exam.status === "PUBLISHED"
                            ? "border-green-100 text-green-800 bg-green-100"
                            : exam.status === "CLOSED"
                              ? "border-red-100 text-red-800 bg-red-100"
                              : "border-amber-100 text-amber-800 bg-amber-100"
                        }`}>
                          {exam.status}
                        </span>
                      </td>
                      <td className="py-3 text-right">{exam.class_count || "-"}</td>
                      <td className="py-3 text-right">{exam.subject_count || "-"}</td>
                      <td className="py-3 text-right">
                        <Link
                          href={`/examinations/${exam.id}`}
                          className="text-sm text-primary hover:underline"
                        >
                          View
                        </Link>
                        {isAdmin && (exam.status === "DRAFT" || exam.status === "CLOSED") && (
                          <>
                            {" | "}
                            <Link
                              href={`/examinations/${exam.id}/edit`}
                              className="text-sm text-primary hover:underline"
                            >
                              Edit
                            </Link>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
