import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { sanitizeFilename } from "@/lib/reports/school-info";
import type {
  ClassResultSheetData,
  ExaminationSubjectResultSnapshot,
  ReportSchoolInfo,
  StudentReportCardData,
} from "@/types/index";
import {
  subjectObtainedLabel,
  subjectStatusLabel,
  overallStatusLabel,
  fmtPct,
} from "@/lib/pdf/reportPdf-isomorphic";

export { subjectObtainedLabel, subjectStatusLabel, overallStatusLabel, fmtPct };

function header(doc: jsPDF, school: ReportSchoolInfo, title: string, subtitle: string | null) {
  const w = doc.internal.pageSize.getWidth();
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text(school.name, w / 2, 14, { align: "center" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  const lines: string[] = [];
  if (school.motto) lines.push(school.motto);
  if (school.address) lines.push(school.address);
  const contact = [school.phone, school.email].filter(Boolean).join(" | ");
  if (contact) lines.push(contact);
  if (school.principalName) lines.push(`Principal: ${school.principalName}`);
  let y = 20;
  for (const line of lines) {
    doc.text(line, w / 2, y, { align: "center" });
    y += 5;
  }
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.text(title, w / 2, y + 3, { align: "center" });
  if (subtitle) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.text(subtitle, w / 2, y + 9, { align: "center" });
  }
  return y + 16;
}

function footer(doc: jsPDF, pageLabel: string, footerNote?: string | null) {
  const h = doc.internal.pageSize.getHeight();
  const w = doc.internal.pageSize.getWidth();
  doc.setFontSize(8);
  doc.setFont("helvetica", "normal");
  if (footerNote) {
    doc.text(footerNote, w / 2, h - 12, { align: "center" });
  }
  doc.text(pageLabel, w / 2, h - 8, { align: "center" });
}

function examMeta(card: StudentReportCardData): string {
  const parts = [
    card.examination_title,
    card.class_name ? `Class: ${card.class_name}` : null,
    card.section_name ? `Section: ${card.section_name}` : null,
    card.session_name ? `Session: ${card.session_name}` : null,
  ].filter(Boolean);
  return parts.join("  |  ");
}

function subjectRows(card: StudentReportCardData) {
  return card.subject_results.map((sr) => [
    sr.subject_name || "-",
    String(sr.maximum_marks),
    String(sr.passing_marks),
    subjectObtainedLabel(sr),
    sr.obtained_marks !== null && !sr.is_absent ? fmtPct(sr.percentage) : "-",
    sr.grade || "-",
    subjectStatusLabel(sr),
  ]);
}

function drawReportCard(doc: jsPDF, card: StudentReportCardData, school: ReportSchoolInfo, isFirst: boolean) {
  if (!isFirst) doc.addPage("a4", "portrait");
  const y = header(doc, school, "Report Card", examMeta(card));

  doc.setFontSize(11);
  doc.setFont("helvetica", "bold");
  doc.text(`Student: ${card.student_name || "-"}`, 14, y);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text(`Father Name: ${card.father_name || "-"}`, 14, y + 6);
  doc.text(`Roll No.: ${card.roll_number || "-"}`, 110, y);
  doc.text(`Admission No.: ${card.admission_number || "-"}`, 110, y + 6);
  doc.text(`Rank: ${card.rank !== null ? `#${card.rank}` : "-"}`, 110, y + 12);

  autoTable(doc, {
    startY: y + 16,
    head: [["Subject", "Max Marks", "Pass Marks", "Obtained", "Percentage", "Grade", "Status"]],
    body: subjectRows(card),
    styles: { fontSize: 9, halign: "center" },
    headStyles: { halign: "center" },
    columnStyles: { 0: { halign: "left" } },
  });

  const endY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;
  doc.setFontSize(11);
  doc.setFont("helvetica", "bold");
  doc.text(
    `Total: ${card.total_obtained_marks}/${card.total_maximum_marks}   Percentage: ${fmtPct(card.overall_percentage)}   Result: ${overallStatusLabel(card)}`,
    14,
    endY,
  );
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text(
    `Passed: ${card.total_passed_subjects}  Failed: ${card.total_failed_subjects}  Absent: ${card.total_absent_subjects}  Pending: ${card.total_pending_subjects}  Total Subjects: ${card.total_subjects}`,
    14,
    endY + 6,
  );
  const totalPages = doc.getNumberOfPages();
  footer(doc, `Page ${totalPages}`, school.footerNote);
}

export function downloadStudentReportCardPdf(card: StudentReportCardData, school: ReportSchoolInfo) {
  const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
  drawReportCard(doc, card, school, true);
  const name = sanitizeFilename(`${card.student_name || "student"}_report_card`);
  doc.save(`${name}.pdf`);
}

export function downloadBulkReportCardsPdf(cards: StudentReportCardData[], school: ReportSchoolInfo) {
  if (cards.length === 0) return;
  const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
  cards.forEach((card, i) => drawReportCard(doc, card, school, i === 0));
  const first = cards[0];
  const label = sanitizeFilename(
    `${first.examination_title || "examination"}_${first.class_name || "class"}_${first.section_name || "section"}_report_cards`,
  );
  doc.save(`${label}.pdf`);
}

export function downloadClassResultSheetPdf(sheet: ClassResultSheetData, school: ReportSchoolInfo) {
  const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "landscape" });
  const subtitle = [
    sheet.examination_title,
    sheet.class_name ? `Class: ${sheet.class_name}` : null,
    sheet.section_name ? `Section: ${sheet.section_name}` : null,
    sheet.session_name ? `Session: ${sheet.session_name}` : null,
  ]
    .filter(Boolean)
    .join("  |  ");
  const y = header(doc, school, "Class Result Sheet", subtitle);

  const subjectNames = sheet.subjects;
  const head = ["Rank", "Roll No.", "Student", "Father Name", ...subjectNames, "Total", "%", "Status"];
  const body = sheet.students.map((s) => {
    const bySubject = new Map<string, ExaminationSubjectResultSnapshot>();
    for (const sr of s.subject_results) if (sr.subject_name) bySubject.set(sr.subject_name, sr);
    return [
      s.rank !== null ? String(s.rank) : "-",
      s.roll_number || "-",
      s.student_name || "-",
      s.father_name || "-",
      ...subjectNames.map((name) => {
        const sr = bySubject.get(name);
        return sr ? subjectObtainedLabel(sr) : "-";
      }),
      `${s.total_obtained_marks}/${s.total_maximum_marks}`,
      fmtPct(s.overall_percentage),
      s.overall_result_status === "ABSENT_ALL" ? "ABSENT" : s.overall_result_status,
    ];
  });

  autoTable(doc, {
    startY: y,
    head: [head],
    body,
    styles: { fontSize: 8, halign: "center" },
    headStyles: { halign: "center" },
    columnStyles: { 2: { halign: "left" }, 3: { halign: "left" } },
    didDrawPage: (data) => {
      footer(doc, `Page ${data.pageNumber}`, school.footerNote);
    },
  });

  const endY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;
  doc.setFontSize(10);
  doc.setFont("helvetica", "bold");
  doc.text(
    `Students: ${sheet.total_students}  Passed: ${sheet.passed_students}  Failed: ${sheet.failed_students}  Absent: ${sheet.absent_students}  Incomplete: ${sheet.incomplete_students}`,
    14,
    endY,
  );
  doc.setFont("helvetica", "normal");
  doc.text(
    `Average: ${fmtPct(sheet.average_percentage)}  Highest: ${fmtPct(sheet.highest_percentage)}  Lowest: ${fmtPct(sheet.lowest_percentage)}`,
    14,
    endY + 6,
  );

  const label = sanitizeFilename(
    `${sheet.examination_title || "examination"}_${sheet.class_name || "class"}_${sheet.section_name || "section"}_result_sheet`,
  );
  doc.save(`${label}.pdf`);
}
