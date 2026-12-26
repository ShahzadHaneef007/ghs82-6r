import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { parseRegisterCsv, importStudentsFromRegisterCsv } from "@/app/(dashboard)/actions/students/csv/registerImport";

export async function POST(req: Request): Promise<NextResponse> {
  try {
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

    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single();

    if (!profile || profile.role !== "ADMIN") {
      return NextResponse.json({ error: "Admin access required." }, { status: 403 });
    }

    const formData = await req.formData();
    const file = formData.get("file") as File | null;

    if (!file) {
      return NextResponse.json({ error: "No file provided." }, { status: 400 });
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const preview = await parseRegisterCsv(buffer);
    if (!preview.success) {
      return NextResponse.json({ error: preview.error }, { status: 400 });
    }

    const validRows = preview.rows.filter((r) => r.valid);
    if (validRows.length === 0) {
      return NextResponse.json({ error: "No valid rows to import." }, { status: 400 });
    }

    const result = await importStudentsFromRegisterCsv(
      validRows.map((r) => ({ rowNumber: r.rowNumber, ...r.data })),
      user.id
    );

    return NextResponse.json({
      success: result.success,
      imported: result.imported,
      updated: result.updated,
      skipped: result.skipped,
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
