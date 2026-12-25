"use client";

import { useRouter } from "next/navigation";
import { useState, useEffect, useCallback, useMemo } from "react";
import Link from "next/link";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  getPublishedSessionsPublic,
  getPublishedExaminationsForSession,
  getClassesForExamination,
  getSectionsForClassAndExam,
  getStudentsForSectionAndExam,
} from "@/app/(dashboard)/actions/results/public";
import type {
  PublicSession,
  PublicExamination,
  PublicClass,
  PublicSection,
  PublicStudentResult,
} from "@/app/(dashboard)/actions/results/public";

function statusVariant(status: string) {
  switch (status) {
    case "PASS": return "default";
    case "FAIL": return "destructive";
    case "INCOMPLETE": return "secondary";
    case "ABSENT_ALL": return "destructive";
    default: return "outline";
  }
}

function subjectLabel(sr: ExaminationSubjectResultSnapshotLocal): string {
  if (sr.is_absent || sr.result_status === "ABSENT") return "Absent";
  if (sr.obtained_marks === null || sr.result_status === "PENDING") return "-";
  return String(sr.obtained_marks);
}

function subjectStatus(sr: ExaminationSubjectResultSnapshotLocal): string {
  if (sr.is_absent || sr.result_status === "ABSENT") return "ABSENT";
  if (sr.result_status === "PENDING") return "PENDING";
  return sr.result_status;
}

interface ExaminationSubjectResultSnapshotLocal {
  subject_name: string | null;
  maximum_marks: number;
  passing_marks: number;
  obtained_marks: number | null;
  is_absent: boolean;
  percentage: number | null;
  grade: string | null;
  result_status: string;
}

function ResultCard({
  student,
  schoolName,
}: {
  student: PublicStudentResult;
  schoolName: string;
}) {
  return (
    <Card className="max-w-2xl mx-auto">
      <CardHeader className="text-center">
        <div className="flex items-center justify-center gap-2 mb-2">
          <div className="h-8 w-8 rounded-md bg-primary flex items-center justify-center">
            <span className="text-primary-foreground font-bold text-sm">S</span>
          </div>
          <h2 className="text-xl font-bold text-gray-900 dark:text-white">
            {schoolName}
          </h2>
        </div>
        <p className="text-sm text-gray-600 dark:text-gray-400">
          Published Result Card
        </p>
        <hr className="my-3 border-gray-200 dark:border-gray-700" />
        <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
          {student.examination_title || "Examination"}
        </h3>
        <p className="text-sm text-gray-600 dark:text-gray-400">
          Class: {student.class_name || "-"} &nbsp;|&nbsp;
          Section: {student.section_name || "-"} &nbsp;|&nbsp;
          Session: {student.session_name || "-"}
        </p>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-2 gap-2 text-sm mb-4">
          <p><strong>Student:</strong> {student.student_name || "-"}</p>
          <p><strong>Roll No:</strong> {student.roll_number || "-"}</p>
          <p><strong>Admission No:</strong> {student.admission_number || "-"}</p>
          <p><strong>Total:</strong> {student.total_obtained_marks}/{student.total_maximum_marks}</p>
        </div>

        <div className="overflow-x-auto mb-4">
          <table className="w-full text-sm border border-gray-200 dark:border-gray-700">
            <thead>
              <tr className="bg-gray-50 dark:bg-gray-800">
                <th className="border px-2 py-1 text-left">Subject</th>
                <th className="border px-2 py-1 text-center">Max</th>
                <th className="border px-2 py-1 text-center">Pass</th>
                <th className="border px-2 py-1 text-center">Obtained</th>
                <th className="border px-2 py-1 text-center">%</th>
                <th className="border px-2 py-1 text-center">Grade</th>
                <th className="border px-2 py-1 text-center">Status</th>
              </tr>
            </thead>
            <tbody>
              {student.subject_results.map(
              (sr: ExaminationSubjectResultSnapshotLocal, idx: number) => (
                <tr
                  key={idx}
                  className={
                    idx % 2 === 0
                      ? "bg-white dark:bg-gray-800"
                      : "bg-gray-50 dark:bg-gray-900"
                  }
                >
                  <td className="border px-2 py-1">{sr.subject_name || "-"}</td>
                  <td className="border px-2 py-1 text-center">{sr.maximum_marks}</td>
                  <td className="border px-2 py-1 text-center">{sr.passing_marks}</td>
                  <td className="border px-2 py-1 text-center">{subjectLabel(sr)}</td>
                  <td className="border px-2 py-1 text-center">
                    {sr.obtained_marks !== null && !sr.is_absent
                      ? (sr.percentage ?? 0).toFixed(1) + "%"
                      : "-"}
                  </td>
                  <td className="border px-2 py-1 text-center">{sr.grade || "-"}</td>
                  <td className="border px-2 py-1 text-center">
                    <Badge variant={statusVariant(subjectStatus(sr))} className="text-xs">
                      {subjectStatus(sr)}
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="border-t pt-3">
          <p className="font-semibold">
            Percentage:{" "}
            {student.overall_percentage !== null
              ? student.overall_percentage.toFixed(2) + "%"
              : "-"}
            &nbsp;|&nbsp;
            Result:{" "}
            <Badge variant={statusVariant(student.overall_result_status)}>
              {student.overall_result_status}
            </Badge>
          </p>
          <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
            Passed: {student.total_passed_subjects} | Failed:{student.total_failed_subjects} |
            Absent: {student.total_absent_subjects} | Pending:{student.total_pending_subjects} |
            Total Subjects: {student.total_subjects}
          </p>
          {student.published_at && (
            <p className="text-xs text-gray-500 dark:text-gray-500 mt-2">
              Published: {new Date(student.published_at).toLocaleString()}
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

export default function PublicResultsPage() {
  const router = useRouter();
  const [schoolName, setSchoolName] = useState<string>("Govt. High School 82/6-R Sahiwal");
  const [sessions, setSessions] = useState<PublicSession[]>([]);
  const [examinations, setExaminations] = useState<PublicExamination[]>([]);
  const [classes, setClasses] = useState<PublicClass[]>([]);
  const [sections, setSections] = useState<PublicSection[]>([]);
  const [students, setStudents] = useState<PublicStudentResult[]>([]);
  const [selectedStudent, setSelectedStudent] = useState<PublicStudentResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copyMessage, setCopyMessage] = useState<string | null>(null);

  const [selectedSession, setSelectedSession] = useState<string | null>(null);
  const [selectedExam, setSelectedExam] = useState<string | null>(null);
  const [selectedClass, setSelectedClass] = useState<string | null>(null);
  const [selectedSection, setSelectedSection] = useState<string | null>(null);

  const urlParams = useMemo(
    () => new URLSearchParams(typeof window !== "undefined" ? window.location.search : ""),
    [],
  );
  const urlSession = urlParams.get("session") || undefined;
  const urlExam = urlParams.get("examination") || undefined;
  const urlClass = urlParams.get("class") || undefined;
  const urlSection = urlParams.get("section") || undefined;
  const urlStudent = urlParams.get("student") || undefined;

  const allFiltersSelected = Boolean(selectedSession && selectedExam && selectedClass && selectedSection);

  const currentResultsLink = useMemo(() => {
    if (!allFiltersSelected) return null;
    const params = new URLSearchParams();
    if (selectedSession) params.set("session", selectedSession);
    if (selectedExam) params.set("examination", selectedExam);
    if (selectedClass) params.set("class", selectedClass);
    if (selectedSection) params.set("section", selectedSection);
    return `${window.location.origin}/results?${params.toString()}`;
  }, [allFiltersSelected, selectedSession, selectedExam, selectedClass, selectedSection]);

  const copyResultsLink = async () => {
    if (!currentResultsLink) return;
    try {
      await navigator.clipboard.writeText(currentResultsLink);
      setCopyMessage("Link copied to clipboard.");
      setTimeout(() => setCopyMessage(null), 3000);
    } catch {
      setCopyMessage("Failed to copy link.");
      setTimeout(() => setCopyMessage(null), 3000);
    }
  };

  const loadExaminations = useCallback(async (sessionId: string) => {
    try {
      const { examinations: ex, error } = await getPublishedExaminationsForSession({
        academic_session_id: sessionId,
      });
      if (error) setError(error);
      else setExaminations(ex || []);
    } catch {
      setError("Failed to load examinations.");
    }
  }, []);

  const loadClasses = useCallback(async (examId: string) => {
    try {
      const { classes: cs, error } = await getClassesForExamination({ examination_id: examId });
      if (error) setError(error);
      else setClasses(cs || []);
    } catch {
      setError("Failed to load classes.");
    }
  }, []);

  const loadSections = useCallback(async (examId: string, classId: string) => {
    try {
      const { sections: sc, error } = await getSectionsForClassAndExam({
        examination_id: examId,
        class_id: classId,
      });
      if (error) setError(error);
      else setSections(sc || []);
    } catch {
      setError("Failed to load sections.");
    }
  }, []);

  const loadStudents = useCallback(async (examId: string, classId: string, sectionId: string) => {
    setLoading(true);
    setError(null);
    try {
      const { students: loadedStudents, error } =
        await getStudentsForSectionAndExam({
          examination_id: examId,
          class_id: classId,
          section_id: sectionId,
        });
      if (error) setError(error);
      else setStudents(loadedStudents || []);
    } catch {
      setError("Failed to load students.");
    } finally {
      setLoading(false);
    }
  }, []);

  const handleSessionChange = async (id: string) => {
    setSelectedSession(id);
    setSelectedExam(null);
    setSelectedClass(null);
    setSelectedSection(null);
    setStudents([]);
    setSelectedStudent(null);
    setError(null);
    await loadExaminations(id);
    updateUrl();
  };

  const handleExamChange = async (id: string) => {
    setSelectedExam(id);
    setSelectedClass(null);
    setSelectedSection(null);
    setStudents([]);
    setSelectedStudent(null);
    setError(null);
    await loadClasses(id);
    updateUrl();
  };

  const handleClassChange = async (id: string) => {
    if (!selectedExam) return;
    setSelectedClass(id);
    setSelectedSection(null);
    setStudents([]);
    setSelectedStudent(null);
    setError(null);
    await loadSections(selectedExam, id);
    updateUrl();
  };

  const handleSectionChange = async (id: string) => {
    if (!selectedExam || !selectedClass) return;
    setSelectedSection(id);
    setStudents([]);
    setSelectedStudent(null);
    setError(null);
    setLoading(true);
    await loadStudents(selectedExam, selectedClass, id);
    updateUrl();
  };

  const handleSelectStudent = async (student: PublicStudentResult) => {
    setSelectedStudent(null);
    setLoading(true);
    setError(null);
    try {
      setSelectedStudent(student);
    } finally {
      setLoading(false);
    }
    updateUrl(student.id);
  };

  const updateUrl = (studentId?: string) => {
    const params = new URLSearchParams();
    if (selectedSession) params.set("session", selectedSession);
    if (selectedExam) params.set("examination", selectedExam);
    if (selectedClass) params.set("class", selectedClass);
    if (selectedSection) params.set("section", selectedSection);
    if (studentId) params.set("student", studentId);
    router.replace(`/results?${params.toString()}`, { scroll: false });
  };

  useEffect(() => {
    let ignore = false;
    async function load() {
      try {
        const { sessions, error, school } = await getPublishedSessionsPublic();
        if (!ignore) {
          if (error) setError(error);
          if (school) setSchoolName(school.name || "Govt. High School 82/6-R Sahiwal");
          setSessions(sessions || []);
          if (urlSession) {
            const sessionExists = (sessions || []).some((s) => s.id === urlSession);
            if (sessionExists) setSelectedSession(urlSession);
            else setError("Invalid session link.");
          }
        }
      } catch {
        if (!ignore) setError("Failed to load sessions.");
      }
    }
    load();
    return () => { ignore = true; };
  }, [urlSession]);

  useEffect(() => {
    if (!selectedSession) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadExaminations(selectedSession);
  }, [selectedSession, loadExaminations]);

  useEffect(() => {
    if (!urlExam || examinations.length === 0 || selectedExam) return;
    const exam = examinations.find((e) => e.id === urlExam);
    if (exam) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSelectedExam(urlExam);
    } else if (examinations.length > 0) {
      setError("Invalid examination link.");
    }
  }, [urlExam, examinations, selectedExam]);

  useEffect(() => {
    if (!selectedExam) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadClasses(selectedExam);
  }, [selectedExam, loadClasses]);

  useEffect(() => {
    if (!urlClass || classes.length === 0 || selectedClass) return;
    const cls = classes.find((c) => c.id === urlClass);
    if (cls) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSelectedClass(urlClass);
    }
  }, [urlClass, classes, selectedClass]);

  useEffect(() => {
    if (!selectedClass || !selectedExam) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadSections(selectedExam, selectedClass);
  }, [selectedClass, selectedExam, loadSections]);

  useEffect(() => {
    if (!urlSection || sections.length === 0 || selectedSection) return;
    const sec = sections.find((s) => s.id === urlSection);
    if (sec) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSelectedSection(urlSection);
    }
  }, [urlSection, sections, selectedSection]);

  useEffect(() => {
    if (!selectedSection || !selectedExam || !selectedClass) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadStudents(selectedExam, selectedClass, selectedSection);
  }, [selectedSection, selectedExam, selectedClass, loadStudents]);

  useEffect(() => {
    if (!urlStudent || students.length === 0 || selectedStudent) return;
    const st = students.find((s) => s.id === urlStudent);
    if (st) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSelectedStudent(st);
    }
  }, [urlStudent, students, selectedStudent]);

  if (loading && !selectedStudent) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-900">
        <div className="text-center p-8">
          <p className="text-sm text-muted-foreground">Loading published results...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      <header className="bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700">
        <div className="max-w-7xl mx-auto px-4 py-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="h-7 w-7 rounded-md bg-primary flex items-center justify-center">
                <span className="text-primary-foreground font-bold text-sm">S</span>
              </div>
              <div>
                <h1 className="text-xl font-bold text-gray-900 dark:text-white">
                  {schoolName}
                </h1>
                <p className="text-sm text-gray-600 dark:text-gray-400">
                  Published Examination Results
                </p>
              </div>
            </div>
            <Link
              href="/login"
              className="px-4 py-2 bg-primary text-primary-foreground rounded-lg text-sm font-medium hover:bg-primary/90 transition-colors"
            >
              Admin / Teacher Login
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 py-8 sm:px-6 lg:px-8">
        {error && (
          <div className="mb-6 p-4 rounded-md text-sm text-destructive bg-destructive/10 border border-destructive/20">
            {error}
          </div>
        )}

        {!selectedStudent && (
          <Card>
            <CardHeader>
              <CardTitle>Select Result</CardTitle>
              <CardDescription>
                Choose session, examination, class, section and student to view
                the published result card.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-3">
                <label className="text-sm font-medium text-gray-700 dark:text-gray-300">
                  Session
                </label>
                <select
                  value={selectedSession || ""}
                  onChange={(e) => handleSessionChange(e.target.value)}
                  className="block w-full border border-gray-300 dark:border-gray-600 rounded-md px-3 py-2 bg-white dark:bg-gray-800 text-gray-900 dark:text-white focus:ring-1 focus:ring-primary"
                >
                  <option value="">Select session</option>
                  {sessions.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              {selectedSession && (
                <div className="space-y-3">
                  <label className="text-sm font-medium text-gray-700 dark:text-gray-300">
                    Examination
                  </label>
                  <select
                    value={selectedExam || ""}
                    onChange={(e) => handleExamChange(e.target.value)}
                    className="block w-full border border-gray-300 dark:border-gray-600 rounded-md px-3 py-2 bg-white dark:bg-gray-800 text-gray-900 dark:text-white focus:ring-1 focus:ring-primary"
                  >
                    <option value="">Select examination</option>
                    {examinations.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.title}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {selectedExam && (
                <div className="space-y-3">
                  <label className="text-sm font-medium text-gray-700 dark:text-gray-300">
                    Class
                  </label>
                  <select
                    value={selectedClass || ""}
                    onChange={(e) => handleClassChange(e.target.value)}
                    className="block w-full border border-gray-300 dark:border-gray-600 rounded-md px-3 py-2 bg-white dark:bg-gray-800 text-gray-900 dark:text-white focus:ring-1 focus:ring-primary"
                  >
                    <option value="">Select class</option>
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {selectedClass && (
                <div className="space-y-3">
                  <label className="text-sm font-medium text-gray-700 dark:text-gray-300">
                    Section
                  </label>
                  <select
                    value={selectedSection || ""}
                    onChange={(e) => handleSectionChange(e.target.value)}
                    className="block w-full border border-gray-300 dark:border-gray-600 rounded-md px-3 py-2 bg-white dark:bg-gray-800 text-gray-900 dark:text-white focus:ring-1 focus:ring-primary"
                    disabled={loading}
                  >
                    <option value="">Select section</option>
                    {sections.map((sec) => (
                      <option key={sec.id} value={sec.id}>
                        {sec.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {allFiltersSelected && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between p-3 rounded-md bg-blue-50 border border-blue-200 dark:bg-blue-900/30 dark:border-blue-500/40">
                    <span className="text-sm text-blue-700 dark:text-blue-300 font-medium">
                      Shareable Results Link
                    </span>
                    <Button
                      onClick={copyResultsLink}
                      size="sm"
                      variant="outline"
                      className="text-blue-700 dark:text-blue-300 border-blue-300 dark:border-blue-500 hover:bg-blue-100 dark:hover:bg-blue-800/50"
                    >
                      Copy Link
                    </Button>
                  </div>
                  {copyMessage && (
                    <div className="text-xs text-green-600 dark:text-green-400">
                      {copyMessage}
                    </div>
                  )}
                </div>
              )}

              {selectedSection && (
                <div>
                  <label className="text-sm font-medium text-gray-700 dark:text-gray-300">
                    Student
                  </label>
                  {loading ? (
                    <p className="text-sm text-muted-foreground">Loading students...</p>
                  ) : students.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      No published students found for this selection.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                      {students.map((s) => (
                        <Button
                          key={s.id}
                          onClick={() => handleSelectStudent(s)}
                          variant="outline"
                          className="w-full text-left text-sm"
                        >
                          {s.roll_number || "-"} &nbsp;-&nbsp;
                          {s.student_name || "Unknown"}
                        </Button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {selectedStudent && (
          <>
            <Button
              onClick={() => setSelectedStudent(null)}
              variant="outline"
              className="mb-4"
            >
              ← Back to student list
            </Button>
            <ResultCard student={selectedStudent} schoolName={schoolName} />
          </>
        )}
      </main>

      <footer className="bg-white dark:bg-gray-800 border-t border-gray-200 dark:border-gray-700 mt-12">
        <div className="max-w-7xl mx-auto px-4 py-6 sm:px-6 lg:px-8 text-center">
          <p className="text-sm text-gray-600 dark:text-gray-400">
            &copy; {new Date().getFullYear()} {schoolName}. All rights reserved.
          </p>
        </div>
      </footer>
    </div>
  );
}
