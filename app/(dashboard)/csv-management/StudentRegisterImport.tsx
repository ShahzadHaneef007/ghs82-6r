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
  rowNumber: number;
  data: Record<string, string | null>;
  errors: string[];
  valid: boolean;
}

interface PreviewResult {
  success: boolean;
  rows: PreviewRow[];
  totalRows: number;
  validRows: number;
  invalidRows: number;
  missingClasses?: string[];
  missingSections?: string[];
  missingSessions?: string[];
  error?: string;
}

interface ImportResult {
  success: boolean;
  imported: number;
  updated: number;
  skipped: number;
  failed: number;
  errors: Array<{ row: number; admission_number: string | null; error: string }>;
  error?: string;
}

export function StudentRegisterImport() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<"upload" | "preview" | "result">("upload");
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
    setStep("upload");
  }

  async function handlePreview() {
    if (!file) return;
    setError(null);
    const formData = new FormData();
    formData.append("file", file);
    try {
      const res = await fetch("/api/students/register/preview", { method: "POST", body: formData });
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
    try {
      const res = await fetch("/api/students/register/import", { method: "POST", body: formData });
      const data = await res.json();
      setImporting(false);
      if (!res.ok) {
        setError(data.error || "Import failed.");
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
        Import Students
      </Button>
      <Dialog open={open} onOpenChange={(o) => { if (!o) reset(); else setOpen(true); }}>
        <DialogContent className="sm:max-w-[720px] max-h-[90vh] overflow-y-auto">
          {step === "upload" && (
            <>
              <DialogHeader>
                <DialogTitle>Import Student Register</DialogTitle>
                <DialogDescription>
                  Upload <code>students_register.csv</code> with columns:
                  admission_number, roll_number, first_name, last_name, father_name,
                  date_of_birth, gender, class, section, academic_session, status,
                  form_b, sis_student_id, phone, address, subject_assignments.
                  subject_assignments uses +SUBJECT for ADD and -SUBJECT for EXCLUDE
                  (e.g. +Ethics,-Islamiyat).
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
                        <th className="p-2 text-left">Admission</th>
                        <th className="p-2 text-left">Name</th>
                        <th className="p-2 text-left">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {preview.rows.slice(0, showAll ? undefined : 20).map((r) => (
                        <tr key={r.rowNumber} className={r.valid ? "" : "text-destructive"}>
                          <td className="p-2">{r.rowNumber}</td>
                          <td className="p-2">{r.data.admission_number || "-"}</td>
                          <td className="p-2">
                            {r.data.first_name} {r.data.last_name}
                          </td>
                          <td className="p-2">{r.valid ? "Valid" : r.errors.join("; ")}</td>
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
                {(() => {
                  const mc = preview.missingClasses?.length ?? 0;
                  const ms = preview.missingSections?.length ?? 0;
                  const mss = preview.missingSessions?.length ?? 0;
                  return mc + ms + mss > 0 ? (
                  <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
                    <p className="font-medium">Missing entities will be auto-created:</p>
                    {mc ? <p>Classes: {preview.missingClasses?.join(", ")}</p> : null}
                    {ms ? <p>Sections: {preview.missingSections?.join(", ")}</p> : null}
                    {mss ? <p>Sessions: {preview.missingSessions?.join(", ")}</p> : null}
                  </div>
                  ) : null;
                })()}
                {preview.invalidRows > 0 && (
                  <details className="text-sm">
                    <summary className="cursor-pointer">Show invalid rows</summary>
                    <ul className="mt-2 space-y-1 text-destructive">
                      {preview.rows.filter((r) => !r.valid).slice(0, 50).map((r) => (
                        <li key={r.rowNumber}>Row {r.rowNumber}: {r.errors.join("; ")}</li>
                      ))}
                    </ul>
                  </details>
                )}
                <div className="flex gap-2">
                  <Button onClick={handleImport} disabled={importing || preview.validRows === 0}>
                    {importing ? "Importing..." : `Import ${preview.validRows} Student(s)`}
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
                  Imported {result.imported}, updated {result.updated}, skipped {result.skipped}, failed {result.failed}.
                </DialogDescription>
              </DialogHeader>
              {result.errors.length > 0 && (
                <ul className="text-sm text-destructive max-h-48 overflow-auto">
                  {result.errors.slice(0, 50).map((e, i) => (
                    <li key={i}>Row {e.row} ({e.admission_number ?? "-"}): {e.error}</li>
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
