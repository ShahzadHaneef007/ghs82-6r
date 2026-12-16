"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { adminResubmitAttendance } from "@/app/(dashboard)/actions/attendance/crud";

export interface StudentWiseStudent {
  id: string;
  first_name: string;
  last_name: string;
  roll_number: string | null;
  father_name: string | null;
  initial_status: "PRESENT" | "ABSENT" | "LEAVE" | null;
}

interface Props {
  sessionId: string;
  date: string;
  classId: string;
  sectionId: string;
  students: StudentWiseStudent[];
}

type Status = "PRESENT" | "ABSENT" | "LEAVE";
const STATUS_CYCLE: Status[] = ["PRESENT", "ABSENT", "LEAVE"];

const statusBadge = (status: Status) => {
  switch (status) {
    case "PRESENT":
      return "bg-green-50 text-green-800 border-green-200";
    case "ABSENT":
      return "bg-red-50 text-red-800 border-red-200";
    case "LEAVE":
      return "bg-yellow-50 text-yellow-800 border-yellow-200";
  }
};

export function StudentWiseAttendanceEditor({ sessionId, date, classId, sectionId, students }: Props) {
  const router = useRouter();
  const [statuses, setStatuses] = useState<Record<string, Status>>(() => {
    const map: Record<string, Status> = {};
    for (const s of students) map[s.id] = s.initial_status || "PRESENT";
    return map;
  });
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const counts = useMemo(() => {
    let present = 0;
    let absent = 0;
    let leave = 0;
    for (const s of students) {
      const st = statuses[s.id] || "PRESENT";
      if (st === "PRESENT") present += 1;
      if (st === "ABSENT") absent += 1;
      if (st === "LEAVE") leave += 1;
    }
    return { present, absent, leave };
  }, [students, statuses]);

  const changedCount = useMemo(
    () =>
      students.filter((s) => {
        const current = statuses[s.id] || "PRESENT";
        return s.initial_status === null || s.initial_status !== current;
      }).length,
    [students, statuses],
  );

  function toggle(id: string) {
    setError("");
    setNotice("");
    setStatuses((prev) => {
      const cur = prev[id] || "PRESENT";
      const next = STATUS_CYCLE[(STATUS_CYCLE.indexOf(cur) + 1) % STATUS_CYCLE.length];
      return { ...prev, [id]: next };
    });
  }

  async function handleSave() {
    setSaving(true);
    setError("");
    setNotice("");
    const result = await adminResubmitAttendance({
      academic_session_id: sessionId,
      attendance_date: date,
      class_id: classId,
      section_id: sectionId,
      records: students.map((s) => ({
        student_id: s.id,
        status: statuses[s.id] || "PRESENT",
      })),
      reason: reason.trim() || null,
    });
    setSaving(false);
    if (!result.success) {
      setError(result.error || "Failed to save attendance.");
      return;
    }
    setNotice(
      `Attendance saved (resubmitted by ADMIN). ${result.changedCount ?? 0} record(s) created/changed.`,
    );
    router.refresh();
  }

  return (
    <div className="space-y-6">
      {error && (
        <div className="rounded-md border border-destructive/20 bg-destructive/10 p-3 text-sm text-destructive">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-md border border-green-300 bg-green-100 p-3 text-sm text-green-800">{notice}</div>
      )}

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Total Students</p>
            <p className="text-2xl font-bold">{students.length}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Present</p>
            <p className="text-2xl font-bold text-green-600">{counts.present}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Absent</p>
            <p className="text-2xl font-bold text-red-600">{counts.absent}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Leave</p>
            <p className="text-2xl font-bold text-yellow-600">{counts.leave}</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Students — edit if needed, then save to resubmit</CardTitle>
          <CardDescription>
            Click a student to cycle status: Present → Absent → Leave. Students marked “Not submitted” have no
            teacher record yet; saving creates/merges their attendance.{" "}
            {changedCount > 0 ? `${changedCount} change(s) pending.` : "No changes yet."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-2">
            {students.length > 0 ? (
              students.map((s) => {
                const status = statuses[s.id] || "PRESENT";
                return (
                  <div
                    key={s.id}
                    onClick={() => toggle(s.id)}
                    className="flex cursor-pointer items-center justify-between rounded-lg border p-3 active:bg-accent/50"
                  >
                    <div>
                      <div className="font-medium">
                        {s.first_name} {s.last_name}
                        {s.initial_status === null && (
                          <span className="ml-2 text-xs font-normal text-orange-600">(Not submitted)</span>
                        )}
                      </div>
                      <div className="text-sm text-muted-foreground">
                        Roll: {s.roll_number || "-"}
                        {s.father_name ? ` • Father: ${s.father_name}` : ""}
                      </div>
                    </div>
                    <Badge variant="secondary" className={statusBadge(status)}>
                      {status}
                    </Badge>
                  </div>
                );
              })
            ) : (
              <p className="py-4 text-center text-muted-foreground">
                No active students found for this class-section and session.
              </p>
            )}
          </div>

          <div className="mt-4 space-y-2">
            <label className="text-sm font-medium">Reason (optional, stored in audit trail)</label>
            <Input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Teacher marked wrong status, verified with class register"
            />
          </div>

          <div className="mt-4">
            <Button onClick={handleSave} disabled={saving || students.length === 0}>
              {saving ? "Saving..." : "Save / Resubmit Attendance"}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
