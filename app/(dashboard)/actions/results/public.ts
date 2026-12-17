"use server";

import { createClient } from "@/lib/supabase/server";
import { getReportSchoolInfo } from "@/app/(dashboard)/actions/settings/crud";
import type {
  ResultOverview,
  ExaminationStudentResultSnapshot,
  ExaminationSubjectResultSnapshot,
} from "@/types/index";

interface PublicStudentResult extends ExaminationStudentResultSnapshot {
  class_name: string | null;
  section_name: string | null;
  session_name: string | null;
  examination_title: string | null;
  examination_type: string | null;
  father_name: string | null;
  published_at: string | null;
}

interface PublicResultOverview extends ResultOverview {
  students: PublicStudentResult[];
}

interface SchoolInfo {
  name: string;
  motto: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  principalName: string | null;
}

export async function getPublishedResultsPublic({
  examination_id,
  class_id,
  section_id,
  academic_session_id,
}: {
  examination_id?: string;
  class_id?: string;
  section_id?: string;
  academic_session_id?: string;
}): Promise<{
  overview: PublicResultOverview;
  error: string | null;
  school: SchoolInfo | null;
}> {
  const emptyOverview: PublicResultOverview = {
    total_students: 0,
    completed_results: 0,
    incomplete_results: 0,
    passed_students: 0,
    failed_students: 0,
    absent_students: 0,
    average_percentage: null,
    highest_percentage: null,
    lowest_percentage: null,
    students: [],
  };

  const supabase = createClient();
  if (!supabase) {
    return { overview: emptyOverview, error: "Supabase is not configured.", school: null };
  }

  // Get school info for the public landing page
  const school = await getReportSchoolInfo().catch(() => null);
  const schoolInfo = school
    ? {
        name: school.name,
        motto: school.motto ?? null,
        address: school.address,
        phone: school.phone,
        email: school.email,
        principalName: school.principalName ?? null,
      }
    : null;

  // Get the latest published snapshot for each examination+class+section combination
  let query = supabase
    .from("examination_result_snapshot")
    .select(
      `
      *,
      examinations (title, examination_type),
      classes (name),
      sections (name),
      academic_sessions (name)
    `,
    )
    .order("published_at", { ascending: false });

  if (examination_id) {
    query = query.eq("examination_id", examination_id);
  }
  if (class_id) {
    query = query.eq("class_id", class_id);
  }
  if (section_id) {
    query = query.eq("section_id", section_id);
  }

  const { data: snapshots, error: snapError } = await query;

  if (snapError) {
    return {
      overview: emptyOverview,
      error: snapError.message,
      school: schoolInfo,
    };
  }

  // Filter to academic_session_id if provided (need to join examinations)
  let filteredSnapshots = (snapshots || []) as Array<Record<string, unknown>>;

  if (academic_session_id) {
    const examIds = filteredSnapshots.map((s) => String(s.examination_id));
    if (examIds.length > 0) {
      const { data: exams } = await supabase
        .from("examinations")
        .select("id, academic_session_id")
        .in("id", examIds);
      const sessionExamIds = new Set(
        (exams || [])
          .filter((e) => String(e.academic_session_id) === academic_session_id)
          .map((e) => String(e.id)),
      );
      filteredSnapshots = filteredSnapshots.filter((s) =>
        sessionExamIds.has(String(s.examination_id)),
      );
    } else {
      filteredSnapshots = [];
    }
  }

  // Get student results for all snapshots
  const snapshotIds = filteredSnapshots.map((s) => String(s.id));
  const allStudentResults: PublicStudentResult[] = [];

  if (snapshotIds.length > 0) {
    const { data: studentResults, error: srError } = await supabase
      .from("examination_student_result")
      .select(
        `
        *,
        students!examination_student_result_student_id_fkey (
          first_name, last_name, roll_number, admission_number
        )
      `,
      )
      .in("snapshot_id", snapshotIds);

    if (srError) {
      return {
        overview: emptyOverview,
        error: srError.message,
        school: schoolInfo,
      };
    }

    for (const row of (studentResults || []) as Array<Record<string, unknown>>) {
      const r = row as Record<string, unknown>;
      const student = r.students as Record<string, unknown> | null;

      // Get subject results for this student
      const { data: subjectResults } = await supabase
        .from("examination_subject_result")
        .select("*")
        .eq("student_result_id", String(r.id));

      const subjects: ExaminationSubjectResultSnapshot[] = [];

      if (subjectResults) {
        for (const sr of subjectResults as Array<Record<string, unknown>>) {
          const srr = sr as Record<string, unknown>;
          const isAbsent = Boolean(srr.is_absent);
          const obtainedMarks =
            srr.obtained_marks === null || srr.obtained_marks === undefined
              ? null
              : Number(srr.obtained_marks);
          let resultStatus: "PASS" | "FAIL" | "ABSENT" | "PENDING" = "PENDING";
          if (isAbsent) {
            resultStatus = "ABSENT";
          } else if (obtainedMarks === null) {
            resultStatus = "PENDING";
          } else if (obtainedMarks >= Number(srr.passing_marks || 0)) {
            resultStatus = "PASS";
          } else {
            resultStatus = "FAIL";
          }
          subjects.push({
            id: String(srr.id || ""),
            examination_subject_id: String(srr.examination_subject_id || ""),
            subject_name: (srr.subject_name as string) || null,
            maximum_marks: Number(srr.maximum_marks) || 0,
            passing_marks: Number(srr.passing_marks) || 0,
            obtained_marks: obtainedMarks,
            is_absent: isAbsent,
            percentage:
              srr.percentage === null || srr.percentage === undefined
                ? null
                : Number(srr.percentage),
            result_status: resultStatus,
            grade: (srr.grade as string) || null,
            grade_point:
              srr.grade_point === null || srr.grade_point === undefined
                ? null
                : Number(srr.grade_point),
          });
        }
      }

      // Calculate totals
      let totalObtained = 0;
      let totalMaximum = 0;
      let passed = 0;
      let failed = 0;
      let absent = 0;
      let pending = 0;

      for (const sub of subjects) {
        if (sub.is_absent) {
          absent++;
        } else if (sub.obtained_marks === null) {
          pending++;
        } else {
          totalObtained += sub.obtained_marks;
          totalMaximum += sub.maximum_marks;
          if (sub.obtained_marks >= sub.passing_marks) {
            passed++;
          } else {
            failed++;
          }
        }
      }

      const totalSubjects = subjects.length;
      const completedResults = totalSubjects - pending;
      const overallPercentage = totalMaximum > 0 ? (totalObtained / totalMaximum) * 100 : null;
      let overallStatus: "PASS" | "FAIL" | "INCOMPLETE" | "ABSENT_ALL";

      if (absent === totalSubjects && totalSubjects > 0) {
        overallStatus = "ABSENT_ALL";
      } else if (pending > 0) {
        overallStatus = "INCOMPLETE";
      } else if (failed > 0) {
        overallStatus = "FAIL";
      } else if (passed > 0 && totalSubjects > 0) {
        overallStatus = "PASS";
      } else {
        overallStatus = "INCOMPLETE";
      }

      const snapshot = filteredSnapshots.find((s) => String(s.id) === String(r.snapshot_id));
      const snap = snapshot as Record<string, unknown> | undefined;

      allStudentResults.push({
        id: String(r.id || ""),
        snapshot_id: String(r.snapshot_id || ""),
        student_id: String(r.student_id || ""),
        student_name:
          student && typeof student.first_name === "string"
            ? `${student.first_name} ${student.last_name || ""}`.trim()
            : null,
        father_name: null,
        roll_number: student ? (student.roll_number as string | null) : null,
        admission_number: student ? (student.admission_number as string | null) : null,
        examination_id: String(snap?.examination_id || ""),
        class_id: String(snap?.class_id || ""),
        section_id: String(snap?.section_id || ""),
        academic_session_id: String(snap?.academic_session_id || ""),
        total_maximum_marks: totalMaximum,
        total_obtained_marks: totalObtained,
        overall_percentage: overallPercentage,
        total_passed_subjects: passed,
        total_failed_subjects: failed,
        total_absent_subjects: absent,
        total_pending_subjects: pending,
        total_subjects: totalSubjects,
        overall_result_status: overallStatus,
        rank: null,
        subject_results: subjects,
        // Public display fields (read from embedded related tables)
        class_name:
          (snap?.classes as Array<{ name: string } | null> | undefined)?.[0]
            ?.name || null,
        section_name:
          (snap?.sections as Array<{ name: string } | null> | undefined)?.[0]
            ?.name || null,
        session_name:
          (snap?.academic_sessions as Array<{ name: string } | null> |
            undefined)?.[0]?.name || null,
        examination_title:
          (snap?.examinations as Array<{ title: string } | null> | undefined)
            ?.[0]?.title || null,
        examination_type:
          (snap?.examinations as Array<{ examination_type: string } | null> |
            undefined)?.[0]?.examination_type || null,
        published_at: (snap?.published_at as string) || null,
      });
    }
  }

  // Calculate summary statistics
  const totalStudents = allStudentResults.length;
  const completedResults = allStudentResults.filter((s) => s.total_pending_subjects === 0).length;
  const incompleteResults = totalStudents - completedResults;
  const passedStudents = allStudentResults.filter((s) => s.overall_result_status === "PASS").length;
  const failedStudents = allStudentResults.filter((s) => s.overall_result_status === "FAIL").length;
  const absentStudents = allStudentResults.filter((s) => s.overall_result_status === "ABSENT_ALL").length;

  const percentages = allStudentResults
    .filter((s) => s.overall_percentage !== null)
    .map((s) => s.overall_percentage!);
  const averagePercentage =
    percentages.length > 0
      ? percentages.reduce((a, b) => a + b, 0) / percentages.length
      : null;
  const highestPercentage = percentages.length > 0 ? Math.max(...percentages) : null;
  const lowestPercentage = percentages.length > 0 ? Math.min(...percentages) : null;

  return {
    overview: {
      total_students: totalStudents,
      completed_results: completedResults,
      incomplete_results: incompleteResults,
      passed_students: passedStudents,
      failed_students: failedStudents,
      absent_students: absentStudents,
      average_percentage: averagePercentage,
      highest_percentage: highestPercentage,
      lowest_percentage: lowestPercentage,
      students: allStudentResults,
    },
    error: null,
    school: schoolInfo,
  };
}

export async function getPublishedExaminationsPublic(): Promise<{
  examinations: Array<{
    id: string;
    title: string;
    examination_type: string;
    academic_session_id: string;
    session_name: string | null;
    class_id: string;
    class_name: string | null;
    section_id: string;
    section_name: string | null;
    published_at: string;
  }>;
  error: string | null;
}> {
  const supabase = createClient();
  if (!supabase) {
    return { examinations: [], error: "Supabase is not configured." };
  }

  const { data, error } = await supabase
    .from("examination_result_snapshot")
    .select(
      `
      id,
      published_at,
      examination_id,
      examinations (title, examination_type),
      class_id,
      classes (name),
      section_id,
      sections (name),
      academic_session_id,
      academic_sessions (name)
    `,
    )
    .order("published_at", { ascending: false });

  if (error) {
    return { examinations: [], error: error.message };
  }

  return {
    examinations: ((data || []) as Array<Record<string, unknown>>).map((s) => {
      const exams =
        (s.examinations as Array<{ title: string; examination_type: string }> |
          null) ?? null;
      const exam = exams?.[0];
      const classes =
        (s.classes as Array<{ name: string }> | null) ?? null;
      const sections =
        (s.sections as Array<{ name: string }> | null) ?? null;
      const sessions =
        (s.academic_sessions as Array<{ name: string }> | null) ?? null;
      return {
        id: String(s.id),
        title: exam?.title || "",
        examination_type: exam?.examination_type || "",
        academic_session_id: String(s.academic_session_id || ""),
        session_name: sessions?.[0]?.name || null,
        class_id: String(s.class_id || ""),
        class_name: classes?.[0]?.name || null,
        section_id: String(s.section_id || ""),
        section_name: sections?.[0]?.name || null,
        published_at: String(s.published_at || ""),
      };
    }),
    error: null,
  };
}
