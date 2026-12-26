"use client";

import { checkImageFileNameSafety } from "./content-moderation";

export interface ImageSafetyResult {
  safe: boolean;
  flagged: boolean;
  skinRatio: number;
  centerSkinRatio: number;
  reason?: string;
}

/**
 * Client-side pre-upload NSFW / Immodest Image Safety Scanner.
 * Uses YCbCr + RGB skin-chrominance analysis across the full image and center frame
 * to block likely nude/explicit images before upload, paired with Pastor Photo Review.
 */
export async function scanImageForSafety(file: File): Promise<ImageSafetyResult> {
  // 1. Filename keyword check
  const nameCheck = checkImageFileNameSafety(file.name);
  if (!nameCheck.allowed) {
    return {
      safe: false,
      flagged: true,
      skinRatio: 0,
      centerSkinRatio: 0,
      reason:
        "This photo was blocked by the Church Safety Filter because of an inappropriate filename or content.",
    };
  }

  // 2. Pixel-level YCbCr skin exposure heuristic on a 128x128 thumbnail
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        try {
          const size = 128;
          const canvas = document.createElement("canvas");
          canvas.width = size;
          canvas.height = size;
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            resolve({ safe: true, flagged: false, skinRatio: 0, centerSkinRatio: 0 });
            return;
          }

          ctx.drawImage(img, 0, 0, size, size);
          const { data } = ctx.getImageData(0, 0, size, size);

          let totalPixels = 0;
          let skinPixels = 0;
          let centerPixels = 0;
          let centerSkinPixels = 0;

          const minC = Math.floor(size * 0.2);
          const maxC = Math.floor(size * 0.8);

          for (let y = 0; y < size; y++) {
            for (let x = 0; x < size; x++) {
              const i = (y * size + x) * 4;
              const r = data[i];
              const g = data[i + 1];
              const b = data[i + 2];
              const a = data[i + 3];
              if (a < 128) continue;

              totalPixels++;

              // Standard YCbCr + RGB human skin chrominance cluster (inclusive across skin tones)
              const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
              const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
              const rgbRule =
                r > 65 &&
                g > 35 &&
                b > 20 &&
                r > g &&
                r > b &&
                Math.abs(r - g) > 12;
              const ycbcrRule = cb >= 77 && cb <= 127 && cr >= 133 && cr <= 173;
              const isSkin = rgbRule && ycbcrRule;

              if (isSkin) skinPixels++;

              if (x >= minC && x <= maxC && y >= minC && y <= maxC) {
                centerPixels++;
                if (isSkin) centerSkinPixels++;
              }
            }
          }

          const skinRatio = totalPixels > 0 ? skinPixels / totalPixels : 0;
          const centerSkinRatio =
            centerPixels > 0 ? centerSkinPixels / centerPixels : 0;

          // Hard-block high skin exposure (very strong indicator of nudity/immodest photo)
          if (skinRatio >= 0.42 || centerSkinRatio >= 0.54) {
            resolve({
              safe: false,
              flagged: true,
              skinRatio,
              centerSkinRatio,
              reason:
                "This image was automatically blocked by our Church Photo Safety Filter (excessive skin/immodest content detected). Please choose a wholesome church photo.",
            });
            return;
          }

          // Mark borderline images as flagged so Pastors get an explicit safety badge
          const flagged = skinRatio >= 0.28 || centerSkinRatio >= 0.38;
          resolve({
            safe: true,
            flagged,
            skinRatio,
            centerSkinRatio,
          });
        } catch {
          resolve({ safe: true, flagged: false, skinRatio: 0, centerSkinRatio: 0 });
        }
      };
      img.onerror = () =>
        resolve({ safe: true, flagged: false, skinRatio: 0, centerSkinRatio: 0 });
      if (typeof reader.result === "string") img.src = reader.result;
      else resolve({ safe: true, flagged: false, skinRatio: 0, centerSkinRatio: 0 });
    };
    reader.onerror = () =>
      resolve({ safe: true, flagged: false, skinRatio: 0, centerSkinRatio: 0 });
    reader.readAsDataURL(file);
  });
}
