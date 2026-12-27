"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { getAdminId } from "@/lib/auth/check-admin";

export interface StudentSubjectAssignmentRow {
  id: string;
  student_id: string;
  subject_id: string;
  academic_session_id: string;
  assignment_type: "ADD" | "EXCLUDE";
  assigned_by: string | null;
  assigned_at: string;
  effective_start_date: string;
  effective_end_date: string | null;
  is_active: boolean;
  change_reason: string | null;
  student_name?: string | null;
  subject_name?: string | null;
  session_name?: string | null;
}

interface StudentSubjectAssignmentRowWithRelations {
  id: string;
  student_id: string;
  subject_id: string;
  academic_session_id: string;
  assignment_type: "ADD" | "EXCLUDE";
  assigned_by: string | null;
  assigned_at: string;
  effective_start_date: string;
  effective_end_date: string | null;
  is_active: boolean;
  change_reason: string | null;
  students?: { first_name: string | null; last_name: string | null } | null;
  subjects?: { name: string | null } | null;
  academic_sessions?: { name: string | null } | null;
}

export async function listStudentSubjectAssignments(): Promise<{
  assignments: StudentSubjectAssignmentRow[];
  error: string | null;
}> {
  const supabase = createClient();

  if (!supabase) {
    return { assignments: [], error: "Supabase is not configured." };
  }

  const { data, error } = await supabase
    .from("student_subject_assignments")
    .select(`
      id, student_id, subject_id, academic_session_id, assignment_type,
      assigned_by, assigned_at, effective_start_date, effective_end_date,
      is_active, change_reason,
      students!student_subject_assignments_student_id_fkey (first_name, last_name),
      subjects!student_subject_assignments_subject_id_fkey (name),
      academic_sessions!student_subject_assignments_academic_session_id_fkey (name)
    `)
    .order("assigned_at", { ascending: false });

  if (error) {
    return { assignments: [], error: error.message };
  }

  const assignments = ((data as unknown as StudentSubjectAssignmentRowWithRelations[] | null) || []).map(
    (row) => ({
      id: row.id,
      student_id: row.student_id,
      subject_id: row.subject_id,
      academic_session_id: row.academic_session_id,
      assignment_type: row.assignment_type,
      assigned_by: row.assigned_by,
      assigned_at: row.assigned_at,
      effective_start_date: row.effective_start_date,
      effective_end_date: row.effective_end_date,
      is_active: row.is_active,
      change_reason: row.change_reason,
      student_name: row.students ? `${row.students.first_name || ""} ${row.students.last_name || ""}`.trim() : null,
      subject_name: row.subjects?.name || null,
      session_name: row.academic_sessions?.name || null,
    })
  );

  return { assignments, error: null };
}

export interface CreateStudentSubjectAssignmentInput {
  student_id: string;
  subject_id: string;
  academic_session_id: string;
  assignment_type?: "ADD" | "EXCLUDE";
  change_reason?: string;
}

export async function createStudentSubjectAssignment(
  input: CreateStudentSubjectAssignmentInput
): Promise<{ success: boolean; error?: string }> {
  const adminId = await getAdminId();
  if (!adminId) {
    return { success: false, error: "Only administrators can create student subject assignments." };
  }

  const supabase = createClient();
  if (!supabase) {
    return { success: false, error: "Supabase is not configured." };
  }

  // Validate student exists and belongs to session
  const { data: student, error: studentError } = await supabase
    .from("students")
    .select("id, class_id, section_id, academic_session_id, status")
    .eq("id", input.student_id)
    .single();

  if (studentError || !student) {
    return { success: false, error: "Student not found." };
  }

  if (student.status !== "ACTIVE") {
    return { success: false, error: "Student is not active." };
  }

  if (student.academic_session_id !== input.academic_session_id) {
    return { success: false, error: "Student does not belong to the selected academic session." };
  }

  // Validate subject exists and is active
  const { data: subject, error: subjectError } = await supabase
    .from("subjects")
    .select("id, archived")
    .eq("id", input.subject_id)
    .single();

  if (subjectError || !subject) {
    return { success: false, error: "Subject not found." };
  }

  if (subject.archived) {
    return { success: false, error: "Subject is archived." };
  }

  // Check if subject is already assigned to the student's class (avoid duplicate)
  const { data: classSubject } = await supabase
    .from("class_subjects")
    .select("id")
    .eq("class_id", student.class_id)
    .eq("subject_id", input.subject_id)
    .eq("academic_session_id", input.academic_session_id)
    .maybeSingle();

  if (classSubject && (input.assignment_type || "ADD") === "ADD") {
    return {
      success: false,
      error: "This subject is already assigned to the student's class. No need for individual assignment.",
    };
  }

  // Check for existing active assignment (prevent duplicate)
  const { data: existing } = await supabase
    .from("student_subject_assignments")
    .select("id")
    .eq("student_id", input.student_id)
    .eq("subject_id", input.subject_id)
    .eq("academic_session_id", input.academic_session_id)
    .eq("is_active", true)
    .maybeSingle();

  if (existing) {
    return {
      success: false,
      error: "This subject is already assigned to this student for this session.",
    };
  }

  const { data: inserted, error } = await supabase
    .from("student_subject_assignments")
    .insert({
      student_id: input.student_id,
      subject_id: input.subject_id,
      academic_session_id: input.academic_session_id,
      assignment_type: input.assignment_type || "ADD",
      assigned_by: adminId,
      change_reason: input.change_reason || null,
    })
    .select("id");

  if (error) {
    if (error.code === "23505") {
      return {
        success: false,
        error: "This subject is already assigned to this student for this session.",
      };
    }
    return { success: false, error: error.message };
  }

  if (!inserted || inserted.length === 0) {
    return { success: false, error: "Failed to create student subject assignment." };
  }

  revalidatePath("/student-subjects");
  return { success: true };
}

export async function removeStudentSubjectAssignment(
  id: string,
  changeReason?: string
): Promise<{ success: boolean; error?: string }> {
  const adminId = await getAdminId();
  if (!adminId) {
    return { success: false, error: "Only administrators can remove student subject assignments." };
  }

  const supabase = createClient();
  if (!supabase) {
    return { success: false, error: "Supabase is not configured." };
  }

  // Soft-delete: set effective_end_date and is_active = false
  const now = new Date().toISOString();
  const { error } = await supabase
    .from("student_subject_assignments")
    .update({
      is_active: false,
      effective_end_date: now,
      change_reason: changeReason || "Removed",
      change_date: now,
    })
    .eq("id", id);

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath("/student-subjects");
  return { success: true };
}

/**
 * Get all effective subjects for a class-section in a session.
 * Returns union of class subjects + student-specific ADD subjects (deduplicated).
 * Used by examination creation to auto-load subjects.
 */
export async function getEffectiveSubjectsForClassSection(
  classId: string,
  sectionId: string | null,
  academicSessionId: string
): Promise<{ subjects: { subject_id: string; subject_name: string | null; source: "class" | "student" }[]; error: string | null }> {
  const supabase = createClient();
  if (!supabase) {
    return { subjects: [], error: "Supabase is not configured." };
  }

  // Get class subjects
  const { data: classSubjects, error: csError } = await supabase
    .from("class_subjects")
    .select("subject_id, subjects!class_subjects_subject_id_fkey (name)")
    .eq("class_id", classId)
    .eq("academic_session_id", academicSessionId);

  if (csError) {
    return { subjects: [], error: csError.message };
  }

  // Get students in this class-section
  let studentQuery = supabase
    .from("students")
    .select("id")
    .eq("class_id", classId)
    .eq("academic_session_id", academicSessionId)
    .eq("status", "ACTIVE");

  if (sectionId) {
    studentQuery = studentQuery.eq("section_id", sectionId);
  }

  const { data: students, error: studentError } = await studentQuery;

  if (studentError) {
    return { subjects: [], error: studentError.message };
  }

  const studentIds = (students || []).map((s) => (s as Record<string, unknown>).id as string);

  // Get student-specific ADD assignments for these students
  let studentSubjects: { subject_id: string; subjects: { name: string | null }[] | null }[] = [];
  if (studentIds.length > 0) {
    const { data, error } = await supabase
      .from("student_subject_assignments")
      .select("subject_id, subjects!student_subject_assignments_subject_id_fkey (name)")
      .eq("academic_session_id", academicSessionId)
      .eq("assignment_type", "ADD")
      .eq("is_active", true)
      .in("student_id", studentIds);

    if (error) {
      return { subjects: [], error: error.message };
    }
    studentSubjects = (data || []) as { subject_id: string; subjects: { name: string | null }[] | null }[];
  }

  const subjectMap = new Map<string, { subject_id: string; subject_name: string | null; source: "class" | "student" }>();

  // Add class subjects
  for (const cs of (classSubjects || [])) {
    const r = cs as Record<string, unknown>;
    const subjectId = r.subject_id as string;
    const subjectsRel = r.subjects as Record<string, unknown> | null;
    subjectMap.set(subjectId, {
      subject_id: subjectId,
      subject_name: (subjectsRel?.name as string | null) || null,
      source: "class",
    });
  }

  // Add student-specific subjects
  for (const ss of studentSubjects) {
    const r = ss as Record<string, unknown>;
    const subjectId = r.subject_id as string;
    if (subjectMap.has(subjectId)) continue; // already in class
    const subjectsRel = r.subjects as { name: string | null }[] | null;
    const subjectName = Array.isArray(subjectsRel) && subjectsRel.length > 0 ? subjectsRel[0].name : null;
    subjectMap.set(subjectId, {
      subject_id: subjectId,
      subject_name: subjectName,
      source: "student",
    });
  }

  return { subjects: Array.from(subjectMap.values()), error: null };
}

export async function getEffectiveSubjects(
  studentId: string,
  academicSessionId: string
): Promise<{ subjects: { subject_id: string; subject_name: string | null; source: "class" | "student" }[]; error: string | null }> {
  const supabase = createClient();
  if (!supabase) {
    return { subjects: [], error: "Supabase is not configured." };
  }

  // Get student's class
  const { data: student, error: studentError } = await supabase
    .from("students")
    .select("class_id, section_id")
    .eq("id", studentId)
    .single();

  if (studentError || !student) {
    return { subjects: [], error: "Student not found." };
  }

  // Get class subjects
  let csQuery = supabase
    .from("class_subjects")
    .select("subject_id, subjects!class_subjects_subject_id_fkey (name)")
    .eq("class_id", student.class_id)
    .eq("academic_session_id", academicSessionId);

  if (student.section_id) {
    csQuery = csQuery.or(`section_id.is.null,section_id.eq.${student.section_id}`);
  } else {
    csQuery = csQuery.is("section_id", null);
  }

  let { data: classSubjects, error: csError } = await csQuery;

  if (csError && /section_id/i.test(csError.message)) {
    const fallback = await supabase
      .from("class_subjects")
      .select("subject_id, subjects!class_subjects_subject_id_fkey (name)")
      .eq("class_id", student.class_id)
      .eq("academic_session_id", academicSessionId);
    classSubjects = fallback.data;
    csError = fallback.error;
  }

  if (csError) {
    return { subjects: [], error: csError.message };
  }

  // Get student-specific assignments (active)
  const { data: studentSubjects, error: ssError } = await supabase
    .from("student_subject_assignments")
    .select("subject_id, assignment_type, subjects!student_subject_assignments_subject_id_fkey (name)")
    .eq("student_id", studentId)
    .eq("academic_session_id", academicSessionId)
    .eq("is_active", true);

  if (ssError) {
    return { subjects: [], error: ssError.message };
  }

  const excludedSet = new Set(
    (studentSubjects || [])
      .filter((s) => (s as Record<string, unknown>).assignment_type === "EXCLUDE")
      .map((s) => (s as Record<string, unknown>).subject_id as string)
  );

  const subjectMap = new Map<string, { subject_id: string; subject_name: string | null; source: "class" | "student" }>();

  // Add class subjects (unless excluded)
  for (const cs of (classSubjects || [])) {
    const r = cs as Record<string, unknown>;
    const subjectId = r.subject_id as string;
    if (excludedSet.has(subjectId)) continue;
    const subjectsRel = r.subjects as Record<string, unknown> | null;
    subjectMap.set(subjectId, {
      subject_id: subjectId,
      subject_name: (subjectsRel?.name as string | null) || null,
      source: "class",
    });
  }

  // Add student-specific ADD subjects
  for (const ss of (studentSubjects || [])) {
    const r = ss as Record<string, unknown>;
    if (r.assignment_type !== "ADD") continue;
    const subjectId = r.subject_id as string;
    if (subjectMap.has(subjectId)) continue; // already in class, skip
    const subjectsRel = r.subjects as Record<string, unknown> | null;
    subjectMap.set(subjectId, {
      subject_id: subjectId,
      subject_name: (subjectsRel?.name as string | null) || null,
      source: "student",
    });
  }

  return { subjects: Array.from(subjectMap.values()), error: null };
}
