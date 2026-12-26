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

interface DraftExamination {
  id: string;
  title: string;
  session_name: string | null;
}

interface PreviewRow {
  row?: number;
  id?: string;
  class_name: string;
  section_name: string;
  subject_name: string;
  maximum_marks: number;
  passing_marks: number;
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
  updated?: number;
  inserted?: number;
  total?: number;
  created?: Record<string, number>;
  message?: string;
  error?: string;
  errors?: Array<{ row: number; message: string }>;
}

export function ExaminationSubjectsImport({
  examinations,
}: {
  examinations: DraftExamination[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<"upload" | "preview" | "result">("upload");
  const [examinationId, setExaminationId] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<PreviewResult | null>(null);
  const [importing, setImporting] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);

  function reset() {
    setFile(null);
    setPreview(null);
    setResult(null);
    setError(null);
    setShowAll(false);
    setStep("upload");
  }

  async function handlePreview() {
    if (!file || !examinationId) return;
    setError(null);
    const formData = new FormData();
    formData.append("file", file);
    try {
      const res = await fetch(`/api/examinations/${examinationId}/subjects/import/preview`, {
        method: "POST",
        body: formData,
      });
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
    if (!file || !examinationId) return;
    setImporting(true);
    setError(null);
    const formData = new FormData();
    formData.append("file", file);
    formData.append("autoCreate", "true");
    try {
      const res = await fetch(`/api/examinations/${examinationId}/subjects/import`, {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      setImporting(false);
      if (!res.ok || !data.success) {
        setError(data.error || "Import failed.");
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
        Import Subjects
      </Button>
      <Dialog open={open} onOpenChange={(o) => { if (!o) reset(); else setOpen(true); }}>
        <DialogContent className="sm:max-w-[720px] max-h-[90vh] overflow-y-auto">
          {step === "upload" && (
            <>
              <DialogHeader>
                <DialogTitle>Import Examination Subjects</DialogTitle>
                <DialogDescription>
                  Select a DRAFT examination, then upload a CSV with columns: class,
                  section, subject, maximum_marks, passing_marks (optionally id to
                  update an existing entry). Import only works on DRAFT examinations.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4">
                <div className="space-y-1">
                  <label className="block text-sm font-medium" htmlFor="exam-select">
                    Examination (DRAFT)
                  </label>
                  <select
                    id="exam-select"
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={examinationId}
                    onChange={(e) => setExaminationId(e.target.value)}
                  >
                    <option value="">Select a DRAFT examination...</option>
                    {examinations.map((exam) => (
                      <option key={exam.id} value={exam.id}>
                        {exam.title} {exam.session_name ? `(${exam.session_name})` : ""}
                      </option>
                    ))}
                  </select>
                </div>
                <Input type="file" accept=".csv" onChange={(e) => setFile(e.target.files?.[0] || null)} />
                {error && <p className="text-sm text-destructive">{error}</p>}
                <div className="flex gap-2">
                  <Button onClick={handlePreview} disabled={!file || !examinationId}>Preview</Button>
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
                        <th className="p-2 text-left">Class</th>
                        <th className="p-2 text-left">Section</th>
                        <th className="p-2 text-left">Subject</th>
                        <th className="p-2 text-center">Max</th>
                        <th className="p-2 text-center">Pass</th>
                      </tr>
                    </thead>
                    <tbody>
                      {preview.rows.slice(0, showAll ? undefined : 20).map((r, idx) => (
                        <tr key={r.id ?? r.row ?? idx}>
                          <td className="p-2">{r.row ?? idx + 1}</td>
                          <td className="p-2">{r.class_name}</td>
                          <td className="p-2">{r.section_name}</td>
                          <td className="p-2">{r.subject_name}</td>
                          <td className="p-2 text-center">{r.maximum_marks}</td>
                          <td className="p-2 text-center">{r.passing_marks}</td>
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
                <div className="flex gap-2">
                  <Button onClick={handleImport} disabled={importing || preview.validRows === 0}>
                    {importing ? "Importing..." : `Import ${preview.validRows} Subject(s)`}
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
                  Updated {result.updated ?? 0}, inserted {result.inserted ?? 0}, total {result.total ?? 0}.
                  {result.message ? ` ${result.message}` : ""}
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
