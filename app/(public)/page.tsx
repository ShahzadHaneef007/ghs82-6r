import { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import {
  GraduationCap,
  Users,
  BookOpen,
  Award,
  Building2,
  Football,
  FlaskConical,
  ArrowRight,
  MapPin,
  Phone,
  Mail,
  ChevronRight,
  AlertCircle,
} from "lucide-react";
import { getPublicSchoolConfig } from "@/app/actions/public/school";
import { getActiveAnnouncements } from "@/app/(dashboard)/actions/settings/crud";
import type { Announcement } from "@/types/index";

export const metadata: Metadata = {
  title: "Govt. High School 82/6-R Sahiwal | Excellence in Education",
  description:
    "A premier educational institution committed to academic excellence, character development, and holistic student growth. Discover our programs, facilities, and vibrant school community.",
  keywords: [
    "school",
    "education",
    "academic excellence",
    "student development",
    "learning",
  ],
  openGraph: {
    title: "Govt. High School 82/6-R Sahiwal | Excellence in Education",
    description:
      "A premier educational institution committed to academic excellence, character development, and holistic student growth.",
    type: "website",
    locale: "en_US",
    siteName: "Govt. High School 82/6-R Sahiwal",
  },
  twitter: {
    card: "summary_large_image",
    title: "Govt. High School 82/6-R Sahiwal | Excellence in Education",
    description:
      "A premier educational institution committed to academic excellence, character development, and holistic student growth.",
  },
  robots: {
    index: true,
    follow: true,
  },
};

const highlights = [
  {
    icon: GraduationCap,
    title: "Academic Learning",
    description:
      "Comprehensive curriculum designed to foster critical thinking, creativity, and academic excellence across all grade levels.",
    color: "navy",
  },
  {
    icon: Users,
    title: "Qualified Teaching Staff",
    description:
      "Dedicated educators with advanced qualifications and a passion for nurturing every student's potential.",
    color: "gold",
  },
  {
    icon: BookOpen,
    title: "Student Development",
    description:
      "Holistic approach focusing on intellectual, emotional, social, and physical growth of every learner.",
    color: "navy",
  },
  {
    icon: Award,
    title: "Educational Activities",
    description:
      "Rich co-curricular programs including sports, arts, science clubs, and community service initiatives.",
    color: "gold",
  },
];

const facilities = [
  {
    name: "Modern Classrooms",
    description: "Spacious, well-lit rooms with smart boards and ergonomic furniture.",
    image: "/images/school-building-classroom-block-01.svg",
    icon: Building2,
  },
  {
    name: "Science Laboratories",
    description: "Fully equipped physics, chemistry, and biology labs for hands-on learning.",
    image: "/images/computer-lab-photo.svg",
    icon: FlaskConical,
  },
  {
    name: "Library & Resource Center",
    description: "Extensive collection of books, digital resources, and quiet study spaces.",
    image: "/images/school-building-classroom-block-02.svg",
    icon: BookOpen,
  },
  {
    name: "Sports Facilities",
    description: "Indoor and outdoor sports areas for physical education and athletics.",
    image: "/images/playground-field-01.svg",
    icon: Football,
  },
];

const galleryPreview = [
  {
    title: "School Building",
    image: "/images/school-building-front-01.svg",
    category: "Campus",
  },
  {
    title: "Classroom Learning",
    image: "/images/school-building-classroom-block-01.svg",
    category: "Academics",
  },
  {
    title: "Sports Activities",
    image: "/images/playground-field-01.svg",
    category: "Sports",
  },
  {
    title: "Science Lab",
    image: "/images/computer-lab-photo.svg",
    category: "STEM",
  },
  {
    title: "Library Reading",
    image: "/images/school-building-classroom-block-02.svg",
    category: "Academics",
  },
  {
    title: "Campus View",
    image: "/images/school-campus-wide-01.svg",
    category: "Campus",
  },
];

function getCategoryStyle(category: string) {
  switch (category) {
    case "Results":
      return {
        badge: "bg-green-100 text-green-800 border border-green-200",
        iconBg: "bg-green-100 text-green-600",
        border: "border-green-200",
        linkText: "View Results",
      };
    case "Notice":
      return {
        badge: "bg-amber-100 text-amber-800 border border-amber-200",
        iconBg: "bg-amber-100 text-amber-600",
        border: "border-amber-200",
        linkText: "View Details",
      };
    case "General":
    default:
      return {
        badge: "bg-blue-100 text-blue-800 border border-blue-200",
        iconBg: "bg-blue-100 text-blue-600",
        border: "border-blue-200",
        linkText: "View Details",
      };
  }
}

export default async function HomePage() {
  const config = await getPublicSchoolConfig();
  const { data: announcements = [] } = await getActiveAnnouncements().catch(() => ({
    data: [] as Announcement[],
    error: null,
  }));

  return (
    <>
      <section
        className="relative min-h-[90vh] flex items-center justify-center overflow-hidden"
        aria-labelledby="hero-heading"
      >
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
          <div className="absolute inset-0 bg-black/40" />
        </div>

        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20">
          <div className="max-w-3xl">
            <h1
              id="hero-heading"
              className="text-4xl sm:text-5xl lg:text-6xl font-bold text-white leading-tight mb-6"
            >
              Welcome to {config.name}
            </h1>
            {config.motto && (
              <p className="text-xl sm:text-2xl text-gold-200 font-medium mb-8 italic">
                &ldquo;{config.motto}&rdquo;
              </p>
            )}
            <p className="text-lg sm:text-xl text-navy-100 mb-10 max-w-2xl leading-relaxed">
              A premier educational institution committed to academic excellence,
              character development, and holistic student growth. Discover our
              programs, facilities, and vibrant school community.
            </p>
            <div className="flex flex-col sm:flex-row gap-4">
              <Link
                href="/about"
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-white px-8 py-4 text-lg font-semibold text-navy-700 hover:bg-navy-50 transition-colors"
              >
                Explore Our School
                <ArrowRight className="h-5 w-5" />
              </Link>
              <Link
                href="/contact"
                className="inline-flex items-center justify-center gap-2 rounded-lg border-2 border-white px-8 py-4 text-lg font-semibold text-white hover:bg-white/10 transition-colors"
              >
                Contact Us
              </Link>
            </div>
          </div>
        </div>

        <div className="absolute bottom-8 left-1/2 -translate-x-1/2 animate-bounce" aria-hidden="true">
          <svg
            className="h-6 w-6 text-white/70"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M19 14l-7 7m0 0l-7-7m7 7V3"
            />
          </svg>
        </div>
      </section>

      <section id="about" className="py-20 bg-white" aria-labelledby="about-heading">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            <div>
              <h2
                id="about-heading"
                className="text-3xl sm:text-4xl font-bold text-navy-900 mb-6"
              >
                About {config.name}
              </h2>
              <div className="space-y-4 text-gray-700 leading-relaxed">
                <p>
                  {config.name} is a distinguished educational institution dedicated to
                  providing quality education that empowers students to reach their
                  full potential. Founded on the principles of academic rigor,
                  character formation, and community engagement, we have been shaping
                  young minds for years.
                </p>
                <p>
                  Our approach combines traditional values with modern pedagogical
                  practices, ensuring that every student receives a well-rounded
                  education that prepares them for the challenges of the future.
                </p>
              </div>
              {config.mission && (
                <div className="mt-6 p-4 bg-navy-50 rounded-lg border border-navy-100">
                  <h3 className="font-semibold text-navy-900 mb-2">Our Mission</h3>
                  <p className="text-gray-700">{config.mission}</p>
                </div>
              )}
              {config.vision && (
                <div className="mt-4 p-4 bg-gold-50 rounded-lg border border-gold-100">
                  <h3 className="font-semibold text-gold-900 mb-2">Our Vision</h3>
                  <p className="text-gray-700">{config.vision}</p>
                </div>
              )}
            </div>
            <div className="relative">
              {config.aboutImage ? (
                <Image
                  src={config.aboutImage.replace(/\.(jpg|jpeg|png|webp)$/i, ".svg")}
                  alt={`${config.name} campus`}
                  width={800}
                  height={500}
                  className="rounded-xl shadow-xl w-full h-auto object-cover"
                />
              ) : (
                <div className="aspect-[4/3] bg-gradient-to-br from-navy-100 to-navy-200 rounded-xl flex items-center justify-center">
                  <Building2 className="h-24 w-24 text-navy-300" />
                </div>
              )}
              <div className="absolute -bottom-6 -left-6 bg-white p-6 rounded-xl shadow-xl max-w-sm">
                <h3 className="text-xl font-bold text-navy-900 mb-2">Educational Environment</h3>
                <p className="text-gray-600">
                  Our campus provides a safe, inspiring, and technology-rich environment
                  where students thrive academically and personally.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="highlights" className="py-20 bg-navy-50" aria-labelledby="highlights-heading">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto mb-16">
            <h2
              id="highlights-heading"
              className="text-3xl sm:text-4xl font-bold text-navy-900 mb-4"
            >
              School Highlights
            </h2>
            <p className="text-lg text-gray-600">
              Key pillars that define our educational philosophy and student experience.
            </p>
          </div>
          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
            {highlights.map((highlight) => {
              const Icon = highlight.icon;
              const iconColor =
                highlight.color === "navy"
                  ? "bg-navy-100 text-navy-600"
                  : "bg-gold-100 text-gold-600";
              return (
                <article
                  key={highlight.title}
                  className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 hover:shadow-md transition-shadow"
                >
                  <div className={`inline-flex items-center justify-center w-12 h-12 rounded-lg ${iconColor} mb-4`}>
                    <Icon className="h-6 w-6" aria-hidden="true" />
                  </div>
                  <h3 className="text-xl font-semibold text-navy-900 mb-2">
                    {highlight.title}
                  </h3>
                  <p className="text-gray-600 leading-relaxed">{highlight.description}</p>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      <section id="facilities" className="py-20 bg-white" aria-labelledby="facilities-heading">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto mb-16">
            <h2
              id="facilities-heading"
              className="text-3xl sm:text-4xl font-bold text-navy-900 mb-4"
            >
              Facilities & Learning Environment
            </h2>
            <p className="text-lg text-gray-600">
              Modern facilities designed to support comprehensive education and student well-being.
            </p>
          </div>
          <div className="grid md:grid-cols-2 gap-8">
            {facilities.map((facility) => (
              <article
                key={facility.name}
                className="group relative overflow-hidden rounded-xl shadow-lg border border-gray-100"
              >
                <div className="aspect-[4/3] relative">
                  <Image
                    src={facility.image}
                    alt={`${facility.name} at ${config.name}`}
                    fill
                    className="object-cover transition-transform duration-500 group-hover:scale-105"
                    sizes="(max-width: 768px) 100vw, 50vw"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-navy-900/80 via-navy-900/20 to-transparent" />
                </div>
                <div className="absolute bottom-0 left-0 right-0 p-6 text-white">
                  <div className="inline-flex items-center justify-center w-10 h-10 rounded-lg bg-white/10 mb-3">
                    <facility.icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <h3 className="text-xl font-semibold mb-1">{facility.name}</h3>
                  <p className="text-navy-100 text-sm">{facility.description}</p>
                </div>
              </article>
            ))}
          </div>
          <div className="text-center mt-12">
            <p className="text-gray-600 mb-4">
              <em>Images are placeholders. Replace with actual facility photographs.</em>
            </p>
          </div>
        </div>
      </section>

      <section id="gallery-preview" className="py-20 bg-navy-50" aria-labelledby="gallery-heading">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between mb-12">
            <div>
              <h2
                id="gallery-heading"
                className="text-3xl sm:text-4xl font-bold text-navy-900 mb-2"
              >
                Activities & Gallery
              </h2>
              <p className="text-lg text-gray-600">Moments from our vibrant school life.</p>
            </div>
            <Link
              href="/gallery"
              className="inline-flex items-center gap-2 text-navy-600 font-medium hover:text-navy-700 transition-colors"
            >
              View Full Gallery
              <ChevronRight className="h-4 w-4" />
            </Link>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {galleryPreview.map((item) => (
              <article
                key={item.title}
                className="group relative overflow-hidden rounded-xl shadow-sm border border-gray-100 aspect-[4/3]"
              >
                <Image
                  src={item.image}
                  alt={`${item.title} - ${item.category}`}
                  fill
                  className="object-cover transition-transform duration-500 group-hover:scale-105"
                  sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-navy-900/80 via-transparent to-transparent" />
                <div className="absolute bottom-0 left-0 right-0 p-4 text-white">
                  <span className="inline-block bg-white/20 px-2 py-1 rounded text-xs mb-2">
                    {item.category}
                  </span>
                  <h3 className="font-semibold">{item.title}</h3>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section id="announcements" className="py-20 bg-white" aria-labelledby="announcements-heading">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2
            id="announcements-heading"
            className="text-3xl sm:text-4xl font-bold text-navy-900 text-center mb-12"
          >
            Latest Announcements
          </h2>
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {announcements.length === 0 ? (
              <p className="col-span-full text-center text-gray-500">
                No announcements yet.
              </p>
            ) : (
              announcements.map((announcement) => {
                const style = getCategoryStyle(announcement.category);
                return (
                  <article
                    key={announcement.id}
                    className={`p-6 rounded-xl border ${style.border} hover:border-navy-300 transition-colors bg-white`}
                  >
                    <div className="flex items-start gap-3 mb-3">
                      <div className={`inline-flex items-center justify-center w-10 h-10 rounded-lg ${style.iconBg} flex-shrink-0`}>
                        {announcement.category === "Results" ? (
                          <Award className="h-5 w-5" aria-hidden="true" />
                        ) : (
                          <AlertCircle className="h-5 w-5" aria-hidden="true" />
                        )}
                      </div>
                      <div>
                        <span
                          className={`inline-block text-xs font-semibold px-2 py-0.5 rounded ${style.badge}`}
                        >
                          {announcement.category}
                        </span>
                      </div>
                    </div>
                    <h3 className="text-lg font-semibold text-navy-900 mb-2">
                      {announcement.title}
                    </h3>
                    {announcement.message && (
                      <p className="text-gray-600 text-sm leading-relaxed mb-4">
                        {announcement.message}
                      </p>
                    )}
                    {announcement.target_url ? (
                      <a
                        href={announcement.target_url}
                        className="inline-flex items-center gap-1.5 text-navy-600 font-medium text-sm hover:text-navy-700 transition-colors"
                      >
                        {style.linkText}
                        <ChevronRight className="h-4 w-4" />
                      </a>
                    ) : null}
                  </article>
                );
              })
            )}
          </div>
        </div>
      </section>

      <section id="contact" className="py-20 bg-navy-50" aria-labelledby="contact-heading">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto mb-16">
            <h2
              id="contact-heading"
              className="text-3xl sm:text-4xl font-bold text-navy-900 mb-4"
            >
              Contact Us
            </h2>
            <p className="text-lg text-gray-600">
              We&apos;d love to hear from you. Get in touch with our team.
            </p>
          </div>
          <div className="grid lg:grid-cols-2 gap-12">
            <div className="space-y-8">
              <div>
                <h3 className="text-xl font-semibold text-navy-900 mb-4">School Address</h3>
                {config.address ? (
                  <address className="not-italic text-gray-700 space-y-2">
                    <p className="flex items-start gap-3">
                      <MapPin className="h-5 w-5 text-navy-600 flex-shrink-0 mt-0.5" />
                      <span>{config.address}</span>
                    </p>
                  </address>
                ) : (
                  <div className="p-6 bg-white rounded-xl border border-gray-100 text-center">
                    <MapPin className="h-12 w-12 text-navy-200 mx-auto mb-3" />
                    <p className="text-gray-500">
                      School address not configured. Please update in School Settings.
                    </p>
                  </div>
                )}
              </div>
              <div>
                <h3 className="text-xl font-semibold text-navy-900 mb-4">Contact Information</h3>
                <div className="space-y-4">
                  {config.phone ? (
                    <a
                      href={`tel:${config.phone}`}
                      className="flex items-center gap-3 p-4 bg-white rounded-xl border border-gray-100 hover:border-navy-200 transition-colors"
                    >
                      <div className="inline-flex items-center justify-center w-10 h-10 rounded-lg bg-navy-100 text-navy-600">
                        <Phone className="h-5 w-5" />
                      </div>
                      <div>
                        <p className="text-sm text-gray-500">Phone</p>
                        <p className="font-medium text-gray-900">{config.phone}</p>
                      </div>
                    </a>
                  ) : (
                    <div className="p-4 bg-white rounded-xl border border-gray-100 text-gray-500">
                      Phone number not configured.
                    </div>
                  )}
                  {config.email ? (
                    <a
                      href={`mailto:${config.email}`}
                      className="flex items-center gap-3 p-4 bg-white rounded-xl border border-gray-100 hover:border-navy-200 transition-colors"
                    >
                      <div className="inline-flex items-center justify-center w-10 h-10 rounded-lg bg-navy-100 text-navy-600">
                        <Mail className="h-5 w-5" />
                      </div>
                      <div>
                        <p className="text-sm text-gray-500">Email</p>
                        <p className="font-medium text-gray-900">{config.email}</p>
                      </div>
                    </a>
                  ) : (
                    <div className="p-4 bg-white rounded-xl border border-gray-100 text-gray-500">
                      Email not configured.
                    </div>
                  )}
                </div>
              </div>
            </div>
            <div>
              <div className="aspect-[4/3] bg-gradient-to-br from-navy-100 to-navy-200 rounded-xl flex items-center justify-center">
                <div className="text-center p-8">
                  <MapPin className="h-16 w-16 text-navy-300 mx-auto mb-4" />
                  <h3 className="text-xl font-semibold text-navy-700 mb-2">Location Map</h3>
                  <p className="text-gray-500">
                    {config.address
                      ? "Map integration available when address is configured"
                      : "Add school address in settings to enable map preview"}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}