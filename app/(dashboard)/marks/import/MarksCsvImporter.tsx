"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  type MarksCsvPlan,
  type MarksCsvRowIssue,
  type ResolvedMarksContext,
} from "@/lib/marks/marksCsvImport";
import type { MarksCsvSubjectScope } from "@/lib/marks/marksCsvContext";

interface MarksCsvImporterProps {
  examinationSubjectId?: string;
  scope?: MarksCsvSubjectScope | null;
  templateHref?: string;
}

interface PreviewResponse {
  success: boolean;
  plan?: MarksCsvPlan;
  context?: ResolvedMarksContext;
  recordedBy?: string;
  error?: string;
  candidates?: Array<{ id: string; label: string }>;
}

interface ImportResponse {
  success: boolean;
  saved?: number;
  skipped?: number;
  totalRows?: number;
  validRows?: number;
  invalidRows?: number;
  marksToSave?: number;
  error?: string;
}

function rowMessages(row: MarksCsvRowIssue): string[] {
  const messages = [...row.errors];
  for (const [subject, message] of Object.entries(row.cellErrors)) {
    messages.push(`${subject}: ${message}`);
  }
  return messages;
}

export default function MarksCsvImporter({
  examinationSubjectId,
  scope,
  templateHref,
}: MarksCsvImporterProps) {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [result, setResult] = useState<ImportResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"idle" | "previewing" | "importing">("idle");

  async function handlePreview() {
    if (!file) return;
    setBusy("previewing");
    setError(null);
    setResult(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      if (examinationSubjectId) {
        formData.append("examinationSubjectId", examinationSubjectId);
      }
      const res = await fetch("/api/marks/import/preview", {
        method: "POST",
        body: formData,
      });
      const data = (await res.json().catch(() => null)) as PreviewResponse | null;
      if (!res.ok || !data?.success) {
        setError(data?.error || `Preview failed (${res.status}).`);
        setPreview(null);
        return;
      }
      setPreview(data);
    } catch {
      setError("Failed to preview the CSV file.");
      setPreview(null);
    } finally {
      setBusy("idle");
    }
  }

  async function handleImport() {
    if (!file || !preview?.plan?.ok) return;
    setBusy("importing");
    setError(null);
    setResult(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      if (examinationSubjectId) {
        formData.append("examinationSubjectId", examinationSubjectId);
      }
      const res = await fetch("/api/marks/import", {
        method: "POST",
        body: formData,
      });
      const data = (await res.json().catch(() => null)) as ImportResponse | null;
      if (!res.ok || !data?.success) {
        setError(data?.error || `Import failed (${res.status}).`);
        return;
      }
      setResult(data);
      router.refresh();
    } catch {
      setError("Failed to import the CSV file.");
    } finally {
      setBusy("idle");
    }
  }

  function handleReset() {
    setFile(null);
    setPreview(null);
    setResult(null);
    setError(null);
  }

  const plan = preview?.plan ?? null;
  const canImport = !!plan?.ok && plan.validMarks.length > 0 && busy !== "importing";

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Import marks from a CSV file</CardTitle>
          <CardDescription>
            Upload one CSV per examination, class, and section. The file is validated
            first; nothing is saved until you press Import.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4 text-sm">
            <div>
              <p className="font-medium">Required columns</p>
              <p className="text-muted-foreground">
                Academic Session, Exam / Term, Class, Section, Roll Number, plus one
                column per subject.
              </p>
            </div>
            <div>
              <p className="font-medium">Marks values</p>
              <p className="text-muted-foreground">
                Number = obtained marks. A or Absent = absent. Blank = left pending
                (never zero, never overwrites existing marks).
              </p>
            </div>
            <div>
              <p className="font-medium">Max marks</p>
              <p className="text-muted-foreground">
                Comes from the examination setup; values above it are rejected.
              </p>
            </div>
            <div>
              <p className="font-medium">Teacher name</p>
              <p className="text-muted-foreground">
                Optional. Marks are recorded as the logged-in user; the CSV name is
                not used for authorization.
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex-1">
              <label className="mb-1 block text-sm font-medium" htmlFor="csv-file">
                CSV file
              </label>
              <Input
                id="csv-file"
                type="file"
                accept=".csv,text/csv"
                onChange={(event) => {
                  setFile(event.target.files?.[0] || null);
                  setPreview(null);
                  setResult(null);
                  setError(null);
                }}
              />
            </div>
            <Button
              onClick={handlePreview}
              disabled={!file || busy === "previewing" || busy === "importing"}
            >
              {busy === "previewing" ? "Previewing..." : "Preview"}
            </Button>
            <Button
              onClick={handleImport}
              disabled={!canImport}
            >
              {busy === "importing" ? "Importing..." : "Import"}
            </Button>
            <Button variant="outline" onClick={handleReset} disabled={busy !== "idle"}>
              Reset
            </Button>
            <Button variant="outline" asChild>
              <a href="/sample-marks.csv">Download sample</a>
            </Button>
            {templateHref && (
              <Button variant="outline" asChild>
                <a href={templateHref}>Download Template</a>
              </Button>
            )}
          </div>

          {error && (
            <div className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
              {error}
            </div>
          )}
        </CardContent>
      </Card>

      {scope && (
          <Card>
            <CardHeader>
              <CardTitle>Import scope</CardTitle>
              <CardDescription>
                This import is limited to the examination/class/section you
                selected. The CSV must match it; otherwise it is rejected before
                saving.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 text-sm">
              <div>
                <p className="text-muted-foreground">Examination</p>
                <p className="font-medium">
                  {scope.examination.title} ({scope.examination.type})
                </p>
              </div>
              <div>
                <p className="text-muted-foreground">Class / Section</p>
                <p className="font-medium">
                  {scope.class.name} / {scope.section.name}
                </p>
              </div>
              <div>
                <p className="text-muted-foreground">Subject</p>
                <p className="font-medium">{scope.subject.name}</p>
              </div>
            </CardContent>
          </Card>
        )}

        {plan?.ok && preview?.context && (
        <>
          <Card>
            <CardHeader>
              <CardTitle>Preview</CardTitle>
              <CardDescription>
                Review the resolved examination and every row before importing.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4 text-sm">
                <div>
                  <p className="text-muted-foreground">Academic Session</p>
                  <p className="font-medium">{preview.context.session.name}</p>
                </div>
                <div>
                  <p className="text-muted-foreground">Examination</p>
                  <p className="font-medium">
                    {preview.context.examination.title} ({preview.context.examination.type})
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground">Class / Section</p>
                  <p className="font-medium">
                    {preview.context.class.name} / {preview.context.section.name}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground">Recorded as</p>
                  <p className="font-medium">{preview.recordedBy || "—"}</p>
                </div>
              </div>

              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4 text-sm">
                <div>
                  <p className="text-muted-foreground">Data rows</p>
                  <p className="font-medium">{plan.summary.totalRows}</p>
                </div>
                <div>
                  <p className="text-muted-foreground">Valid rows</p>
                  <p className="font-medium">{plan.summary.validRows}</p>
                </div>
                <div>
                  <p className="text-muted-foreground">Marks to save</p>
                  <p className="font-medium">{plan.summary.marksToSave}</p>
                </div>
                <div>
                  <p className="text-muted-foreground">Absent / pending</p>
                  <p className="font-medium">
                    {plan.summary.absentCells} / {plan.summary.pendingCells}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground">Rows with issues</p>
                  <p className="font-medium">{plan.summary.invalidRows}</p>
                </div>
                <div>
                  <p className="text-muted-foreground">Cells skipped</p>
                  <p className="font-medium">{plan.summary.skippedCells}</p>
                </div>
                <div>
                  <p className="text-muted-foreground">Unmatched / duplicate rolls</p>
                  <p className="font-medium">
                    {plan.summary.unmatchedRolls} / {plan.summary.duplicateRolls}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground">Subjects</p>
                  <p className="font-medium">{plan.subjects.length}</p>
                </div>
              </div>

              {plan.summary.invalidRows > 0 && (
                <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
                  Rows with issues will still save their valid cells. Invalid cells
                  and unmatched rows are skipped. Fix the CSV if you need a clean import.
                </div>
              )}

              <div>
                <p className="mb-2 text-sm font-medium">Subjects</p>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-border text-left">
                        <th className="pb-2 pr-4 font-medium">Subject</th>
                        <th className="pb-2 pr-4 text-right font-medium">Max</th>
                        <th className="pb-2 pr-4 text-right font-medium">Pass</th>
                        <th className="pb-2 pr-4 font-medium">Status</th>
                        <th className="pb-2 font-medium">Authorized</th>
                      </tr>
                    </thead>
                    <tbody>
                      {plan.subjects.map((column) => (
                        <tr key={column.examinationSubjectId} className="border-b border-border">
                          <td className="py-2 pr-4">{column.name}</td>
                          <td className="py-2 pr-4 text-right">{column.maximumMarks}</td>
                          <td className="py-2 pr-4 text-right">{column.passingMarks}</td>
                          <td className="py-2 pr-4">{column.markStatus}</td>
                          <td className="py-2">
                            {column.authorized ? "Yes" : "No"}
                            {column.locked ? " (locked)" : ""}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div>
                <p className="mb-2 text-sm font-medium">Rows</p>
                <div className="max-h-[28rem] overflow-auto">
                  <table className="w-full text-sm">
                    <thead className="sticky top-0 bg-background">
                      <tr className="border-b border-border text-left">
                        <th className="pb-2 pr-4 font-medium">Row</th>
                        <th className="pb-2 pr-4 font-medium">Roll</th>
                        <th className="pb-2 pr-4 font-medium">Student</th>
                        <th className="pb-2 pr-4 text-right font-medium">Marks</th>
                        <th className="pb-2 pr-4 text-right font-medium">Absent</th>
                        <th className="pb-2 pr-4 text-right font-medium">Pending</th>
                        <th className="pb-2 font-medium">Issues</th>
                      </tr>
                    </thead>
                    <tbody>
                      {plan.rows.map((row) => {
                        const messages = rowMessages(row);
                        return (
                          <tr
                            key={`${row.rowNumber}-${row.rollNumber}`}
                            className="border-b border-border align-top"
                          >
                            <td className="py-2 pr-4">{row.rowNumber}</td>
                            <td className="py-2 pr-4">{row.rollNumber || "—"}</td>
                            <td className="py-2 pr-4">
                              {row.studentName || row.rollNumber || "—"}
                            </td>
                            <td className="py-2 pr-4 text-right">{row.marks}</td>
                            <td className="py-2 pr-4 text-right">{row.absent}</td>
                            <td className="py-2 pr-4 text-right">{row.pending}</td>
                            <td className="py-2">
                              {messages.length === 0 ? (
                                <span className="text-green-700">OK</span>
                              ) : (
                                <ul className="space-y-1 text-destructive">
                                  {messages.map((message, index) => (
                                    <li key={`${row.rowNumber}-${index}`}>{message}</li>
                                  ))}
                                </ul>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </CardContent>
          </Card>

          {result && (
            <Card>
              <CardHeader>
                <CardTitle>Import result</CardTitle>
              </CardHeader>
              <CardContent className="text-sm">
                <p>
                  Saved {result.saved} mark(s). Skipped {result.skipped} cell(s). Rows:{" "}
                  {result.totalRows} total, {result.validRows} valid, {result.invalidRows}{" "}
                  with issues.
                </p>
                {result.saved === 0 && (
                  <p className="mt-2 text-destructive">
                    No marks were saved. Correct the CSV and preview again.
                  </p>
                )}
              </CardContent>
            </Card>
          )}
        </>
      )}

      {plan && !plan.ok && (
        <Card>
          <CardHeader>
            <CardTitle>Cannot preview this file</CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-destructive">{plan.error}</CardContent>
        </Card>
      )}
    </div>
  );
}