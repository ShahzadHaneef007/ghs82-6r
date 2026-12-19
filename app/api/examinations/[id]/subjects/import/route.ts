import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/auth/check-admin";
import { parseExaminationSubjectsCsv } from "@/lib/examinations/examinationSubjectsCsv";

const MAX_FILE_SIZE = 2 * 1024 * 1024;

interface ImportResponse {
  success: boolean;
  error?: string;
  errors?: Array<{ row: number; message: string }>;
  updated?: number;
  inserted?: number;
  total?: number;
  created?: Record<string, number>;
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  try {
    const { id } = await params;
    const formData = await req.formData();
    const file = formData.get("file") as File | null;

    if (!file) {
      return NextResponse.json(
        { success: false, error: "No file provided." },
        { status: 400 },
      );
    }
    if (!file.name.toLowerCase().endsWith(".csv")) {
      return NextResponse.json(
        { success: false, error: "Please upload a .csv file." },
        { status: 400 },
      );
    }
    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        { success: false, error: "File is too large. Maximum size is 2 MB." },
        { status: 400 },
      );
    }

    const parsed = parseExaminationSubjectsCsv(await file.text());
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
        updated: 0,
        inserted: 0,
        total: 0,
        message: "No data rows found.",
      });
    }

    const supabase = createClient();
    if (!supabase) {
      return NextResponse.json(
        { success: false, error: "Supabase is not configured." },
        { status: 500 },
      );
    }

    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { success: false, error: "Authentication required." },
        { status: 401 },
      );
    }
    if (user.role !== "ADMIN") {
      return NextResponse.json(
        { success: false, error: "You do not have permission to import examination subjects." },
        { status: 403 },
      );
    }

    const autoCreate = formData.get("autoCreate") !== "false";
    const rows = parsed.rows.map((row) => ({
      row: row.row ?? 0,
      id: row.id ?? null,
      class_name: row.class_name,
      section_name: row.section_name,
      subject_name: row.subject_name,
      maximum_marks: row.maximum_marks,
      passing_marks: row.passing_marks,
    }));

    const { data, error: rpcError } = await supabase.rpc(
      "import_examination_subjects_csv",
      {
        p_examination_id: id,
        p_rows: rows,
        p_auto_create: autoCreate,
      },
    );

    if (rpcError) {
      return NextResponse.json(
        { success: false, error: rpcError.message },
        { status: 500 },
      );
    }

    const result = data as ImportResponse | null;
    if (!result?.success) {
      return NextResponse.json(
        {
          success: false,
          error: result?.error || "The CSV contains errors that must be fixed before importing.",
          errors: result?.errors || [],
        },
        { status: 400 },
      );
    }

    revalidatePath("/examinations");
    revalidatePath(`/examinations/${id}`);

    return NextResponse.json({
      success: true,
      updated: result.updated ?? 0,
      inserted: result.inserted ?? 0,
      total: result.total ?? 0,
      created: result.created,
    });
  } catch (err) {
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : "Failed to import examination subjects.",
      },
      { status: 500 },
    );
  }
}