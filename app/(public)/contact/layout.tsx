import { Metadata } from "next";

export const metadata: Metadata = {
  title: "Contact Us | School Management System",
  description:
    "Get in touch with School Management System. Find our address, phone number, email, and location. We'd love to hear from you.",
  openGraph: {
    title: "Contact Us | School Management System",
    description:
      "Get in touch with School Management System. Find our address, phone number, email, and location.",
    type: "website",
  },
};

export default function ContactLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return children;
}