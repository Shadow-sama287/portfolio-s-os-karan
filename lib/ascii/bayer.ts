export const BAYER_4X4: readonly (readonly [number, number, number, number])[] = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

export function bayerThreshold(col: number, row: number): number {
  const r = ((row % 4) + 4) % 4;
  const c = ((col % 4) + 4) % 4;
  return BAYER_4X4[r][c];
}

export function ditherIndex(
  value: number,
  col: number,
  row: number,
  rampLength: number
): number {
  if (rampLength <= 1) {
    return 0;
  }
  const threshold = bayerThreshold(col, row);
  const adjusted = value + (threshold / 16 - 0.5) / rampLength;
  const index = Math.floor(adjusted * rampLength);
  if (index < 0) return 0;
  if (index >= rampLength) return rampLength - 1;
  return index;
}
