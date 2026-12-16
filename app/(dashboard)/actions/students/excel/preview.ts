"use server";

import * as XLSX from "xlsx";

export interface ImportPreviewRow {
  rowNumber: number;
  data: {
    admission_number: string | null;
    roll_number: string | null;
    first_name: string | null;
    last_name: string | null;
    father_name: string | null;
    date_of_birth: string | null;
    gender: string | null;
    sis_student_id: string | null;
    phone: string | null;
    address: string | null;
    class: string | null;
    section: string | null;
    academic_session: string | null;
    status: string | null;
  };
  errors: string[];
  valid: boolean;
}

export interface ImportPreviewResult {
  success: boolean;
  rows: ImportPreviewRow[];
  totalRows: number;
  validRows: number;
  invalidRows: number;
  error?: string;
}

const REQUIRED_FIELDS = [
  "Admission Number",
  "First Name",
  "Last Name",
];

const VALID_GENDERS = ["MALE", "FEMALE", "OTHER"];
const VALID_STATUSES = ["ACTIVE", "ARCHIVED"];

export async function previewStudentImport(
  fileBuffer: Buffer
): Promise<ImportPreviewResult> {
  try {
    const workbook = XLSX.read(fileBuffer, { type: "buffer" });
    const sheetName = workbook.SheetNames[0];
    const worksheet = workbook.Sheets[sheetName];
    const rawRows = XLSX.utils.sheet_to_json(worksheet, { header: 1 });

    if (!rawRows || rawRows.length < 2) {
      return {
        success: false,
        rows: [],
        totalRows: 0,
        validRows: 0,
        invalidRows: 0,
        error: "No data found in the file.",
      };
    }

    const headers = (rawRows[0] as string[]).map((h) => String(h || "").trim());
    const dataRows = rawRows.slice(1) as string[][];

    const rows: ImportPreviewRow[] = [];
    let validRows = 0;
    let invalidRows = 0;

    dataRows.forEach((rawRow, index) => {
      const rowNumber = index + 2;
      const rowData: Record<string, string> = {};
      headers.forEach((header, colIndex) => {
        rowData[header] = rawRow[colIndex] ? String(rawRow[colIndex]).trim() : "";
      });

      const errors: string[] = [];

      // Required fields
      REQUIRED_FIELDS.forEach((field) => {
        if (!rowData[field]) {
          errors.push(`${field} is required.`);
        }
      });

      // Admission number format
      if (rowData["Admission Number"] && !/^[A-Z0-9-]+$/.test(rowData["Admission Number"])) {
        errors.push("Admission Number should contain only uppercase letters, numbers, and hyphens.");
      }

      // Date of birth
      if (rowData["Date of Birth"] && !/^\d{4}-\d{2}-\d{2}$/.test(rowData["Date of Birth"])) {
        errors.push("Date of Birth must be in YYYY-MM-DD format.");
      }

      // Gender
      if (rowData["Gender"] && !VALID_GENDERS.includes(rowData["Gender"])) {
        errors.push(`Gender must be one of: ${VALID_GENDERS.join(", ")}.`);
      }

      // Status
      if (rowData["Status"] && !VALID_STATUSES.includes(rowData["Status"])) {
        errors.push(`Status must be one of: ${VALID_STATUSES.join(", ")}.`);
      }

      const valid = errors.length === 0;
      if (valid) validRows++;
      else invalidRows++;

      rows.push({
        rowNumber,
        data: {
          admission_number: rowData["Admission Number"] || null,
          roll_number: rowData["Roll Number"] || null,
          first_name: rowData["First Name"] || null,
          last_name: rowData["Last Name"] || null,
          father_name: rowData["Father Name"] || null,
          date_of_birth: rowData["Date of Birth"] || null,
          gender: rowData["Gender"] || null,
          sis_student_id: rowData["SIS Student ID"] || null,
          phone: rowData["Phone"] || null,
          address: rowData["Address"] || null,
          class: rowData["Class"] || null,
          section: rowData["Section"] || null,
          academic_session: rowData["Academic Session"] || null,
          status: rowData["Status"] || "ACTIVE",
        },
        errors,
        valid,
      });
    });

    return {
      success: true,
      rows,
      totalRows: rows.length,
      validRows,
      invalidRows,
    };
  } catch (err) {
    return {
      success: false,
      rows: [],
      totalRows: 0,
      validRows: 0,
      invalidRows: 0,
      error: err instanceof Error ? err.message : "Failed to parse file.",
    };
  }
}
