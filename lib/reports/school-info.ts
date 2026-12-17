import type { ReportSchoolInfo } from "@/types/index";

export function getSchoolInfo(): ReportSchoolInfo {
  return {
    name: process.env.NEXT_PUBLIC_SCHOOL_NAME?.trim() || "Govt. High School 82/6-R Sahiwal",
    address: process.env.NEXT_PUBLIC_SCHOOL_ADDRESS?.trim() || null,
    phone: process.env.NEXT_PUBLIC_SCHOOL_PHONE?.trim() || null,
    email: process.env.NEXT_PUBLIC_SCHOOL_EMAIL?.trim() || null,
    logoUrl: process.env.NEXT_PUBLIC_SCHOOL_LOGO_URL?.trim() || null,
    principalName: process.env.NEXT_PUBLIC_PRINCIPAL_NAME?.trim() || null,
    motto: process.env.NEXT_PUBLIC_SCHOOL_MOTTO?.trim() || null,
    footerNote: process.env.NEXT_PUBLIC_REPORT_FOOTER?.trim() || null,
  };
}

export function sanitizeFilename(value: string | null | undefined): string {
  const cleaned = (value || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .replace(/_{2,}/g, "_");
  return cleaned || "report";
}

export function sortForReport<T extends { rank: number | null; roll_number: string | null; student_name: string | null }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => {
    if (a.rank !== null && b.rank !== null && a.rank !== b.rank) return a.rank - b.rank;
    if (a.rank !== null && b.rank === null) return -1;
    if (a.rank === null && b.rank !== null) return 1;
    const ra = a.roll_number || "";
    const rb = b.roll_number || "";
    const na = parseInt(ra, 10);
    const nb = parseInt(rb, 10);
    if (!Number.isNaN(na) && !Number.isNaN(nb) && na !== nb) return na - nb;
    const cmp = ra.localeCompare(rb, undefined, { numeric: true, sensitivity: "base" });
    if (cmp !== 0) return cmp;
    return (a.student_name || "").localeCompare(b.student_name || "", undefined, { sensitivity: "base" });
  });
}
