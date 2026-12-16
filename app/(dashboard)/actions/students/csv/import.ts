"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";

export interface CsvImportResult {
  success: boolean;
  imported: number;
  failed: number;
  errors: Array<{ row: number; admission_number: string | null; error: string }>;
  error?: string;
}

export interface CsvImportPreview {
  success: boolean;
  rows: Array<{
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
  }>;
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

function normalizeHeader(h: string | null | undefined): string {
  return String(h || "").trim();
}

function parseCsvBuffer(buffer: Buffer): string[][] {
  const text = buffer.toString("utf-8");
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = "";
  let inQuotes = false;
  let i = 0;

  while (i < text.length) {
    const char = text[i];

    if (char === '"') {
      if (inQuotes && text[i + 1] === '"') {
        currentField += '"';
        i += 2;
        continue;
      }
      inQuotes = !inQuotes;
      i++;
      continue;
    }

    if (char === "," && !inQuotes) {
      currentRow.push(currentField);
      currentField = "";
      i++;
      continue;
    }

    if ((char === "\n" || char === "\r") && !inQuotes) {
      if (char === "\r" && text[i + 1] === "\n") i++;
      currentRow.push(currentField);
      if (currentRow.length > 1 || currentRow[0] !== "") {
        rows.push(currentRow);
      }
      currentRow = [];
      currentField = "";
      i++;
      continue;
    }

    currentField += char;
    i++;
  }

  // Push last row if not empty
  if (currentRow.length > 0 || currentField !== "") {
    currentRow.push(currentField);
    if (currentRow.length > 1 || currentRow[0] !== "") {
      rows.push(currentRow);
    }
  }

  return rows;
}

export async function parseCsvFile(fileBuffer: Buffer): Promise<CsvImportPreview> {
  try {
    const rawRows = parseCsvBuffer(fileBuffer);

    if (!rawRows || rawRows.length < 2) {
      return {
        success: false,
        rows: [],
        totalRows: 0,
        validRows: 0,
        invalidRows: 0,
        error: "No data found in the CSV file.",
      };
    }

    const headers = (rawRows[0] as string[]).map(normalizeHeader);
    const dataRows = rawRows.slice(1) as string[][];

    const rows: CsvImportPreview["rows"] = [];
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
      error: err instanceof Error ? err.message : "Failed to parse CSV file.",
    };
  }
}

export async function importStudentsFromCsv(
  rows: Array<{
    rowNumber: number;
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
  }>,
  createdBy: string
): Promise<CsvImportResult> {
  const supabase = createClient();

  if (!supabase) {
    return {
      success: false,
      imported: 0,
      failed: 0,
      errors: [],
      error: "Supabase is not configured.",
    };
  }

  const errors: CsvImportResult["errors"] = [];

  const classCache = new Map<string, string | null>();
  const sectionCache = new Map<string, string | null>();
  const sessionCache = new Map<string, string | null>();

  async function resolveClassId(name: string | null): Promise<string | null> {
    if (!name) return null;
    if (classCache.has(name)) return classCache.get(name) || null;
    const { data, error } = await supabase!
      .from("classes")
      .select("id")
      .eq("name", name)
      .eq("archived", false)
      .single();
    const id = data?.id || null;
    classCache.set(name, id);
    if (error) console.error(`Class "${name}" not found:`, error.message);
    return id;
  }

  async function resolveSectionId(name: string | null, classId: string | null): Promise<string | null> {
    if (!name || !classId) return null;
    const cacheKey = `${classId}:${name}`;
    if (sectionCache.has(cacheKey)) return sectionCache.get(cacheKey) || null;
    const { data, error } = await supabase!
      .from("sections")
      .select("id")
      .eq("name", name)
      .eq("class_id", classId)
      .eq("archived", false)
      .single();
    const id = data?.id || null;
    sectionCache.set(cacheKey, id);
    if (error) console.error(`Section "${name}" not found:`, error.message);
    return id;
  }

  async function resolveSessionId(name: string | null): Promise<string | null> {
    if (!name) return null;
    if (sessionCache.has(name)) return sessionCache.get(name) || null;
    const { data, error } = await supabase!
      .from("academic_sessions")
      .select("id")
      .eq("name", name)
      .eq("archived", false)
      .single();
    const id = data?.id || null;
    sessionCache.set(name, id);
    if (error) console.error(`Session "${name}" not found:`, error.message);
    return id;
  }

  for (const row of rows) {
    try {
      let classId: string | null = null;
      if (row.class) {
        classId = await resolveClassId(row.class);
        if (!classId) {
          errors.push({ row: row.rowNumber, admission_number: row.admission_number, error: `Class "${row.class}" not found.` });
          continue;
        }
      }

      let sessionId: string | null = null;
      if (row.academic_session) {
        sessionId = await resolveSessionId(row.academic_session);
        if (!sessionId) {
          errors.push({ row: row.rowNumber, admission_number: row.admission_number, error: `Academic session "${row.academic_session}" not found.` });
          continue;
        }
      }

      let sectionId: string | null = null;
      if (row.section) {
        if (!classId) {
          errors.push({ row: row.rowNumber, admission_number: row.admission_number, error: `Section "${row.section}" requires a valid class.` });
          continue;
        }
        sectionId = await resolveSectionId(row.section, classId);
        if (!sectionId) {
          errors.push({ row: row.rowNumber, admission_number: row.admission_number, error: `Section "${row.section}" not found in class "${row.class}".` });
          continue;
        }
      }

      const { error } = await supabase.from("students").insert({
        admission_number: row.admission_number,
        roll_number: row.roll_number || null,
        first_name: row.first_name,
        last_name: row.last_name,
        father_name: row.father_name || null,
        date_of_birth: row.date_of_birth || null,
        gender: row.gender || null,
        sis_student_id: row.sis_student_id || null,
        phone: row.phone || null,
        address: row.address || null,
        class_id: classId,
        section_id: sectionId,
        academic_session_id: sessionId,
        status: row.status || "ACTIVE",
        created_by: createdBy,
        updated_by: createdBy,
      });

      if (error) {
        errors.push({ row: row.rowNumber, admission_number: row.admission_number, error: error.message });
      }
    } catch (err) {
      errors.push({
        row: row.rowNumber,
        admission_number: row.admission_number,
        error: err instanceof Error ? err.message : "Unknown error",
      });
    }
  }

  revalidatePath("/students");

  return {
    success: errors.length === 0,
    imported: rows.length - errors.length,
    failed: errors.length,
    errors,
  };
}
