export const SLOGAN_TEXT = 'made in shadows';
export const MASK_ALPHA_THRESHOLD = 128;
export const MOBILE_BREAKPOINT_PX = 600;

export function getSloganLines(
  widthPx: number,
  text: string = SLOGAN_TEXT,
  mobileBreakpointPx: number = MOBILE_BREAKPOINT_PX
): string[] {
  const normalized = text.trim() || SLOGAN_TEXT;
  if (widthPx >= mobileBreakpointPx) {
    return [normalized];
  }

  const words = normalized.split(/\s+/);
  if (words.length <= 1) {
    return [normalized];
  }

  const splitIndex = Math.ceil(words.length / 2);
  return [
    words.slice(0, splitIndex).join(' '),
    words.slice(splitIndex).join(' '),
  ];
}

/**
 * Pure function converting an RGBA pixel buffer (cols x rows x 4 bytes)
 * into a binary cell mask (1 = inside slogan, 0 = background) where alpha > 128.
 */
export function buildSloganMask(
  pixels: ArrayLike<number>,
  cols: number,
  rows: number
): Uint8Array {
  const total = Math.max(0, cols) * Math.max(0, rows);
  const mask = new Uint8Array(total);
  if (cols <= 0 || rows <= 0) {
    return mask;
  }

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const idx = row * cols + col;
      const alphaOffset = idx * 4 + 3;
      const alpha = alphaOffset < pixels.length ? pixels[alphaOffset] : 0;
      mask[idx] = alpha > MASK_ALPHA_THRESHOLD ? 1 : 0;
    }
  }

  return mask;
}
