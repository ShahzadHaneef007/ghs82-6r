"use server";

import * as XLSX from "xlsx";

export interface TemplateResult {
  success: boolean;
  buffer?: Buffer;
  error?: string;
}

export async function downloadStudentImportTemplate(): Promise<TemplateResult> {
  const templateRows = [
    {
      "Admission Number": "ADM-2026-001",
      "Roll Number": "1",
      "First Name": "Ali",
      "Last Name": "Khan",
      "Father Name": "Ahmed Khan",
      "Date of Birth": "2010-05-15",
      "Gender": "MALE",
      "SIS Student ID": "SIS-12345",
      "Phone": "+923001234567",
      "Address": "123 Street, Lahore",
      "Class": "Grade 5",
      "Section": "A",
      "Academic Session": "2026-2027",
      "Status": "ACTIVE",
    },
  ];

  const workbook = XLSX.utils.book_new();
  const worksheet = XLSX.utils.json_to_sheet(templateRows);
  XLSX.utils.book_append_sheet(workbook, worksheet, "Template");

  const buffer = XLSX.write(workbook, { type: "buffer", bookType: "xlsx" });

  return { success: true, buffer };
}
