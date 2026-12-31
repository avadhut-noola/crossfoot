export type ImageProblem = "too_small" | "too_dark" | "no_text" | "too_blurry";

/** Shortest side, in pixels. Small print on an A4 page is unreadable below this. */
const MIN_SIDE = 700;
/**
 * Set from measurements on the sample invoices: the blurry photo scores 0.33 and every legible one
 * at least 0.65. A sharp page blurred by a radius of 1.5 pixels scores 0.33.
 */
export const MIN_SHARPNESS = 0.4;
const REACH = 6;

export interface Quality {
  /** Brightness of the paper, from 0 to 255. */
  white: number;
  contrast: number;
  /** Share of places that contain an edge, such as the side of a letter. */
  edges: number;
  /** How suddenly edges change: near 1 is crisp, near 0 is smeared. */
  sharpness: number;
}

/** Measures a greyscale image with one byte for each pixel. */
export function measure(grey: Uint8Array, width: number, height: number): Quality {
  const counts = new Uint32Array(256);
  for (const value of grey) counts[value] = (counts[value] ?? 0) + 1;
  const percentile = (share: number) => {
    let total = 0;
    for (let value = 0; value < 256; value++) {
      total += counts[value] ?? 0;
      if (total >= share * grey.length) return value;
    }
    return 255;
  };
  const white = percentile(0.9);
  const contrast = white - percentile(0.01);

  const at = (index: number) => grey[index] ?? 0;
  const row = new Float32Array(width);
  const scores: number[] = [];
  for (let y = 1; y < height - 1; y += 2) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      // Averaging down the column removes speckle without softening upright strokes.
      row[x] = (at(i - width) + 2 * at(i) + at(i + width)) / 4;
    }
    for (let x = REACH; x < width - REACH; x += 2) {
      let low = 255;
      let high = 0;
      let step = 0;
      let previous = row[x - REACH] ?? 0;
      for (let k = x - REACH; k <= x + REACH; k++) {
        const value = row[k] ?? 0;
        low = Math.min(low, value);
        high = Math.max(high, value);
        step = Math.max(step, Math.abs(value - previous));
        previous = value;
      }
      const range = high - low;
      if (range >= 20 && range >= 0.35 * contrast) scores.push(step / range);
    }
  }
  scores.sort((a, b) => a - b);
  return {
    white,
    contrast,
    edges: scores.length / (grey.length / 4),
    sharpness: scores[scores.length >> 1] ?? 0,
  };
}

export function findProblem(grey: Uint8Array, width: number, height: number): ImageProblem | null {
  if (Math.min(width, height) < MIN_SIDE) return "too_small";
  const { white, contrast, edges, sharpness } = measure(grey, width, height);
  if (white < 70) return "too_dark";
  if (contrast < 30 || edges < 0.002) return "no_text";
  return sharpness < MIN_SHARPNESS ? "too_blurry" : null;
}
