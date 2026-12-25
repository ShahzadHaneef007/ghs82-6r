"use client";

import * as React from "react";
import { useState } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";

export function ClientSidebar({ isAdmin }: { isAdmin: boolean }) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const pathname = usePathname();

  const navGroups: { label: string | null; items: { name: string; href: string; icon: string }[] }[] = isAdmin
    ? [
        {
          label: null,
          items: [{ name: "Dashboard", href: "/dashboard", icon: "LayoutDashboard" }],
        },
        {
          label: "Academics",
          items: [
            { name: "Academic Sessions", href: "/academic-sessions", icon: "Calendar" },
            { name: "Classes", href: "/classes", icon: "Building2" },
            { name: "Subjects", href: "/subjects", icon: "BookOpen" },
            { name: "Class Subjects", href: "/class-subjects", icon: "List" },
            { name: "Student Subjects", href: "/student-subjects", icon: "List" },
          ],
        },
        {
          label: "People",
          items: [
            { name: "Students", href: "/students", icon: "Users" },
            { name: "Teachers", href: "/teachers", icon: "UserRoundCog" },
            { name: "Teacher Assignments", href: "/teacher-assignments", icon: "UsersRound" },
          ],
        },
        {
          label: "Attendance",
          items: [
            { name: "Attendance Register", href: "/attendance/register", icon: "ClipboardCheck" },
            { name: "Attendance Teacher Assignments", href: "/attendance/teacher-assignments", icon: "UserCheck" },
            { name: "Attendance Reports", href: "/attendance/reports", icon: "BarChart3" },
          ],
        },
        {
          label: "Examinations",
          items: [
            { name: "Examinations", href: "/examinations", icon: "ClipboardList" },
            { name: "Examination Approval", href: "/examinations/approval", icon: "ClipboardList" },
            { name: "Grading Scale", href: "/examinations/grading", icon: "BarChart3" },
            { name: "Results", href: "/examinations/results", icon: "FileText" },
          ],
        },
        {
          label: "Data Management",
          items: [
            { name: "CSV Data Management", href: "/csv-management", icon: "FileText" },
          ],
        },
        {
          label: "Account",
          items: [
            { name: "My Profile", href: "/profile", icon: "User" },
            { name: "Settings", href: "/settings", icon: "Settings" },
          ],
        },
      ]
    : [
        {
          label: null,
          items: [{ name: "Dashboard", href: "/dashboard", icon: "LayoutDashboard" }],
        },
        {
          label: "Attendance",
          items: [
            { name: "Attendance Register", href: "/attendance/register", icon: "ClipboardCheck" },
            { name: "Attendance Reports", href: "/attendance/reports", icon: "BarChart3" },
          ],
        },
        {
          label: "Examinations",
          items: [
            { name: "My Examinations", href: "/examinations/my", icon: "ClipboardList" },
            { name: "Results", href: "/examinations/results", icon: "FileText" },
          ],
        },
        {
          label: "Account",
          items: [{ name: "My Profile", href: "/profile", icon: "User" }],
        },
      ];

  return (
    <>
      <button
        className="md:hidden p-2 text-muted-foreground hover:bg-accent rounded-lg"
        onClick={() => setMobileOpen(!mobileOpen)}
        aria-label="Toggle navigation"
      >
        <span className="h-5 w-5">
          {mobileOpen ? "✕" : "☰"}
        </span>
      </button>
      <aside className={`fixed inset-y-0 left-0 z-20 transition-all duration-300 w-64 ${collapsed ? "w-16" : "w-64"} bg-sidebar border-r md:relative md:static md:inset-0 md:z-auto ${mobileOpen ? "transform translate-x-0" : "hidden md:flex"} flex flex-col print:hidden`}>
        <div className="flex items-center gap-3 h-12 px-4 shrink-0">
          <div className="h-8 w-8 rounded-md bg-primary flex items-center justify-center">
            <span className="text-primary-foreground font-bold text-sm">S</span>
          </div>
          {!collapsed && (
            <h1 className="font-semibold text-lg tracking-tight">
              School Management
            </h1>
          )}
        </div>
        <nav className="flex-1 space-y-1 p-3 overflow-y-auto">
          {navGroups.map((group, groupIndex) => (
            <div key={group.label || `group-${groupIndex}`}>
              {groupIndex > 0 &&
                (collapsed ? (
                  <div className="mx-3 my-2 border-t" />
                ) : (
                  <div className="px-3 pt-4 pb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/70">
                    {group.label}
                  </div>
                ))}
              {group.items.map((item) => {
                const isActive =
                  pathname === item.href ||
                  (item.href === "/attendance/register" && pathname.startsWith("/attendance/register/"));
                return (
                  <Link
                    key={item.name}
                    href={item.href}
                    title={item.name}
                    onClick={() => setMobileOpen(false)}
                    className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                      isActive
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
                    }`}
                  >
                    <span className={`h-4 w-4 flex items-center justify-center ${isActive ? "bg-primary-foreground/10" : ""}`}>
                      {getIcon(item.icon)}
                    </span>
                    {!collapsed && <span>{item.name}</span>}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>
        <div className="p-3 border-t">
          <button
            onClick={() => setCollapsed(!collapsed)}
            className="flex items-center gap-3 rounded-lg px-3 py-2 text-muted-foreground hover:bg-accent hover:text-accent-foreground transition-colors"
          >
            <span className="h-4 w-4">
              {collapsed ? "▶" : "◀"}
            </span>
          </button>
        </div>
      </aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-10 bg-black/50 md:hidden" onClick={() => setMobileOpen(false)} />
      )}
    </>
  );
}

function getIcon(name: string) {
  const icons: Record<string, React.ReactNode> = {
    LayoutDashboard: <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6"></path></svg>,
    Users: <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4.354a4 4 0 110 5.294M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z"></path></svg>,
    UserRoundCog: <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"></path></svg>,
    Building2: <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 10h18M3 10v10a1 1 0 001 1h14a1 1 0 001-1V10M3 10l2-2m0 0l2-2m7-2h6M13 10l2 2m-2-2v6m0 0v6m0-6h6m-6 0V8m0 0V4m0 0H4m0 0v4m0 0v4m0 0h4m4-4v4m0 0v4m0 0h4m-4 0v-4m0 0V8M4 4h4m0 0v4m0 0v4m0 0H4m0 0V4M8 12l-2-2m0 0l2-2m-2 2v2m0 0v2m0 0h-2m2-2V8m0 0V6m0 0V4M12 8V4m0 0V4m0 0h4M16 8V4m0 0h4m0 0v4m0 0v4m0 0h4m-4 0v-4m0 0V8M20 4h4m0 0v4m0 0v4m0 0h-4m0 0V4M12 4v4m0 0v4m0 0h4m0 0v4m0 0h4m-4 0v-4m0 0V8M8 4V8m0 0V12m0 0V16M4 8V12m0 0V16M4 8V4m4 0v4M8 8V12m0 0v4m0 0v4M4 12h4m0 0h4m0 0h4m-4 0h-4m4 0h4m0 0h4m0 0h4"></path></svg>,
    LayoutList: <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M7 20H4a2 2 0 01-2-2V6a2 2 0 012-2h3a2 2 0 012 2v14a2 2 0 01-2 2zM17 20h-3a2 2 0 01-2-2V6a2 2 0 012-2h3a2 2 0 012 2v14a2 2 0 01-2 2z"></path></svg>,
    BookOpen: <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6"></path></svg>,
    Calendar: <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"></path></svg>,
    List: <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 20H4a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v12a2 2 0 01-2 2zM10 12H4m0 6H4m0 6h6m0-6h6m0-6h6m0-6h6m6 20H4a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v12a2 2 0 01-2 2zM16 12H4m0 6H4m0 6h6m0-6h6m0-6h6M16 4h6m0 0v12a2 2 0 01-2 2H4a2 2 0 01-2-2V4z"></path></svg>,
    UsersRound: <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4.354a4 4 0 110 5.294M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z"></path></svg>,
    User: <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"></path></svg>,
    CheckCircle2: <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>,
    UserCheck: <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7zM15.5 12.5l1.8 1.8L21 10.6"></path></svg>,
    ClipboardList: <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 002-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4"></path></svg>,
    ClipboardCheck: <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2M9 14l2 2 4-4"></path></svg>,
    FileText: <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"></path></svg>,
    BarChart3: <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"></path></svg>,
    Settings: <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"></path><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"></path></svg>,
  };
  return icons[name] || <span>?</span>;
}
