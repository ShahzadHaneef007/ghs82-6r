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
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const exportHref = `/api/examinations/${examinationId}/subjects/export${
    exportMode === "template" ? "?template=1" : ""
  }`;

  function handleReset() {
    setFile(null);
    setResult(null);
    setError(null);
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
                  }}
                />
              </div>
              <Button onClick={handleImport} disabled={!file || busy}>
                {busy ? "Importing..." : "Import"}
              </Button>
              <Button
                variant="outline"
                onClick={handleReset}
                disabled={busy || (!file && !result && !error)}
              >
                Reset
              </Button>
            </>
          )}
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