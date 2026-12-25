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
        admission_number, roll_number, first_name, last_name, father_name,
        date_of_birth, gender, form_b, sis_student_id, phone, address, status,
        classes!students_class_id_fkey (name),
        sections!students_section_id_fkey (name),
        academic_sessions!students_academic_session_id_fkey (name)
      `,
      )
      .eq("status", "ACTIVE")
      .order("admission_number", { ascending: true });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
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
        "",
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
