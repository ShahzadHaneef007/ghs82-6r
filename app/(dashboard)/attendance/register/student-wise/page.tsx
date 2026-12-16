import { Button } from "@/components/ui/button";
import Link from "next/link";
import { createServiceClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/auth/require-admin";
import { sortStudentsForList } from "@/lib/students/sort";
import { StudentWiseAttendanceEditor } from "./StudentWiseAttendanceEditor";

export default async function StudentWiseAttendancePage({
  searchParams,
}: {
  searchParams?: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  await requireAdmin();
  const params = (await searchParams) || {};
  const sessionId = typeof params.session === "string" ? params.session : "";
  const date = typeof params.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(params.date) ? params.date : "";
  const classId = typeof params.class === "string" ? params.class : "";
  const sectionId = typeof params.section === "string" ? params.section : "";

  const backHref = `/attendance/register?session=${encodeURIComponent(sessionId)}&date=${encodeURIComponent(date)}`;

  if (!sessionId || !date || !classId || !sectionId) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-bold">Student-wise Attendance</h1>
        <div className="rounded-md border border-destructive/20 bg-destructive/10 p-4 text-sm text-destructive">
          Missing session, date, class, or section. Please open this page from the Attendance Register overview.
        </div>
        <Link href="/attendance/register">
          <Button variant="outline">Back to Attendance Register</Button>
        </Link>
      </div>
    );
  }

  let supabase;
  try {
    supabase = createServiceClient();
  } catch {
    return (
      <div className="p-4 rounded-md text-sm text-destructive bg-destructive/10 border border-destructive/20">
        Supabase is not configured.
      </div>
    );
  }

  const [{ data: classRow }, { data: sectionRow }, { data: sessionRow }] = await Promise.all([
    supabase.from("classes").select("name").eq("id", classId).maybeSingle(),
    supabase.from("sections").select("name").eq("id", sectionId).maybeSingle(),
    supabase.from("academic_sessions").select("name").eq("id", sessionId).maybeSingle(),
  ]);
  const className = (classRow as { name?: string } | null)?.name || classId;
  const sectionName = (sectionRow as { name?: string } | null)?.name || sectionId;
  const sessionName = (sessionRow as { name?: string } | null)?.name || "";

  // Assigned teacher for this class-section (attendance assignment preferred)
  const { data: assignmentsData } = await supabase
    .from("teacher_assignments")
    .select("teacher_id, subject_id")
    .eq("status", "ACTIVE")
    .eq("class_id", classId)
    .eq("section_id", sectionId)
    .eq("academic_session_id", sessionId);
  const assignmentList = (assignmentsData || []) as Array<{ teacher_id: string; subject_id: string | null }>;
  const assignment =
    assignmentList.find((a) => a.subject_id === null) || assignmentList[0] || null;
  let teacherName: string | null = null;
  if (assignment) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("full_name, email")
      .eq("id", assignment.teacher_id)
      .maybeSingle();
    const p = profile as { full_name?: string | null; email?: string | null } | null;
    teacherName = p?.full_name || p?.email || null;
  }

  const { data: studentsData } = await supabase
    .from("students")
    .select("id, first_name, last_name, roll_number, father_name, class_id, section_id, academic_session_id, status")
    .eq("class_id", classId)
    .eq("section_id", sectionId)
    .eq("academic_session_id", sessionId)
    .eq("status", "ACTIVE");
  const students = sortStudentsForList(
    ((studentsData || []) as Array<Record<string, unknown>>).map((r) => ({
      id: String(r.id),
      first_name: String(r.first_name || ""),
      last_name: String(r.last_name || ""),
      roll_number: (r.roll_number as string | null) || null,
      father_name: (r.father_name as string | null) || null,
      class_name: className,
      section_name: sectionName,
    })),
  );

  const statusByStudent = new Map<string, string>();
  if (students.length > 0) {
    const { data: attendanceData } = await supabase
      .from("attendance")
      .select("student_id, status")
      .eq("academic_session_id", sessionId)
      .eq("attendance_date", date)
      .in("student_id", students.map((s) => s.id));
    for (const att of (attendanceData || []) as Array<{ student_id: string; status: string }>) {
      statusByStudent.set(att.student_id, att.status);
    }
  }

  const submitted = statusByStudent.size;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Student-wise Attendance</h1>
          <p className="text-muted-foreground">
            Class {className} • Section {sectionName}
            {sessionName ? ` • Session ${sessionName}` : ""} • {date}
          </p>
          <p className="text-sm text-muted-foreground">
            {teacherName ? `Submitted by assigned teacher: ${teacherName}` : "No teacher assigned for attendance"}
          </p>
        </div>
        <Link href={backHref}>
          <Button variant="outline">Back to Attendance Register</Button>
        </Link>
      </div>

      {submitted === 0 && (
        <div className="rounded-md border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          Attendance has not been submitted by the teacher for this class-section on {date} yet. As ADMIN you can
          mark and submit it below if needed.
        </div>
      )}

      <StudentWiseAttendanceEditor
        sessionId={sessionId}
        date={date}
        classId={classId}
        sectionId={sectionId}
        students={students.map((s) => ({
          id: s.id,
          first_name: s.first_name,
          last_name: s.last_name,
          roll_number: s.roll_number,
          father_name: s.father_name,
          initial_status: (statusByStudent.get(s.id) as "PRESENT" | "ABSENT" | "LEAVE" | undefined) || null,
        }))}
      />
    </div>
  );
}
