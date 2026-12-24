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
        .select("id, name")
        .eq("name", classFilter)
        .eq("archived", false)
        .maybeSingle();
      classId = classData?.id ?? null;
    }

    if (sectionFilter) {
      let sectionQuery = supabase
        .from("sections")
        .select("id, name")
        .eq("name", sectionFilter)
        .eq("archived", false);
      if (classId) {
        sectionQuery = sectionQuery.eq("class_id", classId);
      }
      const { data: sectionData } = await sectionQuery.maybeSingle();
      sectionId = sectionData?.id ?? null;
    }

    // Fetch teacher assignments without embeds
    let query = supabase
      .from("teacher_assignments")
      .select("*, teacher_id, class_id, section_id, subject_id, academic_session_id, status, created_at")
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

    const assignmentRows = (rows || []) as Array<Record<string, unknown>>;

    if (assignmentRows.length === 0) {
      const csv = buildTeacherAssignmentsExportCsv([], 5);
      return new NextResponse(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": 'attachment; filename="teacher_assignments_export.csv"',
          "Cache-Control": "no-store",
        },
      });
    }

    // Collect IDs for related lookups
    const teacherIds = Array.from(
      new Set(assignmentRows.map((r) => String(r.teacher_id)).filter(Boolean)),
    );
    const classIds = Array.from(
      new Set(assignmentRows.map((r) => String(r.class_id)).filter(Boolean)),
    );
    const sectionIds = Array.from(
      new Set(assignmentRows.map((r) => String(r.section_id)).filter(Boolean)),
    );
    const subjectIds = Array.from(
      new Set(
        assignmentRows
          .map((r) => String(r.subject_id))
          .filter((v): v is string => Boolean(v) && v !== "null"),
      ),
    );
    const sessionIds = Array.from(
      new Set(
        assignmentRows.map((r) => String(r.academic_session_id)).filter(Boolean),
      ),
    );

    // Fetch related data separately (more reliable than embeds)
    const [teachersRes, classesRes, sectionsRes, subjectsRes, sessionsRes] =
      await Promise.all([
        teacherIds.length > 0
          ? supabase.from("profiles").select("id, full_name").in("id", teacherIds)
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
        sessionIds.length > 0
          ? supabase
              .from("academic_sessions")
              .select("id, name")
              .in("id", sessionIds)
          : Promise.resolve({ data: [] }),
      ]);

    const teachers = new Map(
      ((teachersRes.data || []) as Array<Record<string, unknown>>).map((t) => [
        String(t.id),
        String(t.full_name || ""),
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

    const csvRows: TeacherAssignmentCsvRow[] = assignmentRows.map((row) => ({
      teacher: teachers.get(String(row.teacher_id)) || "",
      class: classesMap.get(String(row.class_id)) || "",
      section: sectionsMap.get(String(row.section_id)) || "",
      subject:
        row.subject_id === null || row.subject_id === undefined
          ? ""
          : subjectsMap.get(String(row.subject_id)) || "",
      academic_session: sessionsMap.get(String(row.academic_session_id)) || "",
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
