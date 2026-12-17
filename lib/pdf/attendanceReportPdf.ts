import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { sanitizeFilename } from "@/lib/reports/school-info";
import { compareRollNumbers } from "@/lib/students/sort";

export interface DailyAttendancePdfData {
  total: number;
  present: number;
  absent: number;
  leave: number;
  percentage: number;
  records: { roll_number: string | null; student_name?: string; father_name?: string | null; status?: string }[];
}

export interface SummaryPdfEntry {
  student_id: string;
  roll_number: string | null;
  student_name: string;
  total: number;
  present: number;
  absent: number;
  leave: number;
  percentage: number;
}

export interface StudentHistoryPdfData {
  total: number;
  present: number;
  absent: number;
  leave: number;
  percentage: number;
  records: { attendance_date?: string; status?: string }[];
}

export interface AbsenteePdfData {
  total_absent: number;
  records: { roll_number: string | null; student_name?: string; father_name?: string | null }[];
}

function header(doc: jsPDF, title: string, subtitle: string | null, schoolName?: string) {
  const w = doc.internal.pageSize.getWidth();
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text(schoolName?.trim() || "Govt. High School 82/6-R Sahiwal", w / 2, 14, { align: "center" });
  doc.setFontSize(13);
  doc.text(title, w / 2, 22, { align: "center" });
  if (subtitle) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.text(subtitle, w / 2, 28, { align: "center" });
  }
  return subtitle ? 34 : 28;
}

function footer(doc: jsPDF, data: { pageNumber: number }) {
  const h = doc.internal.pageSize.getHeight();
  const w = doc.internal.pageSize.getWidth();
  doc.setFontSize(8);
  doc.setFont("helvetica", "normal");
  doc.text(`Page ${data.pageNumber}`, w / 2, h - 8, { align: "center" });
}

function summaryLine(doc: jsPDF, y: number, parts: string[]) {
  doc.setFontSize(10);
  doc.setFont("helvetica", "bold");
  doc.text(parts.join("   |   "), 14, y);
  return y + 7;
}

function save(doc: jsPDF, filenameBase: string) {
  doc.save(`${sanitizeFilename(filenameBase)}.pdf`);
}

export interface ClassSectionSummaryPdfEntry {
  class_name: string;
  section_name: string;
  total_students: number;
  present: number;
  absent: number;
  leave: number;
}

export function downloadClassSectionSummaryPdf(
  data: {
    summary: ClassSectionSummaryPdfEntry[];
    totals: { total_students: number; present: number; absent: number; leave: number };
  },
  filters: { date: string; sessionLabel?: string; schoolName?: string },
) {
  const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
  const subtitle = [
    `Date: ${filters.date}`,
    filters.sessionLabel ? `Session: ${filters.sessionLabel}` : null,
  ]
    .filter(Boolean)
    .join("  |  ");
  const y = header(doc, "Class-Section Attendance Summary", subtitle, filters.schoolName);

  autoTable(doc, {
    startY: y + 2,
    head: [["Class", "Section", "Students", "Present", "Leave", "Absent"]],
    body: data.summary.map((r) => [
      r.class_name,
      r.section_name,
      r.total_students,
      r.present,
      r.leave,
      r.absent,
    ]),
    foot: [
      [
        "Total",
        "",
        data.totals.total_students,
        data.totals.present,
        data.totals.leave,
        data.totals.absent,
      ],
    ],
    styles: { fontSize: 10 },
    headStyles: { halign: "center" },
    footStyles: { halign: "center", fontStyle: "bold" },
    columnStyles: {
      2: { halign: "center" },
      3: { halign: "center" },
      4: { halign: "center" },
      5: { halign: "center" },
    },
    didDrawPage: (pageData) => footer(doc, pageData),
  });

  save(doc, `class_section_attendance_summary_${filters.date}`);
}

export function downloadDailyAttendancePdf(
  data: DailyAttendancePdfData,
  filters: { date: string; sessionLabel?: string; classLabel?: string; sectionLabel?: string; schoolName?: string },
) {
  const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
  const subtitle = [
    `Date: ${filters.date}`,
    filters.sessionLabel ? `Session: ${filters.sessionLabel}` : null,
    filters.classLabel ? `Class: ${filters.classLabel}` : null,
    filters.sectionLabel ? `Section: ${filters.sectionLabel}` : null,
  ]
    .filter(Boolean)
    .join("  |  ");
  let y = header(doc, "Daily Attendance Report", subtitle, filters.schoolName);
  y = summaryLine(doc, y + 2, [
    `Total: ${data.total}`,
    `Present: ${data.present}`,
    `Absent: ${data.absent}`,
    `Leave: ${data.leave}`,
    `Attendance %: ${data.percentage}%`,
  ]);

  const records = [...data.records].sort((a, b) => compareRollNumbers(a.roll_number, b.roll_number));
  autoTable(doc, {
    startY: y,
    head: [["Roll No.", "Student Name", "Father Name", "Status"]],
    body: records.map((r) => [r.roll_number || "-", r.student_name || "-", r.father_name || "-", r.status || "-"]),
    styles: { fontSize: 9 },
    columnStyles: { 3: { halign: "center" } },
    didDrawPage: (data) => footer(doc, data),
  });

  save(
    doc,
    `daily_attendance_${filters.date}${filters.classLabel ? `_${filters.classLabel}` : ""}${filters.sectionLabel ? `_${filters.sectionLabel}` : ""}`,
  );
}

export function downloadClassWiseAttendancePdf(
  summary: SummaryPdfEntry[],
  filters: { classLabel?: string; sectionLabel?: string; sessionLabel?: string; startDate: string; endDate: string; schoolName?: string },
) {
  const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
  const subtitle = [
    filters.sessionLabel ? `Session: ${filters.sessionLabel}` : null,
    filters.classLabel ? `Class: ${filters.classLabel}` : null,
    filters.sectionLabel ? `Section: ${filters.sectionLabel}` : null,
    `${filters.startDate} to ${filters.endDate}`,
  ]
    .filter(Boolean)
    .join("  |  ");
  const y = header(doc, "Class-wise Attendance Report", subtitle, filters.schoolName);

  const rows = [...summary].sort((a, b) => compareRollNumbers(a.roll_number, b.roll_number));
  autoTable(doc, {
    startY: y + 2,
    head: [["Roll No.", "Student Name", "Total", "Present", "Absent", "Leave", "%"]],
    body: rows.map((s) => [
      s.roll_number || "-",
      s.student_name || "-",
      s.total,
      s.present,
      s.absent,
      s.leave,
      `${s.percentage}%`,
    ]),
    styles: { fontSize: 9 },
    headStyles: { halign: "center" },
    columnStyles: { 2: { halign: "center" }, 3: { halign: "center" }, 4: { halign: "center" }, 5: { halign: "center" }, 6: { halign: "center" } },
    didDrawPage: (data) => footer(doc, data),
  });

  save(doc, `class_wise_attendance${filters.classLabel ? `_${filters.classLabel}` : ""}${filters.sectionLabel ? `_${filters.sectionLabel}` : ""}`);
}

export function downloadStudentHistoryAttendancePdf(
  data: StudentHistoryPdfData,
  filters: { studentLabel?: string; sessionLabel?: string; startDate?: string; endDate?: string; schoolName?: string },
) {
  const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
  const subtitle = [
    filters.studentLabel || null,
    filters.sessionLabel ? `Session: ${filters.sessionLabel}` : null,
    filters.startDate || filters.endDate ? `${filters.startDate || "..."} to ${filters.endDate || "..."}` : null,
  ]
    .filter(Boolean)
    .join("  |  ");
  let y = header(doc, "Student Attendance History", subtitle, filters.schoolName);
  y = summaryLine(doc, y + 2, [
    `Total Days: ${data.total}`,
    `Present: ${data.present}`,
    `Absent: ${data.absent}`,
    `Leave: ${data.leave}`,
    `Attendance %: ${data.percentage}%`,
  ]);

  autoTable(doc, {
    startY: y,
    head: [["Date", "Status"]],
    body: data.records.map((r) => [r.attendance_date || "-", r.status || "-"]),
    styles: { fontSize: 9 },
    columnStyles: { 1: { halign: "center" } },
    didDrawPage: (data) => footer(doc, data),
  });

  save(doc, `student_attendance_history${filters.studentLabel ? `_${filters.studentLabel}` : ""}`);
}

export function downloadMonthlyAttendancePdf(
  data: { total_students: number; grand_total: number; grand_percentage: number; summary: SummaryPdfEntry[] },
  filters: { month: string; sessionLabel?: string; classLabel?: string; sectionLabel?: string; schoolName?: string },
) {
  const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
  const subtitle = [
    `Month: ${filters.month}`,
    filters.sessionLabel ? `Session: ${filters.sessionLabel}` : null,
    filters.classLabel ? `Class: ${filters.classLabel}` : null,
    filters.sectionLabel ? `Section: ${filters.sectionLabel}` : null,
  ]
    .filter(Boolean)
    .join("  |  ");
  let y = header(doc, "Monthly Attendance Summary", subtitle, filters.schoolName);
  y = summaryLine(doc, y + 2, [
    `Students: ${data.total_students}`,
    `Grand Total Days: ${data.grand_total}`,
    `Overall %: ${data.grand_percentage}%`,
  ]);

  const rows = [...data.summary].sort((a, b) => compareRollNumbers(a.roll_number, b.roll_number));
  autoTable(doc, {
    startY: y,
    head: [["Roll No.", "Student Name", "Total", "Present", "Absent", "Leave", "%"]],
    body: rows.map((s) => [
      s.roll_number || "-",
      s.student_name || "-",
      s.total,
      s.present,
      s.absent,
      s.leave,
      `${s.percentage}%`,
    ]),
    styles: { fontSize: 9 },
    headStyles: { halign: "center" },
    columnStyles: { 2: { halign: "center" }, 3: { halign: "center" }, 4: { halign: "center" }, 5: { halign: "center" }, 6: { halign: "center" } },
    didDrawPage: (data) => footer(doc, data),
  });

  save(doc, `monthly_attendance_${filters.month}${filters.classLabel ? `_${filters.classLabel}` : ""}${filters.sectionLabel ? `_${filters.sectionLabel}` : ""}`);
}

export function downloadAbsenteeAttendancePdf(
  data: AbsenteePdfData,
  filters: { date: string; sessionLabel?: string; classLabel?: string; sectionLabel?: string; schoolName?: string },
) {
  const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
  const subtitle = [
    `Date: ${filters.date}`,
    filters.sessionLabel ? `Session: ${filters.sessionLabel}` : null,
    filters.classLabel ? `Class: ${filters.classLabel}` : null,
    filters.sectionLabel ? `Section: ${filters.sectionLabel}` : null,
  ]
    .filter(Boolean)
    .join("  |  ");
  let y = header(doc, "Absentee List", subtitle, filters.schoolName);
  y = summaryLine(doc, y + 2, [`Total Absent: ${data.total_absent}`]);

  const records = [...data.records].sort((a, b) => compareRollNumbers(a.roll_number, b.roll_number));
  autoTable(doc, {
    startY: y,
    head: [["Roll No.", "Student Name", "Father Name"]],
    body: records.map((r) => [r.roll_number || "-", r.student_name || "-", r.father_name || "-"]),
    styles: { fontSize: 9 },
    didDrawPage: (data) => footer(doc, data),
  });

  save(doc, `absentee_list_${filters.date}${filters.classLabel ? `_${filters.classLabel}` : ""}${filters.sectionLabel ? `_${filters.sectionLabel}` : ""}`);
}

export function downloadPercentageAttendancePdf(
  data: { total_students: number; grand_total: number; grand_percentage: number; summary: SummaryPdfEntry[] },
  filters: { sessionLabel?: string; classLabel?: string; sectionLabel?: string; startDate: string; endDate: string; schoolName?: string },
) {
  const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
  const subtitle = [
    filters.sessionLabel ? `Session: ${filters.sessionLabel}` : null,
    filters.classLabel ? `Class: ${filters.classLabel}` : null,
    filters.sectionLabel ? `Section: ${filters.sectionLabel}` : null,
    `${filters.startDate} to ${filters.endDate}`,
  ]
    .filter(Boolean)
    .join("  |  ");
  let y = header(doc, "Attendance Percentage", subtitle, filters.schoolName);
  y = summaryLine(doc, y + 2, [
    `Students: ${data.total_students}`,
    `Grand Total Days: ${data.grand_total}`,
    `Overall %: ${data.grand_percentage}%`,
  ]);

  const rows = [...data.summary].sort((a, b) => compareRollNumbers(a.roll_number, b.roll_number));
  autoTable(doc, {
    startY: y,
    head: [["Roll No.", "Student Name", "Total", "Present", "%"]],
    body: rows.map((s) => [s.roll_number || "-", s.student_name || "-", s.total, s.present, `${s.percentage}%`]),
    styles: { fontSize: 9 },
    headStyles: { halign: "center" },
    columnStyles: { 2: { halign: "center" }, 3: { halign: "center" }, 4: { halign: "center" } },
    didDrawPage: (data) => footer(doc, data),
  });

  save(doc, `attendance_percentage${filters.classLabel ? `_${filters.classLabel}` : ""}${filters.sectionLabel ? `_${filters.sectionLabel}` : ""}`);
}

