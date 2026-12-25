import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { getExaminationById } from "@/app/(dashboard)/actions/examinations/crud";
import { createClient } from "@/lib/supabase/server";
import ExaminationEditForm from "./ExaminationEditForm";

interface Option {
  value: string;
  label: string;
}

async function getSessions(): Promise<Option[]> {
  const supabase = createClient();
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("academic_sessions")
    .select("id, name")
    .eq("archived", false)
    .order("name");
  if (error || !data) return [];
  return data.map((s: { id: string; name: string }) => ({ value: s.id, label: s.name }));
}

async function getClasses(): Promise<Option[]> {
  const supabase = createClient();
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("classes")
    .select("id, name")
    .eq("archived", false)
    .order("name");
  if (error || !data) return [];
  return data.map((c: { id: string; name: string }) => ({ value: c.id, label: c.name }));
}

async function getSections() {
  const supabase = createClient();
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("sections")
    .select("id, name, class_id")
    .eq("archived", false)
    .order("name");
  if (error || !data) return [];
  return data.map((s: { id: string; name: string; class_id: string }) => ({
    value: s.id,
    label: s.name,
    class_id: s.class_id,
  }));
}

async function getSubjects(): Promise<Option[]> {
  const supabase = createClient();
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("subjects")
    .select("id, name")
    .eq("archived", false)
    .order("name");
  if (error || !data) return [];
  return data.map((s: { id: string; name: string }) => ({ value: s.id, label: s.name }));
}

export default async function EditExaminationPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { examination, error: fetchError } = await getExaminationById(id);

  if (fetchError || !examination) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold">Edit Examination</h1>
          <Link href="/examinations">
            <Button variant="outline">Back to List</Button>
          </Link>
        </div>
        <Card>
          <CardContent>{fetchError || "Examination not found."}</CardContent>
        </Card>
      </div>
    );
  }

  const canEdit = examination.status === "DRAFT" || examination.status === "CLOSED";

  const [sessions, classes, sections, subjects] = await Promise.all([
    getSessions(),
    getClasses(),
    getSections(),
    getSubjects(),
  ]);

  return (
    <div className="max-w-4xl">
      <Card>
        <CardHeader>
          <CardTitle>Edit Examination</CardTitle>
          <CardDescription>
            {canEdit
              ? "Modify examination details, classes, and subjects."
              : "Published examinations can only be closed. Details are read-only."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {fetchError && (
            <div className="p-3 rounded-md text-sm text-destructive bg-destructive/10 border border-destructive/20">
              {fetchError}
            </div>
          )}
          <ExaminationEditForm
            examination={examination}
            canEdit={canEdit}
            sessions={sessions}
            classes={classes}
            sections={sections}
            subjects={subjects}
          />
        </CardContent>
      </Card>
    </div>
  );
}
