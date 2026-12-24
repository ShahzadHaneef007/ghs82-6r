import { Metadata } from "next";

export const metadata: Metadata = {
  title: "Contact Us | Govt. High School 82/6-R Sahiwal",
  description:
    "Get in touch with Govt. High School 82/6-R Sahiwal. Find our address, phone number, email, and location. We'd love to hear from you.",
  openGraph: {
    title: "Contact Us | Govt. High School 82/6-R Sahiwal",
    description:
      "Get in touch with Govt. High School 82/6-R Sahiwal. Find our address, phone number, email, and location.",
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