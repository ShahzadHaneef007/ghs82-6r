"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

interface ExaminationCsvActionsProps {
  examinationId: string;
  examinationTitle: string;
  canExport: boolean;
  canImport: boolean;
  exportMode?: "full" | "template";
  redirectAfterImport?: boolean;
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

export default function ExaminationCsvActions({
  examinationId,
  examinationTitle,
  canExport,
  canImport,
  exportMode = "full",
  redirectAfterImport = false,
}: ExaminationCsvActionsProps) {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [autoCreate, setAutoCreate] = useState(true);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [preview, setPreview] = useState<{
    rows: Array<{ class_name: string; section_name: string; subject_name: string; maximum_marks: number; passing_marks: number; id?: string }>;
    errors: Array<{ row: number; message: string }>;
    totalRows: number;
    validRows: number;
    invalidRows: number;
  } | null>(null);
  const [previewBusy, setPreviewBusy] = useState(false);

  const exportHref = `/api/examinations/${examinationId}/subjects/export${
    exportMode === "template" ? "?template=1" : ""
  }`;

  function handleReset() {
    setFile(null);
    setResult(null);
    setError(null);
    setPreview(null);
  }

  async function handlePreview() {
    if (!file || previewBusy) return;
    setPreviewBusy(true);
    setError(null);
    setPreview(null);
    setResult(null);

    try {
      const formData = new FormData();
      formData.append("file", file);
      const response = await fetch(
        `/api/examinations/${examinationId}/subjects/import/preview`,
        { method: "POST", body: formData },
      );
      const data = (await response.json().catch(() => null)) as
        | {
            success: boolean;
            rows?: Array<{ class_name: string; section_name: string; subject_name: string; maximum_marks: number; passing_marks: number; id?: string }>;
            errors?: Array<{ row: number; message: string }>;
            totalRows?: number;
            validRows?: number;
            invalidRows?: number;
            error?: string;
          }
        | null;

      if (!response.ok || !data?.success) {
        setError(data?.error || `Preview failed (${response.status}).`);
        if (data?.errors && data.errors.length > 0) {
          setError(
            `${data.error}\n${data.errors
              .slice(0, 10)
              .map((item) => `Row ${item.row}: ${item.message}`)
              .join("\n")}`,
          );
        }
        return;
      }

      setPreview({
        rows: data.rows || [],
        errors: data.errors || [],
        totalRows: data.totalRows || 0,
        validRows: data.validRows || 0,
        invalidRows: data.invalidRows || 0,
      });
    } catch {
      setError("Failed to preview the CSV file.");
    } finally {
      setPreviewBusy(false);
    }
  }

  async function handleImport() {
    if (!file || busy) return;
    if (redirectAfterImport) {
      const confirmed = window.confirm(
        "Import this CSV and leave this page? Unsaved changes will be lost.",
      );
      if (!confirmed) return;
    }

    setBusy(true);
    setError(null);
    setResult(null);

    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("autoCreate", autoCreate ? "true" : "false");
      const response = await fetch(
        `/api/examinations/${examinationId}/subjects/import`,
        { method: "POST", body: formData },
      );
      const data = (await response.json().catch(() => null)) as ImportResult | null;

      if (!response.ok || !data?.success) {
        setError(data?.error || `Import failed (${response.status}).`);
        if (data?.errors && data.errors.length > 0) {
          setError(
            `${data.error}\n${data.errors
              .slice(0, 10)
              .map((item) => `Row ${item.row}: ${item.message}`)
              .join("\n")}`,
          );
        }
        return;
      }

      setResult(data);
      if (redirectAfterImport) {
        router.push(`/examinations/${examinationId}`);
      } else {
        router.refresh();
      }
    } catch {
      setError("Failed to import the CSV file.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>CSV Import / Export</CardTitle>
        <CardDescription>
          <span className="font-medium">{examinationTitle}</span>
          <br />
          {exportMode === "template"
            ? "Download a template with only the required columns, then import it to add or update examination subjects. Import does not remove entries."
            : "Export the current examination subjects with IDs and blank rows for additions, then import the file to add or update entries. Import does not remove entries."}
          <br />
          When enabled, missing classes and sections are added to this examination and missing classes, sections, and subjects are created automatically.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          {canExport && (
            <Button variant="outline" asChild>
              <a href={exportHref}>
                Download {exportMode === "template" ? "Template" : "Export"}
              </a>
            </Button>
          )}

          {canImport && (
            <>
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
                    setResult(null);
                    setError(null);
                    setPreview(null);
                  }}
                />
              </div>
              <Button
                variant="outline"
                onClick={handlePreview}
                disabled={!file || previewBusy || busy}
              >
                {previewBusy ? "Previewing..." : "Preview"}
              </Button>
              <Button
                onClick={handleImport}
                disabled={!file || busy || !preview}
              >
                {busy ? "Importing..." : "Import"}
              </Button>
              <Button
                variant="outline"
                onClick={handleReset}
                disabled={busy || (!file && !result && !error && !preview)}
              >
                Reset
              </Button>
            </>
          )}

          {preview && (
            <div className="rounded-md border border-blue-200 bg-blue-50 p-3 text-sm text-blue-900">
              <p className="font-medium mb-1">
                Preview: {preview.validRows} valid row(s), {preview.invalidRows} invalid row(s) out of {preview.totalRows} total.
              </p>
              {preview.errors.length > 0 && (
                <div className="whitespace-pre-wrap text-destructive mb-2">
                  {preview.errors
                    .slice(0, 10)
                    .map((item) => `Row ${item.row}: ${item.message}`)
                    .join("\n")}
                </div>
              )}
              {preview.rows.length > 0 && (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs border border-gray-200">
                    <thead>
                      <tr className="bg-gray-100">
                        <th className="border px-2 py-1 text-left">Class</th>
                        <th className="border px-2 py-1 text-left">Section</th>
                        <th className="border px-2 py-1 text-left">Subject</th>
                        <th className="border px-2 py-1 text-center">Max</th>
                        <th className="border px-2 py-1 text-center">Pass</th>
                      </tr>
                    </thead>
                    <tbody>
                      {preview.rows.slice(0, 20).map((row, idx) => (
                        <tr key={idx}>
                          <td className="border px-2 py-1">{row.class_name}</td>
                          <td className="border px-2 py-1">{row.section_name}</td>
                          <td className="border px-2 py-1">{row.subject_name}</td>
                          <td className="border px-2 py-1 text-center">{row.maximum_marks}</td>
                          <td className="border px-2 py-1 text-center">{row.passing_marks}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {preview.rows.length > 20 && (
                    <p className="text-xs text-muted-foreground mt-1">
                      Showing first 20 of {preview.rows.length} rows.
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={autoCreate}
              onChange={(event) => setAutoCreate(event.target.checked)}
              disabled={busy}
            />
            Create missing classes, sections, and subjects
          </label>
        </div>

      {error && (
          <div className="whitespace-pre-wrap rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
            {error}
          </div>
        )}

        {result && (
          <div className="rounded-md border border-green-300 bg-green-50 p-3 text-sm text-green-900">
            Import complete. Updated {result.updated ?? 0}, inserted{" "}
            {result.inserted ?? 0}, total {result.total ?? 0}.
            {result.message ? ` ${result.message}` : ""}
            {result.created &&
              Object.values(result.created).some((value) => value > 0) && (
                <>
                  <br />
                  Created: {result.created.classes ?? 0} classes,{" "}
                  {result.created.sections ?? 0} sections,{" "}
                  {result.created.subjects ?? 0} subjects,{" "}
                  {result.created.examClasses ?? 0} exam classes,{" "}
                  {result.created.classSubjects ?? 0} class subjects.
                </>
              )}
          </div>
        )}

        {!canExport && !canImport && (
          <p className="text-sm text-muted-foreground">
            You do not have permission to manage examination subjects by CSV.
          </p>
        )}
      </CardContent>
    </Card>
  );
}