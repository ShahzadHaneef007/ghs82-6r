import { NextResponse } from "next/server";
import {
  importTeacherAssignmentsFromCsv,
} from "@/app/(dashboard)/actions/teachers/csv/import";
import {
  parseTeacherAssignmentsCsv,
} from "@/lib/teacher-assignments/teacherAssignmentsCsv";
import { createClient } from "@/lib/supabase/server";

const MAX_FILE_SIZE = 2 * 1024 * 1024;

export async function POST(req: Request): Promise<NextResponse> {
  try {
    const formData = await req.formData();
    const file = formData.get("file") as File | null;
    const autoCreate = formData.get("autoCreate") !== "false";
    const sync = formData.get("sync") === "true";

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

    if (parsed.errors.length > 0) {
      return NextResponse.json(
        {
          success: false,
          error: "The CSV contains errors that must be fixed before importing.",
          errors: parsed.errors,
        },
        { status: 400 },
      );
    }
    if (parsed.rows.length === 0) {
      return NextResponse.json({
        success: true,
        inserted: 0,
        updated: 0,
        total: 0,
        message: "No data rows found.",
      });
    }

    const result = await importTeacherAssignmentsFromCsv(parsed.rows, autoCreate, sync);

    return NextResponse.json(result, { status: result.success ? 200 : 400 });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to import teacher assignments.",
      },
      { status: 500 },
    );
  }
}
