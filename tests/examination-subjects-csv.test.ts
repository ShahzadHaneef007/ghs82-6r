import assert from "node:assert/strict";
import test from "node:test";
import {
  buildExaminationSubjectsCsv,
  buildExaminationSubjectsTemplateCsv,
  parseExaminationSubjectsCsv,
} from "@/lib/examinations/examinationSubjectsCsv";

const fullCsv = `id,class,section,subject,maximum_marks,passing_marks
11111111-1111-4111-8111-111111111111,3,A,Ethics,75,25
22222222-2222-4222-8222-222222222222,3,B,Mathematics,75,25
`;

const templateCsv = `class,section,subject,maximum_marks,passing_marks
3,A,Ethics,75,25
`;

test("parses full CSV with optional IDs", () => {
  const result = parseExaminationSubjectsCsv(fullCsv);
  assert.equal(result.errors.length, 0);
  assert.equal(result.rows.length, 2);
  assert.equal(result.rows[0].id, "11111111-1111-4111-8111-111111111111");
  assert.equal(result.rows[0].class_name, "3");
  assert.equal(result.rows[0].section_name, "A");
  assert.equal(result.rows[0].subject_name, "Ethics");
  assert.equal(result.rows[0].maximum_marks, 75);
  assert.equal(result.rows[0].passing_marks, 25);
  assert.equal(result.rows[1].id, "22222222-2222-4222-8222-222222222222");
});

test("parses template CSV with only required columns", () => {
  const result = parseExaminationSubjectsCsv(templateCsv);
  assert.equal(result.errors.length, 0);
  assert.equal(result.rows.length, 1);
  assert.equal(result.rows[0].id, undefined);
  assert.equal(result.rows[0].subject_name, "Ethics");
});

test("rejects missing required columns", () => {
  const result = parseExaminationSubjectsCsv("class,section,subject\n3,A,Ethics\n");
  assert.equal(result.rows.length, 0);
  assert.equal(result.errors.length, 1);
  assert.match(result.errors[0].message, /Missing required column/);
  assert.match(result.errors[0].message, /maximum_marks/);
});

test("reports invalid rows and keeps valid rows", () => {
  const csv = `id,class,section,subject,maximum_marks,passing_marks
11111111-1111-4111-8111-111111111111,3,A,Ethics,75,25
22222222-2222-4222-8222-222222222222,3,A,Missing Max,,25
33333333-3333-4333-8333-333333333333,3,A,Bad Max,75.5,25
44444444-4444-4444-8444-444444444444,3,A,Pass Too High,50,75
55555555-5555-4555-8555-555555555555,3,A,Ethics,75,25
not-a-uuid,3,A,UUID,id,75,25
66666666-6666-4666-8666-666666666666,3,A,,75,25
`;

  const result = parseExaminationSubjectsCsv(csv);
  assert.equal(result.rows.length, 1);
  assert.equal(result.rows[0].subject_name, "Ethics");
  assert.equal(result.rows[0].maximum_marks, 75);
  assert.equal(result.errors.length, 6);
  assert.deepEqual(
    result.errors.map((error) => error.row),
    [3, 4, 5, 6, 7, 8],
  );
  assert.match(result.errors[0].message, /Maximum marks is required/);
  assert.match(result.errors[1].message, /whole number/);
  assert.match(result.errors[2].message, /cannot exceed/);
  assert.match(result.errors[3].message, /Duplicate/);
  assert.match(result.errors[4].message, /valid UUID/);
  assert.match(result.errors[5].message, /Subject is required/);
});

test("skips completely blank rows", () => {
  const csv = `class,section,subject,maximum_marks,passing_marks
3,A,Ethics,75,25

3,A,Urdu,100,30
`;
  const result = parseExaminationSubjectsCsv(csv);
  assert.equal(result.errors.length, 0);
  assert.equal(result.rows.length, 2);
});

test("builds full CSV with IDs and blank rows", () => {
  const csv = buildExaminationSubjectsCsv(
    [
      {
        id: "11111111-1111-4111-8111-111111111111",
        class_name: "3",
        section_name: "A",
        subject_name: "Ethics",
        maximum_marks: 75,
        passing_marks: 25,
      },
    ],
    { blankRows: 2 },
  );
  assert.match(csv, /^id,class,section,subject,maximum_marks,passing_marks\r\n/);
  assert.match(csv, /11111111-1111-4111-8111-111111111111,3,A,Ethics,75,25\r\n/);
  assert.equal(csv.trimEnd().split("\r\n").length, 1 + 1 + 2);

  const parsed = parseExaminationSubjectsCsv(csv);
  assert.equal(parsed.errors.length, 0);
  assert.equal(parsed.rows.length, 1);
  assert.equal(parsed.rows[0].subject_name, "Ethics");
});

test("builds template CSV with only required columns", () => {
  const csv = buildExaminationSubjectsTemplateCsv();
  assert.match(csv, /^class,section,subject,maximum_marks,passing_marks\r\n/);
  assert.doesNotMatch(csv, /id,/);
  const parsed = parseExaminationSubjectsCsv(csv);
  assert.equal(parsed.errors.length, 0);
  assert.equal(parsed.rows.length, 0);
});

test("round-trips exported rows", () => {
  const rows = [
    {
      id: "11111111-1111-4111-8111-111111111111",
      class_name: "3",
      section_name: "A",
      subject_name: "Ethics",
      maximum_marks: 75,
      passing_marks: 25,
    },
    {
      class_name: "3",
      section_name: "B",
      subject_name: "Mathematics",
      maximum_marks: 100,
      passing_marks: 40,
    },
  ];
  const parsed = parseExaminationSubjectsCsv(
    buildExaminationSubjectsCsv(rows, { blankRows: 0 }),
  );
  assert.equal(parsed.errors.length, 0);
  assert.equal(parsed.rows.length, 2);
  assert.equal(parsed.rows[0].id, rows[0].id);
  assert.equal(parsed.rows[1].id, undefined);
  assert.equal(parsed.rows[1].maximum_marks, 100);
});