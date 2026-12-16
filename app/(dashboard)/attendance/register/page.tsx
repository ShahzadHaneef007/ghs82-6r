import { createServiceClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/auth/check-admin";
import { AttendanceRegister } from "./AttendanceRegister";
import {
  AdminAttendanceOverview,
  type AdminAttendanceRow,
} from "./AdminAttendanceOverview";

interface AssignmentRow {
  class_id: string;
  section_id: string;
  academic_session_id: string;
}

interface ClassRow {
  id: string;
  name: string;
}

interface SectionRow {
  id: string;
  name: string;
  class_id: string;
}

interface SessionRow {
  id: string;
  name: string;
}

export default async function AttendanceRegisterPage({
  searchParams,
}: {
  searchParams?: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const me = await getCurrentUser();
  if (!me) return null;

  let supabase;
  try {
    supabase = createServiceClient();
  } catch {
    return null;
  }
  if (!supabase) return null;

  // ADMIN: monitoring overview (teachers mark attendance from their login).
  if (me.role === "ADMIN") {
    const params = (await searchParams) || {};
    const dateParam = typeof params.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(params.date) ? params.date : null;
    const sessionParam = typeof params.session === "string" ? params.session : null;
    const date = dateParam || new Date().toLocaleDateString("en-CA");

    const { data: sessionsData } = await supabase
      .from("academic_sessions")
      .select("id, name, is_active")
      .eq("archived", false)
      .order("name");
    const sessions = (sessionsData || []) as Array<{ id: string; name: string; is_active: boolean | null }>;
    const selectedSessionId =
      sessionParam && sessions.some((s) => s.id === sessionParam)
        ? sessionParam
        : sessions.find((s) => s.is_active)?.id || sessions[0]?.id || "";

    const [{ data: classesData }, { data: sectionsData }] = await Promise.all([
      supabase.from("classes").select("id, name").eq("archived", false).order("name"),
      supabase.from("sections").select("id, name, class_id").eq("archived", false).order("name"),
    ]);
    const classNameById = new Map(
      ((classesData || []) as Array<{ id: string; name: string }>).map((c) => [c.id, c.name]),
    );
    const sectionList = (sectionsData || []) as Array<{ id: string; name: string; class_id: string }>;

    type AssignmentRowFull = {
      teacher_id: string;
      class_id: string;
      section_id: string | null;
      academic_session_id: string;
      subject_id: string | null;
    };
    const { data: assignmentsData } = await supabase
      .from("teacher_assignments")
      .select("teacher_id, class_id, section_id, academic_session_id, subject_id")
      .eq("status", "ACTIVE")
      .eq("academic_session_id", selectedSessionId);
    const assignmentList = (assignmentsData || []) as unknown as AssignmentRowFull[];

    const teacherIds = [...new Set(assignmentList.map((a) => a.teacher_id))];
    const teacherNameById = new Map<string, string>();
    if (teacherIds.length > 0) {
      const { data: profilesData } = await supabase
        .from("profiles")
        .select("id, full_name, email")
        .in("id", teacherIds);
      for (const p of (profilesData || []) as Array<{ id: string; full_name: string | null; email: string | null }>) {
        teacherNameById.set(p.id, p.full_name || p.email || "Teacher");
      }
    }

    // Prefer the attendance-specific assignment (subject_id IS NULL);
    // fall back to any ACTIVE assignment for the class-section.
    const assignmentByKey = new Map<string, AssignmentRowFull>();
    for (const a of assignmentList) {
      if (!a.section_id) continue;
      const key = `${a.class_id}:${a.section_id}`;
      const existing = assignmentByKey.get(key);
      if (!existing || (existing.subject_id !== null && a.subject_id === null)) {
        assignmentByKey.set(key, a);
      }
    }

    const { data: studentsData } = await supabase
      .from("students")
      .select("id, class_id, section_id")
      .eq("academic_session_id", selectedSessionId)
      .eq("status", "ACTIVE");
    const studentList = (studentsData || []) as Array<{
      id: string;
      class_id: string | null;
      section_id: string | null;
    }>;
    const studentKeyById = new Map<string, string>();
    const totalByKey = new Map<string, number>();
    for (const st of studentList) {
      if (!st.class_id || !st.section_id) continue;
      const key = `${st.class_id}:${st.section_id}`;
      studentKeyById.set(st.id, key);
      totalByKey.set(key, (totalByKey.get(key) || 0) + 1);
    }

    const { data: attendanceData } = await supabase
      .from("attendance")
      .select("student_id, status")
      .eq("academic_session_id", selectedSessionId)
      .eq("attendance_date", date);
    const countsByKey = new Map<string, { submitted: number; present: number; absent: number; leave: number }>();
    for (const att of (attendanceData || []) as Array<{ student_id: string; status: string }>) {
      const key = studentKeyById.get(att.student_id);
      if (!key) continue;
      const entry = countsByKey.get(key) || { submitted: 0, present: 0, absent: 0, leave: 0 };
      entry.submitted += 1;
      if (att.status === "PRESENT") entry.present += 1;
      if (att.status === "ABSENT") entry.absent += 1;
      if (att.status === "LEAVE") entry.leave += 1;
      countsByKey.set(key, entry);
    }

    const numericClass = (name: string) => {
      const m = name.match(/\d+/);
      return m ? parseInt(m[0], 10) : null;
    };
    const rows: AdminAttendanceRow[] = sectionList
      .map((sec) => {
        const key = `${sec.class_id}:${sec.id}`;
        const assignment = assignmentByKey.get(key);
        const teacherName = assignment ? teacherNameById.get(assignment.teacher_id) || "Teacher" : null;
        const totalStudents = totalByKey.get(key) || 0;
        const counts = countsByKey.get(key) || { submitted: 0, present: 0, absent: 0, leave: 0 };
        const status: AdminAttendanceRow["status"] = !teacherName
          ? "NOT_ASSIGNED"
          : counts.submitted === 0
            ? "PENDING"
            : totalStudents > 0 && counts.submitted >= totalStudents
              ? "SUBMITTED"
              : "PARTIAL";
        return {
          classId: sec.class_id,
          className: classNameById.get(sec.class_id) || sec.class_id,
          sectionId: sec.id,
          sectionName: sec.name,
          teacherName,
          totalStudents,
          submittedCount: counts.submitted,
          present: counts.present,
          absent: counts.absent,
          leave: counts.leave,
          status,
        };
      })
      .sort((a, b) => {
        const na = numericClass(a.className);
        const nb = numericClass(b.className);
        if (na !== null && nb !== null && na !== nb) return na - nb;
        const cc = a.className.localeCompare(b.className, undefined, { numeric: true, sensitivity: "base" });
        if (cc !== 0) return cc;
        return a.sectionName.localeCompare(b.sectionName, undefined, { numeric: true, sensitivity: "base" });
      });

    return (
      <AdminAttendanceOverview
        sessions={sessions.map((s) => ({ id: s.id, name: s.name }))}
        selectedSessionId={selectedSessionId}
        date={date}
        rows={rows}
      />
    );
  }

  // Teacher: marking form restricted to their own assignments.
  const query = supabase
    .from("teacher_assignments")
    .select("class_id, section_id, academic_session_id")
    .eq("status", "ACTIVE")
    .eq("teacher_id", me.id)
    .order("created_at", { ascending: false });

  const { data: assignments, error: assignmentsError } = await query;

  if (assignmentsError) {
    return (
      <div className="p-4 rounded-md text-sm text-destructive bg-destructive/10 border border-destructive/20">
        Failed to load assignments: {assignmentsError.message}
      </div>
    );
  }

  const { data: classes, error: classesError } = await supabase
    .from("classes")
    .select("id, name")
    .eq("archived", false)
    .order("name");

  const { data: sections, error: sectionsError } = await supabase
    .from("sections")
    .select("id, name, class_id")
    .eq("archived", false)
    .order("name");

  const { data: sessions, error: sessionsError } = await supabase
    .from("academic_sessions")
    .select("id, name")
    .eq("archived", false)
    .order("name");

  if (classesError || sectionsError || sessionsError) {
    const errs = [classesError, sectionsError, sessionsError]
      .filter(Boolean)
      .map((e) => (e as { message: string }).message)
      .join("; ");
    return (
      <div className="p-4 rounded-md text-sm text-destructive bg-destructive/10 border border-destructive/20">
        Failed to load dropdown options: {errs}
      </div>
    );
  }

  // Default date: today in the server's local timezone (en-CA yields YYYY-MM-DD)
  const initialDate = new Date().toLocaleDateString("en-CA");

  return (
    <AttendanceRegister
      assignments={(assignments || []) as AssignmentRow[]}
      initialDate={initialDate}
      classes={(classes || []) as ClassRow[]}
      sections={(sections || []) as SectionRow[]}
      sessions={(sessions || []) as SessionRow[]}
    />
  );
}
