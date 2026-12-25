"use client";

import { useParams, useRouter } from "next/navigation";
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
import { StudentResultModal } from "../../../../components/student-result-modal";

export default function DirectResultsPage() {
  const params = useParams();
  const router = useRouter();
  const sessionId = params.sessionId as string | undefined;
  const examinationId = params.examinationId as string | undefined;
  const classId = params.classId as string | undefined;
  const sectionId = params.sectionId as string | undefined;

  const [schoolName, setSchoolName] = useState<string>("Govt. High School 82/6-R Sahiwal");
  const [session, setSession] = useState<PublicSession | null>(null);
  const [examination, setExamination] = useState<PublicExamination | null>(null);
  const [cls, setClass] = useState<PublicClass | null>(null);
  const [section, setSection] = useState<PublicSection | null>(null);
  const [students, setStudents] = useState<PublicStudentResult[]>([]);
  const [selectedStudent, setSelectedStudent] = useState<PublicStudentResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [unpublished, setUnpublished] = useState(false);

  const loadContext = useCallback(async () => {
    if (!sessionId || !examinationId || !classId || !sectionId) {
      setNotFound(true);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      // Load sessions and school info
      const { sessions: allSessions, error: sessionsError, school } = await getPublishedSessionsPublic();
      if (sessionsError) {
        setError(sessionsError);
        setLoading(false);
        return;
      }
      if (school) setSchoolName(school.name || "Govt. High School 82/6-R Sahiwal");

      const foundSession = (allSessions || []).find((s) => s.id === sessionId);
      if (!foundSession) {
        setNotFound(true);
        setLoading(false);
        return;
      }
      setSession(foundSession);

      // Load examinations for this session
      const { examinations: allExams, error: examsError } = await getPublishedExaminationsForSession({
        academic_session_id: sessionId,
      });
      if (examsError) {
        setError(examsError);
        setLoading(false);
        return;
      }
      const foundExam = (allExams || []).find((e) => e.id === examinationId);
      if (!foundExam) {
        setNotFound(true);
        setLoading(false);
        return;
      }
      setExamination(foundExam);

      // Load classes for this examination
      const { classes: allClasses, error: classesError } = await getClassesForExamination({
        examination_id: examinationId,
      });
      if (classesError) {
        setError(classesError);
        setLoading(false);
        return;
      }
      const foundClass = (allClasses || []).find((c) => c.id === classId);
      if (!foundClass) {
        setNotFound(true);
        setLoading(false);
        return;
      }
      setClass(foundClass);

      // Load sections for this class + exam
      const { sections: allSections, error: sectionsError } = await getSectionsForClassAndExam({
        examination_id: examinationId,
        class_id: classId,
      });
      if (sectionsError) {
        setError(sectionsError);
        setLoading(false);
        return;
      }
      const foundSection = (allSections || []).find((s) => s.id === sectionId);
      if (!foundSection) {
        setNotFound(true);
        setLoading(false);
        return;
      }
      setSection(foundSection);

      // Load students for this section + exam
      const { students: loadedStudents, error: studentsError } =
        await getStudentsForSectionAndExam({
          examination_id: examinationId,
          class_id: classId,
          section_id: sectionId,
        });
      if (studentsError) {
        setError(studentsError);
        setLoading(false);
        return;
      }

      if (!loadedStudents || loadedStudents.length === 0) {
        setUnpublished(true);
      } else {
        setStudents(loadedStudents);
      }
    } catch {
      setError("Failed to load results.");
    } finally {
      setLoading(false);
    }
  }, [sessionId, examinationId, classId, sectionId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadContext();
  }, [loadContext]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-900">
        <div className="text-center p-8">
          <p className="text-sm text-muted-foreground">Loading results...</p>
        </div>
      </div>
    );
  }

  if (notFound) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-900">
        <div className="text-center p-8 max-w-sm">
          <Card>
            <CardHeader>
              <CardTitle>Invalid Link</CardTitle>
              <CardDescription>
                The result link you opened is invalid or the requested
                session, examination, class, or section could not be found.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button
                onClick={() => router.push("/results")}
                variant="outline"
                className="w-full"
              >
                Go to Results Page
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  if (unpublished) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-900">
        <div className="text-center p-8 max-w-sm">
          <Card>
            <CardHeader>
              <CardTitle>No Published Results</CardTitle>
              <CardDescription>
                No published results are available for this session,
                examination, class, and section combination.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button
                onClick={() => router.push("/results")}
                variant="outline"
                className="w-full"
              >
                Go to Results Page
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-900">
        <div className="text-center p-8 max-w-sm">
          <Card>
            <CardHeader>
              <CardTitle>Error</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-destructive">{error}</p>
              <Button
                onClick={() => router.push("/results")}
                variant="outline"
                className="w-full mt-4"
              >
                Go to Results Page
              </Button>
            </CardContent>
          </Card>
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
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-semibold text-gray-700 dark:text-gray-300">
              Result Details
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-sm">
              <div>
                <p className="text-xs text-muted-foreground">Session</p>
                <p className="text-gray-900 dark:text-white font-medium">{session?.name}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Examination</p>
                <p className="text-gray-900 dark:text-white font-medium">{examination?.title}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Class</p>
                <p className="text-gray-900 dark:text-white font-medium">{cls?.name}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Section</p>
                <p className="text-gray-900 dark:text-white font-medium">{section?.name}</p>
              </div>
            </div>
          </CardContent>
        </Card>

        {students.length === 0 ? (
          <div className="mt-6 text-center py-8">
            <p className="text-sm text-muted-foreground">
              No students found for this selection.
            </p>
          </div>
        ) : (
          <div className="mt-6">
            <h2 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-4">
              Students ({students.length})
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
              {students.map((s) => (
                <Button
                  key={s.id}
                  onClick={() => handleSelectStudent(s)}
                  variant="outline"
                  className="w-full text-left text-sm border-gray-300 dark:border-gray-600"
                >
                  {s.roll_number || "-"} &nbsp;-&nbsp;
                  {s.student_name || "Unknown"}
                </Button>
              ))}
            </div>
          </div>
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

  function handleSelectStudent(student: PublicStudentResult) {
    setSelectedStudent(student);
  }
}
