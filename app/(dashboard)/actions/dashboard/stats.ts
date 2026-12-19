"use server";

import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/auth/check-admin";

export interface DashboardStat {
  title: string;
  value: string;
  subtext: string;
  href: string;
}

function todayKarachi(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Karachi",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export async function getDashboardStats(): Promise<{
  stats: DashboardStat[];
  schoolName: string;
  isAdmin: boolean;
  error: string | null;
}> {
  const supabase = createClient();
  if (!supabase) {
    return { stats: [], schoolName: "Govt. High School 82/6-R Sahiwal", isAdmin: false, error: "Supabase is not configured." };
  }

  const me = await getCurrentUser();
  if (!me) {
    return { stats: [], schoolName: "Govt. High School 82/6-R Sahiwal", isAdmin: false, error: null };
  }

  const isAdmin = me.role === "ADMIN";
  const schoolName = "Govt. High School 82/6-R Sahiwal";
  const today = todayKarachi();

  if (isAdmin) {
    const [studentsRes, teachersRes, classesRes, sectionsRes, attendanceRes, pendingRes, snapshotsRes] =
      await Promise.all([
        supabase.from("students").select("id", { count: "exact", head: true }).eq("status", "ACTIVE"),
        supabase.from("profiles").select("id", { count: "exact", head: true }).eq("role", "TEACHER"),
        supabase.from("classes").select("id", { count: "exact", head: true }).eq("archived", false),
        supabase.from("sections").select("id", { count: "exact", head: true }).eq("archived", false),
        supabase.from("attendance").select("status").eq("attendance_date", today),
        supabase
          .from("examination_subjects")
          .select("id", { count: "exact", head: true })
          .eq("mark_status", "SUBMITTED"),
        supabase.from("examination_result_snapshot").select("id", { count: "exact", head: true }),
      ]);

    const attendanceRows = (attendanceRes.data || []) as Array<{ status: string }>;
    const presentToday = attendanceRows.filter((r) => r.status === "PRESENT").length;
    const markedToday = attendanceRows.length;
    const presentPct = markedToday > 0 ? Math.round((presentToday / markedToday) * 100) : null;

    const fmt = (value: number | null): string => value === null ? "—" : value.toLocaleString();

    return {
      stats: [
        { title: "Active Students", value: fmt(studentsRes.count), subtext: "View and manage students", href: "/students" },
        { title: "Teachers", value: fmt(teachersRes.count), subtext: "Teaching staff accounts", href: "/teachers" },
        { title: "Classes", value: fmt(classesRes.count), subtext: `${fmt(sectionsRes.count)} sections`, href: "/classes" },
        { title: "Attendance Today", value: fmt(markedToday === 0 ? (attendanceRes.error ? null : 0) : presentToday), subtext: markedToday > 0 ? `${presentPct}% present of ${fmt(markedToday)} marked` : "No attendance marked yet today", href: "/attendance/register" },
        { title: "Marks Awaiting Approval", value: fmt(pendingRes.count), subtext: "Submitted examination subjects", href: "/examinations/approval" },
        { title: "Published Results", value: fmt(snapshotsRes.count), subtext: "Result snapshots published", href: "/examinations/results" },
      ],
      schoolName,
      isAdmin: true,
      error: null,
    };
  }

  const { data: assignmentRows } = await supabase
    .from("teacher_assignments")
    .select("class_id, section_id, academic_session_id, subject_id")
    .eq("teacher_id", me.id)
    .eq("status", "ACTIVE");

  const assignments = (assignmentRows || []) as Array<{
    class_id: string;
    section_id: string;
    academic_session_id: string;
    subject_id: string | null;
  }>;

  const distinctClasses = new Set(assignments.map((a) => a.class_id)).size;
  const assignedSubjectIds = Array.from(
    new Set(assignments.map((a) => a.subject_id).filter((v): v is string => Boolean(v))),
  );
  const assignedClassIds = Array.from(new Set(assignments.map((a) => a.class_id)));
  const assignedSectionIds = Array.from(
    new Set(assignments.map((a) => a.section_id).filter((v): v is string => Boolean(v))),
  );

  let myExamSubjects: number | null = 0;
  if (
    assignedSubjectIds.length > 0 &&
    assignedClassIds.length > 0 &&
    assignedSectionIds.length > 0
  ) {
    const { count, error } = await supabase
      .from("examination_subjects")
      .select("id", { count: "exact", head: true })
      .in("subject_id", assignedSubjectIds)
      .in("class_id", assignedClassIds)
      .in("section_id", assignedSectionIds);
    myExamSubjects = error ? null : count;
  }

  const { count: markedByMeCount } = await supabase
    .from("attendance")
    .select("id", { count: "exact", head: true })
    .eq("marked_by", me.id)
    .eq("attendance_date", today);

  let publishedForMe: number | null = 0;
  if (assignments.length > 0) {
    const { data: snapshotRows, error: snapError } = await supabase
      .from("examination_result_snapshot")
      .select("class_id, section_id, academic_session_id");
    if (snapError) {
      publishedForMe = null;
    } else {
      const scope = new Set(
        assignments.map((a) => `${a.class_id}|${a.section_id}|${a.academic_session_id}`),
      );
      publishedForMe = ((snapshotRows || []) as Array<Record<string, unknown>>).filter((s) =>
        scope.has(`${s.class_id}|${s.section_id}|${s.academic_session_id}`),
      ).length;
    }
  }

  const fmt = (value: number | null): string => value === null ? "—" : value.toLocaleString();

  return {
    stats: [
      { title: "My Assignments", value: fmt(assignments.length), subtext: `${fmt(distinctClasses)} class(es) assigned`, href: "/profile" },
      { title: "My Examination Subjects", value: fmt(myExamSubjects), subtext: "Enter marks for your subjects", href: "/examinations/my" },
      { title: "Attendance Marked Today", value: fmt(markedByMeCount), subtext: "Registers submitted by you today", href: "/attendance/register" },
      { title: "Published Results (My Classes)", value: fmt(publishedForMe), subtext: "Results for your assigned classes", href: "/examinations/results" },
    ],
    schoolName,
    isAdmin: false,
    error: null,
  };
}
