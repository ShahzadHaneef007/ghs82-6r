import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import Link from "next/link";
import { listClassSubjects } from "@/app/(dashboard)/actions/class-subjects/crud";
import { DeleteClassSubjectForm } from "@/app/(dashboard)/class-subjects/DeleteClassSubjectForm";
import { requireAdmin } from "@/lib/auth/require-admin";

async function getClassSubjects() {
  const { assignments, error } = await listClassSubjects();
  if (error) {
    console.error(error);
    return [];
  }
  return assignments;
}

export default async function ClassSubjectsPage({
  searchParams,
}: {
  searchParams: Promise<{ session?: string; class?: string; section?: string }>;
}) {
  await requireAdmin();
  const params = await searchParams;
  const sessionFilter = params?.session || "";
  const classFilter = params?.class || "";
  const sectionFilter = params?.section || "";
  const assignments = await getClassSubjects();
  const filtered = assignments.filter((a) => {
    if (sessionFilter && a.academic_session_id !== sessionFilter) return false;
    if (classFilter && a.class_id !== classFilter) return false;
    if (sectionFilter && a.section_id !== sectionFilter) return false;
    return true;
  });

  // Distinct sessions
  const sessions = Array.from(
    new Map(
      assignments
        .filter((a) => a.academic_session_id)
        .map((a) => [a.academic_session_id as string, a.session_name || a.academic_session_id || ""]),
    ).entries(),
  );

  // Distinct classes
  const classes = Array.from(
    new Map(assignments.map((a) => [a.class_id, a.class_name || a.class_id])).entries(),
  );

  // Sections for selected class (cascade)
  const sections = Array.from(
    new Map(
      assignments
        .filter((a) => !classFilter || a.class_id === classFilter)
        .filter((a) => a.section_id)
        .map((a) => [a.section_id as string, a.section_name || a.section_id || ""]),
    ).entries(),
  );

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Class Subjects</h1>
          <p className="text-muted-foreground">
            Assign subjects to classes for specific academic sessions.
          </p>
        </div>
        <Link href="/class-subjects/add">
          <Button className="flex items-center gap-2">
            Assign Subject
          </Button>
        </Link>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Class Subject Assignments</CardTitle>
          <CardDescription>
            {filtered.length} assignment(s)
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form method="GET" className="mb-4 flex flex-wrap items-center gap-2">
            <label className="text-sm">Class:</label>
            <select name="class" defaultValue={classFilter} className="border rounded px-2 py-1 text-sm">
              <option value="">All classes</option>
              {classes.map(([id, name]) => (
                <option key={id} value={id}>{name}</option>
              ))}
            </select>
            <label className="text-sm">Section:</label>
            <select name="section" defaultValue={sectionFilter} className="border rounded px-2 py-1 text-sm">
              <option value="">All sections</option>
              {sections.map(([id, name]) => (
                <option key={id} value={id}>{name}</option>
              ))}
            </select>
            <label className="text-sm">Session:</label>
            <select name="session" defaultValue={sessionFilter} className="border rounded px-2 py-1 text-sm">
              <option value="">All sessions</option>
              {sessions.map(([id, name]) => (
                <option key={id} value={id}>{name}</option>
              ))}
            </select>
            <button type="submit" className="border rounded px-2 py-1 text-sm">Filter</button>
          </form>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Class</TableHead>
                  <TableHead>Section</TableHead>
                  <TableHead>Subject</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.length > 0 ? (
                  filtered.map((a) => (
                    <TableRow key={a.id}>
                      <TableCell className="font-medium">
                        {a.class_name || "Unknown class"}
                      </TableCell>
                      <TableCell>{a.section_name || "All sections"}</TableCell>
                      <TableCell>{a.subject_name || "Unknown subject"}</TableCell>
                      <TableCell className="text-right">
                        <DeleteClassSubjectForm id={a.id} />
                      </TableCell>
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell colSpan={4} className="text-center text-muted-foreground py-4">
                      No class subject assignments found.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
