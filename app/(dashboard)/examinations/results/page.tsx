"use client";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { createClient } from "@/lib/supabase/client";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { useState, useEffect } from "react";
import {
  getResultOverview,
} from "@/app/(dashboard)/actions/results/calculation";
import { getBulkReportCards, getStudentReportCard } from "@/app/(dashboard)/actions/results/report";
import { getSchoolInfo } from "@/lib/reports/school-info";
import { getReportSchoolInfo } from "@/app/(dashboard)/actions/settings/crud";
import {
  downloadBulkReportCardsPdf,
  downloadStudentReportCardPdf,
} from "@/lib/pdf/reportPdf";
import type {
  ResultOverview,
  ExaminationStudentResultSnapshot,
  ReportSchoolInfo,
} from "@/types/index";

interface FilterOptions {
  sessions: Array<{ id: string; name: string }>;
  classes: Array<{ id: string; name: string }>;
  sections: Array<{ id: string; name: string; class_id: string }>;
  examinations: Array<{ id: string; title: string; academic_session_id: string | null }>;
  subjects: Array<{ id: string; name: string }>;
  classSubjects: Array<{ class_id: string; subject_id: string; academic_session_id: string }>;
  examinationSubjects: Array<{ examination_id: string; subject_id: string }>;
}

async function getFilterOptions(): Promise<FilterOptions> {
  const supabase = createClient();
  if (!supabase) {
    return { sessions: [], classes: [], sections: [], examinations: [], subjects: [], classSubjects: [], examinationSubjects: [] };
  }

  const [sessionsRes, classesRes, sectionsRes, examsRes, subjectsRes, classSubjectsRes, examSubjectsRes] = await Promise.all([
    supabase.from("academic_sessions").select("id, name").eq("archived", false).order("name"),
    supabase.from("classes").select("id, name").eq("archived", false).order("name"),
    supabase.from("sections").select("id, name, class_id").eq("archived", false).order("name"),
    supabase.from("examinations").select("id, title, academic_session_id").order("title"),
    supabase.from("subjects").select("id, name").eq("archived", false).order("name"),
    supabase.from("class_subjects").select("class_id, subject_id, academic_session_id"),
    supabase.from("examination_subjects").select("examination_id, subject_id"),
  ]);

  return {
    sessions: ((sessionsRes.data || []) as Array<{ id: string; name: string }>),
    classes: ((classesRes.data || []) as Array<{ id: string; name: string }>),
    sections: ((sectionsRes.data || []) as Array<{ id: string; name: string; class_id: string }>),
    examinations: ((examsRes.data || []) as Array<{ id: string; title: string; academic_session_id: string | null }>),
    subjects: ((subjectsRes.data || []) as Array<{ id: string; name: string }>),
    classSubjects: ((classSubjectsRes.data || []) as Array<{ class_id: string; subject_id: string; academic_session_id: string }>),
    examinationSubjects: ((examSubjectsRes.data || []) as Array<{ examination_id: string; subject_id: string }>),
  };
}

const statusColor = (status: string) => {
  switch (status) {
    case "PASS": return "bg-green-50 text-green-800 border-green-200";
    case "FAIL": return "bg-red-50 text-red-800 border-red-200";
    case "ABSENT_ALL": return "bg-orange-50 text-orange-800 border-orange-200";
    case "INCOMPLETE": return "bg-amber-50 text-amber-800 border-amber-200";
    default: return "bg-muted text-muted-foreground border-border";
  }
};

export default function ResultOverviewPage() {
  const searchParams = useSearchParams();
  const examinationFilter = searchParams.get("examination") || "";
  const classFilter = searchParams.get("class") || "";
  const sectionFilter = searchParams.get("section") || "";
  const sessionFilter = searchParams.get("session") || "";
  const subjectFilter = searchParams.get("subject") || "";

  const [options, setOptions] = useState<FilterOptions>({
    sessions: [], classes: [], sections: [], examinations: [], subjects: [], classSubjects: [], examinationSubjects: [],
  });
  const [selectedSession, setSelectedSession] = useState(sessionFilter);
  const [selectedClass, setSelectedClass] = useState(classFilter);
  const [selectedSection, setSelectedSection] = useState(sectionFilter);
  const [selectedExamination, setSelectedExamination] = useState(examinationFilter);
  const [selectedSubject, setSelectedSubject] = useState(subjectFilter);
  const [overview, setOverview] = useState<ResultOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [isTeacher, setIsTeacher] = useState(false);

  useEffect(() => {
    let ignore = false;
    async function checkAdmin() {
      const supabase = createClient();
      if (!supabase) { if (!ignore) setIsAdmin(false); return; }
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { if (!ignore) setIsAdmin(false); return; }
      const { data: profile } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .single();
      if (!ignore) {
        setIsAdmin(profile?.role === "ADMIN");
        setIsTeacher(profile?.role === "TEACHER");
      }
    }
    checkAdmin();
    return () => { ignore = true; };
  }, []);

  useEffect(() => {
    if (isAdmin === null || (!isAdmin && !isTeacher)) return;
    let ignore = false;
    async function load() {
      try {
        const opts = await getFilterOptions();
        if (!ignore) setOptions(opts);

        const { overview: ov, error: err } = await getResultOverview({
          examination_id: examinationFilter || undefined,
          class_id: classFilter || undefined,
          section_id: sectionFilter || undefined,
          academic_session_id: sessionFilter || undefined,
          subject_id: subjectFilter || undefined,
        });
        if (!ignore) {
          if (err) {
            setError(err);
            setOverview(null);
          } else {
            setOverview(ov);
          }
        }
      } catch (err) {
        if (!ignore) {
          setError(err instanceof Error ? err.message : "Failed to load results.");
          setOverview(null);
        }
      } finally {
        if (!ignore) setLoading(false);
      }
    }
    load();
    return () => { ignore = true; };
  }, [examinationFilter, classFilter, sectionFilter, sessionFilter, subjectFilter, isAdmin, isTeacher]);

  const filteredClasses = selectedSession
    ? options.classes.filter((c) =>
        options.classSubjects.some(
          (cs) => cs.class_id === c.id && cs.academic_session_id === selectedSession,
        ),
      )
    : options.classes;

  const filteredSections = options.sections.filter(
    (s) => !selectedClass || s.class_id === selectedClass,
  );

  const filteredExaminations = selectedSession
    ? options.examinations.filter((e) => e.academic_session_id === selectedSession)
    : options.examinations;

  const filteredSubjects = (() => {
    let subjectIds: Set<string> | null = null;
    if (selectedExamination) {
      subjectIds = new Set(
        options.examinationSubjects
          .filter((es) => es.examination_id === selectedExamination)
          .map((es) => es.subject_id),
      );
    } else if (selectedClass && selectedSession) {
      subjectIds = new Set(
        options.classSubjects
          .filter(
            (cs) => cs.class_id === selectedClass && cs.academic_session_id === selectedSession,
          )
          .map((cs) => cs.subject_id),
      );
    } else if (selectedSession) {
      subjectIds = new Set(
        options.classSubjects
          .filter((cs) => cs.academic_session_id === selectedSession)
          .map((cs) => cs.subject_id),
      );
    }
    return subjectIds
      ? options.subjects.filter((s) => subjectIds!.has(s.id))
      : options.subjects;
  })();

  const handleSessionChange = (value: string) => {
    setSelectedSession(value);
    setSelectedClass("");
    setSelectedSection("");
    setSelectedExamination("");
    setSelectedSubject("");
  };

  const handleClassChange = (value: string) => {
    setSelectedClass(value);
    setSelectedSection("");
    setSelectedSubject("");
  };

  const handleExaminationChange = (value: string) => {
    setSelectedExamination(value);
    setSelectedSubject("");
  };

  const classNameById = new Map(options.classes.map((c) => [c.id, c.name]));
  const sectionNameById = new Map(options.sections.map((s) => [s.id, s.name]));

  const snapshotIds = overview ? [...new Set(overview.students.map((s) => s.snapshot_id))] : [];
  const [school, setSchool] = useState<ReportSchoolInfo>(() => getSchoolInfo());

  useEffect(() => {
    let ignore = false;
    getReportSchoolInfo()
      .then((info) => { if (!ignore) setSchool(info); })
      .catch(() => {});
    return () => { ignore = true; };
  }, []);

  async function handleStudentPdf(studentResultId: string) {
    const { data, error: err } = await getStudentReportCard(studentResultId);
    if (err || !data) { setError(err || "Failed to load report."); return; }
    downloadStudentReportCardPdf(data, school);
  }

  async function handleBulkPdf(snapshotId: string) {
    const { data, error: err } = await getBulkReportCards(snapshotId);
    if (err) { setError(err); return; }
    if (data.length === 0) { setError("No report cards available."); return; }
    downloadBulkReportCardsPdf(data, school);
  }

  const navigate = (path: string) => {
    window.location.href = path;
  };

  if (isAdmin === null) {
    return (
      <div className="space-y-6 p-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold">Result Overview</h1>
        </div>
        <div className="flex items-center justify-center p-8">
          <p className="text-sm text-muted-foreground">Loading results...</p>
        </div>
      </div>
    );
  }

  if (!isAdmin && !isTeacher) {
    return (
      <div className="space-y-6 p-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold">Result Overview</h1>
        </div>
        <div className="p-4 rounded-md text-sm text-destructive bg-destructive/10 border border-destructive/20">
          Access restricted to administrators.
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="space-y-6 p-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold">Result Overview</h1>
        </div>
        <div className="flex items-center justify-center p-8">
          <p className="text-sm text-muted-foreground">Loading results...</p>
        </div>
      </div>
    );
  }

  if (!overview) {
    return (
      <div className="space-y-6 p-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold">Result Overview</h1>
        </div>
        {error && (
          <div className="p-4 rounded-md text-sm text-destructive bg-destructive/10 border border-destructive/20">
            {error}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6 p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Result Overview</h1>
          <p className="text-muted-foreground">
            Published examination results summary.
          </p>
        </div>
        <Link href="/examinations/approval">
          <Button variant="outline">Back to Approval</Button>
        </Link>
      </div>

      {error && (
        <div className="p-4 rounded-md text-sm text-destructive bg-destructive/10 border border-destructive/20">
          {error}
        </div>
      )}

      <form method="get" action="/examinations/results" className="flex flex-wrap items-center gap-x-3 gap-y-3 w-full">
        <select id="session" name="session" aria-label="Session" value={selectedSession} onChange={(e) => handleSessionChange(e.target.value)} className="border-input bg-background rounded-md px-3 h-9 text-sm min-w-0 w-36 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring">
          <option value="">All Sessions</option>
          {options.sessions.map((s) => (
            <option key={s.id} value={s.id}>{s.name}</option>
          ))}
        </select>
        <select id="class" name="class" aria-label="Class" value={selectedClass} onChange={(e) => handleClassChange(e.target.value)} className="border-input bg-background rounded-md px-3 h-9 text-sm min-w-0 w-28 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring">
          <option value="">All Classes</option>
          {filteredClasses.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
        <select id="section" name="section" aria-label="Section" value={selectedSection} onChange={(e) => setSelectedSection(e.target.value)} className="border-input bg-background rounded-md px-3 h-9 text-sm min-w-0 w-28 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring">
          <option value="">All Sections</option>
          {filteredSections.map((s) => (
            <option key={s.id} value={s.id}>{s.name}</option>
          ))}
        </select>
        <select id="examination" name="examination" aria-label="Examination" value={selectedExamination} onChange={(e) => handleExaminationChange(e.target.value)} className="border-input bg-background rounded-md px-3 h-9 text-sm min-w-0 w-56 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring">
          <option value="">All Examinations</option>
          {filteredExaminations.map((e) => (
            <option key={e.id} value={e.id}>{e.title}</option>
          ))}
        </select>
        <select id="subject" name="subject" aria-label="Subject" value={selectedSubject} onChange={(e) => setSelectedSubject(e.target.value)} className="border-input bg-background rounded-md px-3 h-9 text-sm min-w-0 w-40 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring">
          <option value="">All Subjects</option>
          {filteredSubjects.map((s) => (
            <option key={s.id} value={s.id}>{s.name}</option>
          ))}
        </select>
        <Button type="submit">Filter</Button>
        <Button type="button" variant="outline" onClick={() => {
          navigate("/examinations/results");
        }}>Clear</Button>
      </form>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground">Total Students</p>
                <p className="text-2xl font-bold">{overview.total_students}</p>
              </div>
              <Badge variant="outline">Students</Badge>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground">Completed</p>
                <p className="text-2xl font-bold text-green-600">{overview.completed_results}</p>
              </div>
              <Badge variant="outline" className="bg-green-50 text-green-800 border-green-200">Complete</Badge>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground">Incomplete</p>
                <p className="text-2xl font-bold text-amber-600">{overview.incomplete_results}</p>
              </div>
              <Badge variant="outline" className="bg-amber-50 text-amber-800 border-amber-200">Pending</Badge>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground">Passed</p>
                <p className="text-2xl font-bold text-green-600">{overview.passed_students}</p>
              </div>
              <Badge variant="outline" className="bg-green-50 text-green-800 border-green-200">Pass</Badge>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground">Failed</p>
                <p className="text-2xl font-bold text-red-600">{overview.failed_students}</p>
              </div>
              <Badge variant="outline" className="bg-red-50 text-red-800 border-red-200">Fail</Badge>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground">Absent</p>
                <p className="text-2xl font-bold text-orange-600">{overview.absent_students}</p>
              </div>
              <Badge variant="outline" className="bg-orange-50 text-orange-800 border-orange-200">Absent</Badge>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground">Average Percentage</p>
                <p className="text-2xl font-bold">{overview.average_percentage !== null ? `${overview.average_percentage.toFixed(2)}%` : "-"}</p>
              </div>
              <Badge variant="outline">Average</Badge>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground">Highest Percentage</p>
                <p className="text-2xl font-bold text-green-600">{overview.highest_percentage !== null ? `${overview.highest_percentage.toFixed(2)}%` : "-"}</p>
              </div>
              <Badge variant="outline" className="bg-green-50 text-green-800 border-green-200">Highest</Badge>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground">Lowest Percentage</p>
                <p className="text-2xl font-bold text-red-600">{overview.lowest_percentage !== null ? `${overview.lowest_percentage.toFixed(2)}%` : "-"}</p>
              </div>
              <Badge variant="outline" className="bg-red-50 text-red-800 border-red-200">Lowest</Badge>
            </div>
          </CardContent>
        </Card>
      </div>

      {overview.subject_breakdown && overview.subject_breakdown.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Subject Breakdown</CardTitle>
            <CardDescription>Per-subject pass/fail/absent counts</CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Subject</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead className="text-right">Passed</TableHead>
                  <TableHead className="text-right">Failed</TableHead>
                  <TableHead className="text-right">Absent</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {overview.subject_breakdown.map((sb) => (
                  <TableRow key={sb.subject_name}>
                    <TableCell>{sb.subject_name}</TableCell>
                    <TableCell className="text-right">{sb.total}</TableCell>
                    <TableCell className="text-right text-green-700">{sb.passed}</TableCell>
                    <TableCell className="text-right text-red-700">{sb.failed}</TableCell>
                    <TableCell className="text-right text-amber-700">{sb.absent}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {overview.students.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Student Results</CardTitle>
            <CardDescription>
              {overview.students.length} student(s) with published results
            </CardDescription>
            {snapshotIds.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2 print:hidden">
                {snapshotIds.map((sid) => {
                  const first = overview.students.find((s) => s.snapshot_id === sid);
                  const label = first
                    ? `${classNameById.get(first.class_id) || "Class"} • ${sectionNameById.get(first.section_id) || "Section"}`
                    : "Class";
                  return (
                    <div key={sid} className="flex flex-wrap items-center gap-2">
                      <Link href={`/examinations/results/class-sheet?snapshot=${sid}`}>
                        <Button variant="outline" size="sm">Class Sheet ({label})</Button>
                      </Link>
                      <Button variant="outline" size="sm" onClick={() => handleBulkPdf(sid)}>
                        Bulk Report Cards PDF ({label})
                      </Button>
                    </div>
                  );
                })}
              </div>
            )}
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Student</TableHead>
                    <TableHead>Roll No.</TableHead>
                    <TableHead>Class • Section</TableHead>
                    <TableHead>Total</TableHead>
                    <TableHead>Percentage</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Rank</TableHead>
                    <TableHead>Report</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {overview.students.map((s: ExaminationStudentResultSnapshot) => (
                    <TableRow key={s.id} className="border-b border-border">
                      <TableCell className="font-medium">
                        {s.student_name || "-"}
                        {s.admission_number && (
                          <div className="text-xs text-muted-foreground">{s.admission_number}</div>
                        )}
                      </TableCell>
                      <TableCell>{s.roll_number || "-"}</TableCell>
                      <TableCell className="text-xs">{classNameById.get(s.class_id) || s.class_id.slice(0, 8)} • {sectionNameById.get(s.section_id) || s.section_id.slice(0, 8)}</TableCell>
                      <TableCell className="text-right">
                        {s.total_obtained_marks}/{s.total_maximum_marks}
                      </TableCell>
                      <TableCell className="text-right">
                        {s.overall_percentage !== null ? (
                          <span className="font-medium">{s.overall_percentage.toFixed(1)}%</span>
                        ) : (
                          <span className="text-muted-foreground">-</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge variant="secondary" className={statusColor(s.overall_result_status)}>
                          {s.overall_result_status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        {s.rank !== null ? (
                          <span className="font-medium">#{s.rank}</span>
                        ) : (
                          <span className="text-muted-foreground">-</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1 print:hidden">
                          <Link href={`/examinations/results/report-card/${s.id}`}>
                            <Button variant="outline" size="sm">View Report Card</Button>
                          </Link>
                          <Button variant="outline" size="sm" onClick={() => handleStudentPdf(s.id)}>
                            PDF
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}

      {overview.students.length === 0 && !error && (
        <div className="p-8 text-center text-muted-foreground">
          <p>No published results match the current filters.</p>
          <p className="text-sm">
            Results appear here after an ADMIN publishes them from the Approval Dashboard.
          </p>
        </div>
      )}
    </div>
  );
}
