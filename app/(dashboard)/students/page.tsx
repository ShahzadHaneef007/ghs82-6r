import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { listStudents } from "@/app/(dashboard)/actions/students/crud";
import { getAdminId, getCurrentUser } from "@/lib/auth/check-admin";
import { listTeacherAssignments } from "@/app/(dashboard)/actions/teachers/listTeacherAssignments";
import { ExportButton } from "@/app/(dashboard)/students/components/ExportButton";
import { ImportButton } from "@/app/(dashboard)/students/components/ImportButton";
import { StudentTable } from "@/app/(dashboard)/students/components/StudentTable";
import { StudentSearchForm } from "@/app/(dashboard)/students/components/StudentSearchForm";
import { requireAdmin } from "@/lib/auth/require-admin";

interface Option {
  value: string;
  label: string;
}

async function getOptions() {
  const supabase = createClient();
  if (!supabase) return { classes: [], sections: [], sessions: [] };

  const [classesRes, sectionsRes, sessionsRes] = await Promise.allSettled([
    supabase.from("classes").select("id, name").eq("archived", false).order("name"),
    supabase.from("sections").select("id, name, class_id").eq("archived", false).order("name"),
    supabase.from("academic_sessions").select("id, name").eq("archived", false).order("name"),
  ]);

  const toOptions = (
    res: PromiseSettledResult<{ data?: { id: string; name: string }[] | null } | null>
  ): Option[] => {
    if (res?.status === "fulfilled" && res.value?.data) {
      return res.value.data.map(
        (row: { id: string; name: string }) => ({ value: row.id, label: row.name })
      );
    }
    return [];
  };

  return {
    classes: toOptions(classesRes),
    sections: (sectionsRes.status === "fulfilled" && sectionsRes.value.data
      ? sectionsRes.value.data.map((row: { id: string; name: string; class_id: string }) => ({
          value: row.id,
          label: row.name,
          class_id: row.class_id,
        }))
      : []),
    sessions: toOptions(sessionsRes),
  };
}

export default async function StudentsPage({
  searchParams,
}: {
  searchParams?: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const PAGE_SIZE = 50;
  await requireAdmin();
  const params = await searchParams;
  const classFilter = typeof params?.class === "string" ? params.class : "";
  const sectionFilter = typeof params?.section === "string" ? params.section : "";
  const sessionFilter = typeof params?.session === "string" ? params.session : "";
  const search = typeof params?.search === "string" ? params.search : "";
  const statusFilter = typeof params?.status === "string" ? params.status : "";
  const page = Math.max(1, typeof params?.page === "string" ? parseInt(params.page, 10) || 1 : 1);

  const isAdmin = (await getAdminId()) !== null;

  const me = await getCurrentUser();
  let teacherHasNoAssignments = false;
  if (me?.role === "TEACHER") {
    const { assignments } = await listTeacherAssignments();
    teacherHasNoAssignments = assignments.length === 0;
  }

  const { students, total, error } = await listStudents({
    classId: classFilter || undefined,
    sectionId: sectionFilter || undefined,
    sessionId: sessionFilter || undefined,
    search: search || undefined,
    status: statusFilter || undefined,
    excludeStatus: !isAdmin ? "VOIDED" : undefined,
    page,
    pageSize: PAGE_SIZE,
  });

  const options = await getOptions();

  const currentParams = new URLSearchParams();
  if (typeof params?.class === "string") currentParams.set("class", params.class);
  if (typeof params?.section === "string") currentParams.set("section", params.section);
  if (typeof params?.session === "string") currentParams.set("session", params.session);
  if (typeof params?.search === "string") currentParams.set("search", params.search);
  if (typeof params?.status === "string") currentParams.set("status", params.status);
  if (typeof params?.page === "string") currentParams.set("page", params.page);

  const tabs = [
    { label: "All", value: "" },
    { label: "Active", value: "ACTIVE" },
    { label: "Archived", value: "ARCHIVED" },
  ];
  if (isAdmin) {
    tabs.push({ label: "Voided", value: "VOIDED" });
  }

  function tabHref(status: string) {
    const params = new URLSearchParams(currentParams.toString());
    if (status) {
      params.set("status", status);
    } else {
      params.delete("status");
    }
    return `/students?${params.toString()}`;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Students</h1>
          <p className="text-muted-foreground">
            Manage student records and enrollment.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/students/add">
            <Button>Add Student</Button>
          </Link>
          <ExportButton />
          <ImportButton />
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-md text-sm text-destructive bg-destructive/10 border border-destructive/20">
          {error}
        </div>
      )}

      <div className="flex flex-col lg:flex-row gap-4 items-start lg:items-center justify-between">
        <StudentSearchForm
          classes={options.classes}
          sections={options.sections}
          sessions={options.sessions}
          statusOptions={[
            { value: "ACTIVE", label: "Active" },
            { value: "ARCHIVED", label: "Archived" },
            ...(isAdmin ? [{ value: "VOIDED", label: "Voided" }] : []),
          ]}
          initial={{
            search,
            class: classFilter,
            section: sectionFilter,
            session: sessionFilter,
            status: statusFilter,
          }}
        />
      </div>

      <div className="flex gap-2 flex-wrap">
        {tabs.map((tab) => {
          const active = statusFilter === tab.value || (tab.value === "" && !statusFilter);
          return (
            <Link key={tab.value || "all"} href={tabHref(tab.value)}>
              <Button variant={active ? "default" : "outline"} size="sm">
                {tab.label}
              </Button>
            </Link>
          );
        })}
      </div>

      {teacherHasNoAssignments ? (
        <Card>
          <CardHeader>
            <CardTitle>No Classes Assigned</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">
              No classes assigned yet. Please contact your administrator.
            </p>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Student List</CardTitle>
            <CardDescription>
              {total} student(s) found
            </CardDescription>
          </CardHeader>
          <CardContent>
            <StudentTable students={students} total={total} page={page} pageSize={PAGE_SIZE} currentParams={currentParams} />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
