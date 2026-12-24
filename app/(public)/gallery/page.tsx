"use client";

import Image from "next/image";
import { useState, useEffect } from "react";
import { ChevronLeft, ChevronRight, X, Expand, Download } from "lucide-react";
import { getPublicSchoolConfig } from "@/app/actions/public/school";
import type { SchoolConfig } from "@/lib/config/school";
import { defaultSchoolConfig } from "@/lib/config/school";

const galleryImages = [
  {
    id: 1,
    src: "/images/school-building-front-01.svg",
    alt: "School building exterior view",
    caption: "Main School Building",
    category: "Campus",
  },
  {
    id: 2,
    src: "/images/school-campus-wide-01.svg",
    alt: "School campus aerial view",
    caption: "Campus Overview",
    category: "Campus",
  },
  {
    id: 3,
    src: "/images/school-building-classroom-block-01.svg",
    alt: "Modern classroom with students learning",
    caption: "Interactive Classroom Session",
    category: "Academics",
  },
  {
    id: 4,
    src: "/images/school-building-classroom-block-02.svg",
    alt: "School library with students reading",
    caption: "Library & Resource Center",
    category: "Academics",
  },
  {
    id: 5,
    src: "/images/computer-lab-photo.svg",
    alt: "Science laboratory experiment",
    caption: "Science Laboratory",
    category: "STEM",
  },
  {
    id: 6,
    src: "/images/playground-field-01.svg",
    alt: "Students playing sports on field",
    caption: "Annual Sports Day",
    category: "Sports",
  },
  {
    id: 7,
    src: "/images/arts.svg",
    alt: "Students in art class",
    caption: "Creative Arts Workshop",
    category: "Arts",
  },
  {
    id: 8,
    src: "/images/assembly.svg",
    alt: "Morning school assembly",
    caption: "Morning Assembly",
    category: "Events",
  },
  {
    id: 9,
    src: "/images/playground-field-02.svg",
    alt: "Children playing in playground",
    caption: "Playground Activities",
    category: "Sports",
  },
  {
    id: 10,
    src: "/images/computer-lab-photo.svg",
    alt: "Computer lab with students coding",
    caption: "Computer Science Lab",
    category: "STEM",
  },
  {
    id: 11,
    src: "/images/music.svg",
    alt: "School choir performance",
    caption: "Music & Choir",
    category: "Arts",
  },
  {
    id: 12,
    src: "/images/science-fair.svg",
    alt: "Science fair project display",
    caption: "Annual Science Fair",
    category: "STEM",
  },
];

const categories = [
  "All",
  "Campus",
  "Academics",
  "STEM",
  "Sports",
  "Arts",
  "Events",
];

export default function GalleryPage() {
  const [config, setConfig] = useState<SchoolConfig | null>(null);
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState(0);

  useEffect(() => {
    let ignore = false;
    getPublicSchoolConfig()
      .then((c) => { if (!ignore) setConfig(c); })
      .catch(() => { if (!ignore) setConfig(defaultSchoolConfig); });
    return () => { ignore = true; };
  }, []);

  useEffect(() => {
    if (lightboxOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [lightboxOpen]);

  if (!config) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center p-8">
          <p className="text-sm text-muted-foreground">Loading...</p>
        </div>
      </div>
    );
  }

  const filteredImages =
    selectedCategory === "All"
      ? galleryImages
      : galleryImages.filter((img) => img.category === selectedCategory);

  const handleLightboxOpen = (index: number) => {
    setLightboxIndex(index);
    setLightboxOpen(true);
  };

  const handleLightboxClose = () => {
    setLightboxOpen(false);
  };

  const handlePrev = () => {
    setLightboxIndex((prev) =>
      prev === 0 ? filteredImages.length - 1 : prev - 1
    );
  };

  const handleNext = () => {
    setLightboxIndex((prev) =>
      prev === filteredImages.length - 1 ? 0 : prev + 1
    );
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
            Photo Gallery
          </h1>
          <p className="text-xl text-navy-100 max-w-2xl mx-auto">
            Explore memorable moments from our vibrant school community —
            academics, sports, arts, and campus life.
          </p>
        </div>
      </section>

      <section className="py-16 bg-white" aria-labelledby="gallery-filter-heading">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap justify-center gap-2 mb-12" role="tablist" aria-label="Gallery categories">
            {categories.map((category) => (
              <button
                key={category}
                role="tab"
                aria-selected={selectedCategory === category}
                aria-controls="gallery-panel"
                onClick={() => setSelectedCategory(category)}
                className={`px-6 py-2 rounded-full text-sm font-medium transition-all ${
                  selectedCategory === category
                    ? "bg-navy-600 text-white shadow-lg"
                    : "bg-navy-50 text-navy-700 hover:bg-navy-100"
                }`}
              >
                {category}
              </button>
            ))}
          </div>

          <div
            id="gallery-panel"
            role="tabpanel"
            aria-label={`Gallery - ${selectedCategory}`}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4"
          >
            {filteredImages.map((image, index) => (
              <article
                key={image.id}
                className="group relative aspect-[4/3] overflow-hidden rounded-xl shadow-sm border border-gray-100 cursor-zoom-in"
                onClick={() => handleLightboxOpen(index)}
              >
                <Image
                  src={image.src}
                  alt={image.alt}
                  fill
                  className="object-cover transition-transform duration-500 group-hover:scale-105"
                  sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, (max-width: 1280px) 33vw, 25vw"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-navy-900/80 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
                <div className="absolute bottom-0 left-0 right-0 p-4 text-white transform translate-y-full group-hover:translate-y-0 transition-transform duration-300">
                  <span className="inline-block bg-white/20 px-2 py-1 rounded text-xs mb-1">
                    {image.category}
                  </span>
                  <h3 className="font-semibold">{image.caption}</h3>
                </div>
                <div className="absolute top-3 right-3 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button
                    className="p-2 rounded-full bg-white/90 text-navy-700 hover:bg-white transition-colors"
                    aria-label={`View ${image.caption} in full size`}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleLightboxOpen(index);
                    }}
                  >
                    <Expand className="h-5 w-5" />
                  </button>
                </div>
              </article>
            ))}
          </div>

          {filteredImages.length === 0 && (
            <div className="text-center py-12 text-gray-500">
              <p>No images found for this category.</p>
            </div>
          )}

          <div className="text-center mt-10">
            <p className="text-sm text-gray-500">
              <em>Images are placeholders. Replace with actual school photographs.</em>
            </p>
          </div>
        </div>
      </section>

      {lightboxOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/95 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Image gallery"
          onClick={handleLightboxClose}
        >
          <button
            className="absolute top-6 right-6 p-2 rounded-full bg-white/10 text-white hover:bg-white/20 transition-colors"
            onClick={handleLightboxClose}
            aria-label="Close lightbox"
          >
            <X className="h-6 w-6" />
          </button>

          <button
            className="absolute left-6 p-2 rounded-full bg-white/10 text-white hover:bg-white/20 transition-colors hidden sm:block"
            onClick={(e) => { e.stopPropagation(); handlePrev(); }}
            aria-label="Previous image"
          >
            <ChevronLeft className="h-8 w-8" />
          </button>

          <div className="relative max-w-5xl max-h-[85vh] w-full">
            <Image
              src={filteredImages[lightboxIndex].src}
              alt={filteredImages[lightboxIndex].alt}
              width={1200}
              height={800}
              className="max-w-full max-h-[85vh] object-contain"
              priority
            />
            <div className="absolute bottom-0 left-0 right-0 p-4 bg-gradient-to-t from-black/80 to-transparent text-white">
              <p className="text-sm text-gray-300 mb-1">{filteredImages[lightboxIndex].category}</p>
              <h3 className="text-lg font-semibold">{filteredImages[lightboxIndex].caption}</h3>
            </div>
          </div>

          <button
            className="absolute right-6 p-2 rounded-full bg-white/10 text-white hover:bg-white/20 transition-colors hidden sm:block"
            onClick={(e) => { e.stopPropagation(); handleNext(); }}
            aria-label="Next image"
          >
            <ChevronRight className="h-8 w-8" />
          </button>

          <div className="absolute bottom-8 left-1/2 -translate-x-1/2 flex gap-2">
            {filteredImages.map((_, index) => (
              <button
                key={index}
                className={`w-2 h-2 rounded-full transition-colors ${
                  index === lightboxIndex
                    ? "bg-white"
                    : "bg-white/40 hover:bg-white/60"
                }`}
                onClick={(e) => {
                  e.stopPropagation();
                  setLightboxIndex(index);
                }}
                aria-label={`Go to image ${index + 1}`}
                aria-current={index === lightboxIndex ? "true" : "false"}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}