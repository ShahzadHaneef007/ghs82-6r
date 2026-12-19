import { parseCsvBuffer } from "@/lib/marks/marksCsvImport";

export interface TeacherAssignmentCsvRow {
  row?: number;
  teacher: string;
  class: string;
  section: string;
  subject: string;
  academic_session: string;
  created?: string;
  actions?: string;
}

export interface TeacherAssignmentExportRow {
  teacher: string;
  class: string;
  section: string;
  subject: string;
  academic_session: string;
  created: string;
  actions: string;
}

export interface CsvIssue {
  row: number;
  message: string;
}

export interface ParsedTeacherAssignmentsCsv {
  rows: TeacherAssignmentCsvRow[];
  errors: CsvIssue[];
}

interface BuildTeacherAssignmentsCsvOptions {
  blankRows?: number;
}

const REQUIRED_HEADERS = [
  "teacher",
  "class",
  "section",
  "subject",
  "academic_session",
] as const;

const EXPORT_HEADERS = [
  "Teacher",
  "Class",
  "Section",
  "Subject",
  "Academic Session",
  "Created",
  "Actions",
] as const;

function normalizeHeader(header: string): string {
  return header
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_")
    .replace(/^"+|"+$/g, "")
    .replace(/^'|'$/g, "");
}

function findColumn(headers: string[], aliases: string[]): number {
  const normalized = headers.map(normalizeHeader);
  for (const alias of aliases) {
    const index = normalized.findIndex((header) => header === alias);
    if (index !== -1) return index;
  }
  return -1;
}

export function parseTeacherAssignmentsCsv(
  input: Buffer | string,
): ParsedTeacherAssignmentsCsv {
  const rows = parseCsvBuffer(input);
  if (rows.length === 0) {
    return {
      rows: [],
      errors: [{ row: 0, message: "The CSV file is empty." }],
    };
  }

  const headers = rows[0].map((header) => header.trim());
  if (headers.length === 0 || headers.every((header) => header === "")) {
    return {
      rows: [],
      errors: [{ row: 0, message: "The CSV file has no header row." }],
    };
  }

  const teacherIndex = findColumn(headers, [
    "teacher",
    "teacher_name",
    "teacher name",
  ]);
  const classIndex = findColumn(headers, [
    "class",
    "class_name",
    "class name",
    "grade",
  ]);
  const sectionIndex = findColumn(headers, [
    "section",
    "section_name",
    "section name",
  ]);
  const subjectIndex = findColumn(headers, [
    "subject",
    "subject_name",
    "subject name",
  ]);
  const sessionIndex = findColumn(headers, [
    "academic_session",
    "academic session",
    "session",
  ]);

  const missing = [
    teacherIndex === -1 ? "teacher" : null,
    classIndex === -1 ? "class" : null,
    sectionIndex === -1 ? "section" : null,
    subjectIndex === -1 ? "subject" : null,
    sessionIndex === -1 ? "academic_session" : null,
  ].filter((column): column is string => column !== null);

  if (missing.length > 0) {
    return {
      rows: [],
      errors: [
        {
          row: 0,
          message: `Missing required column(s): ${missing.join(", ")}.`,
        },
      ],
    };
  }

  const parsedRows: TeacherAssignmentCsvRow[] = [];
  const errors: CsvIssue[] = [];
  const seenKeys = new Set<string>();

  for (let index = 1; index < rows.length; index += 1) {
    const values = rows[index];
    const rowNumber = index + 1;
    if (values.every((value) => value.trim() === "")) continue;

    const get = (column: number): string =>
      column >= 0 && column < values.length ? values[column].trim() : "";

    const teacher = get(teacherIndex);
    const className = get(classIndex);
    const sectionName = get(sectionIndex);
    const subjectName = get(subjectIndex);
    const sessionName = get(sessionIndex);
    const rowErrors: string[] = [];

    if (teacher === "") rowErrors.push("Teacher is required.");
    if (className === "") rowErrors.push("Class is required.");
    if (sectionName === "") rowErrors.push("Section is required.");
    if (subjectName === "") rowErrors.push("Subject is required.");
    if (sessionName === "") rowErrors.push("Academic session is required.");

    if (rowErrors.length === 0) {
      const key = `${teacher}\u0000${className}\u0000${sectionName}\u0000${subjectName}\u0000${sessionName}`.toLowerCase();
      if (seenKeys.has(key)) {
        rowErrors.push("Duplicate teacher assignment row.");
      } else {
        seenKeys.add(key);
      }
    }

    if (rowErrors.length > 0) {
      errors.push({ row: rowNumber, message: rowErrors.join(" ") });
      continue;
    }

    parsedRows.push({
      row: rowNumber,
      teacher,
      class: className,
      section: sectionName,
      subject: subjectName,
      academic_session: sessionName,
    });
  }

  return { rows: parsedRows, errors };
}

export function buildTeacherAssignmentsCsv(
  rows: TeacherAssignmentCsvRow[],
  options: BuildTeacherAssignmentsCsvOptions = {},
): string {
  const blankRows = options.blankRows ?? 5;
  const lines: string[] = [REQUIRED_HEADERS.join(",")];

  for (const row of rows) {
    const values = [
      row.teacher,
      row.class,
      row.section,
      row.subject,
      row.academic_session,
    ];
    lines.push(values.map(escapeCsvValue).join(","));
  }

  for (let index = 0; index < blankRows; index += 1) {
    lines.push(REQUIRED_HEADERS.map(() => "").join(","));
  }

  return `${lines.join("\r\n")}\r\n`;
}

export function buildTeacherAssignmentsTemplateCsv(): string {
  return buildTeacherAssignmentsCsv(
    [
      {
        teacher: "Ali Khan",
        class: "3",
        section: "A",
        subject: "Mathematics",
        academic_session: "2026-2027",
      },
    ],
    { blankRows: 5 },
  );
}

export function buildTeacherAssignmentsExportCsv(
  rows: TeacherAssignmentExportRow[],
  blankRows: number = 5,
): string {
  const lines: string[] = [EXPORT_HEADERS.join(",")];

  for (const row of rows) {
    const values = [
      row.teacher,
      row.class,
      row.section,
      row.subject,
      row.academic_session,
      row.created,
      row.actions,
    ];
    lines.push(values.map(escapeCsvValue).join(","));
  }

  for (let index = 0; index < blankRows; index += 1) {
    lines.push(EXPORT_HEADERS.map(() => "").join(","));
  }

  return `${lines.join("\r\n")}\r\n`;
}

function escapeCsvValue(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}
