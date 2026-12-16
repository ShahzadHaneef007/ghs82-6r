import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { createClient } from "@/lib/supabase/server";
import { CreateStudentSubjectForm } from "@/app/(dashboard)/student-subjects/CreateStudentSubjectForm";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth/require-admin";

async function getOptions() {
  const supabase = createClient();
  if (!supabase) {
    return { students: [], subjects: [], sessions: [], classes: [], sections: [] };
  }

  const [studentsRes, subjectsRes, sessionsRes, classesRes, sectionsRes] = await Promise.all([
    supabase
      .from("students")
      .select("id, first_name, last_name, class_id, section_id, academic_session_id")
      .eq("status", "ACTIVE")
      .order("first_name"),
    supabase.from("subjects").select("id, name").eq("archived", false).order("name"),
    supabase.from("academic_sessions").select("id, name").eq("archived", false).order("name"),
    supabase.from("classes").select("id, name").eq("archived", false).order("name"),
    supabase.from("sections").select("id, name, class_id").eq("archived", false).order("name"),
  ]);

  return {
    students: (studentsRes.data || []).map((s) => ({
      value: s.id,
      label: `${s.first_name} ${s.last_name}`,
      class_id: s.class_id,
      section_id: s.section_id,
      academic_session_id: s.academic_session_id,
    })),
    subjects: (subjectsRes.data || []).map((s) => ({
      value: s.id,
      label: s.name,
    })),
    sessions: (sessionsRes.data || []).map((s) => ({
      value: s.id,
      label: s.name,
    })),
    classes: (classesRes.data || []).map((c) => ({
      value: c.id,
      label: c.name,
    })),
    sections: (sectionsRes.data || []).map((s) => ({
      value: s.id,
      label: s.name,
      class_id: s.class_id,
    })),
  };
}

export default async function AddStudentSubjectPage() {
  await requireAdmin();
  const options = await getOptions();

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Assign Subject to Student</h1>
          <p className="text-muted-foreground">
            Assign an additional or alternative subject to an individual student.
          </p>
        </div>
        <Link href="/student-subjects" className="text-sm text-muted-foreground hover:underline">
          Back to list
        </Link>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Create Assignment</CardTitle>
          <CardDescription>
            Select a student, subject, and academic session.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <CreateStudentSubjectForm
            students={options.students}
            subjects={options.subjects}
            sessions={options.sessions}
            classes={options.classes}
            sections={options.sections}
          />
        </CardContent>
      </Card>
    </div>
  );
}
