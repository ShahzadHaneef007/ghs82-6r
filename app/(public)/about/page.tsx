import { Metadata } from "next";
import Image from "next/image";
import {
  GraduationCap,
  Users,
  BookOpen,
  Award,
  Building2,
  Football,
  Music,
  FlaskConical,
  Globe,
  Target,
  Heart,
  Lightbulb,
  Shield,
} from "lucide-react";
import { getPublicSchoolConfig } from "@/app/actions/public/school";
import type { SchoolConfig } from "@/lib/config/school";

export const metadata: Metadata = {
  title: "About Us | Govt. High School 82/6-R Sahiwal",
  description:
    "Learn about our school&apos;s mission, vision, educational philosophy, and the facilities that make us a premier educational institution.",
  openGraph: {
    title: "About Us | Govt. High School 82/6-R Sahiwal",
    description:
      "Learn about our school&apos;s mission, vision, educational philosophy, and facilities.",
    type: "website",
  },
};

const values = [
  {
    icon: Target,
    title: "Academic Excellence",
    description:
      "We maintain high academic standards through a rigorous curriculum, qualified teachers, and continuous assessment to ensure every student reaches their potential.",
  },
  {
    icon: Heart,
    title: "Character Development",
    description:
      "Beyond academics, we nurture integrity, empathy, resilience, and leadership qualities that prepare students for life's challenges.",
  },
  {
    icon: Lightbulb,
    title: "Innovation in Learning",
    description:
      "Modern teaching methodologies, technology integration, and project-based learning foster creativity and critical thinking.",
  },
  {
    icon: Shield,
    title: "Safe & Inclusive Environment",
    description:
      "A supportive community where every student feels valued, respected, and safe to explore their interests and talents.",
  },
];

const facilities = [
  {
    name: "Smart Classrooms",
    description:
      "Technology-enabled learning spaces with interactive displays, high-speed internet, and ergonomic furniture for collaborative learning.",
    icon: Building2,
  },
  {
    name: "Science & Computer Labs",
    description:
      "State-of-the-art laboratories for physics, chemistry, biology, and computer science with modern equipment and safety standards.",
    icon: FlaskConical,
  },
  {
    name: "Library & Media Center",
    description:
      "Extensive collection of books, journals, e-resources, and quiet study areas supported by a qualified librarian.",
    icon: BookOpen,
  },
  {
    name: "Sports Complex",
    description:
      "Indoor and outdoor facilities for basketball, football, athletics, and physical education programs led by qualified coaches.",
    icon: Football,
  },
  {
    name: "Arts & Music Studios",
    description:
      "Dedicated spaces for visual arts, music, dance, and drama with professional equipment and specialist teachers.",
    icon: Music,
  },
  {
    name: "Cafeteria & Health Center",
    description:
      "Nutritious meals prepared on-site and a well-equipped health center with a qualified nurse for student wellness.",
    icon: Globe,
  },
];

export default async function AboutPage() {
  const config = await getPublicSchoolConfig();

  return (
    <div className="min-h-screen">
      <section
        className="relative py-20 lg:py-32"
        aria-labelledby="about-hero-heading"
      >
        <div className="absolute inset-0 z-0">
          {config.aboutImage ? (
            <Image
              src={config.aboutImage.replace(/\.(jpg|jpeg|png|webp)$/i, ".svg")}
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
          <h1
            id="about-hero-heading"
            className="text-4xl sm:text-5xl lg:text-6xl font-bold text-white mb-6"
          >
            About {config.name}
          </h1>
            {config.motto && (
              <p className="text-xl sm:text-2xl text-gold-200 font-medium mb-8 italic max-w-2xl mx-auto">
                &ldquo;{config.motto}&rdquo;
              </p>
            )}
          <p className="text-lg sm:text-xl text-navy-100 max-w-3xl mx-auto leading-relaxed">
            A premier educational institution committed to nurturing young minds
            through academic excellence, character development, and holistic
            education since our founding.
          </p>
        </div>
      </section>

      <section className="py-20 bg-white" aria-labelledby="mission-vision-heading">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid lg:grid-cols-2 gap-12">
            <article>
              <h2
                id="mission-vision-heading"
                className="text-3xl font-bold text-navy-900 mb-6"
              >
                Our Mission
              </h2>
              <div className="bg-navy-50 p-8 rounded-xl border border-navy-100">
                <p className="text-lg text-gray-700 leading-relaxed">
                  {config.mission ||
                    "To provide a transformative education that empowers students to become lifelong learners, critical thinkers, and compassionate leaders who contribute positively to society."}
                </p>
              </div>
            </article>
            <article>
              <h2 className="text-3xl font-bold text-navy-900 mb-6">Our Vision</h2>
              <div className="bg-gold-50 p-8 rounded-xl border border-gold-100">
                <p className="text-lg text-gray-700 leading-relaxed">
                  {config.vision ||
                    "To be a leading educational institution recognized globally for academic excellence, innovation in teaching, and the holistic development of every student."}
                </p>
              </div>
            </article>
          </div>
        </div>
      </section>

      <section className="py-20 bg-navy-50" aria-labelledby="values-heading">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto mb-16">
            <h2
              id="values-heading"
              className="text-3xl sm:text-4xl font-bold text-navy-900 mb-4"
            >
              Our Core Values
            </h2>
            <p className="text-lg text-gray-600">
              The principles that guide everything we do at {config.name}.
            </p>
          </div>
          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
            {values.map((value) => (
              <article
                key={value.title}
                className="bg-white p-6 rounded-xl shadow-sm border border-gray-100"
              >
                <div className="inline-flex items-center justify-center w-12 h-12 rounded-lg bg-navy-100 text-navy-600 mb-4">
                  <value.icon className="h-6 w-6" aria-hidden="true" />
                </div>
                <h3 className="text-xl font-semibold text-navy-900 mb-2">
                  {value.title}
                </h3>
                <p className="text-gray-600 leading-relaxed">{value.description}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="py-20 bg-white" aria-labelledby="facilities-heading">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto mb-16">
            <h2
              id="facilities-heading"
              className="text-3xl sm:text-4xl font-bold text-navy-900 mb-4"
            >
              Our Facilities
            </h2>
            <p className="text-lg text-gray-600">
              Modern infrastructure supporting comprehensive education and student development.
            </p>
          </div>
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
            {facilities.map((facility) => (
              <article
                key={facility.name}
                className="p-6 bg-navy-50 rounded-xl border border-navy-100 hover:border-navy-200 transition-colors"
              >
                <div className="inline-flex items-center justify-center w-14 h-14 rounded-xl bg-navy-100 text-navy-600 mb-4">
                  <facility.icon className="h-7 w-7" aria-hidden="true" />
                </div>
                <h3 className="text-xl font-semibold text-navy-900 mb-2">
                  {facility.name}
                </h3>
                <p className="text-gray-600 leading-relaxed">{facility.description}</p>
              </article>
            ))}
          </div>
          <div className="text-center mt-12">
            <p className="text-gray-500 text-sm">
              <em>Facility descriptions are representative. Actual facilities may vary.</em>
            </p>
          </div>
        </div>
      </section>

      <section className="py-20 bg-navy-900 text-white" aria-labelledby="leadership-heading">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h2
            id="leadership-heading"
            className="text-3xl sm:text-4xl font-bold mb-4"
          >
            Leadership & Governance
          </h2>
          <p className="text-navy-200 text-lg mb-8 max-w-2xl mx-auto">
            {config.name} is governed by a dedicated board of trustees and led by
            experienced educators committed to the school&apos;s mission and vision.
          </p>
          {config.principalName && (
            <div className="max-w-xl mx-auto bg-navy-800 p-8 rounded-xl border border-navy-700">
              <GraduationCap className="h-12 w-12 text-gold-400 mx-auto mb-4" />
              <h3 className="text-2xl font-bold mb-2">Principal</h3>
              <p className="text-gold-300 text-xl font-medium mb-2">{config.principalName}</p>
              <p className="text-navy-300">Leading with vision and dedication to student success.</p>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}