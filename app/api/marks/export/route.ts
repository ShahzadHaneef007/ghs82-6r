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

    const { data: marks, error: marksError } = await supabase
      .from("marks")
      .select(
        `
        examination_subject_id, student_id, obtained_marks, is_absent,
        examination_subjects!marks_examination_subject_id_fkey (
          maximum_marks, passing_marks,
          examination_id, class_id, section_id, subject_id
        ),
        students!marks_student_id_fkey (
          admission_number, roll_number, first_name, last_name
        )
      `,
      )
      .order("examination_subject_id", { ascending: true });

    if (marksError) {
      return NextResponse.json({ error: marksError.message }, { status: 500 });
    }

    const examSubjectRows = (marks || []) as Array<Record<string, unknown>>;

    // Collect unique IDs for lookups
    const examIds = Array.from(
      new Set(
        examSubjectRows
          .map((r) => (r.examination_subjects as Record<string, unknown>)?.examination_id)
          .filter(Boolean),
      ),
    ) as string[];
    const classIds = Array.from(
      new Set(
        examSubjectRows
          .map((r) => (r.examination_subjects as Record<string, unknown>)?.class_id)
          .filter(Boolean),
      ),
    ) as string[];
    const sectionIds = Array.from(
      new Set(
        examSubjectRows
          .map((r) => (r.examination_subjects as Record<string, unknown>)?.section_id)
          .filter(Boolean),
      ),
    ) as string[];
    const subjectIds = Array.from(
      new Set(
        examSubjectRows
          .map((r) => (r.examination_subjects as Record<string, unknown>)?.subject_id)
          .filter(Boolean),
      ),
    ) as string[];

    const [examsRes, classesRes, sectionsRes, subjectsRes, sessionsRes] = await Promise.all([
      examIds.length > 0
        ? supabase.from("examinations").select("id, title, academic_session_id").in("id", examIds)
        : Promise.resolve({ data: [] }),
      classIds.length > 0
        ? supabase.from("classes").select("id, name").in("id", classIds)
        : Promise.resolve({ data: [] }),
      sectionIds.length > 0
        ? supabase.from("sections").select("id, name").in("id", sectionIds)
        : Promise.resolve({ data: [] }),
      subjectIds.length > 0
        ? supabase.from("subjects").select("id, name").in("id", subjectIds)
        : Promise.resolve({ data: [] }),
      supabase.from("academic_sessions").select("id, name"),
    ]);

    const examsMap = new Map(
      ((examsRes.data || []) as Array<Record<string, unknown>>).map((e) => [
        String(e.id),
        { title: String(e.title || ""), sessionId: String(e.academic_session_id || "") },
      ]),
    );
    const classesMap = new Map(
      ((classesRes.data || []) as Array<Record<string, unknown>>).map((c) => [
        String(c.id),
        String(c.name || ""),
      ]),
    );
    const sectionsMap = new Map(
      ((sectionsRes.data || []) as Array<Record<string, unknown>>).map((s) => [
        String(s.id),
        String(s.name || ""),
      ]),
    );
    const subjectsMap = new Map(
      ((subjectsRes.data || []) as Array<Record<string, unknown>>).map((s) => [
        String(s.id),
        String(s.name || ""),
      ]),
    );
    const sessionsMap = new Map(
      ((sessionsRes.data || []) as Array<Record<string, unknown>>).map((s) => [
        String(s.id),
        String(s.name || ""),
      ]),
    );

    const headers = [
      "academic_session",
      "examination",
      "class",
      "section",
      "subject",
      "admission_number",
      "roll_number",
      "student_name",
      "maximum_marks",
      "passing_marks",
      "obtained_marks",
      "is_absent",
    ];

    const rows: string[] = [headers.join(",")];
    for (const mark of examSubjectRows) {
      const es = mark.examination_subjects as Record<string, unknown> | null;
      const student = mark.students as Record<string, unknown> | null;
      if (!es) continue;
      const examInfo = examsMap.get(String(es.examination_id));
      const sessionName = examInfo ? sessionsMap.get(examInfo.sessionId) || "" : "";
      const examName = examInfo ? examInfo.title : "";
      const values = [
        sessionName,
        examName,
        classesMap.get(String(es.class_id)) || "",
        sectionsMap.get(String(es.section_id)) || "",
        subjectsMap.get(String(es.subject_id)) || "",
        String((student as { admission_number?: string })?.admission_number ?? ""),
        String((student as { roll_number?: string })?.roll_number ?? ""),
        `${String((student as { first_name?: string })?.first_name ?? "")} ${String((student as { last_name?: string })?.last_name ?? "")}`.trim(),
        String(es.maximum_marks ?? ""),
        String(es.passing_marks ?? ""),
        mark.obtained_marks !== null && mark.obtained_marks !== undefined ? String(mark.obtained_marks) : "",
        mark.is_absent === true ? "TRUE" : "",
      ];
      rows.push(values.map(csvEscape).join(","));
    }

    const csv = rows.join("\n") + "\n";

    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="examination-marks-register-export.csv"',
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
