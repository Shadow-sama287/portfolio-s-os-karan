import { ditherIndex } from './bayer';

export const BG_RAMP = ' .:-=+*#%@';
export const DIM_RAMP = '-=+*';
export const BRIGHT_RAMP = '@#%&';
export const MASK_RAMP = '-=+*#%@&';

/**
 * Selects a slogan character from the current cell brightness [0, 1],
 * flow value, grid position, and discrete twinkle offset.
 */
export function pickMaskChar(
  brightness: number,
  flowValue: number,
  col: number,
  row: number,
  twinkleStep: number
): string {
  if (brightness >= 0.72) {
    const brightIdx = ditherIndex(flowValue, col, row, BRIGHT_RAMP.length);
    return BRIGHT_RAMP[brightIdx] ?? '@';
  }

  if (brightness > 0.05) {
    const norm = (brightness - 0.05) / (0.72 - 0.05);
    const stepIdx = Math.min(
      DIM_RAMP.length - 1,
      Math.max(0, Math.floor(norm * DIM_RAMP.length))
    );
    return DIM_RAMP[stepIdx] ?? '-';
  }

  const baseIdx = ditherIndex(flowValue, col, row, DIM_RAMP.length);
  const twinkledIdx = Math.min(
    DIM_RAMP.length - 1,
    Math.max(0, baseIdx + twinkleStep)
  );
  return DIM_RAMP[twinkledIdx] ?? '-';
}
