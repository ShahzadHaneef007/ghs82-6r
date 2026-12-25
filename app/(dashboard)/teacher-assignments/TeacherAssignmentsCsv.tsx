"use client";

import { useState, useEffect } from "react";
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
import { createClient } from "@/lib/supabase/client";

interface ImportResult {
  success: boolean;
  inserted?: number;
  updated?: number;
  total?: number;
  deleted?: number;
  created?: Record<string, number>;
  message?: string;
  error?: string;
  errors?: Array<{ row: number; message: string }>;
}

interface ClassOption { id: string; name: string; }
interface SectionOption { id: string; name: string; class_id: string; }

export default function TeacherAssignmentsCsv() {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [autoCreate, setAutoCreate] = useState(true);
  const [syncMode, setSyncMode] = useState(true);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [classes, setClasses] = useState<ClassOption[]>([]);
  const [sections, setSections] = useState<SectionOption[]>([]);
  const [selectedClass, setSelectedClass] = useState<string>("");
  const [selectedSection, setSelectedSection] = useState<string>("");

  const [preview, setPreview] = useState<{
    rows: Array<{ teacher: string; class: string; section: string; subject: string; academic_session: string }>;
    errors: Array<{ row: number; message: string }>;
    totalRows: number;
    validRows: number;
    invalidRows: number;
  } | null>(null);
  const [previewBusy, setPreviewBusy] = useState(false);

  useEffect(() => {
    const supabase = createClient();
    if (!supabase) return;
    (async () => {
      const [cls, sec] = await Promise.all([
        supabase.from("classes").select("id, name").eq("archived", false).order("name"),
        supabase.from("sections").select("id, name, class_id").eq("archived", false).order("name"),
      ]);
      setClasses((cls.data || []) as ClassOption[]);
      setSections((sec.data || []) as SectionOption[]);
    })();
  }, []);

  const filteredSections = sections.filter(
    (s) => !selectedClass || s.class_id === selectedClass,
  );

  const exportUrl = `/api/teacher-assignments/export${
    selectedClass || selectedSection
      ? `?${new URLSearchParams({
          ...(selectedClass ? { class: classes.find((c) => c.id === selectedClass)?.name || "" } : {}),
          ...(selectedSection ? { section: sections.find((s) => s.id === selectedSection)?.name || "" } : {}),
        }).toString()}`
      : ""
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
      const response = await fetch("/api/teacher-assignments/import/preview", {
        method: "POST",
        body: formData,
      });
      const data = (await response.json().catch(() => null)) as
        | {
            success: boolean;
            rows?: Array<{ teacher: string; class: string; section: string; subject: string; academic_session: string }>;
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
    setBusy(true);
    setError(null);
    setResult(null);

    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("autoCreate", autoCreate ? "true" : "false");
      formData.append("sync", syncMode ? "true" : "false");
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
        {/* Export filters */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="space-y-2">
            <label className="mb-1 block text-sm font-medium">Export Class</label>
            <select
              value={selectedClass}
              onChange={(e) => { setSelectedClass(e.target.value); setSelectedSection(""); }}
              className="border-input bg-background rounded-md px-3 py-2 text-sm w-full sm:w-40"
            >
              <option value="">All Classes</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>
          <div className="space-y-2">
            <label className="mb-1 block text-sm font-medium">Export Section</label>
            <select
              value={selectedSection}
              onChange={(e) => setSelectedSection(e.target.value)}
              className="border-input bg-background rounded-md px-3 py-2 text-sm w-full sm:w-40"
              disabled={!selectedClass}
            >
              <option value="">All Sections</option>
              {filteredSections.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>
          <Button variant="outline" asChild>
            <a href={exportUrl}>Download (filtered)</a>
          </Button>
        </div>

        <div className="border-t pt-3" />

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
        </div>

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
                      <th className="border px-2 py-1 text-left">Teacher</th>
                      <th className="border px-2 py-1 text-left">Class</th>
                      <th className="border px-2 py-1 text-left">Section</th>
                      <th className="border px-2 py-1 text-left">Subject</th>
                      <th className="border px-2 py-1 text-left">Session</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.rows.slice(0, 20).map((row, idx) => (
                      <tr key={idx}>
                        <td className="border px-2 py-1">{row.teacher}</td>
                        <td className="border px-2 py-1">{row.class}</td>
                        <td className="border px-2 py-1">{row.section}</td>
                        <td className="border px-2 py-1">{row.subject || "(attendance)"}</td>
                        <td className="border px-2 py-1">{row.academic_session}</td>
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

        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={syncMode}
            onChange={(event) => setSyncMode(event.target.checked)}
            disabled={busy}
          />
          Sync mode: update existing assignments and delete DB records for the
          same class+section that are not in the imported list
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
            {result.deleted ? ` Deleted ${result.deleted}.` : ""}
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

