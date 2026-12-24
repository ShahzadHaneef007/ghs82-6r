"use server";

import { getReportSchoolInfo } from "@/app/(dashboard)/actions/settings/crud";
import { defaultSchoolConfig, type SchoolConfig } from "@/lib/config/school";

export async function getPublicSchoolConfig(): Promise<SchoolConfig> {
  const schoolInfo = await getReportSchoolInfo().catch(() => null);

  if (!schoolInfo) {
    return defaultSchoolConfig;
  }

  return {
    name: schoolInfo.name,
    shortName: schoolInfo.name.split(" ").map((w) => w[0]).join("").slice(0, 4).toUpperCase(),
    motto: schoolInfo.motto ?? null,
    address: schoolInfo.address ?? null,
    phone: schoolInfo.phone ?? null,
    email: schoolInfo.email ?? null,
    logoUrl: schoolInfo.logoUrl ?? null,
    heroImage: "/images/school-building-front-01-real.svg",
    aboutImage: "/images/school-campus-wide-01.svg",
    principalName: schoolInfo.principalName ?? null,
    footerNote: schoolInfo.footerNote ?? null,
    mission: defaultSchoolConfig.mission,
    vision: defaultSchoolConfig.vision,
  };
}