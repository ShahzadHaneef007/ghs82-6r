import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  buildTeacherAssignmentsExportCsv,
  type TeacherAssignmentCsvRow,
} from "@/lib/teacher-assignments/teacherAssignmentsCsv";

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const supabase = createClient();
    if (!supabase) {
      return NextResponse.json(
        { error: "Supabase is not configured." },
        { status: 500 },
      );
    }

    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 },
      );
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single();

    if (!profile || profile.role !== "ADMIN") {
      return NextResponse.json(
        { error: "Admin access required." },
        { status: 403 },
      );
    }

    const url = new URL(request.url);
    const classFilter = url.searchParams.get("class");
    const sectionFilter = url.searchParams.get("section");

    // Resolve class/section names to IDs for filtering
    let classId: string | null = null;
    let sectionId: string | null = null;

    if (classFilter) {
      const { data: classData } = await supabase
        .from("classes")
        .select("id")
        .eq("name", classFilter)
        .eq("archived", false)
        .maybeSingle();
      classId = classData?.id ?? null;
    }

    if (sectionFilter) {
      const { data: sectionData } = await supabase
        .from("sections")
        .select("id")
        .eq("name", sectionFilter)
        .eq("archived", false)
        .maybeSingle();
      sectionId = sectionData?.id ?? null;
    }

    let query = supabase
      .from("teacher_assignments")
      .select(
        `
        created_at,
        profiles!teacher_assignments_teacher_id_fkey (full_name),
        classes!teacher_assignments_class_id_fkey (name),
        sections!teacher_assignments_section_id_fkey (name),
        subjects!teacher_assignments_subject_id_fkey (name),
        academic_sessions!teacher_assignments_academic_session_id_fkey (name)
      `,
      )
      .eq("status", "ACTIVE")
      .order("created_at", { ascending: true });

    if (classId) {
      query = query.eq("class_id", classId);
    }
    if (sectionId) {
      query = query.eq("section_id", sectionId);
    }

    const { data: rows, error } = await query;

    if (error) {
      return NextResponse.json(
        { error: error.message },
        { status: 500 },
      );
    }

    const csvRows: TeacherAssignmentCsvRow[] = ((rows || []) as Array<{
      profiles?: Array<{ full_name: string | null }> | null;
      classes?: Array<{ name: string | null }> | null;
      sections?: Array<{ name: string | null }> | null;
      subjects?: Array<{ name: string | null }> | null;
      academic_sessions?: Array<{ name: string | null }> | null;
    }>).map((row) => ({
      teacher: row.profiles?.[0]?.full_name ?? "",
      class: row.classes?.[0]?.name ?? "",
      section: row.sections?.[0]?.name ?? "",
      subject: row.subjects?.[0]?.name ?? "",
      academic_session: row.academic_sessions?.[0]?.name ?? "",
    }));

    const csv = buildTeacherAssignmentsExportCsv(csvRows, 5);

    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="teacher_assignments_export.csv"',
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
