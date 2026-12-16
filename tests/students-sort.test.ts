import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { sortStudentsForList, type StudentSortable } from "../lib/students/sort";

function s(partial: Partial<StudentSortable>): StudentSortable {
  return {
    class_name: "9",
    section_name: "Haider",
    roll_number: "1",
    first_name: "A",
    last_name: "",
    ...partial,
  };
}

describe("sortStudentsForList", () => {
  it("orders class descending numeric-aware (10 before 9)", () => {
    const rows = [
      s({ class_name: "9", first_name: "Nine" }),
      s({ class_name: "10", first_name: "Ten" }),
      s({ class_name: "5", first_name: "Five" }),
    ];
    assert.deepEqual(
      sortStudentsForList(rows).map((r) => r.first_name),
      ["Ten", "Nine", "Five"],
    );
  });

  it("then section ascending, then roll number ascending numeric-aware", () => {
    const rows = [
      s({ class_name: "10", section_name: "Iqbal", roll_number: "2", first_name: "S1" }),
      s({ class_name: "10", section_name: "Haider", roll_number: "10", first_name: "S2" }),
      s({ class_name: "10", section_name: "Haider", roll_number: "2", first_name: "S3" }),
      s({ class_name: "9", section_name: "Alpha", roll_number: "1", first_name: "S4" }),
    ];
    assert.deepEqual(
      sortStudentsForList(rows).map((r) => r.first_name),
      ["S3", "S2", "S1", "S4"],
    );
  });

  it("puts null roll numbers last within a section", () => {
    const rows = [
      s({ roll_number: null, first_name: "NoRoll" }),
      s({ roll_number: "3", first_name: "Roll3" }),
      s({ roll_number: "1", first_name: "Roll1" }),
    ];
    assert.deepEqual(
      sortStudentsForList(rows).map((r) => r.first_name),
      ["Roll1", "Roll3", "NoRoll"],
    );
  });

  it("does not mutate the input array", () => {
    const rows = [s({ class_name: "9" }), s({ class_name: "10" })];
    const copy = [...rows];
    sortStudentsForList(rows);
    assert.deepEqual(rows, copy);
  });
});
