import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/auth/check-admin";
import { parseExaminationSubjectsCsv } from "@/lib/examinations/examinationSubjectsCsv";

const MAX_FILE_SIZE = 2 * 1024 * 1024;

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  try {
    await params;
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
        { success: false, error: "You do not have permission to preview examination subjects." },
        { status: 403 },
      );
    }

    const parsed = parseExaminationSubjectsCsv(await file.text());

    return NextResponse.json({
      success: true,
      rows: parsed.rows,
      errors: parsed.errors,
      totalRows: parsed.rows.length + parsed.errors.length,
      validRows: parsed.rows.length,
      invalidRows: parsed.errors.length,
    });
  } catch (err) {
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : "Failed to preview examination subjects.",
      },
      { status: 500 },
    );
  }
}
