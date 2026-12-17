import Skeleton from "@/components/ui/skeleton";

export default function DashboardLoading() {
  return (
    <div className="flex h-screen bg-background">
      <aside className="w-64 bg-sidebar border-r flex flex-col">
        <div className="h-12 px-4">
          <Skeleton className="h-8 w-32" />
        </div>
        <nav className="flex-1 p-3 space-y-1">
          {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
            <div key={i} className="h-8 rounded-lg bg-muted animate-pulse" />
          ))}
        </nav>
      </aside>
      <div className="flex flex-1 flex-col overflow-hidden">
        <div className="h-12 border-b bg-background px-6">
          <Skeleton className="h-6 w-48" />
        </div>
        <main className="flex-1 overflow-auto p-6">
          <div className="space-y-6">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-2">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-8 w-full" />
                <Skeleton className="h-4 w-48" />
              </div>
              <Skeleton className="h-10 w-24 rounded-full" />
            </div>
            <Skeleton className="h-32 w-full" />
            <h2 className="text-lg font-semibold">Modules</h2>
            <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <div key={i} className="h-48 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 animate-pulse" />
              ))}
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
