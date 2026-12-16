import { NextResponse } from "next/server";
import { parseCustomCsvFile, importStudentsFromCustomCsv } from "@/app/(dashboard)/actions/students/csv/customImport";

export async function POST(req: Request): Promise<NextResponse> {
  try {
    const formData = await req.formData();
    const file = formData.get("file") as File | null;

    if (!file) {
      return NextResponse.json({ error: "No file provided." }, { status: 400 });
    }

    if (file.type !== "text/csv" && !file.name.endsWith(".csv")) {
      return NextResponse.json({ error: "Please upload a CSV file." }, { status: 400 });
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    // Preview first
    const preview = await parseCustomCsvFile(buffer);
    if (!preview.success) {
      return NextResponse.json({ error: preview.error }, { status: 400 });
    }

    // Check auth
    const { createClient } = await import("@/lib/supabase/server");
    const supabase = createClient();
    if (!supabase) {
      return NextResponse.json({ error: "Supabase is not configured." }, { status: 500 });
    }

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();
    if (authError || !user) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    // Import valid rows
    const validRows = preview.rows.filter((r) => r.valid);
    if (validRows.length === 0) {
      return NextResponse.json(
        { error: "No valid rows to import." },
        { status: 400 }
      );
    }

    const result = await importStudentsFromCustomCsv(
      validRows.map((r) => ({
        rowNumber: r.rowNumber,
        ...r.data,
      })),
      user.id
    );

    return NextResponse.json({
      success: result.success,
      imported: result.imported,
      updated: result.updated,
      archived: result.archived,
      failed: result.failed,
      errors: result.errors,
      totalRows: preview.totalRows,
      validRows: preview.validRows,
      invalidRows: preview.invalidRows,
      error: result.error,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to import CSV." },
      { status: 500 }
    );
  }
}