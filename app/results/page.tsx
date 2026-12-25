"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
import { StudentResultModal } from "./components/student-result-modal";

export default function PublicResultsPage() {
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
  };

  const handleExamChange = async (id: string) => {
    setSelectedExam(id);
    setSelectedClass(null);
    setSelectedSection(null);
    setStudents([]);
    setSelectedStudent(null);
    setError(null);
    await loadClasses(id);
  };

  const handleClassChange = async (id: string) => {
    if (!selectedExam) return;
    setSelectedClass(id);
    setSelectedSection(null);
    setStudents([]);
    setSelectedStudent(null);
    setError(null);
    await loadSections(selectedExam, id);
  };

  const handleSectionChange = async (id: string) => {
    if (!selectedExam || !selectedClass) return;
    setSelectedSection(id);
    setStudents([]);
    setSelectedStudent(null);
    setError(null);
    setLoading(true);
    await loadStudents(selectedExam, selectedClass, id);
  };

  const copyShareLink = async () => {
    if (!selectedSession || !selectedExam || !selectedClass || !selectedSection) return;
    const link = `${window.location.origin}/results/${selectedSession}/${selectedExam}/${selectedClass}/${selectedSection}`;
    try {
      await navigator.clipboard.writeText(link);
      setCopyMessage("Link copied to clipboard.");
      setTimeout(() => setCopyMessage(null), 3000);
    } catch {
      setCopyMessage("Failed to copy link.");
      setTimeout(() => setCopyMessage(null), 3000);
    }
  };

  const handleSelectStudent = (student: PublicStudentResult) => {
    setSelectedStudent(student);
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
        }
      } catch {
        if (!ignore) setError("Failed to load sessions.");
      }
    }
    load();
    return () => { ignore = true; };
  }, []);

  useEffect(() => {
    if (!selectedSession) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadExaminations(selectedSession);
  }, [selectedSession, loadExaminations]);

  useEffect(() => {
    if (!selectedExam) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadClasses(selectedExam);
  }, [selectedExam, loadClasses]);

  useEffect(() => {
    if (!selectedClass || !selectedExam) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadSections(selectedExam, selectedClass);
  }, [selectedClass, selectedExam, loadSections]);

  useEffect(() => {
    if (!selectedSection || !selectedExam || !selectedClass) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadStudents(selectedExam, selectedClass, selectedSection);
  }, [selectedSection, selectedExam, selectedClass, loadStudents]);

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

              {selectedSection && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between p-3 rounded-md bg-blue-50 border border-blue-200 dark:bg-blue-900/30 dark:border-blue-500/40">
                    <span className="text-sm text-blue-700 dark:text-blue-300 font-medium">
                      Copy Student Share Link
                    </span>
                    <Button
                      onClick={copyShareLink}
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
          <StudentResultModal
            student={selectedStudent}
            schoolName={schoolName}
            onClose={() => setSelectedStudent(null)}
          />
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
