"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";

interface ImportResult {
  success: boolean;
  inserted?: number;
  updated?: number;
  total?: number;
  created?: Record<string, number>;
  message?: string;
  error?: string;
  errors?: Array<{ row: number; message: string }>;
}

export default function TeacherAssignmentsCsv() {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [autoCreate, setAutoCreate] = useState(true);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  function handleReset() {
    setFile(null);
    setResult(null);
    setError(null);
  }

  async function handleImport() {
    if (!file || busy) return;
    setBusy(true);
    setError(null);
    setResult(null);

    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("autoCreate", autoCreate ? "true" : "false");
      const response = await fetch("/api/teacher-assignments/import", {
        method: "POST",
        body: formData,
      });
      const data = (await response.json().catch(() => null)) as
        | ImportResult
        | null;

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
      router.refresh();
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
          Download a template, fill in teacher, class, section, subject, and
          academic session, then import to create assignments in bulk.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <Button variant="outline" asChild>
            <a href="/api/teacher-assignments/template">
              Download Template
            </a>
          </Button>
          <Button variant="outline" asChild>
            <a href="/api/teacher-assignments/export">
              Download Export (existing data)
            </a>
          </Button>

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
        </div>

        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={autoCreate}
            onChange={(event) => setAutoCreate(event.target.checked)}
            disabled={busy}
          />
          Create missing classes, sections, and subjects
        </label>

        {error && (
          <div className="whitespace-pre-wrap rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
            {error}
          </div>
        )}

        {result && (
          <div className="rounded-md border border-green-300 bg-green-50 p-3 text-sm text-green-900">
            Import complete. Inserted {result.inserted ?? 0}, updated{" "}
            {result.updated ?? 0}, total {result.total ?? 0}.
            {result.message ? ` ${result.message}` : ""}
            {result.created &&
              Object.values(result.created).some((value) => value > 0) && (
                <>
                  <br />
                  Created: {result.created.classes ?? 0} classes,{" "}
                  {result.created.sections ?? 0} sections,{" "}
                  {result.created.subjects ?? 0} subjects.
                </>
              )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
