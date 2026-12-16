"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  FileText,
  Loader2,
  CheckCircle2,
  AlertCircle,
  ChevronRight,
  Download,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";

interface ImportPreviewRow {
  rowNumber: number;
  data: {
    enrollment_no: string | null;
    sr_no: string | null;
    student_name: string | null;
    first_name: string | null;
    last_name: string | null;
    date_of_birth: string | null;
    form_b: string | null;
    contact_number: string | null;
    address: string | null;
    father_name: string | null;
    class: string | null;
    section: string | null;
    academic_session: string | null;
    status: string | null;
  };
  errors: string[];
  valid: boolean;
}

export function ImportButton() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<{
    rows: ImportPreviewRow[];
    totalRows: number;
    validRows: number;
    invalidRows: number;
  } | null>(null);
  const [step, setStep] = useState<"upload" | "preview" | "result">("upload");
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<{
    success: boolean;
    imported: number;
    updated: number;
    archived: number;
    failed: number;
    errors: Array<{ row: number; enrollment_no: string | null; error: string }>;
  } | null>(null);

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0] || null;
    setFile(f);
    setPreview(null);
    setImportResult(null);
    setStep("upload");
  }

  async function handlePreview() {
    if (!file) return;
    const formData = new FormData();
    formData.append("file", file);

    const res = await fetch("/api/students/custom-preview", {
      method: "POST",
      body: formData,
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: "Preview failed" }));
      alert(err.error || "Preview failed.");
      return;
    }

    const data = await res.json();
    if (data.success) {
      setPreview({
        rows: data.rows,
        totalRows: data.totalRows,
        validRows: data.validRows,
        invalidRows: data.invalidRows,
      });
      setStep("preview");
    } else {
      alert(data.error || "Preview failed.");
    }
  }

  async function handleImport() {
    if (!file) return;
    setImporting(true);
    setImportResult(null);

    const formData = new FormData();
    formData.append("file", file);

    const res = await fetch("/api/students/custom-import", {
      method: "POST",
      body: formData,
    });

    const data = await res.json();
    setImporting(false);

    if (!res.ok) {
      alert(data.error || "Import failed.");
      return;
    }

    setImportResult(data);
    setFile(null);
    setPreview(null);
    setStep("result");
    router.refresh();
  }

  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        <FileText className="mr-2 h-4 w-4" />
        Import Students
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-[600px] max-h-[90vh] overflow-y-auto">
        {step === "upload" && (
          <>
              <DialogHeader>
                <DialogTitle>Import Students from CSV</DialogTitle>
                <DialogDescription>
                  Upload a CSV file with columns: Class, Section, Sr No, Student Name, Date of Birth, Form-B, Contact Number, Address, Father Name, Enrollment No, Academic Session, Status, Roll Number, Gender
                </DialogDescription>
              </DialogHeader>
            <div className="space-y-5">
              <div className="rounded-lg border border-dashed border-border p-6 text-center hover:bg-muted/50 transition-colors">
                <Download className="mx-auto h-8 w-8 text-muted-foreground mb-3" />
                <p className="text-sm text-muted-foreground mb-3">
                  Drag and drop your CSV file here, or click to browse
                </p>
                <label className="flex items-center justify-center gap-2 cursor-pointer font-medium text-primary">
                  <Input
                    type="file"
                    accept=".csv"
                    onChange={handleFileChange}
                    className="sr-only"
                  />
                  {file ? (
                    <>
                      <CheckCircle2 className="h-4 w-4 text-green-600" />
                      <span>{file.name}</span>
                    </>
                  ) : (
                    <>
                      <span>Choose file</span>
                      <ChevronRight className="h-4 w-4" />
                    </>
                  )}
                </label>
              </div>

              {file ? (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="csvFile" className="text-sm font-medium">
                      Selected File
                    </Label>
                    <Badge variant="secondary">{file.name}</Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {Math.round(file.size / 1024)} KB
                  </p>
                </div>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    router.push("/api/students/custom-template");
                  }}
                  className="w-full flex items-center justify-center gap-2"
                >
                  <Download className="h-4 w-4" />
                  Download Sample CSV Template
                </Button>
              )}

              <Button
                type="button"
                onClick={handlePreview}
                disabled={!file || importing}
                className="w-full"
                size="lg"
              >
                {importing ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Previewing...
                  </>
                ) : (
                  <>
                    <ChevronRight className="mr-2 h-4 w-4" />
                    Preview Import
                  </>
                )}
              </Button>
            </div>
          </>
        )}

        {step === "preview" && preview && (
          <>
            <DialogHeader>
              <DialogTitle>Review &amp; Confirm</DialogTitle>
              <DialogDescription>
                Review your data before importing. Rows with errors will be skipped.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div className="bg-muted/50 rounded-lg p-3">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Total rows</span>
                  <span className="font-medium">{preview.totalRows}</span>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Valid rows</span>
                  <span className="text-green-600 font-medium">{preview.validRows}</span>
                </div>
                {preview.invalidRows > 0 && (
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">Rows with errors</span>
                    <span className="text-red-600 font-medium">{preview.invalidRows}</span>
                  </div>
                )}
              </div>

              <div className="max-h-[60vh] overflow-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-[40px] text-center">#</TableHead>
                      <TableHead>Enrollment No.</TableHead>
                      <TableHead>Name</TableHead>
                      <TableHead className="w-[80px]">Class</TableHead>
                      <TableHead className="w-[80px]">Section</TableHead>
                      <TableHead className="w-[60px] text-right">Status</TableHead>
                      <TableHead className="w-[100px] text-right">Errors</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {preview.rows.map((row) => (
                      <TableRow key={row.rowNumber} className="hover:bg-muted/30">
                        <TableCell className="text-center text-xs font-medium text-muted-foreground">
                          {row.rowNumber}
                        </TableCell>
                        <TableCell className="text-xs font-medium">
                          {row.data.enrollment_no || "-"}
                        </TableCell>
                        <TableCell className="text-xs">
                          {row.data.student_name || "-"}
                        </TableCell>
                        <TableCell className="text-xs">{row.data.class || "-"}</TableCell>
                        <TableCell className="text-xs">{row.data.section || "-"}</TableCell>
                        <TableCell className="text-xs text-right">
                          {row.data.status || "ACTIVE"}
                        </TableCell>
                        <TableCell className="text-xs text-right">
                          {!row.valid && (
                            <Badge variant="destructive" title={row.errors.join(", ")}>
                              Errors
                            </Badge>
                          )}
                          {row.valid && (
                            <Badge variant="secondary">Valid</Badge>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              {preview.invalidRows > 0 && (
                <div className="rounded-lg bg-red-50 border border-red-100 p-3">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="h-4 w-4 text-red-600 mt-0.5 shrink-0" />
                    <p className="text-xs text-red-700">
                      {preview.invalidRows} row(s) have errors and will be skipped during import.
                    </p>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between space-x-2">
                <Button variant="outline" type="button" onClick={() => setStep("upload")} disabled={importing}>
                  Go Back
                </Button>
                <Button type="button" onClick={handleImport} disabled={importing || preview.validRows === 0} className="w-[200px]">
                  {importing ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Importing...
                    </>
                  ) : (
                    `Import ${preview.validRows} Student(s)`
                  )}
                </Button>
              </div>
            </div>
          </>
        )}

        {step === "result" && importResult && (
          <>
            <DialogHeader>
              <DialogTitle>Import Complete</DialogTitle>
              <DialogDescription>Your student data has been processed.</DialogDescription>
            </DialogHeader>
            <div className="space-y-5">
              <div className="rounded-lg border border-green-100 bg-green-50 p-6">
                <div className="flex items-center gap-3 mb-4">
                  <div className="bg-green-100 rounded-full p-2">
                    <CheckCircle2 className="h-5 w-5 text-green-600" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-green-800">Import Successful</h3>
                    <p className="text-sm text-green-700">{importResult.imported} student(s) imported successfully</p>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-sm border-b pb-2">
                    <span className="text-muted-foreground">Imported</span>
                    <span className="font-medium text-green-600">{importResult.imported}</span>
                  </div>
                  <div className="flex items-center justify-between text-sm border-b pb-2">
                    <span className="text-muted-foreground">Updated</span>
                    <span className="font-medium text-blue-600">{importResult.updated}</span>
                  </div>
                  <div className="flex items-center justify-between text-sm border-b pb-2">
                    <span className="text-muted-foreground">Archived</span>
                    <span className="font-medium text-amber-600">{importResult.archived}</span>
                  </div>
                  <div className="flex items-center justify-between text-sm border-b pb-2">
                    <span className="text-muted-foreground">Failed</span>
                    <span className="font-medium text-red-600">{importResult.failed}</span>
                  </div>
                </div>

                {importResult.errors.length > 0 && (
                  <div className="mt-4">
                    <p className="text-xs font-medium text-red-600 mb-2">Errors ({importResult.errors.length})</p>
                    <div className="max-h-40 overflow-y-auto rounded-lg border border-red-100 bg-white p-3 text-xs">
                      {importResult.errors.map((e) => (
                        <div key={`${e.row}-${e.enrollment_no}`} className="mb-2">
                          <span className="font-medium text-red-600">Row {e.row}</span>{" "}
                          <span className="text-muted-foreground">({e.enrollment_no || "N/A"}): {e.error}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="flex justify-end">
                <Button type="button" onClick={() => { setStep("upload"); setImportResult(null); }}>
                  Close
                </Button>
              </div>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
    </>
  );
}