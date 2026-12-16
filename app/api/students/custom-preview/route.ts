import { NextResponse } from "next/server";
import { parseCustomCsvFile } from "@/app/(dashboard)/actions/students/csv/customImport";

export async function POST(req: Request): Promise<NextResponse> {
  try {
    const formData = await req.formData();
    const file = formData.get("file") as File | null;

    if (!file) {
      return NextResponse.json({ error: "No file provided." }, { status: 400 });
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const preview = await parseCustomCsvFile(buffer);
    if (!preview.success) {
      return NextResponse.json({ error: preview.error }, { status: 400 });
    }

    return NextResponse.json({
      success: true,
      rows: preview.rows,
      totalRows: preview.totalRows,
      validRows: preview.validRows,
      invalidRows: preview.invalidRows,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to preview CSV." },
      { status: 500 }
    );
  }
}