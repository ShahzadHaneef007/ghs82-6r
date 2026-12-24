"use client";

import { useEffect, useRef, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import Link from "next/link";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  batchSaveMarks,
  submitMarks,
  getStudentsForMarkEntry,
  getMarksSummary,
  getMarksWorkflowStatus,
  type MarkEntryInput,
} from "@/app/(dashboard)/actions/marks/crud";
import {
  downloadMarksTemplate,
  importMarksFromCsv,
  type MarksCsvImportResult,
} from "@/app/(dashboard)/actions/marks/csv";
import { createClient } from "@/lib/supabase/client";

interface StudentMark {
  student_id: string;
  student_name: string;
  roll_number: string | null;
  father_name: string | null;
  obtained_marks: number | null;
  is_absent: boolean;
}

interface ExaminationSubject {
  id: string;
  examination_id: string;
  class_id: string;
  subject_id: string;
  maximum_marks: number;
  passing_marks: number;
  examination_title: string;
  session_name: string | null;
  class_name: string | null;
  section_name: string | null;
  subject_name: string | null;
}

interface FormValue {
  obtained_marks: number | null;
  is_absent: boolean;
}

export default function MarksEntryPage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const examinationSubjectId = params.examinationSubjectId as string;
  const fromApproval = searchParams.get("from") === "approval";
  const backHref = fromApproval ? "/examinations/approval" : "/examinations/my";

  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [students, setStudents] = useState<StudentMark[]>([]);
  const [examinationSubject, setExaminationSubject] = useState<ExaminationSubject | null>(null);
  const [summary, setSummary] = useState<{ totalStudents: number; marksEntered: number; marksPending: number } | null>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isAdmin, setIsAdmin] = useState(false);
  const [workflowStatus, setWorkflowStatus] = useState<{ mark_status: string | null; return_reason: string | null }>({
    mark_status: null,
    return_reason: null,
  });

  // Confirmation dialog for submission
  const [submitConfirmOpen, setSubmitConfirmOpen] = useState(false);

  // Local form state - preserves marks while navigating
  const [formData, setFormData] = useState<Record<string, FormValue>>({});

  // CSV import state
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [csvBusy, setCsvBusy] = useState<"idle" | "downloading" | "importing">("idle");
  const [csvResult, setCsvResult] = useState<MarksCsvImportResult | null>(null);
  const [csvError, setCsvError] = useState<string | null>(null);

  const currentStudent = students[currentIndex];
  const inputRef = useRef<HTMLInputElement>(null);

  const getStatusBadgeClass = (status: string) => {
    switch (status) {
      case "DRAFT": return "bg-amber-50 text-amber-800 border-amber-200";
      case "SUBMITTED": return "bg-blue-50 text-blue-800 border-blue-200";
      case "RETURNED": return "bg-orange-50 text-orange-800 border-orange-200";
      case "APPROVED": return "bg-green-50 text-green-800 border-green-200";
      case "PUBLISHED": return "bg-purple-50 text-purple-800 border-purple-200";
      default: return "bg-muted text-muted-foreground border-border";
    }
  };

  // Focus the marks input when the current student changes
  useEffect(() => {
    if (inputRef.current && document.visibilityState === "visible") {
      inputRef.current.focus();
    }
  }, [currentIndex]);

  useEffect(() => {
    let ignore = false;
    async function checkAdmin() {
      const supabase = createClient();
      if (!supabase) return;
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data: profile } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .single();
      if (!ignore) setIsAdmin(profile?.role === "ADMIN");
    }
    checkAdmin();
    return () => { ignore = true; };
  }, []);

  useEffect(() => {
    let ignore = false;
    async function load() {
      setLoading(true);
      setLoadError("");
      setError("");
      try {
        const { students: stds, error: err, examinationSubject: es } =
          await getStudentsForMarkEntry({ examinationSubjectId });
        if (!ignore) {
          if (err) {
            setLoadError(err);
            setLoading(false);
            return;
          }
          setStudents(stds || []);
          setExaminationSubject(es ? {
            id: es.id,
            examination_id: es.examination_id,
            class_id: es.class_id,
            subject_id: es.subject_id,
            maximum_marks: es.maximum_marks,
            passing_marks: es.passing_marks,
            examination_title: es.examination_title ?? "",
            session_name: es.session_name ?? "",
            class_name: es.class_name ?? "",
            section_name: es.section_name ?? "",
            subject_name: es.subject_name ?? "",
          } : null);

          const initialData: Record<string, FormValue> = {};
          (stds || []).forEach((s) => {
            initialData[s.student_id] = {
              obtained_marks: s.obtained_marks ?? null,
              is_absent: s.is_absent,
            };
          });
          setFormData(initialData);

          const { totalStudents, marksEntered, marksPending, error: summaryError } =
            await getMarksSummary({ examinationSubjectId });
          if (!summaryError) {
            setSummary({ totalStudents, marksEntered, marksPending });
          }

          // Load workflow status
          const { mark_status, return_reason, error: statusError } =
            await getMarksWorkflowStatus({ examinationSubjectId });
          if (!statusError) {
            setWorkflowStatus({ mark_status, return_reason });
          }
        }
      } catch (err) {
        if (!ignore) {
          setLoadError(err instanceof Error ? err.message : "Failed to load marks entry.");
        }
      } finally {
        if (!ignore) setLoading(false);
      }
    }
    load();
    return () => { ignore = true; };
  }, [examinationSubjectId]);

  const totalStudents = summary?.totalStudents ?? students.length;
  const marksEntered = summary?.marksEntered ?? 0;
  const marksPending = summary?.marksPending ?? totalStudents;

  const enteredCount = students.reduce((count, s) => {
    const fd = formData[s.student_id];
    if (fd && (fd.obtained_marks !== null || fd.is_absent)) return count + 1;
    return count;
  }, 0);

  function updateMark(studentId: string, field: keyof FormValue, value: number | null | boolean) {
    setFormData((prev) => ({
      ...prev,
      [studentId]: {
        ...prev[studentId],
        [field]: value,
      },
    }));
  }

  function goToNext() {
    if (currentIndex < students.length - 1) {
      setCurrentIndex(currentIndex + 1);
    }
  }

  function goToPrevious() {
    if (currentIndex > 0) {
      setCurrentIndex(currentIndex - 1);
    }
  }

  function handleMarksInput(value: string) {
    const val = value === "" ? null : parseInt(value);
    if (val !== null && (isNaN(val) || val < 0)) return;
    updateMark(currentStudent.student_id, "obtained_marks", val);
    if (val !== null) {
      updateMark(currentStudent.student_id, "is_absent", false);
    }
  }

  function toggleAbsent(checked: boolean) {
    updateMark(currentStudent.student_id, "is_absent", checked);
    if (checked) {
      updateMark(currentStudent.student_id, "obtained_marks", null);
    }
  }

  // CSV Template Download
  async function handleDownloadTemplate() {
    setCsvBusy("downloading");
    setCsvError(null);
    setCsvResult(null);
    try {
      const result = await downloadMarksTemplate(examinationSubjectId);
      if (!result.success || !result.csv || !result.filename) {
        setCsvError(result.error || "Failed to download template.");
        setCsvBusy("idle");
        return;
      }
      const blob = new Blob([result.csv], { type: "text/csv;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = result.filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success(`Template downloaded: ${result.filename}`);
    } catch (err) {
      setCsvError(err instanceof Error ? err.message : "Failed to download template.");
      toast.error("Failed to download template.");
    } finally {
      setCsvBusy("idle");
    }
  }

  // CSV Import
  async function handleImportCsv() {
    if (!csvFile) return;
    setCsvBusy("importing");
    setCsvError(null);
    setCsvResult(null);
    try {
      const result = await importMarksFromCsv(examinationSubjectId, csvFile);
      if (!result.success) {
        setCsvError(result.error || "Import failed.");
        if (result.rowErrors && result.rowErrors.length > 0) {
          setCsvError(
            `${result.error}\n${result.rowErrors
              .slice(0, 10)
              .map((e) => `Row ${e.row}: ${e.message}`)
              .join("\n")}`,
          );
        }
        toast.error(result.error || "Import failed.");
        setCsvBusy("idle");
        return;
      }
      setCsvResult(result);
      setCsvFile(null);
      toast.success(`Imported ${result.saved} mark(s).`);
      // Reload students and summary to reflect imported marks
      try {
        const { students: stds } = await getStudentsForMarkEntry({ examinationSubjectId });
        if (stds) {
          setStudents(stds);
          const initialData: Record<string, FormValue> = {};
          stds.forEach((s) => {
            initialData[s.student_id] = {
              obtained_marks: s.obtained_marks ?? null,
              is_absent: s.is_absent,
            };
          });
          setFormData(initialData);
        }
        const { totalStudents, marksEntered, marksPending, error: summaryError } =
          await getMarksSummary({ examinationSubjectId });
        if (!summaryError) {
          setSummary({ totalStudents, marksEntered, marksPending });
        }
      } catch {
        // ignore reload errors
      }
    } catch (err) {
      setCsvError(err instanceof Error ? err.message : "Failed to import CSV.");
      toast.error("Failed to import CSV.");
    } finally {
      setCsvBusy("idle");
    }
  }

  function isInvalidMark(studentId: string): boolean {
    const fd = formData[studentId];
    const max = examinationSubject?.maximum_marks;
    if (!fd || fd.is_absent || fd.obtained_marks === null || max === undefined) return false;
    return fd.obtained_marks < 0 || fd.obtained_marks > max;
  }

  function validateMarks(): string | null {
    const max = examinationSubject?.maximum_marks;
    if (max === undefined) return null;
    const offenders = students.filter((s) => isInvalidMark(s.student_id));
    if (offenders.length === 0) return null;
    const labels = offenders
      .map((s) => `${s.roll_number ? `Roll ${s.roll_number} ` : ""}${s.student_name} (${formData[s.student_id]?.obtained_marks} > ${max})`)
      .join(", ");
    const firstIdx = students.findIndex((s) => s.student_id === offenders[0].student_id);
    if (firstIdx >= 0) setCurrentIndex(firstIdx);
    return `Marks exceed the maximum of ${max} for: ${labels}. Please correct them — your other entered marks are kept.`;
  }

  async function handleSave() {
    setError("");
    if (students.length === 0) return;

    const validationError = validateMarks();
    if (validationError) {
      setError(validationError);
      toast.error("Some marks exceed the maximum. Please correct the highlighted entries.");
      return;
    }

    setSaving(true);
    try {
      const marksToSave: MarkEntryInput[] = students.map((s) => {
        const fd = formData[s.student_id];
        return {
          examination_subject_id: examinationSubjectId,
          student_id: s.student_id,
          obtained_marks: fd?.obtained_marks ?? null,
          is_absent: fd?.is_absent ?? false,
        };
      });

      const result = await batchSaveMarks(marksToSave);

      if (!result.success) {
        setError(result.error || "Failed to save marks.");
        toast.error(result.error || "Failed to save marks.");
        setSaving(false);
        return;
      }
      setError("");

      // Refresh summary after save
      const { totalStudents, marksEntered, marksPending, error: summaryError } =
        await getMarksSummary({ examinationSubjectId });
      if (!summaryError) {
        setSummary({ totalStudents, marksEntered, marksPending });
      }

      toast.success(`Marks saved for ${result.savedCount} student(s).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save marks.");
    } finally {
      setSaving(false);
    }
  }

  async function handleSubmitForReview() {
    setError("");
    const validationError = validateMarks();
    if (validationError) {
      setError(validationError);
      toast.error("Some marks exceed the maximum. Please correct the highlighted entries.");
      return;
    }
    if (workflowStatus.mark_status !== null && workflowStatus.mark_status !== "DRAFT" && workflowStatus.mark_status !== "RETURNED") {
      setError(`Cannot submit marks with status "${workflowStatus.mark_status}".`);
      return;
    }
    // Open confirmation dialog instead of submitting directly
    setSubmitConfirmOpen(true);
  }

  async function handleConfirmSubmit() {
    if (!submitConfirmOpen) return;
    setSubmitConfirmOpen(false);
    setSubmitting(true);
    try {
      const result = await submitMarks({
        examinationSubjectId,
        submittedBy: "", // resolved from auth in server action
      });
      if (!result.success) {
        setError(result.error || "Failed to submit marks.");
        setSubmitting(false);
        return;
      }
      const { mark_status, return_reason, error: statusError } =
        await getMarksWorkflowStatus({ examinationSubjectId });
      if (!statusError) {
        setWorkflowStatus({ mark_status, return_reason });
      }
      toast.success("Marks submitted successfully and are awaiting admin approval.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to submit marks.");
    } finally {
      setSubmitting(false);
    }
  }

  if (loading && students.length === 0) {
    return (
      <div className="space-y-6 p-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold">Marks Entry</h1>
          <Link href={backHref}>
            <Button variant="outline">Back</Button>
          </Link>
        </div>
        <div className="flex items-center justify-center p-8">
          <div className="flex flex-col items-center gap-2">
            <span className="animate-spin rounded-full h-6 w-6 border-b-2 border-primary"></span>
            <p className="text-sm text-muted-foreground">Loading students...</p>
          </div>
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="space-y-6 p-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold">Marks Entry</h1>
          <Link href={backHref}>
            <Button variant="outline">Back</Button>
          </Link>
        </div>
        <Card>
          <CardContent>{loadError}</CardContent>
        </Card>
      </div>
    );
  }

  if (!examinationSubject || students.length === 0) {
    return (
      <div className="space-y-6 p-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold">Marks Entry</h1>
          <Link href={backHref}>
            <Button variant="outline">Back</Button>
          </Link>
        </div>
        <Card>
          <CardContent>
            <p className="text-sm text-muted-foreground">No students found for this examination subject.</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const isMobile = typeof window !== "undefined" && window.innerWidth < 768;

  return (
    <div className="space-y-6 p-4 md:p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Marks Entry</h1>
          <p className="text-muted-foreground">
            {examinationSubject.examination_title} • {examinationSubject.subject_name || "Subject"}
          </p>
          {workflowStatus.return_reason && (
            <div className="p-3 bg-orange-50 border border-orange-200 rounded text-sm">
              <span className="font-semibold text-orange-800">Admin correction:</span>{" "}
              {workflowStatus.return_reason}
            </div>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href={backHref}>
            <Button variant="outline">Back</Button>
          </Link>
          {workflowStatus.mark_status === null || workflowStatus.mark_status === "DRAFT" || workflowStatus.mark_status === "RETURNED" ? (
            <>
              <Button
                onClick={handleSave}
                disabled={
                  saving ||
                  submitting ||
                  enteredCount === 0
                }
                className="ml-auto"
              >
                {saving ? "Saving..." : "Save Marks"}
              </Button>
              <Button
                onClick={handleSubmitForReview}
                disabled={submitting || enteredCount === 0}
                className="ml-auto bg-blue-600 hover:bg-blue-700"
              >
                {submitting ? "Submitting..." : "Submit for Approval"}
              </Button>
            </>
          ) : (
            <Button
              onClick={handleSave}
              disabled={
                saving ||
                (!isAdmin && (
                  workflowStatus.mark_status === "APPROVED" ||
                  workflowStatus.mark_status === "PUBLISHED" ||
                  workflowStatus.mark_status === "SUBMITTED"
                ))
              }
              className="ml-auto"
              title={isAdmin ? "ADMIN can complete/correct marks even after publication" : undefined}
            >
              {saving ? "Saving..." : "Save Marks"}
            </Button>
          )}
          {workflowStatus.mark_status && (
            <Badge variant="secondary" className={getStatusBadgeClass(workflowStatus.mark_status)}>
              {workflowStatus.mark_status}
            </Badge>
          )}
        </div>
      </div>

      {summary && (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <Card>
            <CardContent className="p-3">
              <p className="text-xs text-muted-foreground">Total Students</p>
              <p className="text-lg font-bold">{totalStudents}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-3">
              <p className="text-xs text-muted-foreground">Entered</p>
              <p className="text-lg font-bold text-green-600">{marksEntered}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-3">
              <p className="text-xs text-muted-foreground">Pending</p>
              <p className="text-lg font-bold text-amber-600">{marksPending}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-3">
              <p className="text-xs text-muted-foreground">Max Marks</p>
              <p className="text-lg font-bold">{examinationSubject.maximum_marks}</p>
            </CardContent>
          </Card>
        </div>
      )}

      <div className="space-y-4">
        {/* CSV Import Section */}
        <Card>
          <CardHeader>
            <CardTitle>CSV Import / Export</CardTitle>
            <CardDescription>
              Download a sample template with existing marks pre-filled,
              then import a CSV file to update marks in bulk.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <Button
                onClick={handleDownloadTemplate}
                disabled={csvBusy === "downloading"}
                variant="outline"
              >
                {csvBusy === "downloading" ? "Preparing..." : "Download Sample CSV"}
              </Button>

              <div className="flex-1">
                <label className="mb-1 block text-sm font-medium" htmlFor="csv-import-file">
                  CSV file
                </label>
                <Input
                  id="csv-import-file"
                  type="file"
                  accept=".csv,text/csv"
                  onChange={(event) => {
                    setCsvFile(event.target.files?.[0] || null);
                    setCsvError(null);
                    setCsvResult(null);
                  }}
                />
              </div>

              <Button
                onClick={handleImportCsv}
                disabled={!csvFile || csvBusy !== "idle"}
              >
                {csvBusy === "importing" ? "Importing..." : "Import CSV"}
              </Button>
            </div>

            {csvError && (
              <div className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive whitespace-pre-wrap">
                {csvError}
              </div>
            )}

            {csvResult && (
              <div className="rounded-md border border-green-300 bg-green-50 p-3 text-sm text-green-900">
                Import complete. Saved {csvResult.saved} mark(s).
                {csvResult.skipped && csvResult.skipped > 0 && (
                  <span> Skipped {csvResult.skipped} cell(s).</span>
                )}
                <br />
                Rows: {csvResult.totalRows} total, {csvResult.validRows} valid,
                {csvResult.invalidRows} with issues.
              </div>
            )}
          </CardContent>
        </Card>

        {isMobile ? (
          // Mobile: student cards with prev/next navigation
          <div className="space-y-3">
            <div className="flex items-center justify-between px-2">
              <Button
                variant="outline"
                size="sm"
                onClick={goToPrevious}
                disabled={currentIndex === 0}
              >
                ← Previous
              </Button>
              <span className="text-sm font-medium text-muted-foreground">
                {currentIndex + 1} of {students.length}
              </span>
              <Button
                variant="outline"
                size="sm"
                onClick={goToNext}
                disabled={currentIndex === students.length - 1}
              >
                Next →
              </Button>
            </div>

            {currentStudent && (
              <Card className="p-4">
                <CardHeader>
                  <CardTitle className="flex flex-col items-start justify-between gap-1">
                    <span>Roll: {currentStudent.roll_number || "-"}</span>
                    <span className="text-xs font-normal text-muted-foreground">
                      {currentStudent.is_absent ? "Absent" : currentStudent.obtained_marks !== null ? `Marks: ${currentStudent.obtained_marks}` : "Pending"}
                    </span>
                  </CardTitle>
                  <CardDescription>
                    {currentStudent.student_name}
                    {currentStudent.father_name ? ` • Father: ${currentStudent.father_name}` : ""}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="marks_input">Obtained Marks</Label>
                    <Input
                      id="marks_input"
                      type="number"
                      min="0"
                      max={examinationSubject.maximum_marks}
                      value={formData[currentStudent.student_id]?.obtained_marks ?? ""}
                      onChange={(e) => handleMarksInput(e.target.value)}
                      ref={inputRef}
                      disabled={formData[currentStudent.student_id]?.is_absent}
                      className={`w-full text-xl text-right font-mono ${isInvalidMark(currentStudent.student_id) ? "border-destructive bg-destructive/5" : ""}`}
                      placeholder="0"
                    />
                    <p className="text-xs text-muted-foreground">
                      Max: {examinationSubject.maximum_marks} • Pass: {examinationSubject.passing_marks}
                    </p>
                    {isInvalidMark(currentStudent.student_id) && (
                      <p className="text-xs text-destructive">
                        Marks cannot exceed the maximum of {examinationSubject.maximum_marks}.
                      </p>
                    )}
                  </div>
                  <div className="flex flex-col items-start gap-2">
                    <div className="flex items-center gap-3">
                      <input
                        type="checkbox"
                        checked={formData[currentStudent.student_id]?.is_absent ?? false}
                        onChange={(e) => toggleAbsent(e.target.checked)}
                        className="w-5 h-5"
                      />
                      <Label htmlFor="absent_toggle">Absent</Label>
                    </div>
                    <span className="text-xs text-muted-foreground">
                      {formData[currentStudent.student_id]?.obtained_marks !== null
                        ? `Scored: ${formData[currentStudent.student_id].obtained_marks}`
                        : formData[currentStudent.student_id]?.is_absent
                          ? "Marked absent"
                          : "Not yet entered"}
                    </span>
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        ) : (
          // Desktop: compact spreadsheet-style table
          <Card>
            <CardHeader>
              <CardTitle>Student Marks</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="border-b border-border">
                    <tr>
                      <th className="text-left pb-3 font-medium">Roll No.</th>
                      <th className="text-left pb-3 font-medium">Student Name</th>
                      <th className="text-left pb-3 font-medium">Father Name</th>
                      <th className="text-right pb-3 font-medium w-24">Obtained Marks</th>
                      <th className="text-center pb-3 font-medium w-16">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {students.map((student) => (
                      <tr
                        key={student.student_id}
                        className={`border-b border-border hover:bg-accent/50 ${currentStudent?.student_id === student.student_id ? "bg-muted/50" : ""}`}
                      >
                        <td className="py-3 font-medium">{student.roll_number || "-"}</td>
                        <td className="py-3">{student.student_name}</td>
                        <td className="py-3">{student.father_name || "-"}</td>
                        <td className="py-3 text-right">
                          <Input
                            type="number"
                            min="0"
                            max={examinationSubject.maximum_marks}
                            value={formData[student.student_id]?.obtained_marks ?? ""}
                            onChange={(e) => {
                              const val = e.target.value === "" ? null : parseInt(e.target.value);
                              updateMark(student.student_id, "obtained_marks", val);
                              if (val !== null) {
                                updateMark(student.student_id, "is_absent", false);
                              }
                            }}
                            disabled={formData[student.student_id]?.is_absent}
                            className={`w-full text-right ${isInvalidMark(student.student_id) ? "border-destructive bg-destructive/5" : ""}`}
                            placeholder="0"
                          />
                          {isInvalidMark(student.student_id) && (
                            <p className="mt-1 text-[10px] text-destructive">
                              Exceeds max {examinationSubject.maximum_marks}
                            </p>
                          )}
                        </td>
                        <td className="py-3 text-center">
                          <input
                            type="checkbox"
                            checked={formData[student.student_id]?.is_absent ?? false}
                            onChange={(e) => {
                              updateMark(student.student_id, "is_absent", e.target.checked);
                              if (e.target.checked) {
                                updateMark(student.student_id, "obtained_marks", null);
                              }
                            }}
                            className="w-4 h-4"
                          />
                          <span className="text-[10px] text-muted-foreground block">
                            {formData[student.student_id]?.is_absent ? "Absent" : formData[student.student_id]?.obtained_marks !== null ? "Entered" : "Pending"}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        )}
      </div>

      {error && (
        <div className="p-4 rounded-md text-sm text-destructive bg-destructive/10 border border-destructive/20">
          {error}
        </div>
      )}

      {/* Submission confirmation dialog */}
      <Dialog open={submitConfirmOpen} onOpenChange={setSubmitConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Submit Marks for Approval</DialogTitle>
            <DialogDescription>
              Once submitted, you will not be able to edit these marks until an administrator returns them for correction.
              All {students.length} student(s) must have marks entered before submission.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button onClick={() => setSubmitConfirmOpen(false)}>Cancel</Button>
            <Button
              onClick={handleConfirmSubmit}
              disabled={submitting || enteredCount === 0}
              className="bg-blue-600 hover:bg-blue-700"
            >
              {submitting ? "Submitting..." : "Confirm Submit"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
