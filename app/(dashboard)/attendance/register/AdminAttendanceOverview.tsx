import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import Link from "next/link";

export interface AdminAttendanceRow {
  classId: string;
  className: string;
  sectionId: string;
  sectionName: string;
  teacherName: string | null;
  totalStudents: number;
  submittedCount: number;
  present: number;
  absent: number;
  leave: number;
  status: "SUBMITTED" | "PARTIAL" | "PENDING" | "NOT_ASSIGNED";
}

interface SessionOption {
  id: string;
  name: string;
}

interface Props {
  sessions: SessionOption[];
  selectedSessionId: string;
  date: string;
  rows: AdminAttendanceRow[];
}

const statusBadge = (status: AdminAttendanceRow["status"]) => {
  switch (status) {
    case "SUBMITTED":
      return "bg-green-50 text-green-800 border-green-200";
    case "PARTIAL":
      return "bg-amber-50 text-amber-800 border-amber-200";
    case "PENDING":
      return "bg-orange-50 text-orange-800 border-orange-200";
    case "NOT_ASSIGNED":
      return "bg-red-50 text-red-800 border-red-200";
  }
};

const statusLabel = (status: AdminAttendanceRow["status"]) => {
  switch (status) {
    case "SUBMITTED":
      return "Submitted";
    case "PARTIAL":
      return "Partially Submitted";
    case "PENDING":
      return "Not Submitted";
    case "NOT_ASSIGNED":
      return "Not Assigned";
  }
};

export function AdminAttendanceOverview({ sessions, selectedSessionId, date, rows }: Props) {
  const assigned = rows.filter((r) => r.teacherName !== null);
  const notAssigned = rows.filter((r) => r.teacherName === null);
  const submitted = rows.filter((r) => r.status === "SUBMITTED" || r.status === "PARTIAL");
  const pending = rows.filter((r) => r.status === "PENDING");

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Attendance Register</h1>
          <p className="text-muted-foreground">
            Attendance is marked by teachers from their login. This page monitors, per class-section, the assigned
            teacher and whether attendance has been submitted for the selected date.
          </p>
        </div>
        <Link href="/attendance/reports">
          <Button variant="outline">Attendance Reports</Button>
        </Link>
      </div>

      <form method="get" action="/attendance/register" className="flex flex-wrap items-end gap-3">
        <div className="space-y-2">
          <Label htmlFor="session">Academic Session</Label>
          <select
            id="session"
            name="session"
            defaultValue={selectedSessionId}
            className="border-input bg-background rounded-md px-3 py-2 text-sm"
          >
            {sessions.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="date">Attendance Date</Label>
          <input
            id="date"
            name="date"
            type="date"
            defaultValue={date}
            className="border-input bg-background rounded-md px-3 py-2 text-sm"
          />
        </div>
        <Button type="submit">View</Button>
      </form>

      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Class-Sections</p>
            <p className="text-2xl font-bold">{rows.length}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Assigned</p>
            <p className="text-2xl font-bold text-blue-600">{assigned.length}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Not Assigned</p>
            <p className="text-2xl font-bold text-red-600">{notAssigned.length}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Submitted</p>
            <p className="text-2xl font-bold text-green-600">{submitted.length}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Pending</p>
            <p className="text-2xl font-bold text-amber-600">{pending.length}</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Class-Sections — Assigned Teacher &amp; Submission Status</CardTitle>
          <CardDescription>
            For {date}
            {sessions.length > 0 ? ` • Session ${sessions.find((s) => s.id === selectedSessionId)?.name || ""}` : ""}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-muted-foreground border-b">
                  <th className="pb-2">Class</th>
                  <th className="pb-2">Section</th>
                  <th className="pb-2">Assigned Teacher</th>
                  <th className="pb-2 text-center">Students</th>
                  <th className="pb-2 text-center">Present</th>
                  <th className="pb-2 text-center">Absent</th>
                  <th className="pb-2 text-center">Leave</th>
                  <th className="pb-2 text-center">Attendance Status</th>
                  <th className="pb-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {rows.length > 0 ? (
                  rows.map((r) => (
                    <tr key={`${r.classId}:${r.sectionId}`} className="border-b">
                      <td className="py-2 font-medium">{r.className}</td>
                      <td className="py-2">{r.sectionName}</td>
                      <td className="py-2">
                        {r.teacherName || <span className="text-destructive">— Not assigned —</span>}
                      </td>
                      <td className="py-2 text-center">{r.totalStudents}</td>
                      <td className="py-2 text-center">{r.submittedCount > 0 ? r.present : "-"}</td>
                      <td className="py-2 text-center">{r.submittedCount > 0 ? r.absent : "-"}</td>
                      <td className="py-2 text-center">{r.submittedCount > 0 ? r.leave : "-"}</td>
                      <td className="py-2 text-center">
                        <Badge variant="secondary" className={statusBadge(r.status)}>
                          {statusLabel(r.status)}
                          {r.status === "PARTIAL" ? ` (${r.submittedCount}/${r.totalStudents})` : ""}
                        </Badge>
                      </td>
                      <td className="py-2 text-right">
                        <div className="flex flex-wrap justify-end gap-1">
                          {r.submittedCount > 0 && (
                            <Link
                              href={`/attendance/register/student-wise?session=${selectedSessionId}&date=${date}&class=${r.classId}&section=${r.sectionId}`}
                            >
                              <Button variant="outline" size="sm">
                                View Students
                              </Button>
                            </Link>
                          )}
                          <Link href="/attendance/teacher-assignments">
                            <Button variant="outline" size="sm">
                              {r.teacherName ? "Manage" : "Assign Teacher"}
                            </Button>
                          </Link>
                        </div>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={9} className="py-4 text-center text-muted-foreground">
                      No class-sections found for this session.
                    </td>
                  </tr>
                )}
              </tbody>
              {rows.length > 0 && (
                <tfoot>
                  <tr className="border-t-2 font-bold">
                    <td className="py-2" colSpan={3}>
                      Total
                    </td>
                    <td className="py-2 text-center">
                      {rows.reduce((sum, r) => sum + r.totalStudents, 0)}
                    </td>
                    <td className="py-2 text-center">
                      {rows.reduce((sum, r) => sum + r.present, 0)}
                    </td>
                    <td className="py-2 text-center">
                      {rows.reduce((sum, r) => sum + r.absent, 0)}
                    </td>
                    <td className="py-2 text-center">
                      {rows.reduce((sum, r) => sum + r.leave, 0)}
                    </td>
                    <td className="py-2 text-center" colSpan={2}>
                      <span className="text-xs font-normal text-muted-foreground">
                        Submitted: {rows.reduce((sum, r) => sum + r.submittedCount, 0)} student record(s)
                      </span>
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Class-Sections Not Assigned Yet</CardTitle>
          <CardDescription>
            Assign a teacher for attendance to these class-sections so they can submit attendance from their login.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {notAssigned.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {notAssigned.map((r) => (
                <Link key={`${r.classId}:${r.sectionId}`} href="/attendance/teacher-assignments">
                  <Badge variant="destructive" className="px-3 py-1 text-sm">
                    Class {r.className} • Section {r.sectionName}
                  </Badge>
                </Link>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">All class-sections have an assigned attendance teacher.</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
