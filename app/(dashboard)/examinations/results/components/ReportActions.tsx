"use client";

import { Button } from "@/components/ui/button";
import { useState } from "react";
import {
  downloadBulkReportCardsPdf,
  downloadClassResultSheetPdf,
  downloadStudentReportCardPdf,
} from "@/lib/pdf/reportPdf";
import { getBulkReportCards, getClassResultSheet, getStudentReportCard } from "@/app/(dashboard)/actions/results/report";
import type { ClassResultSheetData, ReportSchoolInfo, StudentReportCardData } from "@/types/index";

interface Props {
  school: ReportSchoolInfo;
  studentResultId?: string;
  snapshotId?: string;
  card?: StudentReportCardData;
  sheet?: ClassResultSheetData;
  backHref?: string;
}

export function ReportActions({ school, studentResultId, snapshotId, card, sheet, backHref }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function handlePdf() {
    setBusy(true);
    setError("");
    try {
      if (card) {
        downloadStudentReportCardPdf(card, school);
      } else if (sheet && snapshotId) {
        downloadClassResultSheetPdf(sheet, school);
      } else if (studentResultId) {
        const { data, error: err } = await getStudentReportCard(studentResultId);
        if (err || !data) { setError(err || "Failed to load report."); return; }
        downloadStudentReportCardPdf(data, school);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "PDF generation failed.");
    } finally {
      setBusy(false);
    }
  }

  async function handleBulkPdf() {
    if (!snapshotId) return;
    setBusy(true);
    setError("");
    try {
      const { data, error: err } = await getBulkReportCards(snapshotId);
      if (err) { setError(err); return; }
      if (data.length === 0) { setError("No report cards available."); return; }
      downloadBulkReportCardsPdf(data, school);
    } catch (e) {
      setError(e instanceof Error ? e.message : "PDF generation failed.");
    } finally {
      setBusy(false);
    }
  }

  async function handleSheetPdf() {
    if (!snapshotId) return;
    setBusy(true);
    setError("");
    try {
      const { data, error: err } = await getClassResultSheet(snapshotId);
      if (err || !data) { setError(err || "Failed to load result sheet."); return; }
      downloadClassResultSheetPdf(data, school);
    } catch (e) {
      setError(e instanceof Error ? e.message : "PDF generation failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="print:hidden space-y-2">
      <div className="flex flex-wrap gap-2">
        <Button type="button" onClick={() => window.print()}>Print</Button>
        {(card || studentResultId) && (
          <Button type="button" variant="outline" onClick={handlePdf} disabled={busy}>
            {busy ? "Preparing..." : "Download PDF"}
          </Button>
        )}
        {snapshotId && !card && sheet && (
          <Button type="button" variant="outline" onClick={handleSheetPdf} disabled={busy}>
            {busy ? "Preparing..." : "Download Sheet PDF"}
          </Button>
        )}
        {snapshotId && (
          <Button type="button" variant="outline" onClick={handleBulkPdf} disabled={busy}>
            Download All Report Cards (PDF)
          </Button>
        )}
        {backHref && (
          <Button type="button" variant="ghost" onClick={() => { window.location.href = backHref; }}>
            Back
          </Button>
        )}
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  );
}
