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
import { listStudentSubjectAssignments } from "@/app/(dashboard)/actions/student-subjects/crud";
import { requireAdmin } from "@/lib/auth/require-admin";

export default async function StudentSubjectsPage() {
  await requireAdmin();
  const { assignments, error } = await listStudentSubjectAssignments();

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Student Subject Assignments</h1>
          <p className="text-muted-foreground">
            Assign optional or alternative subjects to individual students.
          </p>
        </div>
        <Link href="/student-subjects/add">
          <Button className="flex items-center gap-2">
            Assign Subject
          </Button>
        </Link>
      </div>

      {error && (
        <div className="p-4 rounded-md text-sm text-destructive bg-destructive/10 border border-destructive/20">
          {error}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Student Subject Assignments</CardTitle>
          <CardDescription>
            {assignments.length} assignment(s)
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Student</TableHead>
                  <TableHead>Subject</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Session</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {assignments.length > 0 ? (
                  assignments.map((a) => (
                    <TableRow key={a.id}>
                      <TableCell className="font-medium">
                        {a.student_name || "Unknown student"}
                      </TableCell>
                      <TableCell>{a.subject_name || "Unknown subject"}</TableCell>
                      <TableCell>
                        {a.assignment_type === "ADD" ? "Additional" : "Excluded"}
                      </TableCell>
                      <TableCell className="text-sm">
                        {a.session_name || "Not set"}
                      </TableCell>
                      <TableCell>
                        {a.is_active ? "Active" : "Ended"}
                      </TableCell>
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center text-muted-foreground py-4">
                      No student subject assignments found.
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
