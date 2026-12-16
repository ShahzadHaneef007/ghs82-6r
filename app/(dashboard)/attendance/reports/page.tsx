"use client";

import { useEffect, useState } from "react";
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
  downloadAbsenteeAttendancePdf,
  downloadClassSectionSummaryPdf,
  downloadClassWiseAttendancePdf,
  downloadDailyAttendancePdf,
  downloadMonthlyAttendancePdf,
  downloadPercentageAttendancePdf,
  downloadStudentHistoryAttendancePdf,
  type AbsenteePdfData,
  type DailyAttendancePdfData,
  type StudentHistoryPdfData,
  type SummaryPdfEntry,
} from "@/lib/pdf/attendanceReportPdf";
import { getSchoolInfo } from "@/lib/reports/school-info";
import { getReportSchoolInfo } from "@/app/(dashboard)/actions/settings/crud";

function optionLabel(options: Array<{ value: string; label: string }>, value: string): string | undefined {
  return value ? options.find((o) => o.value === value)?.label : undefined;
}

function useSchoolName(): string {
  const [schoolName, setSchoolName] = useState(() => getSchoolInfo().name);
  useEffect(() => {
    let ignore = false;
    getReportSchoolInfo()
      .then((info) => { if (!ignore) setSchoolName(info.name); })
      .catch(() => {});
    return () => { ignore = true; };
  }, []);
  return schoolName;
}

interface ReportRecord {
  id: string;
  student_id?: string;
  roll_number?: string | null;
  student_name?: string;
  father_name?: string | null;
  class_id?: string;
  section_id?: string | null;
  attendance_date?: string;
  status?: string;
  marked_by?: string;
  created_at?: string;
  [key: string]: unknown;
}

interface ReportSummary {
  student_id: string;
  roll_number: string | null;
  student_name: string;
  father_name: string | null;
  class_id: string;
  section_id: string | null;
  total: number;
  present: number;
  absent: number;
  leave: number;
  percentage: number;
  [key: string]: unknown;
}

interface ReportData {
  [key: string]: unknown;
  records?: ReportRecord[];
  summary?: ReportSummary[];
  total?: number;
  total_students?: number;
  grand_total?: number;
  grand_percentage?: number;
  total_absent?: number;
  present?: number;
  absent?: number;
  leave?: number;
  percentage?: number;
}

export default function AttendanceReportsPage() {
  const [view, setView] = useState<"daily" | "class-wise" | "student-history" | "monthly" | "absentee" | "percentage" | "class-section-summary">("daily");
  const tabLabels: Record<string, string> = {
    daily: "Daily Report",
    "class-wise": "Class-wise Report",
    "student-history": "Student History",
    monthly: "Monthly Summary",
    absentee: "Absentee List",
    percentage: "Attendance %",
    "class-section-summary": "Class-Section Summary",
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Attendance Reports</h1>
          <p className="text-muted-foreground">
            View and analyze attendance data across classes and students.
          </p>
        </div>
        <Link href="/attendance/register">
          <Button variant="outline">Back to Mark Attendance</Button>
        </Link>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Reports</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex gap-1 mb-4">
            {(["daily", "class-wise", "student-history", "monthly", "absentee", "percentage", "class-section-summary"] as const).map((v) => (
              <Button
                key={v}
                variant={view === v ? "default" : "outline"}
                size="sm"
                onClick={() => setView(v)}
              >
                {tabLabels[v]}
              </Button>
            ))}
          </div>

          {view === "daily" && <DailyReport />}
          {view === "class-wise" && <ClassWiseReport />}
          {view === "student-history" && <StudentHistoryReport />}
          {view === "monthly" && <MonthlyReport />}
          {view === "absentee" && <AbsenteeReport />}
          {view === "percentage" && <PercentageReport />}
          {view === "class-section-summary" && <ClassSectionSummaryReport />}
        </CardContent>
      </Card>
    </div>
  );
}

function DailyReport() {
  return (
    <div className="space-y-4">
      <DailyReportForm />
    </div>
  );
}

function ClassWiseReport() {
  return (
    <div className="space-y-4">
      <ClassWiseReportForm />
    </div>
  );
}

function StudentHistoryReport() {
  return (
    <div className="space-y-4">
      <StudentHistoryReportForm />
    </div>
  );
}

function MonthlyReport() {
  return (
    <div className="space-y-4">
      <MonthlyReportForm />
    </div>
  );
}

function AbsenteeReport() {
  return (
    <div className="space-y-4">
      <AbsenteeReportForm />
    </div>
  );
}

function PercentageReport() {
  return (
    <div className="space-y-4">
      <PercentageReportForm />
    </div>
  );
}

function ClassSectionSummaryReport() {
  return (
    <div className="space-y-4">
      <ClassSectionSummaryReportForm />
    </div>
  );
}

// ========== Daily Report Form ==========
function DailyReportForm() {
  const schoolName = useSchoolName();
  const [date, setDate] = useState("");
  const [sessionId, setSessionId] = useState("");
  const [classId, setClassId] = useState("");
  const [sectionId, setSectionId] = useState("");
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<ReportData | null>(null);
  const [error, setError] = useState("");

  const { sessions, classes } = useReportOptions();
  const sections = useReportSections(classId);

  async function fetchReport() {
    if (!date || !sessionId) return;
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ date, session_id: sessionId });
      if (classId) params.set("class_id", classId);
      if (sectionId) params.set("section_id", sectionId);

      const res = await fetch(`/api/attendance/reports/daily?${params.toString()}`);
      const result = await res.json();
      if (result.error) {
        setError(result.error);
      } else {
        setData(result);
      }
    } catch {
      setError("Failed to load report.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Daily Attendance Report</CardTitle>
        <CardDescription>View attendance for a specific date.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="space-y-2">
            <Label>Date</Label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="border-input bg-background hover:bg-accent/50 data-[state=open]:bg-accent border rounded-md px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            />
          </div>
          <div className="space-y-2">
            <Label>Session</Label>
            <select
              value={sessionId}
              onChange={(e) => setSessionId(e.target.value)}
              className="border-input bg-background hover:bg-accent/50 data-[state=open]:bg-accent border rounded-md px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              <option value="">Select session</option>
              {sessions.map((s) => (
                <option key={s.value} value={s.value}>{s.label}</option>
              ))}
            </select>
          </div>
          <div className="space-y-2">
            <Label>Class</Label>
            <select
              value={classId}
              onChange={(e) => setClassId(e.target.value)}
              className="border-input bg-background hover:bg-accent/50 data-[state=open]:bg-accent border rounded-md px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              <option value="">All classes</option>
            {classes.map((c) => (
              <option key={c.value} value={c.value}>{c.label}</option>
            ))}
            </select>
          </div>
          <div className="space-y-2">
            <Label>Section</Label>
            <select
              value={sectionId}
              onChange={(e) => setSectionId(e.target.value)}
              className="border-input bg-background hover:bg-accent/50 data-[state=open]:bg-accent border rounded-md px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              <option value="">All sections</option>
            {sections.map((s) => (
              <option key={s.value} value={s.value}>{s.label}</option>
            ))}
            </select>
          </div>
        </div>
        <Button onClick={fetchReport} disabled={loading || !date || !sessionId}>
          {loading ? "Loading..." : "Generate Report"}
        </Button>

        {error && (
          <div className="p-3 rounded-md text-sm text-destructive bg-destructive/10 border border-destructive/20">
            {error}
          </div>
        )}

        {data && (
          <>
          <div>
            <Button
              variant="outline"
              onClick={() =>
                downloadDailyAttendancePdf(data as unknown as DailyAttendancePdfData, {
                  date,
                  schoolName,
                  sessionLabel: optionLabel(sessions, sessionId),
                  classLabel: optionLabel(classes, classId),
                  sectionLabel: optionLabel(sections, sectionId),
                })
              }
            >
              Download PDF
            </Button>
          </div>
          <div className="grid grid-cols-4 gap-4 mb-4">
            <div className="p-3 bg-muted rounded-lg">
              <div className="text-xs font-medium text-muted-foreground">Total</div>
              <div className="text-lg font-bold">{data.total}</div>
            </div>
            <div className="p-3 bg-green-50 rounded-lg">
              <div className="text-xs font-medium text-green-700">Present</div>
              <div className="text-lg font-bold text-green-700">{data.present}</div>
            </div>
            <div className="p-3 bg-red-50 rounded-lg">
              <div className="text-xs font-medium text-red-700">Absent</div>
              <div className="text-lg font-bold text-red-700">{data.absent}</div>
            </div>
            <div className="p-3 bg-blue-50 rounded-lg">
              <div className="text-xs font-medium text-blue-700">Leave</div>
              <div className="text-lg font-bold text-blue-700">{data.leave}</div>
            </div>
          </div>
          <div className="p-3 bg-muted rounded-lg">
            <div className="text-xs font-medium text-muted-foreground">Attendance %</div>
            <div className="text-lg font-bold">{data.percentage}%</div>
          </div>
          {data.records && data.records.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-muted-foreground">
                    <th className="pb-2">Roll No.</th>
                    <th className="pb-2">Student Name</th>
                    <th className="pb-2">Father Name</th>
                    <th className="pb-2 text-center">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {(data.records || []).map((r: ReportRecord) => (
                    <tr key={r.id} className="border-b">
                      <td className="py-2">{r.roll_number || "-"}</td>
                      <td className="py-2 font-medium">{r.student_name}</td>
                      <td className="py-2">{r.father_name || "-"}</td>
                      <td className="py-2 text-center">
                        <span className={`px-2 py-1 rounded text-xs font-medium ${
                          r.status === "PRESENT"
                            ? "bg-green-100 text-green-700"
                            : r.status === "ABSENT"
                              ? "bg-red-100 text-red-700"
                              : "bg-blue-100 text-blue-700"
                        }`}>
                          {r.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          </>
        )}
      </CardContent>
    </Card>
  );
}

function Label({ children }: { children: React.ReactNode }) {
  return (
    <div className="text-xs font-medium text-muted-foreground mb-1">{children}</div>
  );
}

interface ReportOption {
  value: string;
  label: string;
}

function useReportOptions(): { sessions: ReportOption[]; classes: ReportOption[] } {
  const [sessions, setSessions] = useState<ReportOption[]>([]);
  const [classes, setClasses] = useState<ReportOption[]>([]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [sessionsRes, classesRes] = await Promise.all([
          fetch("/api/attendance/options/sessions").then((r) => r.json()),
          fetch("/api/attendance/options/classes").then((r) => r.json()),
        ]);
        if (cancelled) return;
        setSessions(Array.isArray(sessionsRes?.sessions) ? sessionsRes.sessions : []);
        setClasses(Array.isArray(classesRes?.classes) ? classesRes.classes : []);
      } catch {
        // Keep dropdowns empty; report generation still surfaces errors.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return { sessions, classes };
}

function useReportSections(classId: string): ReportOption[] {
  const [sections, setSections] = useState<ReportOption[]>([]);

  useEffect(() => {
    if (!classId) {
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/attendance/options/sections?class_id=${encodeURIComponent(classId)}`).then((r) => r.json());
        if (!cancelled) setSections(Array.isArray(res?.sections) ? res.sections : []);
      } catch {
        if (!cancelled) setSections([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [classId]);

  return classId ? sections : [];
}

// ========== Class-wise Report Form ==========
function ClassWiseReportForm() {
  const schoolName = useSchoolName();
  const [sessionId, setSessionId] = useState("");
  const [classId, setClassId] = useState("");
  const [sectionId, setSectionId] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<ReportData | null>(null);
  const [error, setError] = useState("");

  const { sessions, classes } = useReportOptions();
  const sections = useReportSections(classId);

  async function fetchReport() {
    if (!sessionId || !classId || !startDate || !endDate) return;
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({
        session_id: sessionId,
        class_id: classId,
        start_date: startDate,
        end_date: endDate,
      });
      if (sectionId) params.set("section_id", sectionId);

      const res = await fetch(`/api/attendance/reports/class-wise?${params.toString()}`);
      const result = await res.json();
      if (result.error) {
        setError(result.error);
      } else {
        setData(result);
      }
    } catch {
      setError("Failed to load report.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Class-wise Attendance Report</CardTitle>
        <CardDescription>View attendance summary for a class over a date range.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="space-y-2">
            <Label>Session</Label>
            <select value={sessionId} onChange={(e) => setSessionId(e.target.value)} className="border border-input bg-background rounded-md px-3 py-2 text-sm">
              <option value="">Select session</option>
              {sessions.map((s) => (
                <option key={s.value} value={s.value}>{s.label}</option>
              ))}
            </select>
          </div>
          <div className="space-y-2">
            <Label>Class</Label>
            <select value={classId} onChange={(e) => setClassId(e.target.value)} className="border border-input bg-background rounded-md px-3 py-2 text-sm">
              <option value="">Select class</option>
              {classes.map((c) => (
                <option key={c.value} value={c.value}>{c.label}</option>
              ))}
            </select>
          </div>
          <div className="space-y-2">
            <Label>Section</Label>
            <select value={sectionId} onChange={(e) => setSectionId(e.target.value)} className="border border-input bg-background rounded-md px-3 py-2 text-sm">
              <option value="">All sections</option>
            {sections.map((s) => (
              <option key={s.value} value={s.value}>{s.label}</option>
            ))}
            </select>
          </div>
          <div className="space-y-2">
            <Label>Start Date</Label>
            <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="border border-input bg-background rounded-md px-3 py-2 text-sm" />
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="space-y-2">
            <Label>End Date</Label>
            <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="border border-input bg-background rounded-md px-3 py-2 text-sm" />
          </div>
          <div className="space-y-2">
            <Button onClick={fetchReport} disabled={loading || !sessionId || !classId || !startDate || !endDate}>
              {loading ? "Loading..." : "Generate Report"}
            </Button>
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-md text-sm text-destructive bg-destructive/10 border border-destructive/20">
            {error}
          </div>
        )}

        {data && (
          <>
          <div>
            <Button
              variant="outline"
              onClick={() =>
                downloadClassWiseAttendancePdf((data.summary || []) as unknown as SummaryPdfEntry[], {
                  schoolName,
                  classLabel: optionLabel(classes, classId),
                  sectionLabel: optionLabel(sections, sectionId),
                  sessionLabel: optionLabel(sessions, sessionId),
                  startDate,
                  endDate,
                })
              }
            >
              Download PDF
            </Button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-muted-foreground">
                  <th className="pb-2">Roll No.</th>
                  <th className="pb-2">Student Name</th>
                  <th className="pb-2 text-center">Total</th>
                  <th className="pb-2 text-center">Present</th>
                  <th className="pb-2 text-center">Absent</th>
                  <th className="pb-2 text-center">Leave</th>
                  <th className="pb-2 text-center">%</th>
                </tr>
              </thead>
              <tbody>
                {(data.summary || []).map((s: ReportSummary) => (
                  <tr key={s.student_id} className="border-b">
                    <td className="py-2">{s.roll_number || "-"}</td>
                    <td className="py-2 font-medium">{s.student_name}</td>
                    <td className="py-2 text-center">{s.total}</td>
                    <td className="py-2 text-center">{s.present}</td>
                    <td className="py-2 text-center">{s.absent}</td>
                    <td className="py-2 text-center">{s.leave}</td>
                    <td className="py-2 text-center font-bold">{s.percentage}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}

// ========== Student History Report Form ==========
function StudentHistoryReportForm() {
  const schoolName = useSchoolName();
  const [studentId, setStudentId] = useState("");
  const [sessionId, setSessionId] = useState("");
  const [classId, setClassId] = useState("");
  const [sectionId, setSectionId] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<ReportData | null>(null);
  const [error, setError] = useState("");

  const { sessions, classes } = useReportOptions();
  const sections = useReportSections(classId);
  const [students, setStudents] = useState<Array<{ id: string; label: string }>>([]);

  useEffect(() => {
    if (!sessionId || !classId || !sectionId) {
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(
          `/api/attendance/options/students?session_id=${encodeURIComponent(sessionId)}&class_id=${encodeURIComponent(classId)}&section_id=${encodeURIComponent(sectionId)}`,
        );
        const result = await res.json();
        if (cancelled) return;
        if (result.error) {
          setStudents([]);
          setError(result.error);
          return;
        }
        setStudents(
          (Array.isArray(result.students) ? result.students : []).map(
            (s: { value: string; label: string }) => ({ id: s.value, label: s.label }),
          ),
        );
      } catch {
        if (!cancelled) setError("Failed to load students for the selected session.");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [sessionId, classId, sectionId]);

  async function fetchReport() {
    if (!studentId || !sessionId) return;
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ student_id: studentId, session_id: sessionId });
      if (startDate) params.set("start_date", startDate);
      if (endDate) params.set("end_date", endDate);

      const res = await fetch(`/api/attendance/reports/student-history?${params.toString()}`);
      const result = await res.json();
      if (result.error) {
        setError(result.error);
      } else {
        setData(result);
      }
    } catch {
      setError("Failed to load report.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Student Attendance History</CardTitle>
        <CardDescription>View attendance history for a specific student.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="space-y-2">
            <Label>Session</Label>
            <select value={sessionId} onChange={(e) => { setSessionId(e.target.value); setClassId(""); setSectionId(""); setStudentId(""); }} className="border border-input bg-background rounded-md px-3 py-2 text-sm">
              <option value="">Select session</option>
              {sessions.map((s) => (
                <option key={s.value} value={s.value}>{s.label}</option>
              ))}
            </select>
          </div>
          <div className="space-y-2">
            <Label>Class</Label>
            <select value={classId} onChange={(e) => { setClassId(e.target.value); setSectionId(""); setStudentId(""); }} disabled={!sessionId} className="border border-input bg-background rounded-md px-3 py-2 text-sm">
              <option value="">{sessionId ? "Select class" : "Select session first"}</option>
              {classes.map((c) => (
                <option key={c.value} value={c.value}>{c.label}</option>
              ))}
            </select>
          </div>
          <div className="space-y-2">
            <Label>Section</Label>
            <select value={sectionId} onChange={(e) => { setSectionId(e.target.value); setStudentId(""); }} disabled={!classId} className="border border-input bg-background rounded-md px-3 py-2 text-sm">
              <option value="">{classId ? "Select section" : "Select class first"}</option>
              {sections.map((s) => (
                <option key={s.value} value={s.value}>{s.label}</option>
              ))}
            </select>
          </div>
          <div className="space-y-2">
            <Label>Student</Label>
            <select
              value={studentId}
              onChange={(e) => setStudentId(e.target.value)}
              disabled={!sectionId}
              className="border border-input bg-background rounded-md px-3 py-2 text-sm"
            >
              <option value="">{sectionId ? "Select student" : "Select class & section first"}</option>
              {students.map((s) => (
                <option key={s.id} value={s.id}>{s.label}</option>
              ))}
            </select>
          </div>
          <div className="space-y-2">
            <Label>Start Date</Label>
            <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="border border-input bg-background rounded-md px-3 py-2 text-sm" />
          </div>
          <div className="space-y-2">
            <Label>End Date</Label>
            <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="border border-input bg-background rounded-md px-3 py-2 text-sm" />
          </div>
        </div>
        <Button onClick={fetchReport} disabled={loading || !studentId || !sessionId}>
          {loading ? "Loading..." : "Generate Report"}
        </Button>

        {error && (
          <div className="p-3 rounded-md text-sm text-destructive bg-destructive/10 border border-destructive/20">
            {error}
          </div>
        )}

        {data && (
          <>
          <div>
            <Button
              variant="outline"
              onClick={() =>
                downloadStudentHistoryAttendancePdf(data as unknown as StudentHistoryPdfData, {
                  schoolName,
                  studentLabel: students.find((s) => s.id === studentId)?.label,
                  sessionLabel: optionLabel(sessions, sessionId),
                  startDate: startDate || undefined,
                  endDate: endDate || undefined,
                })
              }
            >
              Download PDF
            </Button>
          </div>
          <div className="grid grid-cols-4 gap-4 mb-4">
            <div className="p-3 bg-muted rounded-lg">
              <div className="text-xs font-medium text-muted-foreground">Total Days</div>
              <div className="text-lg font-bold">{data.total}</div>
            </div>
            <div className="p-3 bg-green-50 rounded-lg">
              <div className="text-xs font-medium text-green-700">Present</div>
              <div className="text-lg font-bold text-green-700">{data.present}</div>
            </div>
            <div className="p-3 bg-red-50 rounded-lg">
              <div className="text-xs font-medium text-red-700">Absent</div>
              <div className="text-lg font-bold text-red-700">{data.absent}</div>
            </div>
            <div className="p-3 bg-blue-50 rounded-lg">
              <div className="text-xs font-medium text-blue-700">Leave</div>
              <div className="text-lg font-bold text-blue-700">{data.leave}</div>
            </div>
          </div>
          <div className="p-3 bg-muted rounded-lg">
            <div className="text-xs font-medium text-muted-foreground">Attendance %</div>
            <div className="text-lg font-bold">{data.percentage}%</div>
          </div>
          {data.records && data.records.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-muted-foreground">
                    <th className="pb-2">Date</th>
                    <th className="pb-2 text-center">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {(data.records || []).map((r: ReportRecord) => (
                    <tr key={r.id} className="border-b">
                      <td className="py-2">{r.attendance_date}</td>
                      <td className="py-2 text-center">
                        <span className={`px-2 py-1 rounded text-xs font-medium ${
                          r.status === "PRESENT"
                            ? "bg-green-100 text-green-700"
                            : r.status === "ABSENT"
                              ? "bg-red-100 text-red-700"
                              : "bg-blue-100 text-blue-700"
                        }`}>
                          {r.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          </>
        )}
      </CardContent>
    </Card>
  );
}

// ========== Monthly Report Form ==========
function MonthlyReportForm() {
  const schoolName = useSchoolName();
  const [month, setMonth] = useState("");
  const [sessionId, setSessionId] = useState("");
  const [classId, setClassId] = useState("");
  const [sectionId, setSectionId] = useState("");
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<ReportData | null>(null);
  const [error, setError] = useState("");

  const { sessions, classes } = useReportOptions();
  const sections = useReportSections(classId);

  async function fetchReport() {
    if (!month || !sessionId) return;
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ month, session_id: sessionId });
      if (classId) params.set("class_id", classId);
      if (sectionId) params.set("section_id", sectionId);

      const res = await fetch(`/api/attendance/reports/monthly?${params.toString()}`);
      const result = await res.json();
      if (result.error) {
        setError(result.error);
      } else {
        setData(result);
      }
    } catch {
      setError("Failed to load report.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Monthly Attendance Summary</CardTitle>
        <CardDescription>View monthly attendance summary for students.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="space-y-2">
            <Label>Month (YYYY-MM)</Label>
            <input
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="border border-input bg-background rounded-md px-3 py-2 text-sm"
            />
          </div>
          <div className="space-y-2">
            <Label>Session</Label>
            <select value={sessionId} onChange={(e) => setSessionId(e.target.value)} className="border border-input bg-background rounded-md px-3 py-2 text-sm">
              <option value="">Select session</option>
              {sessions.map((s) => (
                <option key={s.value} value={s.value}>{s.label}</option>
              ))}
            </select>
          </div>
          <div className="space-y-2">
            <Label>Class</Label>
            <select value={classId} onChange={(e) => setClassId(e.target.value)} className="border border-input bg-background rounded-md px-3 py-2 text-sm">
              <option value="">All classes</option>
            {classes.map((c) => (
              <option key={c.value} value={c.value}>{c.label}</option>
            ))}
            </select>
          </div>
          <div className="space-y-2">
            <Label>Section</Label>
            <select value={sectionId} onChange={(e) => setSectionId(e.target.value)} className="border border-input bg-background rounded-md px-3 py-2 text-sm">
              <option value="">All sections</option>
            {sections.map((s) => (
              <option key={s.value} value={s.value}>{s.label}</option>
            ))}
            </select>
          </div>
        </div>
        <Button onClick={fetchReport} disabled={loading || !month || !sessionId}>
          {loading ? "Loading..." : "Generate Report"}
        </Button>

        {error && (
          <div className="p-3 rounded-md text-sm text-destructive bg-destructive/10 border border-destructive/20">
            {error}
          </div>
        )}

        {data && (
          <>
          <div>
            <Button
              variant="outline"
              onClick={() =>
                downloadMonthlyAttendancePdf(data as unknown as { total_students: number; grand_total: number; grand_percentage: number; summary: SummaryPdfEntry[] }, {
                  month,
                  schoolName,
                  sessionLabel: optionLabel(sessions, sessionId),
                  classLabel: optionLabel(classes, classId),
                  sectionLabel: optionLabel(sections, sectionId),
                })
              }
            >
              Download PDF
            </Button>
          </div>
          <div className="grid grid-cols-3 gap-4 mb-4">
            <div className="p-3 bg-muted rounded-lg">
              <div className="text-xs font-medium text-muted-foreground">Students</div>
              <div className="text-lg font-bold">{data.total_students}</div>
            </div>
            <div className="p-3 bg-green-50 rounded-lg">
              <div className="text-xs font-medium text-green-700">Grand Total Days</div>
              <div className="text-lg font-bold text-green-700">{data.grand_total}</div>
            </div>
            <div className="p-3 bg-blue-50 rounded-lg">
              <div className="text-xs font-medium text-blue-700">Overall %</div>
              <div className="text-lg font-bold text-blue-700">{data.grand_percentage}%</div>
            </div>
          </div>
          {data.summary && data.summary.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-muted-foreground">
                    <th className="pb-2">Roll No.</th>
                    <th className="pb-2">Student Name</th>
                    <th className="pb-2 text-center">Total</th>
                    <th className="pb-2 text-center">Present</th>
                    <th className="pb-2 text-center">Absent</th>
                    <th className="pb-2 text-center">Leave</th>
                    <th className="pb-2 text-center">%</th>
                  </tr>
                </thead>
                <tbody>
                  {(data.summary || []).map((s: ReportSummary) => (
                    <tr key={s.student_id} className="border-b">
                      <td className="py-2">{s.roll_number || "-"}</td>
                      <td className="py-2 font-medium">{s.student_name}</td>
                      <td className="py-2 text-center">{s.total}</td>
                      <td className="py-2 text-center">{s.present}</td>
                      <td className="py-2 text-center">{s.absent}</td>
                      <td className="py-2 text-center">{s.leave}</td>
                      <td className="py-2 text-center font-bold">{s.percentage}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          </>
        )}
      </CardContent>
    </Card>
  );
}

// ========== Absentee Report Form ==========
function AbsenteeReportForm() {
  const schoolName = useSchoolName();
  const [date, setDate] = useState("");
  const [sessionId, setSessionId] = useState("");
  const [classId, setClassId] = useState("");
  const [sectionId, setSectionId] = useState("");
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<ReportData | null>(null);
  const [error, setError] = useState("");

  const { sessions, classes } = useReportOptions();
  const sections = useReportSections(classId);

  async function fetchReport() {
    if (!date || !sessionId) return;
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ date, session_id: sessionId });
      if (classId) params.set("class_id", classId);
      if (sectionId) params.set("section_id", sectionId);

      const res = await fetch(`/api/attendance/reports/absentee?${params.toString()}`);
      const result = await res.json();
      if (result.error) {
        setError(result.error);
      } else {
        setData(result);
      }
    } catch {
      setError("Failed to load report.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Absentee List</CardTitle>
        <CardDescription>View list of absent students for a specific date.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="space-y-2">
            <Label>Date</Label>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="border border-input bg-background rounded-md px-3 py-2 text-sm" />
          </div>
          <div className="space-y-2">
            <Label>Session</Label>
            <select value={sessionId} onChange={(e) => setSessionId(e.target.value)} className="border border-input bg-background rounded-md px-3 py-2 text-sm">
              <option value="">Select session</option>
              {sessions.map((s) => (
                <option key={s.value} value={s.value}>{s.label}</option>
              ))}
            </select>
          </div>
          <div className="space-y-2">
            <Label>Class</Label>
            <select value={classId} onChange={(e) => setClassId(e.target.value)} className="border border-input bg-background rounded-md px-3 py-2 text-sm">
              <option value="">All classes</option>
            {classes.map((c) => (
              <option key={c.value} value={c.value}>{c.label}</option>
            ))}
            </select>
          </div>
          <div className="space-y-2">
            <Label>Section</Label>
            <select value={sectionId} onChange={(e) => setSectionId(e.target.value)} className="border border-input bg-background rounded-md px-3 py-2 text-sm">
              <option value="">All sections</option>
            {sections.map((s) => (
              <option key={s.value} value={s.value}>{s.label}</option>
            ))}
            </select>
          </div>
        </div>
        <Button onClick={fetchReport} disabled={loading || !date || !sessionId}>
          {loading ? "Loading..." : "Generate Report"}
        </Button>

        {error && (
          <div className="p-3 rounded-md text-sm text-destructive bg-destructive/10 border border-destructive/20">
            {error}
          </div>
        )}

        {data && (
          <>
          <div>
            <Button
              variant="outline"
              onClick={() =>
                downloadAbsenteeAttendancePdf(data as unknown as AbsenteePdfData, {
                  date,
                  schoolName,
                  sessionLabel: optionLabel(sessions, sessionId),
                  classLabel: optionLabel(classes, classId),
                  sectionLabel: optionLabel(sections, sectionId),
                })
              }
            >
              Download PDF
            </Button>
          </div>
          <div className="p-3 bg-muted rounded-lg mb-4">
            <div className="text-xs font-medium text-muted-foreground">Total Absent</div>
            <div className="text-lg font-bold text-destructive">{data.total_absent}</div>
          </div>
          {data.records && data.records.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-muted-foreground">
                    <th className="pb-2">Roll No.</th>
                    <th className="pb-2">Student Name</th>
                    <th className="pb-2">Father Name</th>
                  </tr>
                </thead>
                <tbody>
                  {(data.records || []).map((r: ReportRecord) => (
                    <tr key={r.student_id} className="border-b">
                      <td className="py-2">{r.roll_number || "-"}</td>
                      <td className="py-2 font-medium">{r.student_name}</td>
                      <td className="py-2">{r.father_name || "-"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          </>
        )}
      </CardContent>
    </Card>
  );
}

// ========== Percentage Report Form ==========
function PercentageReportForm() {
  const schoolName = useSchoolName();
  const [sessionId, setSessionId] = useState("");
  const [classId, setClassId] = useState("");
  const [sectionId, setSectionId] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<ReportData | null>(null);
  const [error, setError] = useState("");

  const { sessions, classes } = useReportOptions();
  const sections = useReportSections(classId);

  async function fetchReport() {
    if (!sessionId || !startDate || !endDate) return;
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({
        session_id: sessionId,
        start_date: startDate,
        end_date: endDate,
      });
      if (classId) params.set("class_id", classId);
      if (sectionId) params.set("section_id", sectionId);

      const res = await fetch(`/api/attendance/reports/percentage?${params.toString()}`);
      const result = await res.json();
      if (result.error) {
        setError(result.error);
      } else {
        setData(result);
      }
    } catch {
      setError("Failed to load report.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Attendance Percentage</CardTitle>
        <CardDescription>View attendance percentage summary over a date range.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="space-y-2">
            <Label>Session</Label>
            <select value={sessionId} onChange={(e) => setSessionId(e.target.value)} className="border border-input bg-background rounded-md px-3 py-2 text-sm">
              <option value="">Select session</option>
              {sessions.map((s) => (
                <option key={s.value} value={s.value}>{s.label}</option>
              ))}
            </select>
          </div>
          <div className="space-y-2">
            <Label>Class</Label>
            <select value={classId} onChange={(e) => setClassId(e.target.value)} className="border border-input bg-background rounded-md px-3 py-2 text-sm">
              <option value="">All classes</option>
            {classes.map((c) => (
              <option key={c.value} value={c.value}>{c.label}</option>
            ))}
            </select>
          </div>
          <div className="space-y-2">
            <Label>Section</Label>
            <select value={sectionId} onChange={(e) => setSectionId(e.target.value)} className="border border-input bg-background rounded-md px-3 py-2 text-sm">
              <option value="">All sections</option>
            {sections.map((s) => (
              <option key={s.value} value={s.value}>{s.label}</option>
            ))}
            </select>
          </div>
          <div className="space-y-2">
            <Label>Start Date</Label>
            <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="border border-input bg-background rounded-md px-3 py-2 text-sm" />
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="space-y-2">
            <Label>End Date</Label>
            <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="border border-input bg-background rounded-md px-3 py-2 text-sm" />
          </div>
          <div className="space-y-2">
            <Button onClick={fetchReport} disabled={loading || !sessionId || !startDate || !endDate}>
              {loading ? "Loading..." : "Generate Report"}
            </Button>
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-md text-sm text-destructive bg-destructive/10 border border-destructive/20">
            {error}
          </div>
        )}

        {data && (
          <>
          <div>
            <Button
              variant="outline"
              onClick={() =>
                downloadPercentageAttendancePdf(data as unknown as { total_students: number; grand_total: number; grand_percentage: number; summary: SummaryPdfEntry[] }, {
                  schoolName,
                  sessionLabel: optionLabel(sessions, sessionId),
                  classLabel: optionLabel(classes, classId),
                  sectionLabel: optionLabel(sections, sectionId),
                  startDate,
                  endDate,
                })
              }
            >
              Download PDF
            </Button>
          </div>
          <div className="grid grid-cols-4 gap-4 mb-4">
            <div className="p-3 bg-muted rounded-lg">
              <div className="text-xs font-medium text-muted-foreground">Students</div>
              <div className="text-lg font-bold">{data.total_students}</div>
            </div>
            <div className="p-3 bg-green-50 rounded-lg">
              <div className="text-xs font-medium text-green-700">Grand Total Days</div>
              <div className="text-lg font-bold text-green-700">{data.grand_total}</div>
            </div>
            <div className="p-3 bg-blue-50 rounded-lg">
              <div className="text-xs font-medium text-blue-700">Overall %</div>
              <div className="text-lg font-bold text-blue-700">{data.grand_percentage}%</div>
            </div>
          </div>
          {data.summary && data.summary.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-muted-foreground">
                    <th className="pb-2">Roll No.</th>
                    <th className="pb-2">Student Name</th>
                    <th className="pb-2 text-center">Total</th>
                    <th className="pb-2 text-center">Present</th>
                    <th className="pb-2 text-center">%</th>
                  </tr>
                </thead>
                <tbody>
                  {(data.summary || []).map((s: ReportSummary) => (
                    <tr key={s.student_id} className="border-b">
                      <td className="py-2">{s.roll_number || "-"}</td>
                      <td className="py-2 font-medium">{s.student_name}</td>
                      <td className="py-2 text-center">{s.total}</td>
                      <td className="py-2 text-center">{s.present}</td>
                      <td className="py-2 text-center font-bold">{s.percentage}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          </>
        )}
      </CardContent>
    </Card>
  );
}

// ========== Class-Section Summary Report Form ==========
interface ClassSectionSummaryEntry {
  class_id: string;
  class_name: string;
  section_id: string;
  section_name: string;
  total_students: number;
  present: number;
  absent: number;
  leave: number;
}

function ClassSectionSummaryReportForm() {
  const schoolName = useSchoolName();
  const [date, setDate] = useState("");
  const [sessionId, setSessionId] = useState("");
  const [loading, setLoading] = useState(false);
  const [summary, setSummary] = useState<ClassSectionSummaryEntry[] | null>(null);
  const [totals, setTotals] = useState<{ total_students: number; present: number; absent: number; leave: number } | null>(null);
  const [error, setError] = useState("");

  const { sessions } = useReportOptions();

  async function fetchReport() {
    if (!date || !sessionId) return;
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ date, session_id: sessionId });
      const res = await fetch(`/api/attendance/reports/class-section-summary?${params.toString()}`);
      const result = await res.json();
      if (result.error) {
        setError(result.error);
        setSummary(null);
        setTotals(null);
      } else {
        setSummary(Array.isArray(result.summary) ? result.summary : []);
        setTotals(result.totals || null);
      }
    } catch {
      setError("Failed to load report.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Class-Section Attendance Summary</CardTitle>
        <CardDescription>
          Students, present, leave, and absent per class-section for a date, with totals at the end.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="space-y-2">
            <Label>Date</Label>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="border border-input bg-background rounded-md px-3 py-2 text-sm" />
          </div>
          <div className="space-y-2">
            <Label>Session</Label>
            <select value={sessionId} onChange={(e) => setSessionId(e.target.value)} className="border border-input bg-background rounded-md px-3 py-2 text-sm">
              <option value="">Select session</option>
              {sessions.map((s) => (
                <option key={s.value} value={s.value}>{s.label}</option>
              ))}
            </select>
          </div>
          <div className="space-y-2">
            <Button onClick={fetchReport} disabled={loading || !date || !sessionId}>
              {loading ? "Loading..." : "Generate Report"}
            </Button>
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-md text-sm text-destructive bg-destructive/10 border border-destructive/20">
            {error}
          </div>
        )}

        {summary && totals && (
          <>
          <div>
            <Button
              variant="outline"
              onClick={() =>
                downloadClassSectionSummaryPdf(
                  { summary, totals },
                  { date, schoolName, sessionLabel: optionLabel(sessions, sessionId) },
                )
              }
            >
              Download PDF
            </Button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-muted-foreground">
                  <th className="pb-2">Class</th>
                  <th className="pb-2">Section</th>
                  <th className="pb-2 text-center">Students</th>
                  <th className="pb-2 text-center">Present</th>
                  <th className="pb-2 text-center">Leave</th>
                  <th className="pb-2 text-center">Absent</th>
                </tr>
              </thead>
              <tbody>
                {summary.map((r) => (
                  <tr key={`${r.class_id}:${r.section_id}`} className="border-b">
                    <td className="py-2 font-medium">{r.class_name}</td>
                    <td className="py-2">{r.section_name}</td>
                    <td className="py-2 text-center">{r.total_students}</td>
                    <td className="py-2 text-center">{r.present}</td>
                    <td className="py-2 text-center">{r.leave}</td>
                    <td className="py-2 text-center">{r.absent}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 font-bold">
                  <td className="py-2" colSpan={2}>Total</td>
                  <td className="py-2 text-center">{totals.total_students}</td>
                  <td className="py-2 text-center">{totals.present}</td>
                  <td className="py-2 text-center">{totals.leave}</td>
                  <td className="py-2 text-center">{totals.absent}</td>
                </tr>
              </tfoot>
            </table>
          </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
