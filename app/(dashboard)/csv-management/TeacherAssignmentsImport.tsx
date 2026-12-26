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

interface PreviewRow {
  row: number;
  teacher: string;
  class: string;
  section: string;
  subject: string;
  academic_session: string;
}

interface PreviewResult {
  success: boolean;
  rows: PreviewRow[];
  errors: Array<{ row: number; message: string }>;
  totalRows: number;
  validRows: number;
  invalidRows: number;
  error?: string;
}

interface ImportResult {
  success: boolean;
  inserted?: number;
  updated?: number;
  skipped?: number;
  failed?: number;
  total?: number;
  invalidRows?: number;
  errors?: Array<{ row: number; message: string }>;
  message?: string;
  error?: string;
}

export function TeacherAssignmentsImport() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<"upload" | "preview" | "result">("upload");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<PreviewResult | null>(null);
  const [importing, setImporting] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [importErrors, setImportErrors] = useState<Array<{ row: number; message: string }>>([]);
  const [error, setError] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);

  function reset() {
    setFile(null);
    setPreview(null);
    setResult(null);
    setImportErrors([]);
    setError(null);
    setShowAll(false);
    setStep("upload");
  }

  async function handlePreview() {
    if (!file) return;
    setError(null);
    const formData = new FormData();
    formData.append("file", file);
    try {
      const res = await fetch("/api/teacher-assignments/import/preview", { method: "POST", body: formData });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setError(data.error || "Preview failed.");
        return;
      }
      setPreview(data);
      setShowAll(false);
      setStep("preview");
    } catch {
      setError("Failed to preview CSV.");
    }
  }

  async function handleImport() {
    if (!file) return;
    setImporting(true);
    setError(null);
    const formData = new FormData();
    formData.append("file", file);
    formData.append("autoCreate", "true");
    try {
      const res = await fetch("/api/teacher-assignments/import", { method: "POST", body: formData });
      const data = await res.json();
      setImporting(false);
      if (!res.ok) {
        setError(data.error || "Import failed.");
        setImportErrors(data.errors || []);
        setStep("preview");
        return;
      }
      setResult(data);
      setStep("result");
    } catch {
      setImporting(false);
      setError("Failed to import CSV.");
    }
  }

  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>
        Import Assignments
      </Button>
      <Dialog open={open} onOpenChange={(o) => { if (!o) reset(); else setOpen(true); }}>
        <DialogContent className="sm:max-w-[720px] max-h-[90vh] overflow-y-auto">
          {step === "upload" && (
            <>
              <DialogHeader>
                <DialogTitle>Import Teacher &amp; Assignment Register</DialogTitle>
                <DialogDescription>
                  Upload a CSV with columns: teacher_name, class, section, subject, academic_session.
                  Leave <strong>subject empty</strong> for an attendance assignment
                  (one teacher per class-section-session); a subject means a teaching assignment.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4">
                <Input type="file" accept=".csv" onChange={(e) => setFile(e.target.files?.[0] || null)} />
                {error && <p className="text-sm text-destructive">{error}</p>}
                <div className="flex gap-2">
                  <Button onClick={handlePreview} disabled={!file}>Preview</Button>
                  <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
                </div>
              </div>
            </>
          )}

          {step === "preview" && preview && (
            <>
              <DialogHeader>
                <DialogTitle>Preview Import</DialogTitle>
                <DialogDescription>
                  {preview.validRows} valid, {preview.invalidRows} invalid of {preview.totalRows} rows.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-3">
                <div className="max-h-64 overflow-auto rounded border text-sm">
                  <table className="w-full">
                    <thead className="bg-muted sticky top-0">
                      <tr>
                        <th className="p-2 text-left">Row</th>
                        <th className="p-2 text-left">Teacher</th>
                        <th className="p-2 text-left">Class</th>
                        <th className="p-2 text-left">Section</th>
                        <th className="p-2 text-left">Subject</th>
                        <th className="p-2 text-left">Session</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(preview.rows.slice(0, showAll ? undefined : 20)).map((r) => (
                        <tr key={r.row}>
                          <td className="p-2">{r.row}</td>
                          <td className="p-2">{r.teacher}</td>
                          <td className="p-2">{r.class}</td>
                          <td className="p-2">{r.section}</td>
                          <td className="p-2">{r.subject || "(attendance)"}</td>
                          <td className="p-2">{r.academic_session}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {preview.totalRows > 20 && (
                  <Button variant="ghost" size="sm" onClick={() => setShowAll((v) => !v)}>
                    {showAll ? "Show first 20" : `Show all ${preview.totalRows} rows`}
                  </Button>
                )}
                {preview.errors.length > 0 && (
                  <details className="text-sm" open>
                    <summary className="cursor-pointer text-destructive">Show invalid rows ({preview.errors.length})</summary>
                    <ul className="mt-2 space-y-1 text-destructive">
                      {preview.errors.slice(0, 50).map((e, i) => (
                        <li key={i}>Row {e.row}: {e.message}</li>
                      ))}
                    </ul>
                  </details>
                )}
                {error && <p className="text-sm text-destructive">{error}</p>}
                {importErrors.length > 0 && (
                  <details className="text-sm" open>
                    <summary className="cursor-pointer text-destructive">Rows not imported ({importErrors.length})</summary>
                    <ul className="mt-2 space-y-1 text-destructive">
                      {importErrors.slice(0, 50).map((e, i) => (
                        <li key={i}>Row {e.row}: {e.message}</li>
                      ))}
                    </ul>
                  </details>
                )}
                <div className="flex gap-2">
                  <Button onClick={handleImport} disabled={importing || preview.validRows === 0}>
                    {importing ? "Importing..." : `Import ${preview.validRows} Assignment(s)`}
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
                  {result.message || `Inserted ${result.inserted ?? 0}, updated ${result.updated ?? 0}, skipped ${result.skipped ?? 0}, failed ${result.failed ?? 0}.`}
                  {result.invalidRows ? ` (${result.invalidRows} invalid row(s) skipped)` : ""}
                </DialogDescription>
              </DialogHeader>
              {result.errors && result.errors.length > 0 && (
                <ul className="text-sm text-destructive max-h-48 overflow-auto">
                  {result.errors.slice(0, 50).map((e, i) => (
                    <li key={i}>Row {e.row}: {e.message}</li>
                  ))}
                </ul>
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
