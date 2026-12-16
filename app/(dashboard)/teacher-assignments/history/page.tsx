import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import {
  listTeacherAssignmentHistory,
} from "@/app/(dashboard)/actions/teachers/listTeacherAssignments";
import { requireAdmin } from "@/lib/auth/require-admin";
import type { TeacherAssignmentRow } from "@/app/(dashboard)/actions/teachers/listTeacherAssignments";

export default async function TeacherAssignmentHistoryPage() {
  await requireAdmin();
  const { assignments, error } = await listTeacherAssignmentHistory();

  if (error) {
    return (
      <div className="p-4 rounded-md text-sm text-destructive bg-destructive/10 border border-destructive/20">
        {error}
      </div>
    );
  }

  const changedByIds = [
    ...new Set(
      assignments
        .map((a) => a.changed_by)
        .filter((id): id is string => Boolean(id))
    ),
  ];

  const changedByNames: Record<string, string> = {};

  if (changedByIds.length > 0) {
    const supabase = createClient();
    if (supabase) {
      const { data } = await supabase
        .from("profiles")
        .select("id, full_name")
        .in("id", changedByIds);
      for (const row of (data || []) as { id: string; full_name: string | null }[]) {
        changedByNames[row.id] = row.full_name || "Unknown";
      }
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Assignment History</h1>
          <p className="text-muted-foreground">
            All teacher assignments, including ended ones.
          </p>
        </div>
        <Link href="/teacher-assignments">
          <a className="text-sm underline">Back to Teacher Assignments</a>
        </Link>
      </div>

      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Teacher</TableHead>
              <TableHead>Class</TableHead>
              <TableHead>Section</TableHead>
              <TableHead>Subject</TableHead>
              <TableHead>Academic Session</TableHead>
              <TableHead>Effective Start</TableHead>
              <TableHead>Effective End</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Created By</TableHead>
              <TableHead>Change Date</TableHead>
              <TableHead>Change Reason</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {assignments.length > 0 ? (
              assignments.map((a: TeacherAssignmentRow) => (
                <TableRow key={a.id}>
                  <TableCell className="font-medium">
                    {a.teacher_name || "Unknown teacher"}
                  </TableCell>
                  <TableCell>{a.class_name || "-"}</TableCell>
                  <TableCell>{a.section_name || "-"}</TableCell>
                  <TableCell>{a.subject_name || "-"}</TableCell>
                  <TableCell>{a.academic_session_name || "-"}</TableCell>
                  <TableCell className="text-sm">
                    {a.effective_start_date
                      ? new Date(a.effective_start_date).toLocaleString()
                      : "-"}
                  </TableCell>
                  <TableCell className="text-sm">
                    {a.effective_end_date
                      ? new Date(a.effective_end_date).toLocaleString()
                      : "-"}
                  </TableCell>
                  <TableCell>{a.status}</TableCell>
                  <TableCell>
                    {a.created_by ? changedByNames[a.created_by] || a.created_by : "-"}
                  </TableCell>
                  <TableCell className="text-sm">
                    {a.change_date ? new Date(a.change_date).toLocaleString() : "-"}
                  </TableCell>
                  <TableCell>{a.change_reason || "-"}</TableCell>
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={12} className="text-center text-muted-foreground py-4">
                  No assignment history found.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
