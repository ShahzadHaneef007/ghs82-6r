import { SupabaseClient } from "@supabase/supabase-js";
import {
  buildEffectiveSubjects,
  type EffectiveSubjectAssignment,
} from "@/lib/sis/results/marks";

// The cookie/SSR client and the service-role client share this Supabase client
// type; the generics are intentionally wide so both callers are accepted.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type SupabaseClientType = SupabaseClient<any, any, any>;

/**
 * Resolve eligible student IDs for one examination subject using effective
 * subjects: class subjects for the session, plus student-specific ADD,
 * minus EXCLUDE. Mirrors the marks-entry workflow so SIS reads use the same
 * eligibility as teachers/admins.
 */
export async function resolveEligibleStudentIds(
  supabase: SupabaseClientType,
  opts: {
    classId: string;
    sectionId: string | null;
    academicSessionId: string | null;
    subjectId: string;
  },
): Promise<{ ids: string[]; error: string | null }> {
  let studentQuery = supabase
    .from("students")
    .select("id")
    .eq("class_id", opts.classId)
    .eq("academic_session_id", opts.academicSessionId || "")
    .eq("status", "ACTIVE");
  if (opts.sectionId) {
    studentQuery = studentQuery.eq("section_id", opts.sectionId);
  }
  const { data: students, error: studentError } = await studentQuery;
  if (studentError) return { ids: [], error: studentError.message };

  const allIds = (students || []).map((s) => String((s as { id: string }).id));
  if (allIds.length === 0) return { ids: [], error: null };

  const { data: classSubject } = await supabase
    .from("class_subjects")
    .select("id")
    .eq("class_id", opts.classId)
    .eq("subject_id", opts.subjectId)
    .eq("academic_session_id", opts.academicSessionId || "")
    .maybeSingle();
  const classHasSubject = !!classSubject;

  const { data: studentAssignments } = await supabase
    .from("student_subject_assignments")
    .select("student_id, assignment_type")
    .eq("subject_id", opts.subjectId)
    .eq("academic_session_id", opts.academicSessionId || "")
    .eq("is_active", true)
    .in("student_id", allIds);

  const assignmentMap = new Map<string, string>();
  (studentAssignments || []).forEach((a) => {
    const row = a as { student_id: string; assignment_type: string };
    assignmentMap.set(String(row.student_id), String(row.assignment_type));
  });

  const ids = allIds.filter((sid) => {
    const assignmentType = assignmentMap.get(sid);
    if (assignmentType === "EXCLUDE") return false;
    if (assignmentType === "ADD") return true;
    return classHasSubject;
  });
  return { ids, error: null };
}

export async function resolveEffectiveSubjectsByStudent(
  supabase: SupabaseClientType,
  opts: {
    classId: string;
    sectionId: string | null;
    academicSessionId: string;
    studentIds: string[];
    subjectIds: string[];
  },
): Promise<{
  effectiveByStudent: Map<string, Set<string>>;
  conflicts: Array<{ studentId: string; subjectId: string }>;
  error: string | null;
}> {
  const empty = {
    effectiveByStudent: new Map<string, Set<string>>(),
    conflicts: [] as Array<{ studentId: string; subjectId: string }>,
    error: null as string | null,
  };

  if (opts.studentIds.length === 0 || opts.subjectIds.length === 0) return empty;

  const { data: classSubjects, error: classError } = await supabase
    .from("class_subjects")
    .select("subject_id")
    .eq("class_id", opts.classId)
    .eq("academic_session_id", opts.academicSessionId);
  if (classError) return { ...empty, error: classError.message };

  const { data: assignments, error: assignmentError } = await supabase
    .from("student_subject_assignments")
    .select("student_id, subject_id, assignment_type")
    .eq("academic_session_id", opts.academicSessionId)
    .eq("is_active", true)
    .in("student_id", opts.studentIds)
    .in("subject_id", opts.subjectIds);
  if (assignmentError) return { ...empty, error: assignmentError.message };

  const result = buildEffectiveSubjects({
    studentIds: opts.studentIds,
    classSubjectIds: (classSubjects || []).map((row) =>
      String((row as { subject_id: string }).subject_id),
    ),
    assignments: (assignments || []).map((row) => {
      const item = row as {
        student_id: string;
        subject_id: string;
        assignment_type: string;
      };
      const assignment: EffectiveSubjectAssignment = {
        studentId: String(item.student_id),
        subjectId: String(item.subject_id),
        assignmentType: String(item.assignment_type),
      };
      return assignment;
    }),
    examSubjectIds: opts.subjectIds,
  });

  return { ...result, error: null };
}