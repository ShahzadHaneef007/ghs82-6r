export interface SchoolConfig {
  name: string;
  shortName: string;
  motto: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  logoUrl: string | null;
  heroImage: string | null;
  aboutImage: string | null;
  principalName: string | null;
  footerNote: string | null;
  mission: string | null;
  vision: string | null;
}

export const defaultSchoolConfig: SchoolConfig = {
  name: "Govt. High School 82/6-R Sahiwal",
  shortName: "GHS",
  motto: "Excellence in Education",
  address: null,
  phone: null,
  email: null,
  logoUrl: null,
  heroImage: "/images/school-building.svg",
  aboutImage: "/images/campus.svg",
  principalName: null,
  footerNote: "Empowering students for a brighter future.",
  mission: "To provide a transformative education that empowers students to become lifelong learners, critical thinkers, and compassionate leaders who contribute positively to society.",
  vision: "To be a leading educational institution recognized globally for academic excellence, innovation in teaching, and the holistic development of every student.",
};

export function getSchoolConfig(): SchoolConfig {
  return defaultSchoolConfig;
}