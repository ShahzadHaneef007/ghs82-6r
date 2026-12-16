"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";

export interface ImportResult {
  success: boolean;
  imported: number;
  failed: number;
  errors: Array<{ row: number; admission_number: string | null; error: string }>;
  error?: string;
}

export async function importStudents(
  rows: Array<{
    rowNumber: number;
    admission_number: string;
    roll_number: string | null;
    first_name: string;
    last_name: string;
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
): Promise<ImportResult> {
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

  const errors: ImportResult["errors"] = [];

  // Resolve class, section, and session IDs from names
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

  // Process rows in a transaction-like manner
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
