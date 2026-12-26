import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/auth/check-admin";

function csvEscape(value: string): string {
  if (value.includes(",") || value.includes('"') || value.includes("\n")) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export async function GET(): Promise<NextResponse> {
  try {
    const supabase = createClient();
    if (!supabase) {
      return NextResponse.json(
        { error: "Supabase is not configured." },
        { status: 500 },
      );
    }

    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 },
      );
    }
    if (user.role !== "ADMIN") {
      return NextResponse.json(
        { error: "Admin access required." },
        { status: 403 },
      );
    }

    const { data, error } = await supabase
      .from("students")
      .select(
        `
        id, admission_number, roll_number, first_name, last_name, father_name,
        date_of_birth, gender, form_b, sis_student_id, phone, address, status,
        classes!students_class_id_fkey (id, name),
        sections!students_section_id_fkey (id, name),
        academic_sessions!students_academic_session_id_fkey (id, name)
      `,
      )
      .eq("status", "ACTIVE")
      .order("admission_number", { ascending: true });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    // Fetch student subject assignments for all students (by student ID only,
    // independent of session linkage, so the column is never silently empty).
    const studentIds = ((data || []) as Array<Record<string, unknown>>).map((r) => String(r.id));

    // Fetch class subjects for the distinct class/session pairs so we can compute
    // each student's effective subject list (class subjects + student ADD − student EXCLUDE).
    const classSectionPairs = new Map<string, { classId?: string; sessionId?: string }>();
    for (const row of (data || []) as Array<Record<string, unknown>>) {
      const classes = Array.isArray(row.classes) ? row.classes[0] : row.classes;
      const sessions = Array.isArray(row.academic_sessions) ? row.academic_sessions[0] : row.academic_sessions;
      const classId = (classes as { id?: string })?.id;
      const sessionId = (sessions as { id?: string })?.id;
      if (classId && sessionId) {
        classSectionPairs.set(`${classId}:${sessionId}`, { classId, sessionId });
      }
    }

    const classSubjectMap = new Map<string, string[]>();
    if (classSectionPairs.size > 0) {
      const classIds = Array.from(new Set(Array.from(classSectionPairs.values()).map((p) => p.classId as string)));
      const sessionIds = Array.from(new Set(Array.from(classSectionPairs.values()).map((p) => p.sessionId as string)));
      const { data: classSubjects } = await supabase
        .from("class_subjects")
        .select("class_id, academic_session_id, subjects!class_subjects_subject_id_fkey (name)")
        .in("class_id", classIds)
        .in("academic_session_id", sessionIds);

      for (const cs of (classSubjects || []) as Array<Record<string, unknown>>) {
        const key = `${String(cs.class_id)}:${String(cs.academic_session_id)}`;
        const subjectName = (cs.subjects as { name?: string })?.name || "";
        if (!classSubjectMap.has(key)) classSubjectMap.set(key, []);
        classSubjectMap.get(key)!.push(subjectName);
      }
    }

    const assignmentsByStudent = new Map<string, string[]>();
    if (studentIds.length > 0) {
      const { data: assignments } = await supabase
        .from("student_subject_assignments")
        .select("student_id, academic_session_id, assignment_type, subjects!student_subject_assignments_subject_id_fkey (name)")
        .in("student_id", studentIds)
        .eq("is_active", true);

      for (const a of (assignments || []) as Array<Record<string, unknown>>) {
        const sid = String(a.student_id);
        const subjectName = (a.subjects as { name?: string })?.name || "";
        const prefix = a.assignment_type === "EXCLUDE" ? "-" : "+";
        if (!assignmentsByStudent.has(sid)) assignmentsByStudent.set(sid, []);
        assignmentsByStudent.get(sid)!.push(`${prefix}${subjectName}`);
      }
    }

    const headers = [
      "admission_number",
      "roll_number",
      "first_name",
      "last_name",
      "father_name",
      "date_of_birth",
      "gender",
      "class",
      "section",
      "academic_session",
      "status",
      "form_b",
      "sis_student_id",
      "phone",
      "address",
      "subject_assignments",
    ];

    const rows: string[] = [headers.join(",")];
    for (const row of (data || []) as Record<string, unknown>[]) {
      const classes = Array.isArray(row.classes) ? row.classes[0] : row.classes;
      const sections = Array.isArray(row.sections) ? row.sections[0] : row.sections;
      const sessions = Array.isArray(row.academic_sessions) ? row.academic_sessions[0] : row.academic_sessions;
      const classId = (classes as { id?: string })?.id;
      const sessionId = (sessions as { id?: string })?.id;
      const key = classId && sessionId ? `${classId}:${sessionId}` : "";
      const classSubjects = classSubjectMap.get(key) || [];

      // Start with class subjects (included by default), then apply student overrides.
      const effective = new Map<string, "INCLUDE" | "EXCLUDE">();
      for (const name of classSubjects) effective.set(name, "INCLUDE");
      for (const token of assignmentsByStudent.get(String(row.id)) || []) {
        const isExclude = token.startsWith("-");
        const name = token.replace(/^[+-]/, "");
        effective.set(name, isExclude ? "EXCLUDE" : "INCLUDE");
      }

      // Emit included subjects with + and excluded ones with - (template format).
      const subjectAssignments = Array.from(effective.entries())
        .filter(([, state]) => state === "INCLUDE")
        .map(([name]) => `+${name}`)
        .concat(
          Array.from(effective.entries())
            .filter(([, state]) => state === "EXCLUDE")
            .map(([name]) => `-${name}`),
        );
      const values = [
        String(row.admission_number ?? ""),
        String(row.roll_number ?? ""),
        String(row.first_name ?? ""),
        String(row.last_name ?? ""),
        String(row.father_name ?? ""),
        String(row.date_of_birth ?? ""),
        String(row.gender ?? ""),
        String((classes as { name?: string })?.name ?? ""),
        String((sections as { name?: string })?.name ?? ""),
        String((sessions as { name?: string })?.name ?? ""),
        String(row.status ?? "ACTIVE"),
        String(row.form_b ?? ""),
        String(row.sis_student_id ?? ""),
        String(row.phone ?? ""),
        String(row.address ?? ""),
        subjectAssignments.join(","),
      ];
      rows.push(values.map(csvEscape).join(","));
    }

    const csv = rows.join("\n") + "\n";

    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="students-register-export.csv"',
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Export failed" },
      { status: 500 },
    );
  }
}
