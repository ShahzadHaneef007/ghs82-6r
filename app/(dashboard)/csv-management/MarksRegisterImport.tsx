"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { MarksCsvPlan } from "@/lib/marks/marksCsvImport";

interface PreviewResponse {
  success: boolean;
  plan?: MarksCsvPlan;
  context?: {
    session: { name: string };
    examination: { title: string; type: string; status: string };
    class: { name: string };
    section: { name: string };
  };
  recordedBy?: string;
  error?: string;
}

interface ImportResponse {
  success: boolean;
  saved?: number;
  skipped?: number;
  totalRows?: number;
  validRows?: number;
  invalidRows?: number;
  error?: string;
}

export function MarksRegisterImport() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<"upload" | "preview" | "result">("upload");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [result, setResult] = useState<ImportResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"idle" | "previewing" | "importing">("idle");

  function reset() {
    setFile(null);
    setPreview(null);
    setResult(null);
    setError(null);
    setBusy("idle");
    setStep("upload");
  }

  async function handlePreview() {
    if (!file) return;
    setBusy("previewing");
    setError(null);
    setResult(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("/api/marks/import/preview", { method: "POST", body: formData });
      const data = (await res.json().catch(() => null)) as PreviewResponse | null;
      if (!res.ok || !data?.success) {
        setError(data?.error || `Preview failed (${res.status}).`);
        setPreview(null);
        setStep("upload");
        return;
      }
      setPreview(data);
      setStep("preview");
    } catch {
      setError("Failed to preview the CSV file.");
      setPreview(null);
      setStep("upload");
    } finally {
      setBusy("idle");
    }
  }

  async function handleImport() {
    if (!file || !preview?.plan?.ok) return;
    setBusy("importing");
    setError(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("/api/marks/import", { method: "POST", body: formData });
      const data = (await res.json().catch(() => null)) as ImportResponse | null;
      if (!res.ok || !data?.success) {
        setError(data?.error || `Import failed (${res.status}).`);
        return;
      }
      setResult(data);
      setStep("result");
      router.refresh();
    } catch {
      setError("Failed to import the CSV file.");
    } finally {
      setBusy("idle");
    }
  }

  const plan = preview?.plan ?? null;
  const canImport = !!plan?.ok && plan.validMarks.length > 0 && busy !== "importing";

  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>
        Import Marks
      </Button>
      <Dialog open={open} onOpenChange={(o) => { if (!o) reset(); else setOpen(true); }}>
        <DialogContent className="sm:max-w-[860px] max-h-[90vh] overflow-y-auto">
          {step === "upload" && (
            <>
              <DialogHeader>
                <DialogTitle>Import Examination Marks</DialogTitle>
                <DialogDescription>
                  Wide-format CSV: one row per student with columns{" "}
                  <strong>Academic Session, Exam / Term, Class, Section, Roll Number</strong>{" "}
                  (plus optional Teacher Name / Student Name) and then <strong>one
                  column per subject</strong> using the exact subject names. Values: a
                  number = obtained marks, A/Absent = absent, blank = pending (never
                  zero, never overwrites existing marks). The download-sample link
                  shows the exact format. Preview first; nothing is saved until you
                  confirm.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4">
                <Input type="file" accept=".csv" onChange={(e) => setFile(e.target.files?.[0] || null)} />
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" size="sm" asChild>
                    <a href="/sample-marks.csv" download>Download Sample CSV</a>
                  </Button>
                  <Button onClick={handlePreview} disabled={!file || busy === "previewing"}>
                    {busy === "previewing" ? "Previewing..." : "Preview"}
                  </Button>
                  <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
                </div>
                {error && <p className="text-sm text-destructive">{error}</p>}
              </div>
            </>
          )}

          {step === "preview" && preview && plan && plan.ok && (
            <>
              <DialogHeader>
                <DialogTitle>Preview Import</DialogTitle>
                <DialogDescription>
                  {preview.context
                    ? `${preview.context.session.name} / ${preview.context.examination.title} / ${preview.context.class.name} ${preview.context.section.name}`
                    : "Resolved scope"}{" "}
                  — saved as {preview.recordedBy || "admin"}.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-3">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-sm">
                  <div><p className="text-muted-foreground">Data rows</p><p className="font-medium">{plan.summary.totalRows}</p></div>
                  <div><p className="text-muted-foreground">Valid rows</p><p className="font-medium">{plan.summary.validRows}</p></div>
                  <div><p className="text-muted-foreground">Marks to save</p><p className="font-medium">{plan.summary.marksToSave}</p></div>
                  <div><p className="text-muted-foreground">Absent / pending</p><p className="font-medium">{plan.summary.absentCells} / {plan.summary.pendingCells}</p></div>
                  <div><p className="text-muted-foreground">Rows with issues</p><p className="font-medium">{plan.summary.invalidRows}</p></div>
                  <div><p className="text-muted-foreground">Subjects</p><p className="font-medium">{plan.subjects.length}</p></div>
                </div>

                {plan.summary.invalidRows > 0 && (
                  <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
                    Rows with issues will still save their valid cells. Invalid cells
                    and unmatched rows are skipped.
                  </div>
                )}

                <div className="max-h-80 overflow-auto rounded border text-sm">
                  <table className="w-full">
                    <thead className="bg-muted sticky top-0">
                      <tr>
                        <th className="p-2 text-left">Row</th>
                        <th className="p-2 text-left">Roll</th>
                        <th className="p-2 text-left">Student</th>
                        <th className="p-2 text-right">Marks</th>
                        <th className="p-2 text-right">Absent</th>
                        <th className="p-2 text-right">Pending</th>
                        <th className="p-2 text-left">Issues</th>
                      </tr>
                    </thead>
                    <tbody>
                      {plan.rows.slice(0, 50).map((row) => {
                        const messages = [...row.errors];
                        for (const [subject, message] of Object.entries(row.cellErrors)) {
                          messages.push(`${subject}: ${message}`);
                        }
                        return (
                          <tr key={`${row.rowNumber}-${row.rollNumber}`} className="border-t">
                            <td className="p-2">{row.rowNumber}</td>
                            <td className="p-2">{row.rollNumber || "—"}</td>
                            <td className="p-2">{row.studentName || row.rollNumber || "—"}</td>
                            <td className="p-2 text-right">{row.marks}</td>
                            <td className="p-2 text-right">{row.absent}</td>
                            <td className="p-2 text-right">{row.pending}</td>
                            <td className="p-2">
                              {messages.length === 0 ? (
                                <span className="text-green-700">OK</span>
                              ) : (
                                <ul className="space-y-1 text-destructive">
                                  {messages.slice(0, 3).map((m, i) => (
                                    <li key={i}>{m}</li>
                                  ))}
                                  {messages.length > 3 && <li>+{messages.length - 3} more</li>}
                                </ul>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  {plan.rows.length > 50 && (
                    <p className="p-2 text-xs text-muted-foreground">
                      Showing first 50 of {plan.rows.length} rows.
                    </p>
                  )}
                </div>

                {error && <p className="text-sm text-destructive">{error}</p>}
                <div className="flex gap-2">
                  <Button onClick={handleImport} disabled={!canImport}>
                    {busy === "importing" ? "Importing..." : `Import ${plan.summary.marksToSave} Mark(s)`}
                  </Button>
                  <Button variant="outline" onClick={() => setStep("upload")}>Back</Button>
                </div>
              </div>
            </>
          )}

          {step === "result" && result && (
            <>
              <DialogHeader>
                <DialogTitle>Import Complete</DialogTitle>
                <DialogDescription>
                  Saved {result.saved} mark(s). Skipped {result.skipped} cell(s). Rows:{" "}
                  {result.totalRows} total, {result.validRows} valid, {result.invalidRows} with issues.
                </DialogDescription>
              </DialogHeader>
              {result.saved === 0 && (
                <p className="text-sm text-destructive">
                  No marks were saved. Correct the CSV and preview again.
                </p>
              )}
              <Button
                onClick={() => {
                  setOpen(false);
                  reset();
                  router.refresh();
                }}
              >
                Done
              </Button>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
