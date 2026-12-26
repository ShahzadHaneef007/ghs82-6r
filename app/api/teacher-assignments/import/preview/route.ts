import { NextResponse } from "next/server";
import { parseTeacherAssignmentsCsv } from "@/lib/teacher-assignments/teacherAssignmentsCsv";
import { resolveAssignments } from "@/lib/teacher-assignments/resolveAssignments";
import { createClient } from "@/lib/supabase/server";

const MAX_FILE_SIZE = 2 * 1024 * 1024;

export async function POST(req: Request): Promise<NextResponse> {
  try {
    const formData = await req.formData();
    const file = formData.get("file") as File | null;

    if (!file) {
      return NextResponse.json({ error: "No file provided." }, { status: 400 });
    }
    if (!file.name.toLowerCase().endsWith(".csv")) {
      return NextResponse.json(
        { error: "Please upload a .csv file." },
        { status: 400 },
      );
    }
    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        { error: "File is too large. Maximum size is 2 MB." },
        { status: 400 },
      );
    }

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

    const text = await file.text();
    const parsed = parseTeacherAssignmentsCsv(text);

    // Validate entity resolution (teacher/class/section/subject/session) so the
    // preview reflects what the import RPC will actually accept.
    const { errors: entityErrors } = await resolveAssignments(supabase, parsed.rows, true);

    return NextResponse.json({
      success: true,
      rows: parsed.rows,
      errors: [...parsed.errors, ...entityErrors],
      totalRows: parsed.rows.length + parsed.errors.length + entityErrors.length,
      validRows: parsed.rows.length - entityErrors.length,
      invalidRows: parsed.errors.length + entityErrors.length,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to preview teacher assignments.",
      },
      { status: 500 },
    );
  }
}
