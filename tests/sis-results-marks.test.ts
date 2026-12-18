import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  mapExamTypeToTerm,
  termLabel,
  normalizeTermParam,
  normalizeFormB,
  compareRollNumbers,
} from "../app/api/sis/results/marks/route";

describe("mapExamTypeToTerm", () => {
  it("maps FIRST_TERM to FIRST", () => {
    assert.strictEqual(mapExamTypeToTerm("FIRST_TERM"), "FIRST");
  });
  it("maps MID_TERM and SECOND_TERM to SECOND", () => {
    assert.strictEqual(mapExamTypeToTerm("MID_TERM"), "SECOND");
    assert.strictEqual(mapExamTypeToTerm("SECOND_TERM"), "SECOND");
  });
  it("maps FINAL_TERM and ANNUAL_EXAMINATION to FINAL", () => {
    assert.strictEqual(mapExamTypeToTerm("FINAL_TERM"), "FINAL");
    assert.strictEqual(mapExamTypeToTerm("ANNUAL_EXAMINATION"), "FINAL");
  });
  it("maps MONTHLY_TEST and OTHER to null", () => {
    assert.strictEqual(mapExamTypeToTerm("MONTHLY_TEST"), null);
    assert.strictEqual(mapExamTypeToTerm("OTHER"), null);
  });
  it("returns null for unknown type", () => {
    assert.strictEqual(mapExamTypeToTerm(null), null);
    assert.strictEqual(mapExamTypeToTerm("UNKNOWN"), null);
  });
});

describe("termLabel", () => {
  it("returns labels for FIRST, SECOND, FINAL", () => {
    assert.strictEqual(termLabel("FIRST"), "First Term");
    assert.strictEqual(termLabel("SECOND"), "Second Term");
    assert.strictEqual(termLabel("FINAL"), "Final Term");
  });
  it("returns null for null/unknown", () => {
    assert.strictEqual(termLabel(null), null);
    assert.strictEqual(termLabel("UNKNOWN"), null);
  });
});

describe("normalizeTermParam", () => {
  it("normalizes FIRST variants", () => {
    assert.strictEqual(normalizeTermParam("FIRST"), "FIRST");
    assert.strictEqual(normalizeTermParam("FIRST_TERM"), "FIRST");
    assert.strictEqual(normalizeTermParam(" first "), "FIRST");
    assert.strictEqual(normalizeTermParam("first_term"), "FIRST");
  });
  it("normalizes SECOND variants", () => {
    assert.strictEqual(normalizeTermParam("SECOND"), "SECOND");
    assert.strictEqual(normalizeTermParam("SECOND_TERM"), "SECOND");
    assert.strictEqual(normalizeTermParam("MID_TERM"), "SECOND");
    assert.strictEqual(normalizeTermParam(" second "), "SECOND");
  });
  it("normalizes FINAL variants", () => {
    assert.strictEqual(normalizeTermParam("FINAL"), "FINAL");
    assert.strictEqual(normalizeTermParam("FINAL_TERM"), "FINAL");
    assert.strictEqual(normalizeTermParam("ANNUAL_EXAMINATION"), "FINAL");
    assert.strictEqual(normalizeTermParam(" final "), "FINAL");
  });
  it("returns null for invalid term", () => {
    assert.strictEqual(normalizeTermParam("MONTHLY_TEST"), null);
    assert.strictEqual(normalizeTermParam("OTHER"), null);
    assert.strictEqual(normalizeTermParam(""), null);
    assert.strictEqual(normalizeTermParam("garbage"), null);
  });
});

describe("normalizeFormB", () => {
  it("uppercases and strips non-alphanumeric", () => {
    assert.strictEqual(normalizeFormB("36502-8100937-1"), "3650281009371");
    assert.strictEqual(normalizeFormB("abc-123"), "ABC123");
    assert.strictEqual(normalizeFormB("  aBc 123! "), "ABC123");
  });
  it("returns empty string for null/blank", () => {
    assert.strictEqual(normalizeFormB(null), "");
    assert.strictEqual(normalizeFormB(""), "");
  });
});

describe("compareRollNumbers", () => {
  it("sorts pure integers numerically ascending", () => {
    assert.ok(compareRollNumbers("2", "10") < 0);
    assert.ok(compareRollNumbers("10", "2") > 0);
    assert.strictEqual(compareRollNumbers("1", "1"), 0);
  });
  it("puts null/blank last", () => {
    assert.strictEqual(compareRollNumbers(null, "1"), 1);
    assert.strictEqual(compareRollNumbers("1", null), -1);
    assert.strictEqual(compareRollNumbers(null, null), 0);
    assert.strictEqual(compareRollNumbers("", "1"), 1);
    assert.strictEqual(compareRollNumbers("1", ""), -1);
  });
  it("falls back to localeCompare for non-pure-integer rolls", () => {
    assert.ok(compareRollNumbers("A1", "A2") < 0);
    assert.ok(compareRollNumbers("A2", "A1") > 0);
  });
});
