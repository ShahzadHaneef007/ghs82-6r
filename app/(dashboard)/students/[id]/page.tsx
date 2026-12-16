import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { getStudentById, getStudentStatusHistory, getStudentDeletionLog, getStudentComments } from "@/app/(dashboard)/actions/students/crud";
import { getEffectiveSubjects } from "@/app/(dashboard)/actions/student-subjects/crud";
import { getAdminId } from "@/lib/auth/check-admin";
import { StudentComments } from "./StudentComments";

interface StatusHistoryRow {
  id: string;
  previous_status: string;
  new_status: string;
  action_type: string;
  action_reason: string | null;
  leaving_date: string | null;
  remarks: string | null;
  performed_by: string | null;
  performed_at: string;
}

interface DeletionLogRow {
  id: string;
  original_student_id: string;
  student_name_snapshot: string;
  roll_number_snapshot: string | null;
  deletion_reason: string;
  deleted_by: string | null;
  deleted_at: string;
}

export default async function StudentDetailsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { student, error } = await getStudentById(id);
  const historyResult = await getStudentStatusHistory(id);
  const deletionResult = await getStudentDeletionLog(id);
  const effectiveSubjectsResult = student
    ? await getEffectiveSubjects(id, student.academic_session_id || "")
    : { subjects: [], error: null };

  if (error || !student) {
    if (deletionResult.log) {
      const log: DeletionLogRow = deletionResult.log;
      return (
        <div className="max-w-2xl">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold">Deleted Student</h1>
              <p className="text-muted-foreground">Student Details</p>
            </div>
            <div className="flex items-center gap-2">
              <Button asChild>
                <Link href="/students">Back</Link>
              </Button>
            </div>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Deletion Record</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Student Name</span>
                <span>{log.student_name_snapshot}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Roll Number</span>
                <span>{log.roll_number_snapshot || "—"}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Deletion Reason</span>
                <span>{log.deletion_reason}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Deleted At</span>
                <span>{new Date(log.deleted_at).toLocaleString()}</span>
              </div>
            </CardContent>
          </Card>
        </div>
      );
    }

    return (
      <div className="max-w-2xl">
        <Card>
          <CardHeader>
            <CardTitle>Student Not Found</CardTitle>
          </CardHeader>
          <CardContent>
            {error || "The requested student does not exist."}
          </CardContent>
          <CardFooter>
            <Button asChild>
              <Link href="/students">Back to Students</Link>
            </Button>
          </CardFooter>
        </Card>
      </div>
    );
  }

  const history: StatusHistoryRow[] = historyResult.history || [];
  const isAdmin = (await getAdminId()) !== null;
  const commentsResult = isAdmin ? await getStudentComments(id) : { comments: [], error: null };

  return (
    <div className="max-w-2xl">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">{student.first_name} {student.last_name}</h1>
          <p className="text-muted-foreground">Student Details</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" asChild>
            <Link href={`/students/${student.id}/edit`}>Edit</Link>
          </Button>
          <Button asChild>
            <Link href="/students">Back</Link>
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Information</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <span className="text-xs font-medium text-muted-foreground">Admission Number</span>
              <p className="text-sm font-medium">{student.admission_number}</p>
            </div>
            <div className="space-y-1">
              <span className="text-xs font-medium text-muted-foreground">Roll Number</span>
              <p className="text-sm">{student.roll_number || "—"}</p>
            </div>
            <div className="space-y-1">
              <span className="text-xs font-medium text-muted-foreground">Father Name</span>
              <p className="text-sm">{student.father_name || "—"}</p>
            </div>
            <div className="space-y-1">
              <span className="text-xs font-medium text-muted-foreground">Date of Birth</span>
              <p className="text-sm">{student.date_of_birth || "—"}</p>
            </div>
            <div className="space-y-1">
              <span className="text-xs font-medium text-muted-foreground">Gender</span>
              <p className="text-sm capitalize">{student.gender || "—"}</p>
            </div>
            <div className="space-y-1">
              <span className="text-xs font-medium text-muted-foreground">SIS Student ID</span>
              <p className="text-sm">{student.sis_student_id || "—"}</p>
            </div>
            <div className="space-y-1">
              <span className="text-xs font-medium text-muted-foreground">Phone</span>
              <p className="text-sm">{student.phone || "—"}</p>
            </div>
            <div className="space-y-1">
              <span className="text-xs font-medium text-muted-foreground">Address</span>
              <p className="text-sm">{student.address || "—"}</p>
            </div>
            <div className="space-y-1">
              <span className="text-xs font-medium text-muted-foreground">Class</span>
              <p className="text-sm">{student.class_name || "—"}</p>
            </div>
            <div className="space-y-1">
              <span className="text-xs font-medium text-muted-foreground">Section</span>
              <p className="text-sm">{student.section_name || "—"}</p>
            </div>
            <div className="space-y-1">
              <span className="text-xs font-medium text-muted-foreground">Academic Session</span>
              <p className="text-sm">{student.session_name || "—"}</p>
            </div>
            <div className="space-y-1 sm:col-span-2">
              <span className="text-xs font-medium text-muted-foreground">Subjects</span>
              <p className="text-sm">
                {effectiveSubjectsResult.subjects.length > 0
                  ? effectiveSubjectsResult.subjects.map((s) => s.subject_name).filter(Boolean).join(", ")
                  : "—"}
              </p>
            </div>
            <div className="space-y-1">
              <span className="text-xs font-medium text-muted-foreground">Status</span>
              <p className="text-sm font-medium capitalize">{student.status}</p>
            </div>
          </div>
          {student.status === "ARCHIVED" && (
            <div className="space-y-1 rounded-md border border-border p-3 text-sm">
              <p className="font-medium">Archive details</p>
              <p>Leaving date: {history.find((h) => h.action_type === "ARCHIVED")?.leaving_date || "—"}</p>
              <p>Reason: {history.find((h) => h.action_type === "ARCHIVED")?.action_reason || "—"}</p>
              <p>Remarks: {(history.find((h) => h.action_type === "ARCHIVED")?.remarks) || "—"}</p>
            </div>
          )}
        </CardContent>
        <CardFooter className="flex justify-between items-center">
          <div className="text-xs text-muted-foreground">
            Created: {new Date(student.created_at).toLocaleDateString()}
          </div>
          <div className="text-xs text-muted-foreground">
            Last Updated: {new Date(student.updated_at).toLocaleDateString()}
          </div>
        </CardFooter>
      </Card>

      {history.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Status History</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {history.map((row) => (
                <div key={row.id} className="border rounded-md p-3 text-sm">
                  <p className="font-medium">{row.action_type}</p>
                  <p className="text-muted-foreground text-xs">
                    {row.previous_status} → {row.new_status}
                  </p>
                  {row.action_reason && <p>Reason: {row.action_reason}</p>}
                  {row.remarks && <p>Remarks: {row.remarks}</p>}
                  {row.leaving_date && <p>Leaving date: {row.leaving_date}</p>}
                  <p className="text-xs text-muted-foreground">
                    Performed: {new Date(row.performed_at).toLocaleString()}
                  </p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {isAdmin && (
        <StudentComments
          studentId={id}
          comments={commentsResult.error ? [] : commentsResult.comments}
        />
      )}
    </div>
  );
}
