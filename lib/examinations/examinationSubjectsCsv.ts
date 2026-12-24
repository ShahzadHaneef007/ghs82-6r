import { parseCsvBuffer } from "@/lib/marks/marksCsvImport";

export interface ExaminationSubjectCsvRow {
  row?: number;
  id?: string;
  class_name: string;
  section_name: string;
  subject_name: string;
  maximum_marks: number;
  passing_marks: number;
}

export interface CsvIssue {
  row: number;
  message: string;
}

export interface ParsedExaminationSubjectsCsv {
  rows: ExaminationSubjectCsvRow[];
  errors: CsvIssue[];
}

export interface BuildExaminationSubjectsCsvOptions {
  template?: boolean;
  blankRows?: number;
}

const REQUIRED_HEADERS = [
  "class",
  "section",
  "subject",
  "maximum_marks",
  "passing_marks",
] as const;

const FULL_HEADERS = ["id", ...REQUIRED_HEADERS] as const;

const CLASS_ALIASES = ["class", "class_name", "class name", "grade"];
const SECTION_ALIASES = ["section", "section_name", "section name"];
const SUBJECT_ALIASES = ["subject", "subject_name", "subject name"];
const MAXIMUM_ALIASES = ["maximum_marks", "max_marks", "maximum", "max"];
const PASSING_ALIASES = ["passing_marks", "pass_marks", "passing", "pass"];
const ID_ALIASES = ["id", "examination_subject_id", "subject_entry_id"];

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

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    value,
  );
}

function parseInteger(
  value: string,
  label: string,
  options: { positive: boolean; errors: string[] },
): number | null {
  if (value === "") {
    options.errors.push(`${label} is required.`);
    return null;
  }
  if (!/^\d+$/.test(value)) {
    options.errors.push(`${label} must be a whole number.`);
    return null;
  }
  const parsed = Number(value);
  if (options.positive && parsed <= 0) {
    options.errors.push(`${label} must be greater than zero.`);
    return null;
  }
  if (!options.positive && parsed < 0) {
    options.errors.push(`${label} cannot be negative.`);
    return null;
  }
  return parsed;
}

function escapeCsvValue(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function parseExaminationSubjectsCsv(
  input: Buffer | string,
): ParsedExaminationSubjectsCsv {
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

  const idIndex = findColumn(headers, ID_ALIASES);
  const classIndex = findColumn(headers, CLASS_ALIASES);
  const sectionIndex = findColumn(headers, SECTION_ALIASES);
  const subjectIndex = findColumn(headers, SUBJECT_ALIASES);
  const maximumIndex = findColumn(headers, MAXIMUM_ALIASES);
  const passingIndex = findColumn(headers, PASSING_ALIASES);

  const missing = [
    classIndex === -1 ? "class" : null,
    sectionIndex === -1 ? "section" : null,
    subjectIndex === -1 ? "subject" : null,
    maximumIndex === -1 ? "maximum_marks" : null,
    passingIndex === -1 ? "passing_marks" : null,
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

  const parsedRows: ExaminationSubjectCsvRow[] = [];
  const errors: CsvIssue[] = [];
  const seenKeys = new Set<string>();

  for (let index = 1; index < rows.length; index += 1) {
    const values = rows[index];
    const rowNumber = index + 1;
    if (values.every((value) => value.trim() === "")) continue;

    const get = (column: number): string =>
      column >= 0 && column < values.length ? values[column].trim() : "";

    const id = idIndex >= 0 ? get(idIndex) : "";
    const className = get(classIndex);
    const sectionName = get(sectionIndex);
    const subjectName = get(subjectIndex);
    const maximumValue = get(maximumIndex);
    const passingValue = get(passingIndex);
    const rowErrors: string[] = [];

    if (className === "") rowErrors.push("Class is required.");
    if (sectionName === "") rowErrors.push("Section is required.");
    if (subjectName === "") rowErrors.push("Subject is required.");

    const maximumMarks = parseInteger(maximumValue, "Maximum marks", {
      positive: true,
      errors: rowErrors,
    });
    const passingMarks = parseInteger(passingValue, "Passing marks", {
      positive: false,
      errors: rowErrors,
    });

    if (
      maximumMarks !== null &&
      passingMarks !== null &&
      passingMarks > maximumMarks
    ) {
      rowErrors.push("Passing marks cannot exceed maximum marks.");
    }

    if (id !== "" && !isUuid(id)) {
      rowErrors.push("ID must be a valid UUID.");
    }

    if (rowErrors.length === 0) {
      const key = `${className}\u0000${sectionName}\u0000${subjectName}`.toLowerCase();
      if (seenKeys.has(key)) {
        rowErrors.push("Duplicate class/section/subject row.");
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
      id: id === "" ? undefined : id,
      class_name: className,
      section_name: sectionName,
      subject_name: subjectName,
      maximum_marks: maximumMarks as number,
      passing_marks: passingMarks as number,
    });
  }

  return { rows: parsedRows, errors };
}

export function buildExaminationSubjectsCsv(
  rows: ExaminationSubjectCsvRow[],
  options: BuildExaminationSubjectsCsvOptions = {},
): string {
  const template = options.template ?? false;
  const headers: string[] = template ? [...REQUIRED_HEADERS] : [...FULL_HEADERS];
  const blankRows = options.blankRows ?? 5;
  const lines: string[] = [headers.join(",")];

  for (const row of rows) {
    const values = template
      ? [
          row.class_name,
          row.section_name,
          row.subject_name,
          String(row.maximum_marks),
          String(row.passing_marks),
        ]
      : [
          row.id ?? "",
          row.class_name,
          row.section_name,
          row.subject_name,
          String(row.maximum_marks),
          String(row.passing_marks),
        ];
    lines.push(values.map(escapeCsvValue).join(","));
  }

  for (let index = 0; index < blankRows; index += 1) {
    lines.push(headers.map(() => "").join(","));
  }

  return `${lines.join("\r\n")}\r\n`;
}

export function buildExaminationSubjectsTemplateCsv(): string {
  return buildExaminationSubjectsCsv([], { template: true, blankRows: 5 });
}