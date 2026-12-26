import { NextResponse } from "next/server";
import {
  importTeacherAssignmentsFromCsv,
} from "@/app/(dashboard)/actions/teachers/csv/import";
import {
  parseTeacherAssignmentsCsv,
} from "@/lib/teacher-assignments/teacherAssignmentsCsv";
import { resolveAssignments } from "@/lib/teacher-assignments/resolveAssignments";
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

    // Drop rows that fail entity resolution (e.g. missing teacher) so the RPC
    // only receives resolvable rows; report the rest as errors.
    const { errors: entityErrors } = await resolveAssignments(supabase, parsed.rows, autoCreate);
    const invalidRowNumbers = new Set(entityErrors.map((e) => e.row));
    const validRows = parsed.rows.filter((r) => !invalidRowNumbers.has(r.row ?? 0));

    if (validRows.length === 0) {
      return NextResponse.json(
        {
          success: false,
          error: "No valid rows to import.",
          errors: entityErrors,
        },
        { status: 400 },
      );
    }

    const result = await importTeacherAssignmentsFromCsv(validRows, autoCreate, sync);

    return NextResponse.json(
      {
        ...result,
        invalidRows: parsed.errors.length + entityErrors.length,
        errors: result.errors ?? [...parsed.errors, ...entityErrors],
      },
      { status: result.success ? 200 : 400 },
    );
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
