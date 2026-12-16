export interface StudentSortable {
  class_name?: string | null;
  section_name?: string | null;
  roll_number: string | null;
  first_name: string;
  last_name: string;
}

function leadingNumber(value: string | null | undefined): number | null {
  if (!value) return null;
  const match = String(value).match(/\d+/);
  return match ? parseInt(match[0], 10) : null;
}

/** Numeric-aware roll-number comparison (nulls last). For PostgREST-unorderable embedded columns. */
export function compareRollNumbers(a: string | null | undefined, b: string | null | undefined): number {
  if (!a && !b) return 0;
  if (!a) return 1;
  if (!b) return -1;
  const na = parseInt(a, 10);
  const nb = parseInt(b, 10);
  if (!Number.isNaN(na) && !Number.isNaN(nb) && na !== nb) return na - nb;
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
}

/**
 * Student list order: class descending (numeric-aware, so 10 before 9),
 * then section ascending (numeric-aware), then roll number ascending
 * (numeric-aware, nulls last), then name for determinism.
 */
export function sortStudentsForList<T extends StudentSortable>(rows: T[]): T[] {
  return [...rows].sort((a, b) => {
    const ca = leadingNumber(a.class_name);
    const cb = leadingNumber(b.class_name);
    if (ca !== null && cb !== null && ca !== cb) return cb - ca;
    if ((ca === null) !== (cb === null)) return ca === null ? 1 : -1;
    const classCmp = (b.class_name || "").localeCompare(a.class_name || "", undefined, { numeric: true, sensitivity: "base" });
    if (classCmp !== 0) return classCmp;

    if (!a.section_name && !b.section_name) {
      // fall through to roll
    } else if (!a.section_name) {
      return 1;
    } else if (!b.section_name) {
      return -1;
    } else {
      const sectionCmp = a.section_name.localeCompare(b.section_name, undefined, { numeric: true, sensitivity: "base" });
      if (sectionCmp !== 0) return sectionCmp;
    }

    if (!a.roll_number && !b.roll_number) {
      // fall through to name
    } else if (!a.roll_number) {
      return 1;
    } else if (!b.roll_number) {
      return -1;
    } else {
      const ra = parseInt(a.roll_number, 10);
      const rb = parseInt(b.roll_number, 10);
      if (!Number.isNaN(ra) && !Number.isNaN(rb) && ra !== rb) return ra - rb;
      const rollCmp = a.roll_number.localeCompare(b.roll_number, undefined, { numeric: true, sensitivity: "base" });
      if (rollCmp !== 0) return rollCmp;
    }

    const nameA = `${a.first_name || ""} ${a.last_name || ""}`;
    const nameB = `${b.first_name || ""} ${b.last_name || ""}`;
    return nameA.localeCompare(nameB, undefined, { sensitivity: "base" });
  });
}
