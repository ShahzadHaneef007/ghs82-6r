import { NextResponse } from "next/server";

export async function GET() {
  try {
    const headers = [
      "Class",
      "Section",
      "Sr No",
      "Student Name",
      "Date of Birth",
      "Form-B",
      "Contact Number",
      "Address",
      "Father Name",
      "Enrollment No",
      "Academic Session",
      "Status",
      "Roll Number",
      "Gender",
    ];

    const sampleRows = [
      ["Grade 5", "A", "1", "Ali Khan", "2010-05-15", "FORMB-001", "+923001234567", "123 Street, Lahore", "Ahmed Khan", "ADM-2026-001", "2026-2027", "ACTIVE", "1", "MALE"],
      ["Grade 5", "A", "2", "Sara Ahmed", "2011-03-22", "FORMB-002", "+923007654321", "456 Avenue, Karachi", "Ahmed Ali", "ADM-2026-002", "2026-2027", "ACTIVE", "2", "FEMALE"],
      ["Grade 5", "B", "1", "Usman Ali", "2010-11-08", "FORMB-003", "+923009998877", "789 Road, Islamabad", "Ali Hassan", "ADM-2026-003", "2026-2027", "ACTIVE", "3", "MALE"],
    ];

    const csvContent = [headers.join(","), ...sampleRows.map((row) => row.map((cell) => `"${cell}"`).join(","))].join("\n");

    return new NextResponse(csvContent, {
      status: 200,
      headers: {
        "Content-Type": "text/csv",
        "Content-Disposition": 'attachment; filename="custom_student_import_template.csv"',
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Template generation failed" },
      { status: 500 }
    );
  }
}