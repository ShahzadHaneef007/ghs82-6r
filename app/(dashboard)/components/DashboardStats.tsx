"use client";

import { useEffect, useState } from "react";
import { getDashboardStats } from "@/app/(dashboard)/actions/dashboard/stats";
import type { DashboardStat } from "@/app/(dashboard)/actions/dashboard/stats";

interface DashboardStatsProps {
  isAdmin: boolean;
}

function StatCard({ stat }: { stat: DashboardStat }) {
  return (
    <a href={stat.href} className="block">
      <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-4 h-full">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-xs text-muted-foreground">{stat.title}</p>
            <p className="text-2xl font-bold">{stat.value}</p>
            <p className="mt-1 text-xs text-muted-foreground">{stat.subtext}</p>
          </div>
          <div className="h-8 w-8 rounded-lg bg-primary/10 flex items-center justify-center text-primary">
            <span className="text-sm">{stat.title.charAt(0)}</span>
          </div>
        </div>
      </div>
    </a>
  );
}

function StatSkeleton() {
  return (
    <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-4 h-full animate-pulse">
      <div className="flex items-start justify-between">
        <div>
          <div className="h-4 w-24 rounded bg-muted" />
          <div className="mt-2 h-6 w-20 rounded bg-muted" />
          <div className="mt-1 h-3 w-32 rounded bg-muted" />
        </div>
        <div className="h-8 w-8 rounded-lg bg-primary/10" />
      </div>
    </div>
  );
}

export function DashboardStats({ isAdmin }: DashboardStatsProps) {
  const [stats, setStats] = useState<DashboardStat[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let ignore = false;
    getDashboardStats()
      .then((res) => {
        if (!ignore) {
          if (res.error) setError(res.error);
          else setStats(res.stats);
        }
      })
      .catch(() => {
        if (!ignore) setError("Failed to load dashboard statistics.");
      });
    return () => { ignore = true; };
  }, [isAdmin]);

  if (stats === null) {
    const count = isAdmin ? 6 : 4;
    return (
      <div className={`grid gap-4 sm:grid-cols-2 ${isAdmin ? "lg:grid-cols-3 xl:grid-cols-6" : "lg:grid-cols-4"}`}>
        {Array.from({ length: count }).map((_, i) => (
          <StatSkeleton key={i} />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-4 rounded-md text-sm text-destructive bg-destructive/10 border border-destructive/20">
        {error}
      </div>
    );
  }

  if (stats.length === 0) return null;

  return (
    <div className={`grid gap-4 sm:grid-cols-2 ${isAdmin ? "lg:grid-cols-3 xl:grid-cols-6" : "lg:grid-cols-4"}`}>
      {stats.map((stat) => (
        <StatCard key={stat.title} stat={stat} />
      ))}
    </div>
  );
}
