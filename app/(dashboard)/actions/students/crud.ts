"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { getAdminId } from "@/lib/auth/check-admin";
import { sortStudentsForList } from "@/lib/students/sort";

export interface StudentRow {
  id: string;
  admission_number: string;
  roll_number: string | null;
  first_name: string;
  last_name: string;
  father_name: string | null;
  date_of_birth: string | null;
  gender: "MALE" | "FEMALE" | "OTHER" | null;
  sis_student_id: string | null;
  phone: string | null;
  address: string | null;
  class_id: string | null;
  section_id: string | null;
  academic_session_id: string | null;
  status: "ACTIVE" | "ARCHIVED";
  created_at: string;
  updated_at: string;
  created_by: string | null;
  updated_by: string | null;
  class_name?: string | null;
  section_name?: string | null;
  session_name?: string | null;
}

interface StudentRowWithRelations {
  id: string;
  admission_number: string;
  roll_number: string | null;
  first_name: string;
  last_name: string;
  father_name: string | null;
  date_of_birth: string | null;
  gender: "MALE" | "FEMALE" | "OTHER" | null;
  sis_student_id: string | null;
  phone: string | null;
  address: string | null;
  class_id: string | null;
  section_id: string | null;
  academic_session_id: string | null;
  status: "ACTIVE" | "ARCHIVED";
  created_at: string;
  updated_at: string;
  created_by: string | null;
  updated_by: string | null;
  classes?: { name: string | null } | null;
  sections?: { name: string | null } | null;
  academic_sessions?: { name: string | null } | null;
}

export async function listStudents({
  classId,
  sectionId,
  sessionId,
  search,
  status,
  excludeStatus,
  page = 1,
  pageSize = 50,
}: {
  classId?: string;
  sectionId?: string;
  sessionId?: string;
  search?: string;
  status?: string;
  excludeStatus?: "ACTIVE" | "ARCHIVED" | "VOIDED";
  page?: number;
  pageSize?: number;
}): Promise<{
  students: StudentRow[];
  total: number;
  error: string | null;
}> {
  const supabase = createClient();

  if (!supabase) {
    return {
      students: [],
      total: 0,
      error: "Supabase is not configured.",
    };
  }

  let query = supabase
    .from("students")
    .select(
      `
      *, 
      classes!students_class_id_fkey (name),
      sections!students_section_id_fkey (name),
      academic_sessions!students_academic_session_id_fkey (name)
    `,
      { count: "exact" }
    );

  if (status) {
    query = query.eq("status", status);
  }
  if (excludeStatus) {
    query = query.neq("status", excludeStatus);
  }
  if (classId) {
    query = query.eq("class_id", classId);
  }
  if (sectionId) {
    query = query.eq("section_id", sectionId);
  }
  if (sessionId) {
    query = query.eq("academic_session_id", sessionId);
  }
  if (search) {
    query = query.or(
      `admission_number.ilike.%${search}%,first_name.ilike.%${search}%,last_name.ilike.%${search}%,roll_number.ilike.%${search}%`
    );
  }

  // Ordering is class (desc) -> section -> roll no., which cannot be done
  // reliably at DB level for numeric class names ("10" vs "9"), so fetch
  // the filtered set, sort in app code, then slice the requested page.
  const { data, error, count } = await query;

  if (error) {
    return { students: [], total: 0, error: error.message };
  }

  const students = ((data as unknown as StudentRowWithRelations[] | null) || []).map(
    (row: StudentRowWithRelations) => ({
      id: row.id,
      admission_number: row.admission_number,
      roll_number: row.roll_number,
      first_name: row.first_name,
      last_name: row.last_name,
      father_name: row.father_name,
      date_of_birth: row.date_of_birth,
      gender: row.gender,
      sis_student_id: row.sis_student_id,
      phone: row.phone,
      address: row.address,
      class_id: row.class_id,
      section_id: row.section_id,
      academic_session_id: row.academic_session_id,
      status: row.status,
      created_at: row.created_at,
      updated_at: row.updated_at,
      created_by: row.created_by,
      updated_by: row.updated_by,
      class_name: row.classes?.name || null,
      section_name: row.sections?.name || null,
      session_name: row.academic_sessions?.name || null,
    })
  );

  const sorted = sortStudentsForList(students);
  const safePage = Math.max(1, page);
  const safePageSize = Math.max(1, pageSize);
  const from = (safePage - 1) * safePageSize;

  return {
    students: sorted.slice(from, from + safePageSize),
    total: count || 0,
    error: null,
  };
}

export interface CreateStudentInput {
  admission_number: string;
  roll_number?: string | null;
  first_name: string;
  last_name: string;
  father_name?: string | null;
  date_of_birth?: string | null;
  gender?: "MALE" | "FEMALE" | "OTHER" | null;
  sis_student_id?: string | null;
  phone?: string | null;
  address?: string | null;
  class_id?: string | null;
  section_id?: string | null;
  academic_session_id?: string | null;
}

export async function createStudent(
  input: CreateStudentInput,
  createdBy: string
): Promise<{ success: boolean; error?: string; studentId?: string }> {
  const supabase = createClient();

  if (!supabase) {
    return { success: false, error: "Supabase is not configured." };
  }

  // Resolve createdBy from the authenticated session when empty (UUID column)
  let resolvedCreatedBy = createdBy;
  if (!resolvedCreatedBy || resolvedCreatedBy === "") {
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();
    if (authError || !user) {
      return { success: false, error: "Authentication required." };
    }
    resolvedCreatedBy = user.id;
  }

  if (!input.class_id || !input.section_id) {
    return { success: false, error: "class_id and section_id are required." };
  }

  const { data, error } = await supabase
    .from("students")
    .insert({
      admission_number: input.admission_number,
      roll_number: input.roll_number || null,
      first_name: input.first_name,
      last_name: input.last_name,
      father_name: input.father_name || null,
      date_of_birth: input.date_of_birth || null,
      gender: input.gender || null,
      sis_student_id: input.sis_student_id || null,
      phone: input.phone || null,
      address: input.address || null,
      class_id: input.class_id || null,
      section_id: input.section_id || null,
      academic_session_id: input.academic_session_id || null,
      status: "ACTIVE",
      created_by: resolvedCreatedBy,
      updated_by: resolvedCreatedBy,
    })
    .select("id")
    .single();

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath("/students");
  return { success: true, studentId: data.id };
}

export interface UpdateStudentInput {
  id: string;
  admission_number?: string;
  roll_number?: string | null;
  first_name?: string;
  last_name?: string;
  father_name?: string | null;
  date_of_birth?: string | null;
  gender?: "MALE" | "FEMALE" | "OTHER" | null;
  sis_student_id?: string | null;
  phone?: string | null;
  address?: string | null;
  class_id?: string | null;
  section_id?: string | null;
  academic_session_id?: string | null;
}

export async function updateStudent(
  input: UpdateStudentInput,
  updatedBy: string
): Promise<{ success: boolean; error?: string }> {
  const supabase = createClient();

  if (!supabase) {
    return { success: false, error: "Supabase is not configured." };
  }

  // Resolve updatedBy from the authenticated session when empty (UUID column)
  let resolvedUpdatedBy = updatedBy;
  if (!resolvedUpdatedBy || resolvedUpdatedBy === "") {
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();
    if (authError || !user) {
      return { success: false, error: "Authentication required." };
    }
    resolvedUpdatedBy = user.id;
  }

  const updateData: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
    updated_by: resolvedUpdatedBy,
  };

  if (input.admission_number !== undefined) updateData.admission_number = input.admission_number;
  if (input.roll_number !== undefined) updateData.roll_number = input.roll_number;
  if (input.first_name !== undefined) updateData.first_name = input.first_name;
  if (input.last_name !== undefined) updateData.last_name = input.last_name;
  if (input.father_name !== undefined) updateData.father_name = input.father_name;
  if (input.date_of_birth !== undefined) updateData.date_of_birth = input.date_of_birth;
  if (input.gender !== undefined) updateData.gender = input.gender;
  if (input.sis_student_id !== undefined) updateData.sis_student_id = input.sis_student_id;
  if (input.phone !== undefined) updateData.phone = input.phone;
  if (input.address !== undefined) updateData.address = input.address;
  if (input.class_id !== undefined) updateData.class_id = input.class_id;
  if (input.section_id !== undefined) updateData.section_id = input.section_id;
  if (input.academic_session_id !== undefined) updateData.academic_session_id = input.academic_session_id;

  if ((input.class_id !== undefined || input.section_id !== undefined) && (!input.class_id || !input.section_id)) {
    return { success: false, error: "class_id and section_id are required." };
  }

  if (input.class_id && input.section_id) {
    const { data: sectionData } = await supabase
      .from("sections")
      .select("id, class_id")
      .eq("id", input.section_id)
      .single();
    if (!sectionData || sectionData.class_id !== input.class_id) {
      return { success: false, error: "The selected section does not belong to the selected class." };
    }
  }

  const { error } = await supabase.from("students").update(updateData).eq("id", input.id);

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath("/students");
  revalidatePath(`/students/${input.id}`);
  return { success: true };
}

export async function unarchiveStudent(
  id: string
): Promise<{ success: boolean; error?: string }> {
  const adminId = await getAdminId();
  if (!adminId) {
    return { success: false, error: "Only administrators can unarchive students." };
  }
  const supabase = createClient();

  if (!supabase) {
    return { success: false, error: "Supabase is not configured." };
  }

  const { error } = await supabase
    .from("students")
    .update({ status: "ACTIVE", updated_at: new Date().toISOString() })
    .eq("id", id);

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath("/students");
  return { success: true };
}

export interface GetStudentByIdResult {
  student: StudentRow | null;
  error: string | null;
}

export async function getStudentById(id: string): Promise<GetStudentByIdResult> {
  const supabase = createClient();

  if (!supabase) {
    return { student: null, error: "Supabase is not configured." };
  }

  const { data, error } = await supabase
    .from("students")
    .select(
      `
      *,
      classes!students_class_id_fkey (name),
      sections!students_section_id_fkey (name),
      academic_sessions!students_academic_session_id_fkey (name)
    `
    )
    .eq("id", id)
    .single();

  if (error) {
    return { student: null, error: error.message };
  }

  const row = data as unknown as StudentRowWithRelations;
  const student: StudentRow = {
    id: row.id,
    admission_number: row.admission_number,
    roll_number: row.roll_number,
    first_name: row.first_name,
    last_name: row.last_name,
    father_name: row.father_name,
    date_of_birth: row.date_of_birth,
    gender: row.gender,
    sis_student_id: row.sis_student_id,
    phone: row.phone,
    address: row.address,
    class_id: row.class_id,
    section_id: row.section_id,
    academic_session_id: row.academic_session_id,
    status: row.status,
    created_at: row.created_at,
    updated_at: row.updated_at,
    created_by: row.created_by,
    updated_by: row.updated_by,
    class_name: row.classes?.name || null,
    section_name: row.sections?.name || null,
    session_name: row.academic_sessions?.name || null,
  };

  return { student, error: null };
}

export async function archiveStudent(
  id: string,
  leavingDate: string,
  reason: string,
  remarks: string | null,
  performedBy?: string
): Promise<{ success: boolean; error?: string }> {
  const adminId = await getAdminId();
  if (!adminId) {
    return { success: false, error: "Only administrators can archive students." };
  }
  const performerId = performedBy || adminId;
  if (!leavingDate || !reason) {
    return { success: false, error: "Leaving date and reason are required." };
  }
  if (reason === "Other" && (!remarks || !remarks.trim())) {
    return { success: false, error: "Remarks are required when reason is Other." };
  }

  const supabase = createClient();
  if (!supabase) {
    return { success: false, error: "Supabase is not configured." };
  }

  const { data: student, error: fetchError } = await supabase
    .from("students")
    .select("id, status")
    .eq("id", id)
    .single();
  if (fetchError || !student) {
    return { success: false, error: "Student not found." };
  }
  if (student.status !== "ACTIVE") {
    return { success: false, error: "Only ACTIVE students can be archived." };
  }

  const { error } = await supabase
    .from("students")
    .update({ status: "ARCHIVED", updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) {
    return { success: false, error: error.message };
  }

  const { error: histError } = await supabase.from("student_status_history").insert({
    student_id: id,
    previous_status: "ACTIVE",
    new_status: "ARCHIVED",
    action_type: "ARCHIVED",
    action_reason: reason,
    leaving_date: leavingDate,
    remarks,
    performed_by: performerId,
    performed_at: new Date().toISOString(),
  });
  if (histError) {
    return { success: false, error: histError.message };
  }

  revalidatePath("/students");
  return { success: true };
}

export async function restoreStudent(
  id: string,
  performedBy?: string
): Promise<{ success: boolean; error?: string }> {
  const adminId = await getAdminId();
  if (!adminId) {
    return { success: false, error: "Only administrators can restore students." };
  }
  const performerId = performedBy || adminId;

  const supabase = createClient();
  if (!supabase) {
    return { success: false, error: "Supabase is not configured." };
  }

  const { data: student, error: fetchError } = await supabase
    .from("students")
    .select("id, status")
    .eq("id", id)
    .single();
  if (fetchError || !student) {
    return { success: false, error: "Student not found." };
  }
  if (student.status !== "ARCHIVED") {
    return { success: false, error: "Only ARCHIVED students can be restored." };
  }

  const { error } = await supabase
    .from("students")
    .update({ status: "ACTIVE", updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) {
    return { success: false, error: error.message };
  }

  const { error: histError } = await supabase.from("student_status_history").insert({
    student_id: id,
    previous_status: "ARCHIVED",
    new_status: "ACTIVE",
    action_type: "RESTORED",
    action_reason: null,
    leaving_date: null,
    remarks: null,
    performed_by: performerId,
    performed_at: new Date().toISOString(),
  });
  if (histError) {
    return { success: false, error: histError.message };
  }

  revalidatePath("/students");
  return { success: true };
}

export async function voidStudent(
  id: string,
  reason: string,
  performedBy?: string
): Promise<{ success: boolean; error?: string }> {
  const adminId = await getAdminId();
  if (!adminId) {
    return { success: false, error: "Only administrators can void students." };
  }
  const performerId = performedBy || adminId;
  if (!reason || !reason.trim()) {
    return { success: false, error: "A reason is required to void a student." };
  }

  const supabase = createClient();
  if (!supabase) {
    return { success: false, error: "Supabase is not configured." };
  }

  const { data: student, error: fetchError } = await supabase
    .from("students")
    .select("id, status")
    .eq("id", id)
    .single();
  if (fetchError || !student) {
    return { success: false, error: "Student not found." };
  }

  const { error } = await supabase
    .from("students")
    .update({ status: "VOIDED", updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) {
    return { success: false, error: error.message };
  }

  const { error: histError } = await supabase.from("student_status_history").insert({
    student_id: id,
    previous_status: student.status,
    new_status: "VOIDED",
    action_type: "VOIDED",
    action_reason: reason,
    leaving_date: null,
    remarks: null,
    performed_by: performerId,
    performed_at: new Date().toISOString(),
  });
  if (histError) {
    return { success: false, error: histError.message };
  }

  revalidatePath("/students");
  return { success: true };
}

export async function deleteStudent(
  id: string,
  deletionReason: string,
  performedBy?: string
): Promise<{ success: boolean; error?: string }> {
  const adminId = await getAdminId();
  if (!adminId) {
    return { success: false, error: "Only administrators can delete students." };
  }
  const performerId = performedBy || adminId;
  if (!deletionReason || !deletionReason.trim()) {
    return { success: false, error: "A deletion reason is required." };
  }

  const supabase = createClient();
  if (!supabase) {
    return { success: false, error: "Supabase is not configured." };
  }

  const { data: student, error: fetchError } = await supabase
    .from("students")
    .select("admission_number, first_name, last_name, roll_number")
    .eq("id", id)
    .single();
  if (fetchError || !student) {
    return { success: false, error: "Student not found." };
  }

  const { count: attendanceCount } = await supabase
    .from("attendance")
    .select("student_id", { count: "exact", head: true })
    .eq("student_id", id);
  if ((attendanceCount || 0) > 0) {
    return {
      success: false,
      error: "Student has linked attendance records. Use VOIDED instead of permanent deletion.",
    };
  }

  const { count: marksCount } = await supabase
    .from("marks")
    .select("student_id", { count: "exact", head: true })
    .eq("student_id", id);
  if ((marksCount || 0) > 0) {
    return {
      success: false,
      error: "Student has linked examination marks. Use VOIDED instead of permanent deletion.",
    };
  }

  const { error: logError } = await supabase.from("student_deletion_logs").insert({
    original_student_id: id,
    student_name_snapshot: `${student.first_name} ${student.last_name}`.trim(),
    roll_number_snapshot: student.roll_number,
    deletion_reason: deletionReason,
    deleted_by: performerId,
    deleted_at: new Date().toISOString(),
  });
  if (logError) {
    return { success: false, error: logError.message };
  }

  const { error } = await supabase.from("students").delete().eq("id", id);
  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath("/students");
  return { success: true };
}

interface StudentStatusHistoryRow {
  id: string;
  previous_status: string;
  new_status: string;
  action_type: string;
  action_reason: string | null;
  leaving_date: string | null;
  remarks: string | null;
  performed_by: string | null;
  performed_at: string;
}

export async function getStudentStatusHistory(id: string): Promise<{
  history: Array<{
    id: string;
    previous_status: string;
    new_status: string;
    action_type: string;
    action_reason: string | null;
    leaving_date: string | null;
    remarks: string | null;
    performed_by: string | null;
    performed_at: string;
  }>;
  error: string | null;
}> {
  const supabase = createClient();
  if (!supabase) {
    return { history: [], error: "Supabase is not configured." };
  }

  const { data, error } = await supabase
    .from("student_status_history")
    .select("id, previous_status, new_status, action_type, action_reason, leaving_date, remarks, performed_by, performed_at")
    .eq("student_id", id)
    .order("performed_at", { ascending: false });

  if (error) {
    return { history: [], error: error.message };
  }

  return { history: (data as unknown as StudentStatusHistoryRow[]) || [], error: null };
}

export async function getStudentDeletionLog(originalStudentId: string): Promise<{
  log: {
    id: string;
    original_student_id: string;
    student_name_snapshot: string;
    roll_number_snapshot: string | null;
    deletion_reason: string;
    deleted_by: string | null;
    deleted_at: string;
  } | null;
  error: string | null;
}> {
  const supabase = createClient();
  if (!supabase) {
    return { log: null, error: "Supabase is not configured." };
  }

  const { data, error } = await supabase
    .from("student_deletion_logs")
    .select("id, original_student_id, student_name_snapshot, roll_number_snapshot, deletion_reason, deleted_by, deleted_at")
    .eq("original_student_id", originalStudentId)
    .single();

  if (error || !data) {
    return { log: null, error: null };
  }

  return { log: data, error: null };
}

export interface StudentComment {
  id: string;
  comment: string;
  created_at: string;
  created_by: string | null;
  created_by_name: string | null;
}

export async function getStudentComments(id: string): Promise<{
  comments: StudentComment[];
  error: string | null;
}> {
  const adminId = await getAdminId();
  if (!adminId) {
    return { comments: [], error: "Only administrators can view comments." };
  }

  const supabase = createClient();
  if (!supabase) {
    return { comments: [], error: "Supabase is not configured." };
  }

  const { data, error } = await supabase
    .from("student_comments")
    .select("id, comment, created_at, created_by")
    .eq("student_id", id)
    .is("deleted_at", null)
    .order("created_at", { ascending: false });

  if (error) {
    return { comments: [], error: error.message };
  }

  const rows = ((data as Array<{
    id: string;
    comment: string;
    created_at: string;
    created_by: string | null;
  }>) || []);

  const ids = Array.from(new Set(rows.map((row) => row.created_by).filter((v): v is string => Boolean(v))));
  const nameMap: Record<string, string> = {};
  if (ids.length > 0) {
    const { data: profiles, error: profileError } = await supabase
      .from("profiles")
      .select("id, full_name")
      .in("id", ids);
    if (profileError) {
      return { comments: [], error: profileError.message };
    }
    for (const profile of (profiles as Array<{ id: string; full_name: string | null }>) || []) {
      if (profile.full_name) {
        nameMap[profile.id] = profile.full_name;
      }
    }
  }

  return {
    comments: rows.map((row) => ({
      id: row.id,
      comment: row.comment,
      created_at: row.created_at,
      created_by: row.created_by,
      created_by_name: row.created_by ? (nameMap[row.created_by] || null) : null,
    })),
    error: null,
  };
}

export async function addStudentComment(
  id: string,
  comment: string
): Promise<{ success: boolean; error?: string }> {
  const adminId = await getAdminId();
  if (!adminId) {
    return { success: false, error: "Only administrators can add comments." };
  }
  const trimmed = comment.trim();
  if (!trimmed) {
    return { success: false, error: "Comment cannot be empty." };
  }

  const supabase = createClient();
  if (!supabase) {
    return { success: false, error: "Supabase is not configured." };
  }

  const { data: student, error: fetchError } = await supabase
    .from("students")
    .select("id")
    .eq("id", id)
    .single();
  if (fetchError || !student) {
    return { success: false, error: "Student not found." };
  }

  const { error } = await supabase.from("student_comments").insert({
    student_id: id,
    comment: trimmed,
    created_by: adminId,
  });
  if (error) {
    return { success: false, error: error.message };
  }

  return { success: true };
}

export async function deleteStudentComment(
  id: string
): Promise<{ success: boolean; error?: string }> {
  const adminId = await getAdminId();
  if (!adminId) {
    return { success: false, error: "Only administrators can delete comments." };
  }

  const supabase = createClient();
  if (!supabase) {
    return { success: false, error: "Supabase is not configured." };
  }

  const { data: comment, error: fetchError } = await supabase
    .from("student_comments")
    .select("id")
    .eq("id", id)
    .single();
  if (fetchError || !comment) {
    return { success: false, error: "Comment not found." };
  }

  const { error } = await supabase
    .from("student_comments")
    .update({ deleted_at: new Date().toISOString(), deleted_by: adminId })
    .eq("id", id);
  if (error) {
    return { success: false, error: error.message };
  }

  return { success: true };
}

