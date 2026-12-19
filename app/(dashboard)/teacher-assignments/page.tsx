import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import {
  listTeacherAssignments,
} from "@/app/(dashboard)/actions/teachers/listTeacherAssignments";
import { CreateAssignmentForm } from "@/app/(dashboard)/teacher-assignments/CreateAssignmentForm";
import { AssignmentRowActions } from "@/app/(dashboard)/teacher-assignments/AssignmentRowActions";
import TeacherAssignmentsCsv from "@/app/(dashboard)/teacher-assignments/TeacherAssignmentsCsv";
import { requireAdmin } from "@/lib/auth/require-admin";
import type {
  Option,
  SectionOption,
  ClassSubjectRef,
} from "@/app/(dashboard)/teacher-assignments/assignment-types";

async function getOptions() {
  const supabase = createClient();

  if (!supabase) {
    return {
      teachers: [] as Option[],
      classes: [] as Option[],
      sessions: [] as Option[],
      subjects: [] as Option[],
      sections: [] as SectionOption[],
      classSubjects: [] as ClassSubjectRef[],
    };
  }

  const [teachersRes, classesRes, sectionsRes, subjectsRes, sessionsRes, classSubjectsRes] =
    await Promise.allSettled([
      supabase
        .from("profiles")
        .select("id, full_name, email")
        .eq("role", "TEACHER")
        .eq("status", "ACTIVE")
        .order("full_name"),
      supabase.from("classes").select("id, name").order("name"),
      supabase.from("sections").select("id, name, class_id").order("name"),
      supabase.from("subjects").select("id, name, code").order("name"),
      supabase.from("academic_sessions").select("id, name").order("name"),
      supabase.from("class_subjects").select("class_id, subject_id, academic_session_id"),
    ]);

interface OptionRow {
  id: string;
  name?: string | null;
  full_name?: string | null;
  email?: string | null;
  class_id?: string | null;
}

type SettledSupabase<T> =
  | { status: "fulfilled"; value: { data: T[] | null; error: unknown } }
  | { status: "rejected"; reason: unknown };

  const toOptions = (res: SettledSupabase<OptionRow>): Option[] => {
    if (res.status === "fulfilled" && res.value.data) {
      return res.value.data.map((row) => ({
        value: row.id,
        label:
          row.name ||
          row.full_name ||
          `${row.full_name} (${row.email})` ||
          "Unknown",
      }));
    }
    return [];
  };

  return {
    teachers: toOptions(teachersRes),
    classes: toOptions(classesRes),
    sessions: toOptions(sessionsRes),
    subjects: toOptions(subjectsRes),
    sections: (sectionsRes.status === "fulfilled" && sectionsRes.value.data
      ? sectionsRes.value.data.map((row) => ({
          value: row.id,
          label: row.name || "Unknown",
          class_id: row.class_id || "",
        }))
      : []),
    classSubjects:
      classSubjectsRes.status === "fulfilled" && classSubjectsRes.value.data
        ? classSubjectsRes.value.data
        : [],
  };
}

export default async function TeacherAssignmentsPage() {
  await requireAdmin();
  const { assignments, error: listError } = await listTeacherAssignments();
  const options = await getOptions();

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Teacher Assignments</h1>
          <p className="text-muted-foreground">
            Assign teachers to classes, sections, and subjects.
          </p>
        </div>
        <div className="flex gap-2">
          <Link href="/teacher-assignments/history">
            <Button variant="outline">Assignment History</Button>
          </Link>
          <Link href="/teachers">
            <Button variant="outline">Manage Teachers</Button>
          </Link>
        </div>
      </div>

      {listError && (
        <div className="p-4 rounded-md text-sm text-destructive bg-destructive/10 border border-destructive/20">
          {listError}
        </div>
      )}

      <div className="grid gap-6 md:grid-cols-12">
        <div className="md:col-span-8">
          <Card>
            <CardHeader>
              <CardTitle>Assignments</CardTitle>
              <CardDescription>
                {assignments.length} assignment(s)
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Teacher</TableHead>
                      <TableHead>Class</TableHead>
                      <TableHead>Section</TableHead>
                      <TableHead>Subject</TableHead>
                      <TableHead>Academic Session</TableHead>
                      <TableHead className="text-center">Created</TableHead>
                      <TableHead className="text-center">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {assignments.length > 0 ? (
                      assignments.map((a) => (
                        <TableRow key={a.id}>
                          <TableCell className="font-medium">
                            {a.teacher_name || "Unknown teacher"}
                          </TableCell>
                          <TableCell>{a.class_name || "-"}</TableCell>
                          <TableCell>{a.section_name || "-"}</TableCell>
                          <TableCell>{a.subject_name || "-"}</TableCell>
                          <TableCell>{a.academic_session_name || "-"}</TableCell>
                          <TableCell className="text-center text-muted-foreground text-sm">
                            {new Date(a.created_at).toLocaleDateString()}
                          </TableCell>
                          <TableCell className="text-center">
                            <AssignmentRowActions
                              assignment={a}
                              options={options}
                            />
                          </TableCell>
                        </TableRow>
                      ))
                    ) : (
                      <TableRow>
                        <TableCell colSpan={7} className="text-center text-muted-foreground py-4">
                          No assignments found.
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="md:col-span-4">
          <Card>
            <CardHeader>
              <CardTitle>Create Assignment</CardTitle>
              <CardDescription>
                Assign a teacher to a class, section, and subject.
              </CardDescription>
            </CardHeader>
            <CardContent>
          <CreateAssignmentForm
            teachers={options.teachers}
            classes={options.classes}
            sections={options.sections}
            subjects={options.subjects}
            sessions={options.sessions}
          />
            </CardContent>
          </Card>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-12">
        <div className="md:col-span-8">
          <TeacherAssignmentsCsv />
        </div>
      </div>
    </div>
  );
}
