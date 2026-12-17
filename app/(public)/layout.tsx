"use client";

import Link from "next/link";
import { Menu, X, Shield, GraduationCap, Users, BookOpen, MapPin, Phone, Mail } from "lucide-react";
import { useState, useEffect } from "react";
import { getPublicSchoolConfig } from "@/app/actions/public/school";
import type { SchoolConfig } from "@/lib/config/school";

export default function PublicLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <PublicLayoutClient>
      {children}
    </PublicLayoutClient>
  );
}

function PublicLayoutClient({ children }: { children: React.ReactNode }) {
  const [schoolConfig, setSchoolConfig] = useState<SchoolConfig | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    let ignore = false;
    getPublicSchoolConfig()
      .then((config) => {
        if (!ignore) setSchoolConfig(config);
      })
      .catch(() => {
        if (!ignore) setSchoolConfig(null);
      });
    return () => { ignore = true; };
  }, []);

  const config = schoolConfig ?? {
    name: "Govt. High School 82/6-R Sahiwal",
    shortName: "GHS",
    motto: "Excellence in Education",
    address: null,
    phone: null,
    email: null,
    logoUrl: null,
    heroImage: "/images/school-building.jpg",
    aboutImage: "/images/campus.jpg",
    principalName: null,
    footerNote: "Empowering students for a brighter future.",
  };

  const currentYear = new Date().getFullYear();

  return (
    <div className="min-h-screen flex flex-col bg-white">
      <header className="fixed top-0 left-0 right-0 z-50 bg-white/95 backdrop-blur-sm border-b border-gray-100">
        <nav className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8" aria-label="Main navigation">
          <div className="flex h-16 items-center justify-between">
            <div className="flex items-center gap-3">
              <Link href="/" className="flex items-center gap-2" aria-label={`${config.name} - Home`}>
                {config.logoUrl ? (
                  <img src={config.logoUrl} alt="" className="h-8 w-auto" />
                ) : (
                  <div className="h-8 w-8 rounded-md bg-navy-600 flex items-center justify-center">
                    <GraduationCap className="h-5 w-5 text-white" />
                  </div>
                )}
                <span className="text-xl font-bold text-navy-700 hidden sm:block">
                  {config.name}
                </span>
              </Link>
            </div>

            <div className="hidden md:flex md:items-center md:gap-8">
              <Link
                href="/"
                className="text-sm font-medium text-gray-700 hover:text-navy-600 transition-colors"
              >
                Home
              </Link>
              <Link
                href="/about"
                className="text-sm font-medium text-gray-700 hover:text-navy-600 transition-colors"
              >
                About
              </Link>
              <Link
                href="/gallery"
                className="text-sm font-medium text-gray-700 hover:text-navy-600 transition-colors"
              >
                Gallery
              </Link>
              <Link
                href="/contact"
                className="text-sm font-medium text-gray-700 hover:text-navy-600 transition-colors"
              >
                Contact
              </Link>
              <Link
                href="/login"
                className="inline-flex items-center gap-2 rounded-lg bg-navy-600 px-4 py-2 text-sm font-medium text-white hover:bg-navy-700 transition-colors"
              >
                <Shield className="h-4 w-4" />
                Login
              </Link>
            </div>

            <button
              type="button"
              className="md:hidden p-2 rounded-md text-gray-700 hover:bg-gray-100"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-menu"
              aria-label="Toggle navigation menu"
            >
              {mobileMenuOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
            </button>
          </div>

          {mobileMenuOpen && (
            <div id="mobile-menu" className="md:hidden py-4 border-t border-gray-100 animate-slide-down">
              <div className="flex flex-col gap-4">
                <Link
                  href="/"
                  className="text-base font-medium text-gray-700 hover:text-navy-600"
                  onClick={() => setMobileMenuOpen(false)}
                >
                  Home
                </Link>
                <Link
                  href="/about"
                  className="text-base font-medium text-gray-700 hover:text-navy-600"
                  onClick={() => setMobileMenuOpen(false)}
                >
                  About
                </Link>
                <Link
                  href="/gallery"
                  className="text-base font-medium text-gray-700 hover:text-navy-600"
                  onClick={() => setMobileMenuOpen(false)}
                >
                  Gallery
                </Link>
                <Link
                  href="/contact"
                  className="text-base font-medium text-gray-700 hover:text-navy-600"
                  onClick={() => setMobileMenuOpen(false)}
                >
                  Contact
                </Link>
                <Link
                  href="/login"
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-navy-600 px-4 py-3 text-base font-medium text-white hover:bg-navy-700 mt-2"
                  onClick={() => setMobileMenuOpen(false)}
                >
                  <Shield className="h-5 w-5" />
                  Login
                </Link>
              </div>
            </div>
          )}
        </nav>
      </header>

      <main className="flex-1 pt-16">{children}</main>

      <footer className="bg-navy-900 text-white" role="contentinfo">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
            <div className="lg:col-span-1">
              <Link href="/" className="flex items-center gap-2" aria-label={`${config.name} - Home`}>
                {config.logoUrl ? (
                  <img src={config.logoUrl} alt="" className="h-8 w-auto" />
                ) : (
                  <div className="h-8 w-8 rounded-md bg-navy-600 flex items-center justify-center">
                    <GraduationCap className="h-5 w-5 text-white" />
                  </div>
                )}
                <span className="text-xl font-bold">{config.name}</span>
              </Link>
              {config.motto && (
                <p className="mt-3 text-navy-200 text-sm italic">&ldquo;{config.motto}&rdquo;</p>
              )}
            </div>

            <div>
              <h3 className="text-lg font-semibold mb-4">Quick Links</h3>
              <nav aria-label="Footer navigation">
                <ul className="space-y-2">
                  <li>
                    <Link href="/" className="text-navy-300 hover:text-white transition-colors text-sm">
                      Home
                    </Link>
                  </li>
                  <li>
                    <Link href="/about" className="text-navy-300 hover:text-white transition-colors text-sm">
                      About Us
                    </Link>
                  </li>
                  <li>
                    <Link href="/gallery" className="text-navy-300 hover:text-white transition-colors text-sm">
                      Gallery
                    </Link>
                  </li>
                  <li>
                    <Link href="/contact" className="text-navy-300 hover:text-white transition-colors text-sm">
                      Contact
                    </Link>
                  </li>
                </ul>
              </nav>
            </div>

            <div>
              <h3 className="text-lg font-semibold mb-4">Contact Us</h3>
              <address className="not-italic text-navy-300 text-sm space-y-3">
                {config.address && (
                  <p className="flex items-start gap-2">
                    <MapPin className="h-4 w-4 mt-0.5 flex-shrink-0" aria-hidden="true" />
                    <span>{config.address}</span>
                  </p>
                )}
                {config.phone && (
                  <a href={`tel:${config.phone}`} className="flex items-center gap-2 hover:text-white transition-colors">
                    <Phone className="h-4 w-4 flex-shrink-0" aria-hidden="true" />
                    <span>{config.phone}</span>
                  </a>
                )}
                {config.email && (
                  <a href={`mailto:${config.email}`} className="flex items-center gap-2 hover:text-white transition-colors">
                    <Mail className="h-4 w-4 flex-shrink-0" aria-hidden="true" />
                    <span>{config.email}</span>
                  </a>
                )}
              </address>
            </div>

            <div>
              <h3 className="text-lg font-semibold mb-4">Our Mission</h3>
              <ul className="space-y-2 text-navy-300 text-sm" role="list">
                <li className="flex items-center gap-2">
                  <Shield className="h-4 w-4 flex-shrink-0 text-navy-400" aria-hidden="true" />
                  Safe & Nurturing Environment
                </li>
                <li className="flex items-center gap-2">
                  <GraduationCap className="h-4 w-4 flex-shrink-0 text-navy-400" aria-hidden="true" />
                  Academic Excellence
                </li>
                <li className="flex items-center gap-2">
                  <Users className="h-4 w-4 flex-shrink-0 text-navy-400" aria-hidden="true" />
                  Character Development
                </li>
                <li className="flex items-center gap-2">
                  <BookOpen className="h-4 w-4 flex-shrink-0 text-navy-400" aria-hidden="true" />
                  Lifelong Learning
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-10 pt-8 border-t border-navy-800 text-center text-navy-400 text-sm">
            <p>&copy; {currentYear} {config.name}. All rights reserved.</p>
            {config.footerNote && <p className="mt-1 italic">{config.footerNote}</p>}
          </div>
        </div>
      </footer>
    </div>
  );
}