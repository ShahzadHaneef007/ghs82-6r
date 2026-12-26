import { createClient } from "@/lib/supabase/server";
import type { TeacherAssignmentCsvRow } from "@/lib/teacher-assignments/teacherAssignmentsCsv";

export interface CsvIssue {
  row: number;
  message: string;
}

export interface ResolvedAssignment {
  row: number;
  teacherId: string | null;
  classId: string | null;
  sectionId: string | null;
  subjectId: string | null;
  sessionId: string | null;
}

interface EntityRow {
  row?: number;
  teacher: string;
  class: string;
  section: string;
  subject: string;
  academic_session: string;
}

// Resolve each row against the database mirroring the import RPC logic.
// Teachers are never auto-created; classes/sections/subjects/sessions may be
// auto-created (reported as such rather than as errors).
export async function resolveAssignments(
  supabase: NonNullable<ReturnType<typeof createClient>>,
  rows: EntityRow[],
  autoCreate: boolean,
): Promise<{ errors: CsvIssue[]; resolved: ResolvedAssignment[] }> {
  const errors: CsvIssue[] = [];
  const resolved: ResolvedAssignment[] = [];

  const [teachers, classes, sections, subjects, sessions] = await Promise.all([
    supabase.from("profiles").select("id, full_name").eq("role", "TEACHER").eq("status", "ACTIVE"),
    supabase.from("classes").select("id, name").eq("archived", false),
    supabase.from("sections").select("id, name, class_id").eq("archived", false),
    supabase.from("subjects").select("id, name").eq("archived", false),
    supabase.from("academic_sessions").select("id, name").eq("archived", false),
  ]);

  const teacherList = (teachers.data || []) as Array<{ id: string; full_name: string }>;
  const classList = (classes.data || []) as Array<{ id: string; name: string }>;
  const sectionList = (sections.data || []) as Array<{ id: string; name: string; class_id: string }>;
  const subjectList = (subjects.data || []) as Array<{ id: string; name: string }>;
  const sessionList = (sessions.data || []) as Array<{ id: string; name: string }>;

  const findTeacher = (name: string) =>
    teacherList.filter((t) => t.full_name.toLowerCase() === name.toLowerCase());
  const findClass = (name: string) => classList.filter((c) => c.name.toLowerCase() === name.toLowerCase());
  const findSubject = (name: string) => subjectList.filter((s) => s.name.toLowerCase() === name.toLowerCase());
  const findSession = (name: string) => sessionList.filter((s) => s.name.toLowerCase() === name.toLowerCase());
  const findSection = (className: string, section: string) => {
    const classIds = new Set(findClass(className).map((c) => c.id));
    return sectionList.filter((s) => classIds.has(s.class_id) && s.name.toLowerCase() === section.toLowerCase());
  };

  for (const row of rows) {
    const rowNumber = row.row ?? 0;
    const issues: string[] = [];

    const teacherMatches = findTeacher(row.teacher);
    if (teacherMatches.length === 0) issues.push(`Teacher "${row.teacher}" was not found. Create the teacher account first.`);
    else if (teacherMatches.length > 1) issues.push(`Teacher "${row.teacher}" is ambiguous.`);

    const classMatches = findClass(row.class);
    let classId: string | null = null;
    if (classMatches.length > 1) issues.push(`Class "${row.class}" is ambiguous.`);
    else if (classMatches.length === 1) classId = classMatches[0].id;
    else if (!autoCreate) issues.push(`Class "${row.class}" was not found.`);

    let sectionId: string | null = null;
    if (classId) {
      const sectionsForClass = findSection(row.class, row.section);
      if (sectionsForClass.length > 1) issues.push(`Section "${row.section}" for class "${row.class}" is ambiguous.`);
      else if (sectionsForClass.length === 1) sectionId = sectionsForClass[0].id;
      else if (!autoCreate) issues.push(`Section "${row.section}" was not found for class "${row.class}".`);
    }

    let subjectId: string | null = null;
    if (row.subject !== "") {
      const subjectMatches = findSubject(row.subject);
      if (subjectMatches.length > 1) issues.push(`Subject "${row.subject}" is ambiguous.`);
      else if (subjectMatches.length === 1) subjectId = subjectMatches[0].id;
      else if (!autoCreate) issues.push(`Subject "${row.subject}" was not found.`);
    }

    const sessionMatches = findSession(row.academic_session);
    let sessionId: string | null = null;
    if (sessionMatches.length > 1) issues.push(`Academic session "${row.academic_session}" is ambiguous.`);
    else if (sessionMatches.length === 1) sessionId = sessionMatches[0].id;
    else if (!autoCreate) issues.push(`Academic session "${row.academic_session}" was not found.`);

    if (issues.length > 0) {
      for (const message of issues) errors.push({ row: rowNumber, message });
    }

    resolved.push({
      row: rowNumber,
      teacherId: teacherMatches[0]?.id ?? null,
      classId,
      sectionId,
      subjectId,
      sessionId,
    });
  }

  return { errors, resolved };
}
