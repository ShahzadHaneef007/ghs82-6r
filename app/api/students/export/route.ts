import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/server";
import * as XLSX from "xlsx";

export async function GET() {
  try {
    const supabase = createServiceClient();

    const { data, error } = await supabase
      .from("students")
      .select(
        `
        admission_number, roll_number, first_name, last_name, father_name,
        date_of_birth, gender, sis_student_id, phone, address, status,
        classes!students_class_id_fkey (name),
        sections!students_section_id_fkey (name),
        academic_sessions!students_academic_session_id_fkey (name)
      `
      )
      .eq("status", "ACTIVE")
      .order("admission_number", { ascending: true });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const rows = ((data as { admission_number: string; roll_number: string | null; first_name: string; last_name: string; father_name: string | null; date_of_birth: string | null; gender: string | null; sis_student_id: string | null; phone: string | null; address: string | null; classes?: { name: string | null }[] | null; sections?: { name: string | null }[] | null; academic_sessions?: { name: string | null }[] | null; status: string }[] | null) || []).map((row) => ({
      "Admission Number": row.admission_number,
      "Roll Number": row.roll_number || "",
      "First Name": row.first_name,
      "Last Name": row.last_name,
      "Father Name": row.father_name || "",
      "Date of Birth": row.date_of_birth || "",
      "Gender": row.gender || "",
      "SIS Student ID": row.sis_student_id || "",
      "Phone": row.phone || "",
      "Address": row.address || "",
      "Class": row.classes?.[0]?.name || "",
      "Section": row.sections?.[0]?.name || "",
      "Academic Session": row.academic_sessions?.[0]?.name || "",
      "Status": row.status,
    }));

    const workbook = XLSX.utils.book_new();
    const worksheet = XLSX.utils.json_to_sheet(rows);
    XLSX.utils.book_append_sheet(workbook, worksheet, "Students");

    const buffer = XLSX.write(workbook, { type: "buffer", bookType: "xlsx" });

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": 'attachment; filename="students.xlsx"',
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Export failed" },
      { status: 500 }
    );
  }
}
