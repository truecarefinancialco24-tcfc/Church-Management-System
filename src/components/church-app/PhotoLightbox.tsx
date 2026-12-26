"use client";

import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";

interface PhotoLightboxProps {
  images: string[];
  initialIndex?: number;
  caption?: string | null;
  onClose: () => void;
}

export function PhotoLightbox({
  images,
  initialIndex = 0,
  caption,
  onClose,
}: PhotoLightboxProps) {
  const [index, setIndex] = useState(
    Math.min(Math.max(initialIndex, 0), Math.max(images.length - 1, 0))
  );

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight" && images.length > 1) {
        setIndex((i) => (i + 1) % images.length);
      }
      if (e.key === "ArrowLeft" && images.length > 1) {
        setIndex((i) => (i - 1 + images.length) % images.length);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [images.length, onClose]);

  if (images.length === 0) return null;

  return (
    <div
      className="fixed inset-0 z-[70] flex flex-col items-center justify-center bg-black/95 p-4 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="flex w-full max-w-3xl items-center justify-between pb-3 text-xs text-slate-300"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="min-w-0">
          {caption && (
            <p className="truncate text-sm font-bold text-white">{caption}</p>
          )}
          {images.length > 1 && (
            <p className="text-[11px] text-slate-400">
              Photo {index + 1} of {images.length}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-full border border-white/15 bg-white/10 p-2 text-white hover:bg-rose-500"
          aria-label="Close photo viewer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div
        className="relative flex max-h-[80vh] w-full max-w-3xl items-center justify-center"
        onClick={(e) => e.stopPropagation()}
      >
        {images.length > 1 && (
          <button
            type="button"
            onClick={() =>
              setIndex((i) => (i - 1 + images.length) % images.length)
            }
            className="absolute left-2 z-10 rounded-full border border-white/15 bg-black/70 p-2.5 text-white hover:bg-[#e5b454] hover:text-[#090b10]"
            aria-label="Previous photo"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
        )}

        <img
          src={images[index]}
          alt={caption || `Photo ${index + 1}`}
          className="max-h-[78vh] max-w-full rounded-2xl border border-white/10 object-contain shadow-2xl"
        />

        {images.length > 1 && (
          <button
            type="button"
            onClick={() => setIndex((i) => (i + 1) % images.length)}
            className="absolute right-2 z-10 rounded-full border border-white/15 bg-black/70 p-2.5 text-white hover:bg-[#e5b454] hover:text-[#090b10]"
            aria-label="Next photo"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        )}
      </div>

      {images.length > 1 && (
        <div
          className="mt-3 flex items-center gap-1.5"
          onClick={(e) => e.stopPropagation()}
        >
          {images.map((src, i) => (
            <button
              key={i}
              type="button"
              onClick={() => setIndex(i)}
              className={`h-11 w-11 overflow-hidden rounded-lg border-2 transition ${
                i === index
                  ? "border-[#e5b454] scale-105"
                  : "border-white/15 opacity-60 hover:opacity-100"
              }`}
            >
              <img
                src={src}
                alt={`Thumb ${i + 1}`}
                className="h-full w-full object-cover"
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
