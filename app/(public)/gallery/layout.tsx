import { Metadata } from "next";

export const metadata: Metadata = {
  title: "Gallery | Govt. High School 82/6-R Sahiwal",
  description:
    "Explore our school's photo gallery featuring campus facilities, classroom activities, sports events, and memorable moments from school life.",
  openGraph: {
    title: "Gallery | Govt. High School 82/6-R Sahiwal",
    description:
      "Explore our school's photo gallery featuring campus facilities, classroom activities, sports events, and memorable moments.",
    type: "website",
  },
};

export default function GalleryLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return children;
}