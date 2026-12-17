"use client";

import Image from "next/image";
import { useState, useEffect } from "react";
import { MapPin, Phone, Mail, Clock, Send, CheckCircle, AlertCircle, Loader2 } from "lucide-react";
import { getPublicSchoolConfig } from "@/app/actions/public/school";
import type { SchoolConfig } from "@/lib/config/school";
import { defaultSchoolConfig } from "@/lib/config/school";

interface FormState {
  name: string;
  email: string;
  phone: string;
  subject: string;
  message: string;
}

const initialFormState: FormState = {
  name: "",
  email: "",
  phone: "",
  subject: "",
  message: "",
};

const subjects = [
  { value: "admissions", label: "Admissions Inquiry" },
  { value: "general", label: "General Inquiry" },
  { value: "academics", label: "Academic Programs" },
  { value: "facilities", label: "Facilities & Campus" },
  { value: "events", label: "Events & Activities" },
  { value: "other", label: "Other" },
];

export default function ContactPage() {
  const [config, setConfig] = useState<SchoolConfig | null>(null);
  const [formState, setFormState] = useState<FormState>(initialFormState);
  const [formStatus, setFormStatus] = useState<"idle" | "submitting" | "success" | "error">("idle");
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    let ignore = false;
    getPublicSchoolConfig()
      .then((c) => { if (!ignore) setConfig(c); })
      .catch(() => { if (!ignore) setConfig(defaultSchoolConfig); });
    return () => { ignore = true; };
  }, []);

  if (!config) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center p-8">
          <p className="text-sm text-muted-foreground">Loading...</p>
        </div>
      </div>
    );
  }

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
  ) => {
    const { name, value } = e.target;
    setFormState((prev) => ({ ...prev, [name]: value }));
    if (formError) setFormError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormStatus("submitting");
    setFormError(null);

    // Validate required fields
    if (!formState.name.trim()) {
      setFormError("Name is required");
      setFormStatus("error");
      return;
    }
    if (!formState.email.trim()) {
      setFormError("Email is required");
      setFormStatus("error");
      return;
    }
    if (!formState.subject) {
      setFormError("Please select a subject");
      setFormStatus("error");
      return;
    }
    if (!formState.message.trim()) {
      setFormError("Message is required");
      setFormStatus("error");
      return;
    }

    // Email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(formState.email)) {
      setFormError("Please enter a valid email address");
      setFormStatus("error");
      return;
    }

    // Simulate form submission (in production, this would call an API)
    await new Promise((resolve) => setTimeout(resolve, 1500));

    // For demo purposes, we'll show success
    // In production, you would call an API endpoint here
    setFormStatus("success");
    setFormState(initialFormState);
  };

  return (
    <div className="min-h-screen">
      <section className="relative py-20 lg:py-32">
        <div className="absolute inset-0 z-0">
          {config.heroImage ? (
            <Image
              src={config.heroImage.replace(/\.(jpg|jpeg|png|webp)$/i, ".svg")}
              alt=""
              fill
              className="object-cover"
              priority
              sizes="100vw"
            />
          ) : (
            <div className="absolute inset-0 bg-gradient-to-br from-navy-700 via-navy-800 to-navy-900" />
          )}
          <div className="absolute inset-0 bg-black/50" />
        </div>
        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold text-white mb-4">
            Contact Us
          </h1>
          <p className="text-xl text-navy-100 max-w-2xl mx-auto">
            We&apos;d love to hear from you. Get in touch with our team for any
            questions, admissions inquiries, or feedback.
          </p>
        </div>
      </section>

      <section className="py-16 bg-white" aria-labelledby="contact-info-heading">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid lg:grid-cols-3 gap-8 mb-16">
            <article className="text-center p-6 bg-navy-50 rounded-xl border border-navy-100">
              <div className="inline-flex items-center justify-center w-14 h-14 rounded-xl bg-navy-100 text-navy-600 mx-auto mb-4">
                <MapPin className="h-7 w-7" aria-hidden="true" />
              </div>
              <h3 className="text-xl font-semibold text-navy-900 mb-2">Visit Us</h3>
              {config.address ? (
                <address className="not-italic text-gray-700 leading-relaxed">
                  {config.address.split(",").map((part, i) => (
                    <p key={i} className="whitespace-pre-wrap">{part.trim()}</p>
                  ))}
                </address>
              ) : (
                <p className="text-gray-500">Address not configured. Please update in School Settings.</p>
              )}
            </article>

            <article className="text-center p-6 bg-navy-50 rounded-xl border border-navy-100">
              <div className="inline-flex items-center justify-center w-14 h-14 rounded-xl bg-navy-100 text-navy-600 mx-auto mb-4">
                <Phone className="h-7 w-7" aria-hidden="true" />
              </div>
              <h3 className="text-xl font-semibold text-navy-900 mb-2">Call Us</h3>
              {config.phone ? (
                <div className="space-y-1">
                  <a
                    href={`tel:${config.phone}`}
                    className="text-gray-700 hover:text-navy-600 transition-colors"
                  >
                    {config.phone}
                  </a>
                  <p className="text-sm text-gray-500">
                    Monday - Friday: 8:00 AM - 4:00 PM
                  </p>
                </div>
              ) : (
                <p className="text-gray-500">Phone not configured. Please update in School Settings.</p>
              )}
            </article>

            <article className="text-center p-6 bg-navy-50 rounded-xl border border-navy-100">
              <div className="inline-flex items-center justify-center w-14 h-14 rounded-xl bg-navy-100 text-navy-600 mx-auto mb-4">
                <Mail className="h-7 w-7" aria-hidden="true" />
              </div>
              <h3 className="text-xl font-semibold text-navy-900 mb-2">Email Us</h3>
              {config.email ? (
                <div className="space-y-1">
                  <a
                    href={`mailto:${config.email}`}
                    className="text-gray-700 hover:text-navy-600 transition-colors"
                  >
                    {config.email}
                  </a>
                  <p className="text-sm text-gray-500">
                    We respond within 24-48 hours
                  </p>
                </div>
              ) : (
                <p className="text-gray-500">Email not configured. Please update in School Settings.</p>
              )}
            </article>
          </div>

          <div className="grid lg:grid-cols-2 gap-12">
            <div>
              <h2
                id="contact-form-heading"
                className="text-3xl font-bold text-navy-900 mb-6"
              >
                Send Us a Message
              </h2>
              <p className="text-gray-600 mb-8">
                Fill out the form below and we&apos;ll get back to you as soon as
                possible.
              </p>

              {formStatus === "success" && (
                <div
                  className="mb-6 p-4 rounded-lg bg-green-50 border border-green-200 flex items-center gap-3"
                  role="alert"
                >
                  <CheckCircle className="h-5 w-5 text-green-600 flex-shrink-0" />
                  <div>
                    <p className="font-medium text-green-800">Message Sent Successfully!</p>
                    <p className="text-sm text-green-700">
                      Thank you for contacting us. We&apos;ll get back to you soon.
                    </p>
                  </div>
                </div>
              )}

              {formStatus === "error" && formError && (
                <div
                  className="mb-6 p-4 rounded-lg bg-red-50 border border-red-200 flex items-center gap-3"
                  role="alert"
                >
                  <AlertCircle className="h-5 w-5 text-red-600 flex-shrink-0" />
                  <p className="text-red-800">{formError}</p>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-6" noValidate>
                <div className="grid sm:grid-cols-2 gap-6">
                  <div>
                    <label
                      htmlFor="name"
                      className="block text-sm font-medium text-gray-700 mb-1"
                    >
                      Full Name <span className="text-red-500" aria-hidden="true">*</span>
                    </label>
                    <input
                      type="text"
                      id="name"
                      name="name"
                      value={formState.name}
                      onChange={handleChange}
                      disabled={formStatus === "submitting"}
                      className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-navy-500 focus:border-navy-500 transition-colors disabled:bg-gray-50"
                      placeholder="John Doe"
                      required
                      aria-required="true"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="email"
                      className="block text-sm font-medium text-gray-700 mb-1"
                    >
                      Email Address <span className="text-red-500" aria-hidden="true">*</span>
                    </label>
                    <input
                      type="email"
                      id="email"
                      name="email"
                      value={formState.email}
                      onChange={handleChange}
                      disabled={formStatus === "submitting"}
                      className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-navy-500 focus:border-navy-500 transition-colors disabled:bg-gray-50"
                      placeholder="john@example.com"
                      required
                      aria-required="true"
                    />
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-6">
                  <div>
                    <label
                      htmlFor="phone"
                      className="block text-sm font-medium text-gray-700 mb-1"
                    >
                      Phone Number
                    </label>
                    <input
                      type="tel"
                      id="phone"
                      name="phone"
                      value={formState.phone}
                      onChange={handleChange}
                      disabled={formStatus === "submitting"}
                      className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-navy-500 focus:border-navy-500 transition-colors disabled:bg-gray-50"
                      placeholder="+92 XXX XXXXXXX"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="subject"
                      className="block text-sm font-medium text-gray-700 mb-1"
                    >
                      Subject <span className="text-red-500" aria-hidden="true">*</span>
                    </label>
                    <select
                      id="subject"
                      name="subject"
                      value={formState.subject}
                      onChange={handleChange}
                      disabled={formStatus === "submitting"}
                      className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-navy-500 focus:border-navy-500 transition-colors disabled:bg-gray-50"
                      required
                      aria-required="true"
                    >
                      <option value="">Select a subject</option>
                      {subjects.map((s) => (
                        <option key={s.value} value={s.value}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="message"
                    className="block text-sm font-medium text-gray-700 mb-1"
                  >
                    Message <span className="text-red-500" aria-hidden="true">*</span>
                  </label>
                  <textarea
                    id="message"
                    name="message"
                    value={formState.message}
                    onChange={handleChange}
                    disabled={formStatus === "submitting"}
                    rows={5}
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-navy-500 focus:border-navy-500 transition-colors disabled:bg-gray-50 resize-y"
                    placeholder="Please describe your inquiry in detail..."
                    required
                    aria-required="true"
                  />
                </div>

                <button
                  type="submit"
                  disabled={formStatus === "submitting"}
                  className="w-full sm:w-auto px-8 py-3 rounded-lg bg-navy-600 text-white font-medium hover:bg-navy-700 focus:ring-2 focus:ring-navy-500 focus:ring-offset-2 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                >
                  {formStatus === "submitting" ? (
                    <>
                      <Loader2 className="h-5 w-5 animate-spin" />
                      Sending...
                    </>
                  ) : (
                    <>
                      <Send className="h-5 w-5" />
                      Send Message
                    </>
                  )}
                </button>
              </form>
            </div>

            <div className="hidden lg:block">
              <h3 className="text-xl font-semibold text-navy-900 mb-4">Location Map</h3>
              <div className="aspect-[4/3] bg-gradient-to-br from-navy-100 to-navy-200 rounded-xl relative overflow-hidden">
                {config.address ? (
                  <div className="absolute inset-0 flex items-center justify-center p-8">
                    <div className="text-center">
                      <MapPin className="h-16 w-16 text-navy-300 mx-auto mb-4" />
                      <h4 className="text-xl font-semibold text-navy-700 mb-2">
                        {config.name}
                      </h4>
                      <p className="text-gray-600">{config.address}</p>
                      <p className="text-sm text-gray-400 mt-4">
                        Map integration (Google Maps / OpenStreetMap) can be added
                        here when address is configured.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="absolute inset-0 flex items-center justify-center p-8">
                    <div className="text-center">
                      <MapPin className="h-16 w-16 text-navy-300 mx-auto mb-4" />
                      <h4 className="text-xl font-semibold text-navy-700 mb-2">
                        Location Map
                      </h4>
                      <p className="text-gray-600">
                        Add school address in School Settings to enable map preview.
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="py-16 bg-navy-50" aria-labelledby="hours-heading">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2
            id="hours-heading"
            className="text-3xl font-bold text-navy-900 text-center mb-12"
          >
            School Hours
          </h2>
          <div className="max-w-md mx-auto">
            <dl className="space-y-4">
              <div className="bg-white p-4 rounded-lg border border-gray-100 flex items-center justify-between">
                <dt className="font-medium text-gray-900">Monday - Friday</dt>
                <dd className="text-navy-600 font-semibold">8:00 AM - 4:00 PM</dd>
              </div>
              <div className="bg-white p-4 rounded-lg border border-gray-100 flex items-center justify-between">
                <dt className="font-medium text-gray-900">Saturday</dt>
                <dd className="text-navy-600 font-semibold">9:00 AM - 1:00 PM</dd>
              </div>
              <div className="bg-white p-4 rounded-lg border border-gray-100 flex items-center justify-between">
                <dt className="font-medium text-gray-900">Sunday</dt>
                <dd className="text-navy-600 font-semibold">Closed</dd>
              </div>
              <div className="bg-white p-4 rounded-lg border border-gray-100 flex items-center justify-between">
                <dt className="font-medium text-gray-900">Office Hours</dt>
                <dd className="text-navy-600 font-semibold">8:00 AM - 5:00 PM (Mon-Fri)</dd>
              </div>
            </dl>
          </div>
        </div>
      </section>
    </div>
  );
}