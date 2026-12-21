"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  getMarksCsvSubjectScope,
  type MarksCsvSubjectScope,
} from "@/app/(dashboard)/actions/marks/csv-scope";
import {
  type MarksCsvPlan,
  type ResolvedMarksContext,
} from "@/lib/marks/marksCsvImport";

interface SubjectMarksCsvImportProps {
  subject: {
    id: string;
    examination_title: string;
    examination_type: string;
    session_name: string | null;
    class_name: string | null;
    section_name: string | null;
    subject_name: string | null;
    maximum_marks: number;
    passing_marks: number;
    markStatus: string;
  };
}

interface PreviewResponse {
  success: boolean;
  plan?: MarksCsvPlan;
  context?: ResolvedMarksContext;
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
  marksToSave?: number;
  error?: string;
}

export default function SubjectMarksCsvImport({
  subject,
}: SubjectMarksCsvImportProps) {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [scope, setScope] = useState<MarksCsvSubjectScope | null>(null);
  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [result, setResult] = useState<ImportResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"idle" | "loading" | "previewing" | "importing">("idle");
  const [expanded, setExpanded] = useState(false);

  const templateHref = `/api/marks/import/template?examinationSubjectId=${encodeURIComponent(
    subject.id,
  )}`;

  async function loadScope() {
    setBusy("loading");
    setError(null);
    try {
      const { scope: s, error: err } = await getMarksCsvSubjectScope(
        subject.id,
      );
      if (err || !s) {
        setError(err || "Failed to load subject scope.");
        setBusy("idle");
        return;
      }
      setScope(s);
    } catch {
      setError("Failed to load subject scope.");
    } finally {
      setBusy("idle");
    }
  }

  async function handlePreview() {
    if (!file) return;
    setBusy("previewing");
    setError(null);
    setPreview(null);
    setResult(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("examinationSubjectId", subject.id);
      const res = await fetch("/api/marks/import/preview", {
        method: "POST",
        body: formData,
      });
      const data = (await res.json().catch(() => null)) as PreviewResponse | null;
      if (!res.ok || !data?.success) {
        setError(data?.error || `Preview failed (${res.status}).`);
        setPreview(null);
        setBusy("idle");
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
      formData.append("examinationSubjectId", subject.id);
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

  const canImport = !!preview?.plan?.ok && preview.plan.validMarks.length > 0 && busy !== "importing";

  return (
    <Card className="border-border">
      <CardHeader className="flex flex-row items-center justify-between p-4">
        <div className="flex-1">
          <CardTitle className="text-sm font-semibold">{subject.subject_name}</CardTitle>
          <CardDescription className="text-xs text-muted-foreground">
            {subject.examination_title} &middot; {subject.session_name} &middot;
            {subject.class_name} / {subject.section_name}
          </CardDescription>
        </div>
        <div className="flex items-center gap-2">
          <Badge
            variant={
              subject.markStatus === "PUBLISHED"
                ? "default"
                : subject.markStatus === "APPROVED"
                  ? "default"
                  : "secondary"
            }
            className="text-xs"
          >
            {subject.markStatus}
          </Badge>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setExpanded(!expanded)}
          >
            {expanded ? "Hide" : "Import CSV"}
          </Button>
        </div>
      </CardHeader>

      {expanded && (
        <CardContent className="p-4 space-y-4">
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4 text-xs">
            <div>
              <p className="text-muted-foreground">Max Marks</p>
              <p className="font-medium">{subject.maximum_marks}</p>
            </div>
            <div>
              <p className="text-muted-foreground">Pass Marks</p>
              <p className="font-medium">{subject.passing_marks}</p>
            </div>
            <div>
              <p className="text-muted-foreground">Status</p>
              <p className="font-medium">{subject.markStatus}</p>
            </div>
            <div>
              <p className="text-muted-foreground">Teacher CSV Import</p>
              <p className="font-medium">Available</p>
            </div>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <a
              href={templateHref}
              className="btn btn-outline btn-sm"
            >
              Download Template
            </a>

            <div className="flex-1">
              <label className="mb-1 block text-xs font-medium" htmlFor={`csv-file-${subject.id}`}>
                CSV file
              </label>
              <Input
                id={`csv-file-${subject.id}`}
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
              disabled={!file || busy !== "idle"}
              size="sm"
            >
              {busy === "previewing" ? "Previewing..." : "Preview"}
            </Button>
            <Button
              onClick={handleImport}
              disabled={!canImport}
              size="sm"
            >
              {busy === "importing" ? "Importing..." : "Import"}
            </Button>
            <Button
              variant="outline"
              onClick={handleReset}
              disabled={busy !== "idle" || (!file && !result && !error)}
              size="sm"
            >
              Reset
            </Button>
          </div>

          {error && (
            <div className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive whitespace-pre-wrap">
              {error}
            </div>
          )}

          {result && (
            <div className="rounded-md border border-green-300 bg-green-50 p-3 text-xs text-green-900 whitespace-pre-wrap">
              Import complete. Saved {result.saved} mark(s). Skipped {result.skipped} cell(s). Rows: {result.totalRows} total, {result.validRows} valid, {result.invalidRows} with issues.
            </div>
          )}

          {preview?.plan && !error && !result && (
            <div className="border border-border rounded-md p-3 bg-muted/50">
              <p className="text-xs font-medium mb-2">Preview</p>
              <div className="grid gap-2 text-xs">
                <div>
                  <span className="text-muted-foreground">Valid rows:</span>
                  <span className="font-medium">{preview.plan.summary.validRows}</span>
                </div>
                <div>
                  <span className="text-muted-foreground">Marks to save:</span>
                  <span className="font-medium">{preview.plan.summary.marksToSave}</span>
                </div>
                <div>
                  <span className="text-muted-foreground">Rows with issues:</span>
                  <span className="font-medium text-destructive">{preview.plan.summary.invalidRows}</span>
                </div>
              </div>
            </div>
          )}
        </CardContent>
      )}

      <CardFooter className="pt-2">
        {busy === "loading" && (
          <div className="flex items-center gap-2 text-xs">
            Loading subject scope...
          </div>
        )}
        {busy === "idle" && !expanded && scope && (
          <Button variant="ghost" size="sm" onClick={loadScope} disabled={busy !== "idle"}>
            Load Import Data
          </Button>
        )}
      </CardFooter>
    </Card>
  );
}
