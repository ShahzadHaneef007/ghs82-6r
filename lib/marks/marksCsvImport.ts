export interface MarksCsvSubject {
  examinationSubjectId: string;
  subjectId: string;
  name: string;
  maximumMarks: number;
  passingMarks: number;
  markStatus: string;
}

export interface MarksCsvStudent {
  id: string;
  rollNumber: string | null;
  firstName: string;
  lastName: string;
  fatherName: string | null;
  sisStudentId: string | null;
}

export interface ResolvedMarksContext {
  session: { id: string; name: string };
  examination: { id: string; title: string; type: string; status: string };
  class: { id: string; name: string };
  section: { id: string; name: string };
  subjects: MarksCsvSubject[];
  students: MarksCsvStudent[];
  eligibleSubjectIdsByStudent: Record<string, string[]>;
  authorizedSubjectIds: string[] | null;
  isAdmin: boolean;
}

export interface MarkEntryInput {
  examination_subject_id: string;
  student_id: string;
  obtained_marks: number | null;
  is_absent: boolean;
}

export interface MarksCsvColumn {
  index: number;
  header: string;
}

export interface MarksCsvColumnMap {
  session: number;
  exam: number;
  class: number;
  section: number;
  roll: number;
  studentName: number | null;
  teacherName: number | null;
  subjectColumns: MarksCsvColumn[];
}

export interface MarksCsvMetadata {
  sessionName: string;
  examTerm: string;
  className: string;
  sectionName: string;
  teacherName: string | null;
}

export interface ParsedMarksCsv {
  headers: string[];
  rows: string[][];
  columnMap: MarksCsvColumnMap;
  metadata: MarksCsvMetadata;
}

export interface MarksCsvSubjectColumn {
  index: number;
  header: string;
  examinationSubjectId: string;
  subjectId: string;
  name: string;
  maximumMarks: number;
  passingMarks: number;
  markStatus: string;
  authorized: boolean;
  locked: boolean;
}

export interface MarksCsvRowIssue {
  rowNumber: number;
  rollNumber: string;
  studentId: string | null;
  studentName: string | null;
  errors: string[];
  cellErrors: Record<string, string>;
  validMarks: MarkEntryInput[];
  marks: number;
  absent: number;
  pending: number;
  valid: boolean;
}

export interface MarksCsvSummary {
  totalRows: number;
  validRows: number;
  invalidRows: number;
  matchedStudents: number;
  unmatchedRolls: number;
  duplicateRolls: number;
  marksToSave: number;
  absentCells: number;
  pendingCells: number;
  cellErrorCount: number;
  rowErrorCount: number;
  skippedCells: number;
}

export interface MarksCsvPlan {
  ok: boolean;
  error?: string;
  subjects: MarksCsvSubjectColumn[];
  rows: MarksCsvRowIssue[];
  summary: MarksCsvSummary;
  validMarks: MarkEntryInput[];
}

export type MarksCell =
  | { kind: "pending" }
  | { kind: "absent" }
  | { kind: "numeric"; value: number }
  | { kind: "invalid"; error: string };

const REQUIRED_ALIASES: Record<"session" | "exam" | "class" | "section" | "roll", string[]> = {
  session: ["academic session", "session", "academic_session"],
  exam: ["exam / term", "exam/term", "exam term", "examination", "exam", "term"],
  class: ["class", "class name"],
  section: ["section", "section name"],
  roll: ["roll number", "rollno", "roll_no", "roll"],
};

const OPTIONAL_ALIASES: Record<"studentName" | "teacherName", string[]> = {
  studentName: ["student name"],
  teacherName: ["teacher name", "entered by", "teacher"],
};

export function normalizeHeaderName(header: string): string {
  return header.replace(/^\uFEFF/, "").trim().toLowerCase().replace(/\s+/g, " ");
}

export function normalizeSubjectName(name: string): string {
  return normalizeHeaderName(name);
}

function detectDelimiter(text: string): string {
  const firstLine = text.split(/\r?\n/, 1)[0] || "";
  let commas = 0;
  let semicolons = 0;
  let tabs = 0;
  let inQuotes = false;

  for (let i = 0; i < firstLine.length; i++) {
    const char = firstLine[i];
    if (char === '"') {
      if (inQuotes && firstLine[i + 1] === '"') i++;
      else inQuotes = !inQuotes;
      continue;
    }
    if (inQuotes) continue;
    if (char === ",") commas++;
    else if (char === ";") semicolons++;
    else if (char === "\t") tabs++;
  }

  if (semicolons > commas && semicolons >= tabs) return ";";
  if (tabs > commas && tabs > semicolons) return "\t";
  return ",";
}

export function parseCsvBuffer(input: Buffer | string): string[][] {
  const text = typeof input === "string" ? input : input.toString("utf8");
  const cleaned = text.replace(/^\uFEFF/, "");
  if (!cleaned.trim()) return [];

  const delimiter = detectDelimiter(cleaned);
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = "";
  let inQuotes = false;
  let i = 0;

  while (i < cleaned.length) {
    const char = cleaned[i];

    if (char === '"') {
      if (inQuotes && cleaned[i + 1] === '"') {
        currentField += '"';
        i += 2;
        continue;
      }
      inQuotes = !inQuotes;
      i++;
      continue;
    }

    if (char === delimiter && !inQuotes) {
      currentRow.push(currentField);
      currentField = "";
      i++;
      continue;
    }

    if ((char === "\n" || char === "\r") && !inQuotes) {
      if (char === "\r" && cleaned[i + 1] === "\n") i++;
      currentRow.push(currentField);
      if (currentRow.length > 1 || currentRow[0] !== "") rows.push(currentRow);
      currentRow = [];
      currentField = "";
      i++;
      continue;
    }

    currentField += char;
    i++;
  }

  if (currentRow.length > 0 || currentField !== "") {
    currentRow.push(currentField);
    if (currentRow.length > 1 || currentRow[0] !== "") rows.push(currentRow);
  }

  return rows;
}

function findAlias(headers: string[], aliases: string[]): number {
  const normalized = headers.map(normalizeHeaderName);
  for (const alias of aliases) {
    const index = normalized.findIndex((header) => header === alias);
    if (index !== -1) return index;
  }
  return -1;
}

export function resolveMarksCsvColumnMap(
  headers: string[],
): { columnMap: MarksCsvColumnMap | null; error?: string } {
  if (!headers || headers.length === 0) {
    return { columnMap: null, error: "The CSV file is empty." };
  }

  const normalized = headers.map(normalizeHeaderName);
  const seen = new Map<string, number>();
  for (let i = 0; i < normalized.length; i++) {
    if (normalized[i] === "") {
      return { columnMap: null, error: `Column ${i + 1} has an empty header.` };
    }
    if (seen.has(normalized[i])) {
      return { columnMap: null, error: `Duplicate column "${headers[i]}".` };
    }
    seen.set(normalized[i], i);
  }

  const session = findAlias(headers, REQUIRED_ALIASES.session);
  const exam = findAlias(headers, REQUIRED_ALIASES.exam);
  const classIdx = findAlias(headers, REQUIRED_ALIASES.class);
  const section = findAlias(headers, REQUIRED_ALIASES.section);
  const roll = findAlias(headers, REQUIRED_ALIASES.roll);
  const studentName = findAlias(headers, OPTIONAL_ALIASES.studentName);
  const teacherName = findAlias(headers, OPTIONAL_ALIASES.teacherName);

  const missing: string[] = [];
  if (session === -1) missing.push("Academic Session");
  if (exam === -1) missing.push("Exam / Term");
  if (classIdx === -1) missing.push("Class");
  if (section === -1) missing.push("Section");
  if (roll === -1) missing.push("Roll Number");
  if (missing.length > 0) {
    return { columnMap: null, error: `Missing required column(s): ${missing.join(", ")}.` };
  }

  const used = new Set([session, exam, classIdx, section, roll]);
  if (studentName !== -1) used.add(studentName);
  if (teacherName !== -1) used.add(teacherName);

  const subjectColumns = headers
    .map((header, index) => ({ index, header }))
    .filter((column) => !used.has(column.index));

  if (subjectColumns.length === 0) {
    return { columnMap: null, error: "No subject columns found. Add one column per subject." };
  }

  return {
    columnMap: {
      session,
      exam,
      class: classIdx,
      section,
      roll,
      studentName: studentName === -1 ? null : studentName,
      teacherName: teacherName === -1 ? null : teacherName,
      subjectColumns,
    },
  };
}

function getCell(row: string[], index: number): string {
  if (index < 0 || index >= row.length) return "";
  return (row[index] || "").trim();
}

export function extractMarksCsvMetadata(
  parsed: Pick<ParsedMarksCsv, "rows" | "columnMap">,
): { metadata: MarksCsvMetadata | null; error?: string } {
  const { rows, columnMap } = parsed;
  const dataRows = rows.slice(1).filter((row) => row.some((cell) => cell.trim() !== ""));
  if (dataRows.length === 0) {
    return { metadata: null, error: "The CSV file has no data rows." };
  }

  const first = dataRows[0];
  const metadata: MarksCsvMetadata = {
    sessionName: getCell(first, columnMap.session),
    examTerm: getCell(first, columnMap.exam),
    className: getCell(first, columnMap.class),
    sectionName: getCell(first, columnMap.section),
    teacherName:
      columnMap.teacherName !== null ? getCell(first, columnMap.teacherName) || null : null,
  };

  if (
    !metadata.sessionName ||
    !metadata.examTerm ||
    !metadata.className ||
    !metadata.sectionName
  ) {
    return {
      metadata: null,
      error: "Row 2 is missing Academic Session, Exam / Term, Class, or Section.",
    };
  }

  const firstValues = [
    metadata.sessionName.toLowerCase(),
    metadata.examTerm.toLowerCase(),
    metadata.className.toLowerCase(),
    metadata.sectionName.toLowerCase(),
  ];

  for (let i = 1; i < dataRows.length; i++) {
    const row = dataRows[i];
    const values = [
      getCell(row, columnMap.session).toLowerCase(),
      getCell(row, columnMap.exam).toLowerCase(),
      getCell(row, columnMap.class).toLowerCase(),
      getCell(row, columnMap.section).toLowerCase(),
    ];
    for (let j = 0; j < values.length; j++) {
      if (values[j] !== firstValues[j]) {
        return {
          metadata: null,
          error: `Row ${i + 2} has different metadata than row 2. All rows must use the same Academic Session, Exam / Term, Class, and Section.`,
        };
      }
    }
  }

  return { metadata };
}

export function parseMarksCsv(
  input: Buffer | string,
): { parsed: ParsedMarksCsv | null; error?: string } {
  const rows = parseCsvBuffer(input);
  if (rows.length === 0) {
    return { parsed: null, error: "The CSV file is empty." };
  }

  const headers = rows[0].map((header) => header.trim());
  const resolved = resolveMarksCsvColumnMap(headers);
  if (!resolved.columnMap) {
    return { parsed: null, error: resolved.error };
  }

  const base = { headers, rows, columnMap: resolved.columnMap };
  const metadataResult = extractMarksCsvMetadata(base);
  if (!metadataResult.metadata) {
    return { parsed: null, error: metadataResult.error };
  }

  return { parsed: { ...base, metadata: metadataResult.metadata } };
}

export function parseMarksCell(raw: string, maximumMarks: number): MarksCell {
  const value = raw.trim();
  if (value === "") return { kind: "pending" };

  const upper = value.toUpperCase();
  if (upper === "A" || upper === "ABSENT") return { kind: "absent" };

  if (/^-\d+$/.test(value)) {
    return { kind: "invalid", error: "Marks cannot be negative." };
  }
  if (!/^\d+$/.test(value)) {
    return { kind: "invalid", error: "Marks must be a whole number." };
  }

  const numeric = Number(value);
  if (numeric > maximumMarks) {
    return {
      kind: "invalid",
      error: `Marks ${numeric} exceed the maximum of ${maximumMarks}.`,
    };
  }

  return { kind: "numeric", value: numeric };
}

function emptySummary(): MarksCsvSummary {
  return {
    totalRows: 0,
    validRows: 0,
    invalidRows: 0,
    matchedStudents: 0,
    unmatchedRolls: 0,
    duplicateRolls: 0,
    marksToSave: 0,
    absentCells: 0,
    pendingCells: 0,
    cellErrorCount: 0,
    rowErrorCount: 0,
    skippedCells: 0,
  };
}

function fileErrorPlan(error: string, subjects: MarksCsvSubjectColumn[] = []): MarksCsvPlan {
  return {
    ok: false,
    error,
    subjects,
    rows: [],
    summary: emptySummary(),
    validMarks: [],
  };
}

export function buildMarksImportPlan(
  parsed: ParsedMarksCsv,
  context: ResolvedMarksContext,
): MarksCsvPlan {
  if (context.subjects.length === 0) {
    return fileErrorPlan("No examination subjects found for this examination and class.");
  }
  if (context.students.length === 0) {
    return fileErrorPlan("No active students found for this class, section, and session.");
  }

  const { columnMap } = parsed;
  const subjectsByName = new Map<string, MarksCsvSubject>();
  for (const subject of context.subjects) {
    subjectsByName.set(normalizeSubjectName(subject.name), subject);
  }

  const mappedColumns: MarksCsvSubjectColumn[] = [];
  const seenSubjectIds = new Set<string>();
  const unknownColumns: string[] = [];

  for (const column of columnMap.subjectColumns) {
    const subject = subjectsByName.get(normalizeSubjectName(column.header));
    if (!subject) {
      unknownColumns.push(column.header);
      continue;
    }
    if (seenSubjectIds.has(subject.examinationSubjectId)) {
      return fileErrorPlan(`Subject column "${column.header}" maps to a duplicate subject.`);
    }
    seenSubjectIds.add(subject.examinationSubjectId);
    mappedColumns.push({
      index: column.index,
      header: column.header,
      examinationSubjectId: subject.examinationSubjectId,
      subjectId: subject.subjectId,
      name: subject.name,
      maximumMarks: subject.maximumMarks,
      passingMarks: subject.passingMarks,
      markStatus: subject.markStatus,
      authorized:
        context.authorizedSubjectIds === null ||
        context.authorizedSubjectIds.includes(subject.examinationSubjectId),
      locked:
        !context.isAdmin &&
        subject.markStatus !== "DRAFT" &&
        subject.markStatus !== "RETURNED",
    });
  }

  if (unknownColumns.length > 0) {
    return fileErrorPlan(
      `Unknown subject column(s): ${unknownColumns.join(", ")}. Columns must match subject names in this examination.`,
      mappedColumns,
    );
  }

  const missingSubjects = context.subjects.filter(
    (subject) => !seenSubjectIds.has(subject.examinationSubjectId),
  );
  if (missingSubjects.length > 0) {
    return fileErrorPlan(
      `Missing subject column(s) for: ${missingSubjects.map((subject) => subject.name).join(", ")}.`,
      mappedColumns,
    );
  }

  const indexedRows: Array<{ row: string[]; rowNumber: number }> = [];
  parsed.rows.slice(1).forEach((row, index) => {
    if (row.some((cell) => cell.trim() !== "")) {
      indexedRows.push({ row, rowNumber: index + 2 });
    }
  });
  if (indexedRows.length === 0) {
    return fileErrorPlan("The CSV file has no data rows.");
  }

  const studentsByRoll = new Map<string, MarksCsvStudent[]>();
  for (const student of context.students) {
    const roll = (student.rollNumber || "").trim();
    if (!roll) continue;
    const list = studentsByRoll.get(roll);
    if (list) list.push(student);
    else studentsByRoll.set(roll, [student]);
  }

  const firstRowByRoll = new Map<string, number>();
  const duplicateRowNumbers = new Set<number>();
  for (const { row, rowNumber } of indexedRows) {
    const roll = getCell(row, columnMap.roll);
    if (!roll) continue;
    const firstRow = firstRowByRoll.get(roll);
    if (firstRow === undefined) firstRowByRoll.set(roll, rowNumber);
    else duplicateRowNumbers.add(rowNumber);
  }

  const rowsWithIssues: MarksCsvRowIssue[] = [];
  const summary = emptySummary();
  let totalPending = 0;
  let totalNonPending = 0;

  for (const { row, rowNumber } of indexedRows) {
    const roll = getCell(row, columnMap.roll);
    const csvStudentName =
      columnMap.studentName !== null ? getCell(row, columnMap.studentName) : null;

    let pending = 0;
    let nonPending = 0;
    for (const column of columnMap.subjectColumns) {
      if (getCell(row, column.index) === "") pending++;
      else nonPending++;
    }
    totalPending += pending;
    totalNonPending += nonPending;

    const issue: MarksCsvRowIssue = {
      rowNumber,
      rollNumber: roll,
      studentId: null,
      studentName: csvStudentName,
      errors: [],
      cellErrors: {},
      validMarks: [],
      marks: 0,
      absent: 0,
      pending,
      valid: false,
    };

    if (roll && duplicateRowNumbers.has(rowNumber)) {
      const firstRow = firstRowByRoll.get(roll);
      issue.errors.push(
        `Duplicate Roll Number ${roll} (first seen in row ${firstRow}). Each student must appear once per file.`,
      );
      rowsWithIssues.push(issue);
      continue;
    }

    if (!roll) {
      issue.errors.push("Roll Number is required.");
      rowsWithIssues.push(issue);
      continue;
    }

    const matches = studentsByRoll.get(roll) || [];
    if (matches.length === 0) {
      issue.errors.push(
        `No active student found with Roll Number ${roll} in ${context.class.name} ${context.section.name} (${context.session.name}).`,
      );
      rowsWithIssues.push(issue);
      continue;
    }

    if (matches.length > 1) {
      issue.errors.push(
        `Multiple active students have Roll Number ${roll}; roll numbers must be unique within the class/section.`,
      );
      rowsWithIssues.push(issue);
      continue;
    }

    const student = matches[0];
    issue.studentId = student.id;
    issue.studentName = `${student.firstName} ${student.lastName}`.trim();
    summary.matchedStudents++;

    const eligible = new Set(
      context.eligibleSubjectIdsByStudent[student.id] || [],
    );

    for (const column of mappedColumns) {
      const raw = getCell(row, column.index);
      if (raw === "") continue;

      const parsedCell = parseMarksCell(raw, column.maximumMarks);
      if (parsedCell.kind === "invalid") {
        issue.cellErrors[column.header] = parsedCell.error;
        continue;
      }
      if (parsedCell.kind === "pending") continue;

      if (!eligible.has(column.subjectId)) {
        issue.cellErrors[column.header] = `Student is not eligible for ${column.name} (not assigned or excluded).`;
        continue;
      }

      if (!column.authorized) {
        issue.cellErrors[column.header] = `You are not authorized for ${column.name}.`;
        continue;
      }

      if (column.locked) {
        issue.cellErrors[column.header] = `Marks for ${column.name} are ${column.markStatus}; only an administrator can modify them.`;
        continue;
      }

      if (parsedCell.kind === "absent") {
        issue.validMarks.push({
          examination_subject_id: column.examinationSubjectId,
          student_id: student.id,
          obtained_marks: null,
          is_absent: true,
        });
        issue.absent++;
      } else {
        issue.validMarks.push({
          examination_subject_id: column.examinationSubjectId,
          student_id: student.id,
          obtained_marks: parsedCell.value,
          is_absent: false,
        });
        issue.marks++;
      }
    }

    issue.valid =
      issue.errors.length === 0 && Object.keys(issue.cellErrors).length === 0;
    rowsWithIssues.push(issue);
  }

  const validMarks = rowsWithIssues.flatMap((row) => row.validMarks);
  const validRows = rowsWithIssues.filter((row) => row.valid).length;

  summary.totalRows = indexedRows.length;
  summary.validRows = validRows;
  summary.invalidRows = indexedRows.length - validRows;
  summary.marksToSave = validMarks.length;
  summary.absentCells = validMarks.filter((mark) => mark.is_absent).length;
  summary.pendingCells = totalPending;
  summary.skippedCells = Math.max(0, totalNonPending - validMarks.length);
  summary.rowErrorCount = rowsWithIssues.reduce(
    (sum, row) => sum + row.errors.length,
    0,
  );
  summary.cellErrorCount = rowsWithIssues.reduce(
    (sum, row) => sum + Object.keys(row.cellErrors).length,
    0,
  );
  summary.duplicateRolls = rowsWithIssues.filter((row) =>
    row.errors.some((error) => error.startsWith("Duplicate Roll Number")),
  ).length;
  summary.unmatchedRolls = rowsWithIssues.filter((row) =>
    row.errors.some(
      (error) =>
        error.startsWith("No active student found") ||
        error.startsWith("Multiple active students"),
    ),
  ).length;

  return {
    ok: true,
    subjects: mappedColumns,
    rows: rowsWithIssues,
    summary,
    validMarks,
  };
}

function csvTemplateCell(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

export function buildMarksCsvTemplate(
  context: ResolvedMarksContext,
  options: { teacherName?: string | null; subjectIds?: string[] } = {},
): string {
  const authorized = context.authorizedSubjectIds;
  const selectedSubjectIds =
    options.subjectIds ??
    (context.isAdmin || !authorized ? null : authorized);
  const subjects = selectedSubjectIds
    ? context.subjects.filter((subject) =>
        selectedSubjectIds.includes(subject.subjectId),
      )
    : context.subjects;

  const headers = [
    "Academic Session",
    "Exam / Term",
    "Class",
    "Section",
    "Teacher Name",
    "Roll Number",
    "Student Name",
    ...subjects.map((subject) => subject.name),
  ];

  const rows = context.students
    .filter((student) => Boolean(student.rollNumber))
    .map((student) => [
      context.session.name,
      context.examination.title,
      context.class.name,
      context.section.name,
      options.teacherName ?? "",
      student.rollNumber ?? "",
      `${student.firstName} ${student.lastName}`.trim(),
      ...subjects.map(() => ""),
    ]);

  return [headers, ...rows]
    .map((cells) => cells.map((cell) => csvTemplateCell(cell)).join(","))
    .join("\n");
}