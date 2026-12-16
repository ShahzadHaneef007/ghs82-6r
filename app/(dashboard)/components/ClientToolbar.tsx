"use client";

import { usePathname } from "next/navigation";
import { logoutAction } from "@/app/(dashboard)/actions/logout";
import { LogOut } from "lucide-react";
import type { CurrentUser } from "@/lib/auth/check-admin";

interface ClientToolbarProps {
  user: CurrentUser | null;
}

export function ClientToolbar({ user }: ClientToolbarProps) {
  const pathname = usePathname();

  return (
    <div className="flex items-center justify-between h-12 border-b bg-background px-6 shrink-0 print:hidden">
      <div className="flex items-center gap-2">
        <h2 className="font-semibold">{pageTitle(pathname)}</h2>
      </div>
      <div className="flex items-center gap-3">
        <ClientUserProfileMenu user={user} />
      </div>
    </div>
  );
}

function ClientUserProfileMenu({ user }: { user: CurrentUser | null }) {
  if (!user) return null;
  const displayName = user.full_name || "User";
  const roleLabel = user?.role === "ADMIN" ? "Administrator" : "Teacher";
  const initial = displayName ? displayName.charAt(0).toUpperCase() : "?";

  return (
    <div className="flex items-center gap-2 rounded-full bg-secondary px-3 py-1.5 text-sm text-secondary-foreground cursor-pointer">
      <div className="h-8 w-8 rounded-full bg-primary flex items-center justify-center text-primary-foreground font-medium text-sm">
        {initial}
      </div>
      <div className="hidden md:block leading-tight">
        <div className="font-medium">{displayName}</div>
        <div className="text-xs text-muted-foreground">{roleLabel}</div>
      </div>
      <button
        onClick={logoutAction}
        className="ml-2 p-1 text-muted-foreground hover:text-destructive"
        aria-label="Sign out"
      >
        <LogOut className="h-4 w-4" />
      </button>
    </div>
  );
}

function pageTitle(path: string): string {
  const titles: Record<string, string> = {
    "/dashboard": "Dashboard",
    "/students": "Students",
    "/teachers": "Teachers",
    "/classes": "Classes",
    "/subjects": "Subjects",
    "/academic-sessions": "Academic Sessions",
    "/class-subjects": "Class Subjects",
    "/teacher-assignments": "Teacher Assignments",
    "/profile": "My Profile",
    "/attendance/register": "Attendance Register",
    "/examinations": "Examinations",
    "/marks": "Marks",
    "/results": "Results",
    "/reports": "Reports",
    "/settings": "Settings",
  };
  return titles[path] || "Dashboard";
}
