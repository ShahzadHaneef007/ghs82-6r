import Link from "next/link";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/auth/check-admin";
import { getReportSchoolInfo } from "@/app/(dashboard)/actions/settings/crud";
import {
  Award,
  BookOpen,
  Building2,
  CalendarCheck,
  CalendarDays,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  Clock,
  FileText,
  GraduationCap,
  LayoutGrid,
  School,
  Settings,
  User,
  UserCheck,
  UserPlus,
  Users,
  type LucideIcon,
} from "lucide-react";

export const dynamic = "force-dynamic";

function todayKarachi(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Karachi",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function fmt(value: number | null): string {
  return value === null ? "—" : value.toLocaleString();
}

interface StatItem {
  title: string;
  value: string;
  subtext: string;
  href: string;
  icon: LucideIcon;
}

interface ModuleLink {
  label: string;
  href: string;
  icon: LucideIcon;
}

interface ModuleGroup {
  title: string;
  description: string;
  links: ModuleLink[];
}

const ADMIN_GROUPS: ModuleGroup[] = [
  {
    title: "Academics",
    description: "Sessions, classes and subjects structure.",
    links: [
      { label: "Academic Sessions", href: "/academic-sessions", icon: CalendarDays },
      { label: "Classes", href: "/classes", icon: Building2 },
      { label: "Subjects", href: "/subjects", icon: BookOpen },
      { label: "Class Subjects", href: "/class-subjects", icon: LayoutGrid },
      { label: "Student Subjects", href: "/student-subjects", icon: GraduationCap },
    ],
  },
  {
    title: "People",
    description: "Students, teachers and assignments.",
    links: [
      { label: "Students", href: "/students", icon: UserPlus },
      { label: "Teachers", href: "/teachers", icon: Users },
      { label: "Teacher Assignments", href: "/teacher-assignments", icon: UserCheck },
    ],
  },
  {
    title: "Attendance",
    description: "Daily register, assignments and reports.",
    links: [
      { label: "Attendance Register", href: "/attendance/register", icon: ClipboardCheck },
      { label: "Attendance Teacher Assignments", href: "/attendance/teacher-assignments", icon: CalendarCheck },
      { label: "Attendance Reports", href: "/attendance/reports", icon: FileText },
    ],
  },
  {
    title: "Examinations",
    description: "Exams, marks approval, grading and results.",
    links: [
      { label: "Examinations", href: "/examinations", icon: ClipboardList },
      { label: "Marks Approval Dashboard", href: "/examinations/approval", icon: Clock },
      { label: "Grading Scale", href: "/examinations/grading", icon: Award },
      { label: "Results", href: "/examinations/results", icon: FileText },
    ],
  },
  {
    title: "Account & Settings",
    description: "Your profile and school reporting settings.",
    links: [
      { label: "My Profile", href: "/profile", icon: User },
      { label: "School Settings", href: "/settings", icon: Settings },
    ],
  },
];

const TEACHER_GROUPS: ModuleGroup[] = [
  {
    title: "Attendance",
    description: "Mark and review attendance for your classes.",
    links: [
      { label: "Attendance Register", href: "/attendance/register", icon: ClipboardCheck },
      { label: "Attendance Reports", href: "/attendance/reports", icon: FileText },
    ],
  },
  {
    title: "Examinations",
    description: "Enter marks and view published results.",
    links: [
      { label: "My Examinations", href: "/examinations/my", icon: ClipboardList },
      { label: "Results", href: "/examinations/results", icon: FileText },
    ],
  },
  {
    title: "Account",
    description: "Profile, assignments and password.",
    links: [{ label: "My Profile", href: "/profile", icon: User }],
  },
];

function StatCard({ stat }: { stat: StatItem }) {
  const Icon = stat.icon;
  return (
    <Link href={stat.href} className="block">
      <Card className="h-full transition-colors hover:bg-accent/40">
        <CardHeader className="flex flex-row items-start justify-between pb-2">
          <CardTitle className="text-sm font-medium text-muted-foreground">{stat.title}</CardTitle>
          <Icon className="h-4 w-4 text-primary" />
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold">{stat.value}</div>
          <p className="mt-1 text-xs text-muted-foreground">{stat.subtext}</p>
        </CardContent>
      </Card>
    </Link>
  );
}

function ModuleCard({ group }: { group: ModuleGroup }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{group.title}</CardTitle>
        <CardDescription>{group.description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-1">
        {group.links.map((link) => {
          const Icon = link.icon;
          return (
            <Link
              key={link.href + link.label}
              href={link.href}
              className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="flex-1">{link.label}</span>
              <ChevronRight className="h-4 w-4 shrink-0 opacity-50" />
            </Link>
          );
        })}
      </CardContent>
    </Card>
  );
}

export default async function DashboardPage() {
  const me = await getCurrentUser();
  const school = await getReportSchoolInfo().catch(() => null);
  const schoolName = school?.name?.trim() || "School Management System";

  if (!me) {
    return (
      <div className="space-y-6 p-6">
        <h1 className="text-2xl font-bold">Dashboard</h1>
        <p className="text-muted-foreground">Please sign in to continue.</p>
      </div>
    );
  }

  const isAdmin = me.role === "ADMIN";
  const supabase = createClient();
  const today = todayKarachi();

  let stats: StatItem[] = [];

  if (supabase && isAdmin) {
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

    stats = [
      {
        title: "Active Students",
        value: fmt(studentsRes.count),
        subtext: "View and manage students",
        href: "/students",
        icon: UserPlus,
      },
      {
        title: "Teachers",
        value: fmt(teachersRes.count),
        subtext: "Teaching staff accounts",
        href: "/teachers",
        icon: Users,
      },
      {
        title: "Classes",
        value: fmt(classesRes.count),
        subtext: `${fmt(sectionsRes.count)} sections`,
        href: "/classes",
        icon: Building2,
      },
      {
        title: "Attendance Today",
        value: fmt(markedToday === 0 ? (attendanceRes.error ? null : 0) : presentToday),
        subtext:
          markedToday > 0 ? `${presentPct}% present of ${fmt(markedToday)} marked` : "No attendance marked yet today",
        href: "/attendance/register",
        icon: ClipboardCheck,
      },
      {
        title: "Marks Awaiting Approval",
        value: fmt(pendingRes.count),
        subtext: "Submitted examination subjects",
        href: "/examinations/approval",
        icon: Clock,
      },
      {
        title: "Published Results",
        value: fmt(snapshotsRes.count),
        subtext: "Result snapshots published",
        href: "/examinations/results",
        icon: Award,
      },
    ];
  } else if (supabase && !isAdmin) {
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

    let myExamSubjects: number | null = 0;
    if (assignedSubjectIds.length > 0 && assignedClassIds.length > 0) {
      const { count, error } = await supabase
        .from("examination_subjects")
        .select("id", { count: "exact", head: true })
        .in("subject_id", assignedSubjectIds)
        .in("class_id", assignedClassIds);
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

    stats = [
      {
        title: "My Assignments",
        value: fmt(assignments.length),
        subtext: `${fmt(distinctClasses)} class(es) assigned`,
        href: "/profile",
        icon: UserCheck,
      },
      {
        title: "My Examination Subjects",
        value: fmt(myExamSubjects),
        subtext: "Enter marks for your subjects",
        href: "/examinations/my",
        icon: ClipboardList,
      },
      {
        title: "Attendance Marked Today",
        value: fmt(markedByMeCount),
        subtext: "Registers submitted by you today",
        href: "/attendance/register",
        icon: ClipboardCheck,
      },
      {
        title: "Published Results (My Classes)",
        value: fmt(publishedForMe),
        subtext: "Results for your assigned classes",
        href: "/examinations/results",
        icon: Award,
      },
    ];
  }

  const groups = isAdmin ? ADMIN_GROUPS : TEACHER_GROUPS;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
            <School className="h-4 w-4" />
            {schoolName}
          </p>
          <h1 className="mt-1 text-2xl font-bold">Dashboard</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {isAdmin
              ? "Manage academics, attendance, examinations and published results."
              : "Your classes, attendance register, marks entry and published results."}
          </p>
        </div>
        <Badge variant="secondary">{isAdmin ? "ADMIN" : "TEACHER"}</Badge>
      </div>

      {stats.length > 0 && (
        <div className={`grid gap-4 sm:grid-cols-2 ${isAdmin ? "lg:grid-cols-3 xl:grid-cols-6" : "lg:grid-cols-4"}`}>
          {stats.map((stat) => (
            <StatCard key={stat.title} stat={stat} />
          ))}
        </div>
      )}

      <div>
        <h2 className="text-lg font-semibold">Modules</h2>
        <p className="text-sm text-muted-foreground">Quick access to every feature available to your account.</p>
      </div>

      <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
        {groups.map((group) => (
          <ModuleCard key={group.title} group={group} />
        ))}
      </div>
    </div>
  );
}
