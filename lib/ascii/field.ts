export function clamp01(value: number): number {
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

/**
 * Evaluates the flowing field at grid cell (col, row) and time t (seconds),
 * drifting right at ~5 cells/s and returning a value clamped to [0, 1].
 */
export function flowField(col: number, row: number, t: number): number {
  const x = col - t * 5;
  const v =
    0.5 +
    0.25 * Math.sin(x * 0.06 + Math.sin(row * 0.12 + t * 0.5)) +
    0.25 * Math.sin(row * 0.2 - t * 0.8 + x * 0.03) +
    0.12 * Math.sin((col + t * 11) * 0.11 + row * 0.35);
  return clamp01(v);
}
