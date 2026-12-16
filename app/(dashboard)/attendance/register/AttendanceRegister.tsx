"use client";

import { useEffect, useMemo, useState } from "react";
import {
  getAttendanceForMarking,
  getStudentsForMarking,
  batchMarkAttendance,
} from "@/app/(dashboard)/actions/attendance/crud";
import type { AttendanceRow } from "@/app/(dashboard)/actions/attendance/crud";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";

export interface AssignmentOption {
  class_id: string;
  section_id: string;
  academic_session_id: string;
}

interface ClassOption {
  id: string;
  name: string;
}

interface SectionOption {
  id: string;
  name: string;
  class_id: string;
}

interface SessionOption {
  id: string;
  name: string;
}

interface AttendanceRegisterProps {
  assignments: AssignmentOption[];
  initialDate: string;
  classes: ClassOption[];
  sections: SectionOption[];
  sessions: SessionOption[];
}

type Status = "PRESENT" | "ABSENT" | "LEAVE";

export function AttendanceRegister({
  assignments,
  initialDate,
  classes,
  sections,
  sessions,
}: AttendanceRegisterProps) {
  const [classId, setClassId] = useState(assignments[0]?.class_id || "");
  const [sectionId, setSectionId] = useState(assignments[0]?.section_id || "");
  const [sessionId, setSessionId] = useState(assignments[0]?.academic_session_id || "");
  const [date, setDate] = useState(initialDate);
  const [students, setStudents] = useState<AttendanceRow[]>([]);
  const [statuses, setStatuses] = useState<Record<string, Status>>({});
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const classOptions = useMemo(
    () => Array.from(new Set(assignments.map((a) => a.class_id))),
    [assignments]
  );

  const sectionOptions = useMemo(() => {
    if (!classId) return [];
    return Array.from(
      new Set(assignments.filter((a) => a.class_id === classId).map((a) => a.section_id))
    );
  }, [assignments, classId]);

  const sessionOptions = useMemo(() => {
    const relevant = assignments.filter(
      (a) =>
        (!classId || a.class_id === classId) &&
        (!sectionId || a.section_id === sectionId),
    );
    return Array.from(new Set(relevant.map((a) => a.academic_session_id)));
  }, [assignments, classId, sectionId]);

  useEffect(() => {
    if (!classId || !sectionId || !sessionId) {
      return;
    }
    let cancelled = false;
    (async () => {
      setLoading(true);
      const [{ students: s, error: serr }, { students: att, error: aerr }] =
        await Promise.all([
          getStudentsForMarking({ classId, sectionId, sessionId }),
          getAttendanceForMarking({ classId, sectionId, sessionId, date }),
        ]);
      if (cancelled) return;
      setLoading(false);
      if (serr || aerr) {
        setError((serr || aerr) || "Failed to load.");
        setStudents([]);
        setStatuses({});
        return;
      }
      setStudents(s);
      const map: Record<string, Status> = {};
      for (const r of att) map[r.student_id] = r.status;
      setStatuses(map);
    })();
    return () => {
      cancelled = true;
    };
  }, [classId, sectionId, sessionId, date]);

  const total = students.length;
  const present = students.filter((s) => (statuses[s.id] ?? "PRESENT") === "PRESENT").length;
  const absent = students.filter((s) => (statuses[s.id] ?? "PRESENT") === "ABSENT").length;
  const leave = students.filter((s) => (statuses[s.id] ?? "PRESENT") === "LEAVE").length;

  const STATUS_CYCLE: Status[] = ["PRESENT", "ABSENT", "LEAVE"];

  function toggle(id: string) {
    setStatuses((prev) => {
      const cur = prev[id] ?? "PRESENT";
      const idx = STATUS_CYCLE.indexOf(cur);
      const next = STATUS_CYCLE[(idx + 1) % STATUS_CYCLE.length];
      return { ...prev, [id]: next };
    });
  }

  async function handleSubmit() {
    setSubmitting(true);
    setError("");
    const { error } = await batchMarkAttendance({
      records: students.map((s) => ({
        student_id: s.id,
        status: (statuses[s.id] ?? "PRESENT") as "PRESENT" | "ABSENT" | "LEAVE",
      })),
      academic_session_id: sessionId,
      attendance_date: date,
    });
    setSubmitting(false);
    if (error) {
      setError(error);
      return;
    }
    // Reload saved attendance so the UI reflects persisted records.
    const { students: att } = await getAttendanceForMarking({ classId, sectionId, sessionId, date });
    const map: Record<string, Status> = {};
    for (const r of att) map[r.student_id] = r.status;
    setStatuses(map);
    setNotice("Attendance saved.");
  }

  const today = new Date().toISOString().split("T")[0];

  return (
    <div className="space-y-6">
      {assignments.length === 0 && (
        <div className="p-4 text-sm text-muted-foreground">
          No active attendance assignments found. Contact an administrator to assign you to a class-section.
        </div>
      )}
      {error && (
        <div className="p-3 rounded-md text-sm text-destructive bg-destructive/10 border border-destructive/20">
          {error}
        </div>
      )}
      {notice && (
        <div className="p-3 rounded-md text-sm text-green-700 bg-green-100 border border-green-300">
          {notice}
        </div>
      )}
      <div className="grid gap-4 md:grid-cols-3">
        <div className="space-y-2">
          <label className="text-sm font-medium">Class</label>
          <Select
            value={classId}
            onValueChange={(v) => {
              setClassId(v);
              setSectionId("");
              setStudents([]);
              setStatuses({});
            }}
          >
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Select class" />
            </SelectTrigger>
            <SelectContent>
              {classOptions.map((c) => (
                <SelectItem key={c} value={c}>
                  {classes.find((x) => x.id === c)?.name || c}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <label className="text-sm font-medium">Section</label>
          <Select
            value={sectionId}
            onValueChange={setSectionId}
            disabled={!classId}
          >
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Select section" />
            </SelectTrigger>
            <SelectContent>
              {sectionOptions.map((s) => (
                <SelectItem key={s} value={s}>
                  {sections.find((x) => x.id === s)?.name || s}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <label className="text-sm font-medium">Academic Session</label>
          <Select value={sessionId} onValueChange={setSessionId}>
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Select session" />
            </SelectTrigger>
            <SelectContent>
              {sessionOptions.map((s) => (
                <SelectItem key={s} value={s}>
                  {sessions.find((x) => x.id === s)?.name || s}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      <div className="space-y-2">
        <label className="text-sm font-medium">Attendance Date</label>
        <Input
          type="date"
          value={date}
          max={today}
          onChange={(e) => setDate(e.target.value || initialDate)}
        />
      </div>

      <div className="grid grid-cols-4 gap-4">
        <div className="p-4 rounded-md border text-center">
          <div className="text-2xl font-bold">{total}</div>
          <div className="text-sm text-muted-foreground">Total Students</div>
        </div>
        <div className="p-4 rounded-md border text-center">
          <div className="text-2xl font-bold text-green-600">{present}</div>
          <div className="text-sm text-muted-foreground">Present</div>
        </div>
        <div className="p-4 rounded-md border text-center">
          <div className="text-2xl font-bold text-red-600">{absent}</div>
          <div className="text-sm text-muted-foreground">Absent</div>
        </div>
        <div className="p-4 rounded-md border text-center">
          <div className="text-2xl font-bold text-yellow-600">{leave}</div>
          <div className="text-sm text-muted-foreground">Leave</div>
        </div>
      </div>

      {loading && <div className="text-sm text-muted-foreground">Loading students...</div>}

      <div className="space-y-2">
        {students.length === 0 ? (
          <div className="p-4 text-sm text-muted-foreground">No students found for the selected filters.</div>
        ) : (
          students.map((s) => {
            const status = statuses[s.id] ?? "PRESENT";
            return (
              <div
                key={s.id}
                onClick={() => toggle(s.id)}
                className="flex items-center justify-between p-4 border rounded-lg cursor-pointer active:bg-accent/50"
              >
                <div>
                  <div className="font-medium">{s.student_name}</div>
                  <div className="text-sm text-muted-foreground">Roll: {s.roll_number || "-"}</div>
                  {s.father_name ? (
                    <div className="text-sm text-muted-foreground">Father: {s.father_name}</div>
                  ) : null}
                </div>
                <div
                  className={`px-4 py-2 rounded-md text-sm font-semibold ${
                    status === "PRESENT"
                      ? "bg-green-100 text-green-700"
                      : status === "ABSENT"
                        ? "bg-red-100 text-red-700"
                        : "bg-yellow-100 text-yellow-700"
                  }`}
                >
                  {status}
                </div>
              </div>
            );
          })
        )}
      </div>

      <div className="text-xs text-muted-foreground">
        Click a student to cycle their status: Present → Absent → Leave.
      </div>
      <div>
        <Button
          onClick={handleSubmit}
          disabled={submitting || students.length === 0}
        >
          {submitting ? "Submitting..." : "Submit Attendance"}
        </Button>
      </div>
    </div>
  );
}
