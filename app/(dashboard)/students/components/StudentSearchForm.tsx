"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";

export interface Option {
  value: string;
  label: string;
}

export interface SectionOption {
  value: string;
  label: string;
  class_id: string;
}

interface StudentSearchFormProps {
  classes: Option[];
  sections: SectionOption[];
  sessions: Option[];
  statusOptions: Option[];
  initial: {
    search: string;
    class: string;
    section: string;
    session: string;
    status: string;
  };
}

export function StudentSearchForm({
  classes,
  sections,
  sessions,
  statusOptions,
  initial,
}: StudentSearchFormProps) {
  const router = useRouter();
  const [search, setSearch] = useState(initial.search);
  const [classFilter, setClassFilter] = useState(initial.class);
  const [sectionFilter, setSectionFilter] = useState(initial.section);
  const [sessionFilter, setSessionFilter] = useState(initial.session);
  const [statusFilter, setStatusFilter] = useState(initial.status);

  const sectionOptions =
    classFilter === ""
      ? sections
      : sections.filter((s) => s.class_id === classFilter);

  function handleClassChange(v: string) {
    setClassFilter(v);
    setSectionFilter("");
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const params = new URLSearchParams();
    if (search) params.set("search", search);
    if (classFilter) params.set("class", classFilter);
    if (sectionFilter) params.set("section", sectionFilter);
    if (sessionFilter) params.set("session", sessionFilter);
    if (statusFilter) params.set("status", statusFilter);
    const qs = params.toString();
    router.push(qs ? `/students?${qs}` : "/students");
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="flex flex-col lg:flex-row gap-2 w-full lg:w-auto max-w-2xl"
    >
      <div className="relative w-full">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <input
          type="text"
          name="search"
          placeholder="Search by name, admission/roll number..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="peer block w-full pl-9 pr-3 py-2 text-sm border border-input rounded-md shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
        />
      </div>
      <select
        name="class"
        value={classFilter}
        onChange={(e) => handleClassChange(e.target.value)}
        className="border-input bg-background hover:bg-accent/50 data-[state=open]:bg-accent border rounded-md px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
      >
        <option value="">All Classes</option>
        {classes.map((c) => (
          <option key={c.value} value={c.value}>
            {c.label}
          </option>
        ))}
      </select>
      <select
        name="section"
        value={sectionFilter}
        onChange={(e) => setSectionFilter(e.target.value)}
        className="border-input bg-background hover:bg-accent/50 data-[state=open]:bg-accent border rounded-md px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
      >
        <option value="">All Sections</option>
        {sectionOptions.map((s) => (
          <option key={s.value} value={s.value}>
            {s.label}
          </option>
        ))}
      </select>
      <select
        name="session"
        value={sessionFilter}
        onChange={(e) => setSessionFilter(e.target.value)}
        className="border-input bg-background hover:bg-accent/50 data-[state=open]:bg-accent border rounded-md px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
      >
        <option value="">All Sessions</option>
        {sessions.map((s) => (
          <option key={s.value} value={s.value}>
            {s.label}
          </option>
        ))}
      </select>
      <select
        name="status"
        value={statusFilter}
        onChange={(e) => setStatusFilter(e.target.value)}
        className="border-input bg-background hover:bg-accent/50 data-[state=open]:bg-accent border rounded-md px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
      >
        <option value="">All Statuses</option>
        <option value="ACTIVE">Active</option>
        <option value="ARCHIVED">Archived</option>
        {statusOptions.some((o) => o.value === "VOIDED") && <option value="VOIDED">Voided</option>}
      </select>
      <Button type="submit">Search</Button>
    </form>
  );
}
