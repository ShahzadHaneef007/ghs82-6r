import Link from "next/link";
import { Suspense } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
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
import { DashboardStats } from "../components/DashboardStats";

export const dynamic = "force-dynamic";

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
              className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors hover:bg-accent hover:text-accent-foreground"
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

function DashboardStatsSkeleton() {
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <div key={i} className="h-32 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 animate-pulse" />
        ))}
      </div>
    </div>
  );
}

export default async function DashboardPage() {
  const [me, schoolRes] = await Promise.all([
    getCurrentUser(),
    getReportSchoolInfo().catch(() => null),
  ]);

  if (!me) {
    return (
      <div className="space-y-6 p-6">
        <h1 className="text-2xl font-bold">Dashboard</h1>
        <p className="text-muted-foreground">Please sign in to continue.</p>
      </div>
    );
  }

  const isAdmin = me.role === "ADMIN";
  const schoolName = schoolRes?.name?.trim() || "Govt. High School 82/6-R Sahiwal";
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

      <Suspense fallback={<DashboardStatsSkeleton />}>
        <DashboardStats isAdmin={isAdmin} />
      </Suspense>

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
