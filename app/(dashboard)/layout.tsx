import * as React from "react";
import { Suspense } from "react";
import { ClientSidebar } from "./components/ClientSidebar";
import { ClientToolbar } from "./components/ClientToolbar";
import { getCurrentUser } from "@/lib/auth/check-admin";

export default async function DashboardLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const me = await getCurrentUser();
  const isAdmin = me?.role === "ADMIN";

  return (
    <div className="flex h-screen bg-background print:h-auto print:block">
      <Suspense fallback={<SidebarSkeleton />}>
        <ClientSidebar isAdmin={isAdmin} />
      </Suspense>
      <div className="flex flex-1 flex-col overflow-hidden print:overflow-visible">
        <Suspense fallback={<ToolbarSkeleton />}>
          <ClientToolbar user={me} />
        </Suspense>
        <main className="flex-1 overflow-auto p-6 print:overflow-visible print:p-0">{children}</main>
      </div>
    </div>
  );
}

function SidebarSkeleton() {
  return (
    <aside className="w-64 bg-sidebar border-r flex flex-col">
      <div className="h-12 px-4" />
      <nav className="flex-1 p-3 space-y-1">
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <div key={i} className="h-8 rounded-lg bg-muted animate-pulse" />
        ))}
      </nav>
    </aside>
  );
}

function ToolbarSkeleton() {
  return (
    <div className="h-12 border-b bg-background px-6">
      <div className="h-6 w-48 rounded bg-muted animate-pulse" />
    </div>
  );
}
