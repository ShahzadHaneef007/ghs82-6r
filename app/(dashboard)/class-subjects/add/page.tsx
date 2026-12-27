import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { CreateClassSubjectForm } from "../CreateClassSubjectForm";
import { requireAdmin } from "@/lib/auth/require-admin";

interface Option {
  value: string;
  label: string;
}

interface SectionOption {
  value: string;
  label: string;
  class_id: string;
}

async function getOptions() {
  const supabase = createClient();
  if (!supabase) return { classes: [], subjects: [], sessions: [], sections: [] };

  const [classesRes, subjectsRes, sessionsRes, sectionsRes] = await Promise.allSettled([
    supabase.from("classes").select("id, name").eq("archived", false).order("name"),
    supabase.from("subjects").select("id, name").eq("archived", false).order("name"),
    supabase.from("academic_sessions").select("id, name").eq("archived", false).order("name"),
    supabase.from("sections").select("id, name, class_id").eq("archived", false).order("name"),
  ]);

  const toOptions = (
    res: PromiseSettledResult<{ data?: { id: string; name: string | null }[] | null } | null>
  ): Option[] => {
    if (res?.status === "fulfilled" && res.value?.data) {
      return res.value.data.map((row) => ({
        value: row.id,
        label: row.name || "Unknown",
      }));
    }
    return [];
  };

  const sections: SectionOption[] =
    sectionsRes?.status === "fulfilled" && sectionsRes.value?.data
      ? sectionsRes.value.data.map((row: { id: string; name: string | null; class_id: string }) => ({
          value: row.id,
          label: row.name || "Unknown",
          class_id: row.class_id,
        }))
      : [];

  return {
    classes: toOptions(classesRes),
    subjects: toOptions(subjectsRes),
    sessions: toOptions(sessionsRes),
    sections,
  };
}

export default async function AddClassSubjectPage() {
  await requireAdmin();
  const { classes, subjects, sessions, sections } = await getOptions();

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Assign Subject</h1>
          <p className="text-muted-foreground">
            Assign a subject to a class for a specific academic session.
          </p>
        </div>
        <Link href="/class-subjects">
          <Button variant="outline">Back to list</Button>
        </Link>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>New Class Subject Assignment</CardTitle>
          <CardDescription>
            Select a class, a subject, and an academic session (optional).
          </CardDescription>
        </CardHeader>
        <CardContent>
          <CreateClassSubjectForm classes={classes} subjects={subjects} sessions={sessions} sections={sections} />
        </CardContent>
      </Card>
    </div>
  );
}
