# Portable ASCII Footer

## 1. Overview

This component renders a full-width HTML5 Canvas 2D footer filled with a continuously flowing, Bayer-dithered field of ASCII characters. A large slogan sits centered inside the field in dim, breathing characters at rest and switches to the brightest character set with a soft glow when hovered, touched, or swept by a periodic light wave.

Key behaviours:

- **Background drift:** A multi-wave trigonometric flow field (`flowField`) drifts horizontally across the grid at ~5 cells/s and maps values through a 4x4 Bayer ordered-dithering matrix onto `" .:-=+*#%@"`.
- **Slogan twinkle and breathing:** Resting slogan cells breathe smoothly between `0.35` and `0.50` opacity over a 5-second sine cycle, while random cells twinkle +/-1 step along `"-=+*"` every 200 ms.
- **Sweep every 7 seconds:** Every 7 seconds (starting 1.2 s after load), a 1.6-second vertical light band sweeps left-to-right across the slogan bounding box, pausing automatically while the pointer hovers over the slogan.
- **Ripple on press:** Pointer press (`pointerdown`) spawns up to 4 concurrent circular ripples expanding at 40 cells/s over 0.6 s across slogan cells.
- **Hover glow:** Moving a pointer or dragging a finger highlights cells within a 7-cell radius using the bright ramp (`"@#%&"`), brightening the background field and applying up to `6 px` of canvas `shadowBlur` over slogan cells, then decaying over 400 ms on leave.
- **Reduced motion handling:** Honors `prefers-reduced-motion: reduce` (or an explicit `reducedMotion` option): freezes time at `t = 0`, holds resting slogan opacity at `0.40`, disables sweeps, ripples, and twinkle, and redraws on demand during pointer hover.
- **Pause when off screen or tab hidden:** Uses `IntersectionObserver` (`threshold: 0`) and `document.visibilitychange` to cancel `requestAnimationFrame` whenever the footer is scrolled out of view or the browser tab is hidden.
- **30 fps cap:** Throttles animation draws to `1000 / 30` ms (`~33.3 ms`) per frame and caps device pixel ratio (`dpr`) at `2`.

## 2. Portability Notes

The footer has **zero third-party runtime dependencies** and uses only standard browser APIs (`CanvasRenderingContext2D`, `ResizeObserver`, `IntersectionObserver`, `PointerEvent`, `matchMedia`, and `document.fonts.ready`). It imports nothing from any backend, auth, or app configuration.

The implementation is structured in two layers:

1. **Framework-free core (`lib/ascii/core.ts`):** Exports `createAsciiFooter(canvas, options)` returning a `destroy()` cleanup function. It owns grid sizing, font measurement, offscreen slogan mask rasterization, LUT generation, animation loop scheduling, and all pointer/visibility/resize listeners.
2. **Thin React wrapper (`components/AsciiFooter.tsx`):** Works in React and Next.js (`'use client'`), renders the semantic `<footer>`, screen-reader `<span>`, and `<canvas>`, invokes `createAsciiFooter(canvas, options)` inside `useEffect`, and calls `destroy()` on unmount.

## 3. Options

All options are optional. Passing an empty options object reproduces the exact default footer.

| Option | Type | Default | Meaning |
| --- | --- | --- | --- |
| `text` | `string` | `'made in shadows'` | Slogan text rasterized into the ASCII mask and placed inside the visually hidden `<span>` for screen readers. |
| `fontFamily` | `string` | `'Spline Sans Mono'` | Monospace font family used to measure character cells and rasterize the slogan mask. When omitted, `getComputedStyle(canvas).fontFamily` is read first (so `next/font` CSS variables resolve automatically), falling back to `'Spline Sans Mono', ui-monospace, monospace`. |
| `colors.background` | `string` | `'#8e879b'` | Hex or `rgb(...)` color for the background dither field (drawn at `0.12` alpha at rest, brightening up to `0.22` under hover). |
| `colors.slogan` | `string` | `'#ece7f2'` | Hex or `rgb(...)` color for the resting slogan (breathing between `0.35` and `0.50` alpha over 5 s, or static `0.40` under reduced motion). |
| `colors.hover` | `string` | `'#c9e8ff'` | Hex or `rgb(...)` peak color for active hover, sweep, and ripple highlights and canvas `shadowColor`. |
| `mobileBreakpointPx` | `number` | `600` | Container width in px below which phone sizing, phone slogan ratio, and 2-line slogan wrapping apply. |
| `heights.phone` | `number` | `240` | Container height in px when width is below `mobileBreakpointPx`. |
| `heights.desktop` | `number` | `260` | Container height in px when width is `>= mobileBreakpointPx`. |
| `phoneFont.fontSize` | `number` | `7` | Primary cell font size in px on phone widths. |
| `phoneFont.rowHeight` | `number` | `8` | Primary cell row height in px on phone widths. |
| `phoneFont.fallbackFontSize` | `number` | `6` | Step-down cell font size in px on phone widths if slogan x-height is under 8 rows. |
| `phoneFont.fallbackRowHeight` | `number` | `7` | Step-down row height in px on phone widths if slogan x-height is under 8 rows. |
| `desktopFont.fontSize` | `number` | `10` | Primary cell font size in px on desktop widths. |
| `desktopFont.rowHeight` | `number` | `11` | Primary cell row height in px on desktop widths. |
| `desktopFont.fallbackFontSize` | `number` | `9` | Step-down cell font size in px on desktop widths if slogan x-height is under 8 rows. |
| `desktopFont.fallbackRowHeight` | `number` | `10` | Step-down row height in px on desktop widths if slogan x-height is under 8 rows. |
| `sloganWidthRatio.phone` | `number` | `0.84` | Target fraction of grid columns filled by the slogan on phone widths (capped at `cols - 8`). |
| `sloganWidthRatio.desktop` | `number` | `0.6` | Target fraction of grid columns filled by the slogan on desktop widths (capped at `cols - 8`). |
| `sweepIntervalSec` | `number` | `7` | Period in seconds between automatic horizontal light sweeps across the slogan (each sweep lasts `1.6` s). |
| `reducedMotion` | `boolean \| undefined` | `undefined` | Optional override for `prefers-reduced-motion: reduce`. When `undefined`, the OS media query controls reduced motion dynamically. |

## 4. Full Code

Copy these files into your project. All internal imports are relative so no path-alias configuration is required.

### `lib/ascii/bayer.ts`

```ts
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
```

### `lib/ascii/field.ts`

```ts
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
```

### `lib/ascii/ramp.ts`

```ts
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
```

### `lib/ascii/mask.ts`

```ts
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
```

### `lib/ascii/core.ts`

```ts
import { ditherIndex } from './bayer';
import { flowField } from './field';
import {
  buildSloganMask,
  getSloganLines,
  MOBILE_BREAKPOINT_PX,
  SLOGAN_TEXT,
} from './mask';
import { BG_RAMP, pickMaskChar } from './ramp';

export interface AsciiFooterColors {
  background?: string;
  slogan?: string;
  hover?: string;
}

export interface AsciiFooterFontStep {
  fontSize?: number;
  rowHeight?: number;
  fallbackFontSize?: number;
  fallbackRowHeight?: number;
}

export interface AsciiFooterOptions {
  text?: string;
  fontFamily?: string;
  colors?: AsciiFooterColors;
  mobileBreakpointPx?: number;
  heights?: {
    phone?: number;
    desktop?: number;
  };
  phoneFont?: AsciiFooterFontStep;
  desktopFont?: AsciiFooterFontStep;
  sloganWidthRatio?: {
    phone?: number;
    desktop?: number;
  };
  sweepIntervalSec?: number;
  reducedMotion?: boolean;
}

export const DEFAULT_ASCII_FOOTER_OPTIONS = {
  text: SLOGAN_TEXT,
  fontFamily: 'Spline Sans Mono',
  colors: {
    background: '#8e879b',
    slogan: '#ece7f2',
    hover: '#c9e8ff',
  },
  mobileBreakpointPx: MOBILE_BREAKPOINT_PX,
  heights: {
    phone: 240,
    desktop: 260,
  },
  phoneFont: {
    fontSize: 7,
    rowHeight: 8,
    fallbackFontSize: 6,
    fallbackRowHeight: 7,
  },
  desktopFont: {
    fontSize: 10,
    rowHeight: 11,
    fallbackFontSize: 9,
    fallbackRowHeight: 10,
  },
  sloganWidthRatio: {
    phone: 0.84,
    desktop: 0.6,
  },
  sweepIntervalSec: 7,
} as const;

const HOVER_RADIUS_CELLS = 7;
const HOVER_RADIUS_SQ = HOVER_RADIUS_CELLS * HOVER_RADIUS_CELLS;
const DECAY_DURATION_MS = 400;
const SWEEP_DURATION_S = 1.6;
const SWEEP_HALF_WIDTH_CELLS = 5;
const SWEEP_CORE_HALF_WIDTH = 2;
const RIPPLE_DURATION_S = 0.6;
const RIPPLE_SPEED_CPS = 40;
const RIPPLE_HALF_WIDTH_CELLS = 2.5;
const MAX_RIPPLES = 4;
const LUT_STEPS = 32;
const FRAME_INTERVAL_MS = 1000 / 30;
const MIN_X_HEIGHT_ROWS = 8;

type RgbTuple = readonly [number, number, number];

function parseColorRgb(color: string, fallback: RgbTuple): RgbTuple {
  const trimmed = color.trim();
  const hexMatch = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(trimmed);
  if (hexMatch) {
    const hex = hexMatch[1];
    if (hex.length === 3) {
      return [
        parseInt(hex[0] + hex[0], 16),
        parseInt(hex[1] + hex[1], 16),
        parseInt(hex[2] + hex[2], 16),
      ];
    }
    return [
      parseInt(hex.slice(0, 2), 16),
      parseInt(hex.slice(2, 4), 16),
      parseInt(hex.slice(4, 6), 16),
    ];
  }

  const rgbMatch =
    /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})(?:\s*,\s*[\d.]+)?\s*\)$/i.exec(
      trimmed
    );
  if (rgbMatch) {
    return [
      Math.min(255, Number(rgbMatch[1])),
      Math.min(255, Number(rgbMatch[2])),
      Math.min(255, Number(rgbMatch[3])),
    ];
  }

  return fallback;
}

function buildColorLuts(colors?: AsciiFooterColors) {
  const bgRgb = parseColorRgb(
    colors?.background ?? DEFAULT_ASCII_FOOTER_OPTIONS.colors.background,
    [142, 135, 155]
  );
  const sloganRgb = parseColorRgb(
    colors?.slogan ?? DEFAULT_ASCII_FOOTER_OPTIONS.colors.slogan,
    [236, 231, 242]
  );
  const hoverColor = colors?.hover ?? DEFAULT_ASCII_FOOTER_OPTIONS.colors.hover;
  const hoverRgb = parseColorRgb(hoverColor, [201, 232, 255]);

  const bgColor = `rgba(${bgRgb[0]}, ${bgRgb[1]}, ${bgRgb[2]}, 0.12)`;

  const dimBreathLut: readonly string[] = Array.from(
    { length: LUT_STEPS },
    (_, i) => {
      const t = i / (LUT_STEPS - 1);
      const a = (0.35 + 0.15 * t).toFixed(3);
      return `rgba(${sloganRgb[0]}, ${sloganRgb[1]}, ${sloganRgb[2]}, ${a})`;
    }
  );

  const maskBrightLut: readonly string[] = Array.from(
    { length: LUT_STEPS },
    (_, i) => {
      const t = i / (LUT_STEPS - 1);
      const r = Math.round(sloganRgb[0] + (hoverRgb[0] - sloganRgb[0]) * t);
      const g = Math.round(sloganRgb[1] + (hoverRgb[1] - sloganRgb[1]) * t);
      const b = Math.round(sloganRgb[2] + (hoverRgb[2] - sloganRgb[2]) * t);
      const a = (0.45 + 0.55 * t).toFixed(3);
      return `rgba(${r}, ${g}, ${b}, ${a})`;
    }
  );

  const bgGlowLut: readonly string[] = Array.from(
    { length: LUT_STEPS },
    (_, i) => {
      const t = i / (LUT_STEPS - 1);
      const r = Math.round(bgRgb[0] + (hoverRgb[0] - bgRgb[0]) * t);
      const g = Math.round(bgRgb[1] + (hoverRgb[1] - bgRgb[1]) * t);
      const b = Math.round(bgRgb[2] + (hoverRgb[2] - bgRgb[2]) * t);
      const a = (0.12 + 0.1 * t).toFixed(3);
      return `rgba(${r}, ${g}, ${b}, ${a})`;
    }
  );

  return {
    bgColor,
    hoverColor,
    dimBreathLut,
    maskBrightLut,
    bgGlowLut,
  };
}

interface Ripple {
  active: boolean;
  col: number;
  row: number;
  startMs: number;
}

interface GridState {
  width: number;
  height: number;
  dpr: number;
  cellW: number;
  rowH: number;
  xOffset: number;
  yOffset: number;
  cols: number;
  rows: number;
  mainFont: string;
  mask: Uint8Array;
  brightness: Float32Array;
  twinklePhase: Uint8Array;
  sloganMinCol: number;
  sloganMaxCol: number;
  sloganMinRow: number;
  sloganMaxRow: number;
}

/**
 * Mounts the interactive ASCII footer animation onto a <canvas> element
 * and returns a destroy() function that tears down all timers and listeners.
 */
export function createAsciiFooter(
  canvas: HTMLCanvasElement,
  options?: AsciiFooterOptions
): () => void {
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return () => {};
  }

  const offscreen = document.createElement('canvas');
  const offCtx = offscreen.getContext('2d');
  if (!offCtx) {
    return () => {};
  }

  const sloganText = options?.text ?? DEFAULT_ASCII_FOOTER_OPTIONS.text;
  const explicitFontFamily = options?.fontFamily;
  const mobileBreakpointPx =
    options?.mobileBreakpointPx ??
    DEFAULT_ASCII_FOOTER_OPTIONS.mobileBreakpointPx;
  const phoneRatio =
    options?.sloganWidthRatio?.phone ??
    DEFAULT_ASCII_FOOTER_OPTIONS.sloganWidthRatio.phone;
  const desktopRatio =
    options?.sloganWidthRatio?.desktop ??
    DEFAULT_ASCII_FOOTER_OPTIONS.sloganWidthRatio.desktop;
  const phoneFontSize =
    options?.phoneFont?.fontSize ??
    DEFAULT_ASCII_FOOTER_OPTIONS.phoneFont.fontSize;
  const phoneRowHeight =
    options?.phoneFont?.rowHeight ??
    DEFAULT_ASCII_FOOTER_OPTIONS.phoneFont.rowHeight;
  const phoneFallbackFontSize =
    options?.phoneFont?.fallbackFontSize ??
    DEFAULT_ASCII_FOOTER_OPTIONS.phoneFont.fallbackFontSize;
  const phoneFallbackRowHeight =
    options?.phoneFont?.fallbackRowHeight ??
    DEFAULT_ASCII_FOOTER_OPTIONS.phoneFont.fallbackRowHeight;
  const desktopFontSize =
    options?.desktopFont?.fontSize ??
    DEFAULT_ASCII_FOOTER_OPTIONS.desktopFont.fontSize;
  const desktopRowHeight =
    options?.desktopFont?.rowHeight ??
    DEFAULT_ASCII_FOOTER_OPTIONS.desktopFont.rowHeight;
  const desktopFallbackFontSize =
    options?.desktopFont?.fallbackFontSize ??
    DEFAULT_ASCII_FOOTER_OPTIONS.desktopFont.fallbackFontSize;
  const desktopFallbackRowHeight =
    options?.desktopFont?.fallbackRowHeight ??
    DEFAULT_ASCII_FOOTER_OPTIONS.desktopFont.fallbackRowHeight;

  const sweepPeriodS = Math.max(
    SWEEP_DURATION_S + 0.1,
    options?.sweepIntervalSec ?? DEFAULT_ASCII_FOOTER_OPTIONS.sweepIntervalSec
  );
  // Offset so the first sweep begins at t = 1.2 s when sweepPeriodS is 7 s.
  const sweepInitialOffsetS = Math.max(0, sweepPeriodS - 1.2);

  const luts = buildColorLuts(options?.colors);
  const host = canvas.parentElement ?? canvas;

  let disposed = false;
  let isVisible = true;
  let rafId: number | null = null;
  let resizeTimer: ReturnType<typeof setTimeout> | null = null;
  let lastDrawMs = 0;
  let startMs = performance.now();

  const motionQuery =
    typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)')
      : null;
  let reducedMotion =
    typeof options?.reducedMotion === 'boolean'
      ? options.reducedMotion
      : (motionQuery?.matches ?? false);

  let pointerActive = false;
  let pointerCol = -1;
  let pointerRow = -1;

  const ripples: Ripple[] = Array.from({ length: MAX_RIPPLES }, () => ({
    active: false,
    col: 0,
    row: 0,
    startMs: 0,
  }));
  let nextRippleSlot = 0;

  let grid: GridState | null = null;

  function resolveFontFamily(): string {
    if (explicitFontFamily && explicitFontFamily.trim().length > 0) {
      return `${explicitFontFamily}, ui-monospace, monospace`;
    }
    const computed = window.getComputedStyle(host).fontFamily;
    return computed && computed.trim().length > 0
      ? computed
      : `"${DEFAULT_ASCII_FOOTER_OPTIONS.fontFamily}", ui-monospace, monospace`;
  }

  function buildGridForStep(
    width: number,
    height: number,
    dpr: number,
    fontSize: number,
    rowH: number,
    fontFamily: string
  ): { state: GridState; xHeightRows: number } {
    if (!ctx || !offCtx) {
      throw new Error('Canvas context missing');
    }

    const mainFont = `500 ${fontSize}px ${fontFamily}`;
    ctx.font = mainFont;
    const measuredW = ctx.measureText('M').width;
    const cellW = measuredW > 1 ? measuredW : fontSize * 0.6;

    const cols = Math.max(1, Math.floor(width / cellW));
    const rows = Math.max(1, Math.floor(height / rowH));
    const xOffset = (width - cols * cellW) * 0.5;
    const yOffset = (height - rows * rowH) * 0.5;

    canvas.width = Math.max(1, Math.floor(width * dpr));
    canvas.height = Math.max(1, Math.floor(height * dpr));

    offscreen.width = cols;
    offscreen.height = rows;
    offCtx.clearRect(0, 0, cols, rows);

    const isPhone = width < mobileBreakpointPx;
    const lines = getSloganLines(width, sloganText, mobileBreakpointPx);
    const targetFraction = isPhone ? phoneRatio : desktopRatio;
    const maxAllowedCols = Math.max(4, cols - 8);
    const targetCols = Math.min(maxAllowedCols, cols * targetFraction);

    const maskWeight = lines.length === 2 ? 600 : 700;
    const probePx = 40;
    offCtx.font = `${maskWeight} ${probePx}px ${fontFamily}`;
    let maxProbeW = 1;
    for (let i = 0; i < lines.length; i++) {
      const w = offCtx.measureText(lines[i]).width;
      if (w > maxProbeW) maxProbeW = w;
    }

    const sloganFontPx = Math.max(6, probePx * (targetCols / maxProbeW));
    offCtx.font = `${maskWeight} ${sloganFontPx}px ${fontFamily}`;
    offCtx.textAlign = 'center';
    offCtx.textBaseline = 'middle';
    offCtx.fillStyle = '#ffffff';
    offCtx.strokeStyle = '#ffffff';
    offCtx.lineJoin = 'round';
    offCtx.lineWidth = lines.length === 2 ? 0.35 : 0.45;

    const baseAspectScaleY = cellW / rowH;
    const xMetrics = offCtx.measureText('x');
    const rawXHeight =
      typeof xMetrics.actualBoundingBoxAscent === 'number' &&
      xMetrics.actualBoundingBoxAscent > 0
        ? xMetrics.actualBoundingBoxAscent
        : sloganFontPx * 0.54;
    const naturalXHeightRows = rawXHeight * baseAspectScaleY;
    const maxCondenseRatio = lines.length === 2 ? 1.3 : 1.45;
    const aspectScaleY =
      naturalXHeightRows < MIN_X_HEIGHT_ROWS
        ? Math.min(
            baseAspectScaleY * maxCondenseRatio,
            MIN_X_HEIGHT_ROWS / Math.max(1, rawXHeight)
          )
        : baseAspectScaleY;
    const xHeightRows = rawXHeight * aspectScaleY;

    offCtx.save();
    offCtx.translate(cols / 2, rows / 2);
    offCtx.scale(1, aspectScaleY);

    if (lines.length === 1) {
      offCtx.strokeText(lines[0], 0, 0);
      offCtx.fillText(lines[0], 0, 0);
    } else {
      const maxHalfSpan = ((rows - 3) / Math.max(0.01, aspectScaleY)) * 0.28;
      const halfGap = Math.min(sloganFontPx * 0.62, maxHalfSpan);
      offCtx.strokeText(lines[0], 0, -halfGap);
      offCtx.fillText(lines[0], 0, -halfGap);
      offCtx.strokeText(lines[1], 0, halfGap);
      offCtx.fillText(lines[1], 0, halfGap);
    }
    offCtx.restore();

    const imageData = offCtx.getImageData(0, 0, cols, rows);
    const mask = buildSloganMask(imageData.data, cols, rows);
    const total = cols * rows;
    const brightness = new Float32Array(total);
    const twinklePhase = new Uint8Array(total);

    let sloganMinCol = cols;
    let sloganMaxCol = -1;
    let sloganMinRow = rows;
    let sloganMaxRow = -1;

    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const idx = row * cols + col;
        twinklePhase[idx] = Math.floor(Math.random() * 256);
        if (mask[idx] === 1) {
          if (col < sloganMinCol) sloganMinCol = col;
          if (col > sloganMaxCol) sloganMaxCol = col;
          if (row < sloganMinRow) sloganMinRow = row;
          if (row > sloganMaxRow) sloganMaxRow = row;
        }
      }
    }

    if (sloganMaxCol < sloganMinCol) {
      sloganMinCol = 0;
      sloganMaxCol = cols - 1;
      sloganMinRow = 0;
      sloganMaxRow = rows - 1;
    }

    return {
      xHeightRows,
      state: {
        width,
        height,
        dpr,
        cellW,
        rowH,
        xOffset,
        yOffset,
        cols,
        rows,
        mainFont,
        mask,
        brightness,
        twinklePhase,
        sloganMinCol,
        sloganMaxCol,
        sloganMinRow,
        sloganMaxRow,
      },
    };
  }

  function rebuildGrid() {
    const width = host.clientWidth || canvas.clientWidth;
    const height = host.clientHeight || canvas.clientHeight;
    if (width <= 0 || height <= 0) {
      return;
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const fontFamily = resolveFontFamily();
    const isPhone = width < mobileBreakpointPx;

    const baseFontSize = isPhone ? phoneFontSize : desktopFontSize;
    const baseRowH = isPhone ? phoneRowHeight : desktopRowHeight;

    const firstPass = buildGridForStep(
      width,
      height,
      dpr,
      baseFontSize,
      baseRowH,
      fontFamily
    );

    if (firstPass.xHeightRows < MIN_X_HEIGHT_ROWS) {
      const reducedFontSize = isPhone
        ? phoneFallbackFontSize
        : desktopFallbackFontSize;
      const reducedRowH = isPhone
        ? phoneFallbackRowHeight
        : desktopFallbackRowHeight;
      const secondPass = buildGridForStep(
        width,
        height,
        dpr,
        reducedFontSize,
        reducedRowH,
        fontFamily
      );
      grid = secondPass.state;
    } else {
      grid = firstPass.state;
    }
  }

  function drawFrame(nowMs: number, dtMs: number) {
    if (!grid || !ctx) {
      return;
    }

    const {
      width,
      height,
      dpr,
      cellW,
      rowH,
      xOffset,
      yOffset,
      cols,
      rows,
      mainFont,
      mask,
      brightness,
      twinklePhase,
      sloganMinCol,
      sloganMaxCol,
      sloganMinRow,
      sloganMaxRow,
    } = grid;

    const tSeconds = reducedMotion ? 0 : (nowMs - startMs) * 0.001;
    const decayStep = dtMs > 0 ? dtMs / DECAY_DURATION_MS : 0;

    // Breathing opacity for resting dim slogan (0.35..0.50 over 5s; static 0.40 when reduced)
    const breathNorm = reducedMotion
      ? (0.4 - 0.35) / 0.15
      : 0.5 + 0.5 * Math.sin((tSeconds * 2 * Math.PI) / 5);
    const dimBreathColor =
      luts.dimBreathLut[
        Math.min(
          LUT_STEPS - 1,
          Math.max(0, Math.round(breathNorm * (LUT_STEPS - 1)))
        )
      ];

    // Twinkle discrete 200 ms buckets
    const tickBucket = reducedMotion ? 0 : Math.floor(tSeconds * 5);

    // Pointer-over-slogan check to skip sweep while hovering the slogan
    const pointerOverSlogan =
      pointerActive &&
      pointerCol >= sloganMinCol - 2 &&
      pointerCol <= sloganMaxCol + 2 &&
      pointerRow >= sloganMinRow - 2 &&
      pointerRow <= sloganMaxRow + 2;

    // Periodic sweep every sweepPeriodS seconds for 1.6 seconds
    let sweepActive = false;
    let sweepCenterCol = 0;
    if (!reducedMotion && !pointerOverSlogan) {
      const cyclePos = (tSeconds + sweepInitialOffsetS) % sweepPeriodS;
      if (cyclePos < SWEEP_DURATION_S) {
        sweepActive = true;
        const u = cyclePos / SWEEP_DURATION_S;
        const startCol = sloganMinCol - SWEEP_HALF_WIDTH_CELLS;
        const endCol = sloganMaxCol + SWEEP_HALF_WIDTH_CELLS;
        sweepCenterCol = startCol + (endCol - startCol) * u;
      }
    }

    // Update ripple expiration before scanning cells
    let hasActiveRipple = false;
    if (!reducedMotion) {
      for (let r = 0; r < MAX_RIPPLES; r++) {
        const ripple = ripples[r];
        if (ripple.active) {
          const ageSec = (nowMs - ripple.startMs) * 0.001;
          if (ageSec < 0 || ageSec > RIPPLE_DURATION_S) {
            ripple.active = false;
          } else {
            hasActiveRipple = true;
          }
        }
      }
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.font = mainFont;
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.shadowBlur = 0;

    for (let row = 0; row < rows; row++) {
      const py = yOffset + row * rowH;
      const dyPointer = pointerActive ? row - pointerRow : 0;

      for (let col = 0; col < cols; col++) {
        const idx = row * cols + col;
        const isMask = mask[idx] === 1;

        let b = reducedMotion ? 0 : Math.max(0, brightness[idx] - decayStep);

        let hoverTarget = 0;
        if (pointerActive) {
          const dx = col - pointerCol;
          const distSq = dx * dx + dyPointer * dyPointer;
          if (distSq < HOVER_RADIUS_SQ) {
            const u = Math.sqrt(distSq) / HOVER_RADIUS_CELLS;
            hoverTarget = u < 0.65 ? 1 : 1 - (u - 0.65) / 0.35;
          }
        }

        let sweepTarget = 0;
        if (sweepActive && isMask) {
          const dist = Math.abs(col - sweepCenterCol);
          if (dist <= SWEEP_CORE_HALF_WIDTH) {
            sweepTarget = 1;
          } else if (dist < SWEEP_HALF_WIDTH_CELLS) {
            sweepTarget =
              (SWEEP_HALF_WIDTH_CELLS - dist) /
              (SWEEP_HALF_WIDTH_CELLS - SWEEP_CORE_HALF_WIDTH);
          }
        }

        let rippleTarget = 0;
        if (hasActiveRipple && isMask) {
          for (let r = 0; r < MAX_RIPPLES; r++) {
            const ripple = ripples[r];
            if (!ripple.active) continue;
            const ageSec = (nowMs - ripple.startMs) * 0.001;
            const radius = ageSec * RIPPLE_SPEED_CPS;
            const minR = Math.max(0, radius - RIPPLE_HALF_WIDTH_CELLS);
            const maxR = radius + RIPPLE_HALF_WIDTH_CELLS;
            const rx = col - ripple.col;
            const ry = row - ripple.row;
            const distSq = rx * rx + ry * ry;
            if (distSq >= minR * minR && distSq <= maxR * maxR) {
              const dist = Math.sqrt(distSq);
              const strength =
                (1 - Math.abs(dist - radius) / RIPPLE_HALF_WIDTH_CELLS) *
                (1 - (ageSec / RIPPLE_DURATION_S) * 0.2);
              if (strength > rippleTarget) {
                rippleTarget = strength;
              }
            }
          }
        }

        const target = isMask
          ? Math.max(hoverTarget, sweepTarget, rippleTarget)
          : hoverTarget;

        b = reducedMotion ? target : Math.max(b, target);
        if (b < 0.005) {
          b = 0;
        } else if (b > 1) {
          b = 1;
        }
        brightness[idx] = b;

        const v = flowField(col, row, tSeconds);
        const px = xOffset + col * cellW;

        if (isMask) {
          let twinkleStep = 0;
          if (!reducedMotion && b <= 0.05) {
            const phase = twinklePhase[idx];
            if (((phase * 17 + tickBucket * 31) & 255) < 26) {
              twinkleStep = ((phase + tickBucket) & 1) === 0 ? 1 : -1;
            }
          }

          const ch = pickMaskChar(b, 0.25 + 0.75 * v, col, row, twinkleStep);
          if (b > 0.05) {
            const lutIdx = Math.min(
              LUT_STEPS - 1,
              Math.floor(b * (LUT_STEPS - 1))
            );
            ctx.fillStyle = luts.maskBrightLut[lutIdx];
            ctx.shadowColor = luts.hoverColor;
            ctx.shadowBlur = 6 * b;
            ctx.fillText(ch, px, py);
            ctx.shadowBlur = 0;
          } else {
            ctx.fillStyle = dimBreathColor;
            ctx.fillText(ch, px, py);
          }
        } else {
          const ch = BG_RAMP[ditherIndex(v, col, row, BG_RAMP.length)];
          if (b > 0.05) {
            const lutIdx = Math.min(
              LUT_STEPS - 1,
              Math.floor(b * (LUT_STEPS - 1))
            );
            ctx.fillStyle = luts.bgGlowLut[lutIdx];
          } else {
            ctx.fillStyle = luts.bgColor;
          }
          ctx.fillText(ch, px, py);
        }
      }
    }
  }

  function stopLoop() {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  function tick(nowMs: number) {
    if (disposed || reducedMotion || !isVisible || document.hidden) {
      rafId = null;
      return;
    }

    if (nowMs - lastDrawMs >= FRAME_INTERVAL_MS) {
      const dtMs = lastDrawMs > 0 ? Math.min(100, nowMs - lastDrawMs) : 33;
      lastDrawMs = nowMs;
      drawFrame(nowMs, dtMs);
    }

    rafId = requestAnimationFrame(tick);
  }

  function startLoopIfActive() {
    if (disposed || reducedMotion || !isVisible || document.hidden) {
      return;
    }
    if (rafId === null) {
      lastDrawMs = performance.now();
      rafId = requestAnimationFrame(tick);
    }
  }

  function updatePointerFromClient(clientX: number, clientY: number) {
    if (!grid) {
      return;
    }
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left - grid.xOffset;
    const y = clientY - rect.top - grid.yOffset;
    pointerActive = true;
    pointerCol = x / grid.cellW;
    pointerRow = y / grid.rowH;
    if (reducedMotion) {
      drawFrame(startMs, 0);
    }
  }

  function handlePointerMove(event: PointerEvent) {
    updatePointerFromClient(event.clientX, event.clientY);
  }

  function handlePointerDown(event: PointerEvent) {
    updatePointerFromClient(event.clientX, event.clientY);
    if (!reducedMotion && grid) {
      const ripple = ripples[nextRippleSlot];
      ripple.active = true;
      ripple.col = pointerCol;
      ripple.row = pointerRow;
      ripple.startMs = performance.now();
      nextRippleSlot = (nextRippleSlot + 1) % MAX_RIPPLES;
    }
  }

  function handlePointerLeave() {
    pointerActive = false;
    pointerCol = -1;
    pointerRow = -1;
    if (reducedMotion) {
      drawFrame(startMs, 0);
    }
  }

  function handlePointerUp(event: PointerEvent) {
    if (event.pointerType !== 'mouse') {
      handlePointerLeave();
    }
  }

  function handleVisibilityChange() {
    if (document.hidden) {
      stopLoop();
    } else {
      startLoopIfActive();
    }
  }

  function handleMotionChange(event: MediaQueryListEvent) {
    if (typeof options?.reducedMotion === 'boolean') {
      return;
    }
    reducedMotion = event.matches;
    if (reducedMotion) {
      stopLoop();
      drawFrame(startMs, 0);
    } else {
      startMs = performance.now();
      startLoopIfActive();
    }
  }

  const observer =
    typeof IntersectionObserver !== 'undefined'
      ? new IntersectionObserver(
          (entries) => {
            const entry = entries[0];
            isVisible = entry ? entry.isIntersecting : true;
            if (isVisible) {
              startLoopIfActive();
            } else {
              stopLoop();
            }
          },
          { threshold: 0 }
        )
      : null;

  const resizeObserver =
    typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(() => {
          if (resizeTimer !== null) {
            clearTimeout(resizeTimer);
          }
          resizeTimer = setTimeout(() => {
            if (!disposed) {
              rebuildGrid();
              drawFrame(performance.now(), 0);
            }
          }, 120);
        })
      : null;

  const fontsReady =
    typeof document !== 'undefined' && document.fonts?.ready
      ? document.fonts.ready
      : Promise.resolve();

  void fontsReady.then(() => {
    if (disposed) {
      return;
    }
    rebuildGrid();
    drawFrame(performance.now(), 0);
    if (!reducedMotion) {
      startLoopIfActive();
    }
  });

  host.addEventListener('pointermove', handlePointerMove);
  host.addEventListener('pointerdown', handlePointerDown);
  host.addEventListener('pointerup', handlePointerUp);
  host.addEventListener('pointerleave', handlePointerLeave);
  host.addEventListener('pointercancel', handlePointerLeave);
  document.addEventListener('visibilitychange', handleVisibilityChange);
  motionQuery?.addEventListener('change', handleMotionChange);
  observer?.observe(host);
  resizeObserver?.observe(host);

  return () => {
    disposed = true;
    stopLoop();
    if (resizeTimer !== null) {
      clearTimeout(resizeTimer);
    }
    host.removeEventListener('pointermove', handlePointerMove);
    host.removeEventListener('pointerdown', handlePointerDown);
    host.removeEventListener('pointerup', handlePointerUp);
    host.removeEventListener('pointerleave', handlePointerLeave);
    host.removeEventListener('pointercancel', handlePointerLeave);
    document.removeEventListener('visibilitychange', handleVisibilityChange);
    motionQuery?.removeEventListener('change', handleMotionChange);
    observer?.disconnect();
    resizeObserver?.disconnect();
  };
}
```

### `components/AsciiFooter.tsx`

```tsx
'use client';

import { useEffect, useRef } from 'react';
import {
  createAsciiFooter,
  DEFAULT_ASCII_FOOTER_OPTIONS,
  type AsciiFooterOptions,
} from '../lib/ascii/core';

export interface AsciiFooterProps extends AsciiFooterOptions {
  className?: string;
}

export function AsciiFooter({
  className,
  text = DEFAULT_ASCII_FOOTER_OPTIONS.text,
  ...options
}: AsciiFooterProps = {}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const phoneHeight =
    options.heights?.phone ?? DEFAULT_ASCII_FOOTER_OPTIONS.heights.phone;
  const desktopHeight =
    options.heights?.desktop ?? DEFAULT_ASCII_FOOTER_OPTIONS.heights.desktop;
  const breakpoint =
    options.mobileBreakpointPx ??
    DEFAULT_ASCII_FOOTER_OPTIONS.mobileBreakpointPx;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }
    return createAsciiFooter(canvas, { text, ...options });
  }, [
    text,
    options.fontFamily,
    options.colors?.background,
    options.colors?.slogan,
    options.colors?.hover,
    options.mobileBreakpointPx,
    options.heights?.phone,
    options.heights?.desktop,
    options.phoneFont?.fontSize,
    options.phoneFont?.rowHeight,
    options.phoneFont?.fallbackFontSize,
    options.phoneFont?.fallbackRowHeight,
    options.desktopFont?.fontSize,
    options.desktopFont?.rowHeight,
    options.desktopFont?.fallbackFontSize,
    options.desktopFont?.fallbackRowHeight,
    options.sloganWidthRatio?.phone,
    options.sloganWidthRatio?.desktop,
    options.sweepIntervalSec,
    options.reducedMotion,
  ]);

  return (
    <footer
      className={
        className ??
        'relative h-[240px] w-full overflow-hidden border-t border-[var(--rule)] bg-[var(--ink)] font-mono select-none min-[600px]:h-[260px]'
      }
      style={{
        touchAction: 'pan-y',
        ...(phoneHeight !== 240 || desktopHeight !== 260 || breakpoint !== 600
          ? {
              height: `clamp(${phoneHeight}px, 100%, ${desktopHeight}px)`,
            }
          : {}),
      }}
    >
      <span className="sr-only">{text}</span>
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="block h-full w-full"
      />
    </footer>
  );
}
```

### `tests/ascii.test.ts`

```ts
import { describe, expect, it } from 'vitest';
import { BAYER_4X4, bayerThreshold, ditherIndex } from '../lib/ascii/bayer';
import { clamp01, flowField } from '../lib/ascii/field';
import {
  buildSloganMask,
  getSloganLines,
  MASK_ALPHA_THRESHOLD,
} from '../lib/ascii/mask';
import {
  BG_RAMP,
  BRIGHT_RAMP,
  DIM_RAMP,
  MASK_RAMP,
  pickMaskChar,
} from '../lib/ascii/ramp';

describe('ASCII footer pure functions', () => {
  it('defines a valid 4x4 Bayer matrix containing 0..15 exactly once', () => {
    expect(BAYER_4X4).toHaveLength(4);
    for (const row of BAYER_4X4) {
      expect(row).toHaveLength(4);
    }

    const flat = BAYER_4X4.flat().slice().sort((a, b) => a - b);
    expect(flat).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);

    // Wraps negative and >= 4 coordinates cleanly
    expect(bayerThreshold(4, 4)).toBe(BAYER_4X4[0][0]);
    expect(bayerThreshold(-1, -1)).toBe(BAYER_4X4[3][3]);
  });

  it('keeps flowField output strictly within [0, 1] across coordinates and times', () => {
    expect(clamp01(-0.5)).toBe(0);
    expect(clamp01(1.5)).toBe(1);
    expect(clamp01(0.42)).toBe(0.42);

    const times = [0, 0.5, 1.25, 10, 123.456];
    for (const t of times) {
      for (let row = 0; row < 25; row++) {
        for (let col = 0; col < 100; col += 3) {
          const v = flowField(col, row, t);
          expect(v).toBeGreaterThanOrEqual(0);
          expect(v).toBeLessThanOrEqual(1);
          expect(Number.isFinite(v)).toBe(true);
        }
      }
    }
  });

  it('keeps ditherIndex within [0, rampLength - 1] for boundary and intermediate values', () => {
    const values = [-0.5, 0, 0.001, 0.25, 0.5, 0.75, 0.999, 1, 1.5];
    for (const ramp of [BG_RAMP, MASK_RAMP]) {
      for (const v of values) {
        for (let row = 0; row < 4; row++) {
          for (let col = 0; col < 4; col++) {
            const idx = ditherIndex(v, col, row, ramp.length);
            expect(Number.isInteger(idx)).toBe(true);
            expect(idx).toBeGreaterThanOrEqual(0);
            expect(idx).toBeLessThan(ramp.length);
          }
        }
      }
    }
  });

  it('builds a mask from RGBA pixels using alpha > 128 and splits narrow viewports', () => {
    expect(getSloganLines(390)).toEqual(['made in', 'shadows']);
    expect(getSloganLines(599)).toEqual(['made in', 'shadows']);
    expect(getSloganLines(600)).toEqual(['made in shadows']);
    expect(getSloganLines(1200)).toEqual(['made in shadows']);

    // 3 cols x 2 rows = 6 pixels * 4 RGBA bytes
    const pixels = new Uint8ClampedArray([
      // row 0
      0, 0, 0, 0,                           // (0,0) alpha 0 -> 0
      255, 255, 255, MASK_ALPHA_THRESHOLD,  // (1,0) alpha 128 (not > 128) -> 0
      255, 255, 255, 129,                   // (2,0) alpha 129 -> 1
      // row 1
      255, 255, 255, 255,                   // (0,1) alpha 255 -> 1
      10, 20, 30, 50,                       // (1,1) alpha 50 -> 0
      255, 255, 255, 200,                   // (2,1) alpha 200 -> 1
    ]);

    const mask = buildSloganMask(pixels, 3, 2);
    expect(Array.from(mask)).toEqual([0, 0, 1, 1, 0, 1]);
  });

  it('picks dim chars at rest, bright chars at peak, and steps down through intermediate chars', () => {
    expect(DIM_RAMP).toBe('-=+*');
    expect(BRIGHT_RAMP).toBe('@#%&');

    const atRest = pickMaskChar(0, 0.5, 2, 1, 0);
    expect(DIM_RAMP).toContain(atRest);

    const atPeak = pickMaskChar(0.9, 0.5, 2, 1, 0);
    expect(BRIGHT_RAMP).toContain(atPeak);

    expect(pickMaskChar(0.65, 0.5, 2, 1, 0)).toBe('*');
    expect(pickMaskChar(0.45, 0.5, 2, 1, 0)).toBe('+');
    expect(pickMaskChar(0.28, 0.5, 2, 1, 0)).toBe('=');
    expect(pickMaskChar(0.1, 0.5, 2, 1, 0)).toBe('-');
  });
});
```

## 5. Styling and Fonts

### Color Tokens

The footer uses these CSS custom properties (defined on `:root` in global CSS) and matching canvas colors:

```css
:root {
  --ink: #121018;    /* footer background */
  --rule: #2e2839;   /* 1px top border */
  --vellum: #ece7f2; /* resting slogan color (0.35..0.50 alpha) */
  --mist: #8e879b;   /* background ASCII field color (0.12 alpha) */
  --moon: #c9e8ff;   /* hover, sweep, and ripple peak glow */
}
```

### Layout Placement

Place `<AsciiFooter />` at the bottom of the root layout inside a full-height flex column so it spans `100%` width and sticks to the bottom on short pages:

```tsx
<body className="flex min-h-screen flex-col bg-[var(--ink)] font-mono text-[var(--vellum)]">
  <div className="flex flex-1 flex-col">{children}</div>
  <AsciiFooter />
</body>
```

The `<footer>` container uses `240px` height below `600px` viewport width and `260px` at `600px` and above, with `border-t`, `overflow-hidden`, `select-none`, and `style={{ touchAction: 'pan-y' }}` so mobile vertical scrolling never stalls over the canvas.

### Loading `Spline Sans Mono`

**Option A: Next.js (`next/font/google`)**

```tsx
import { Spline_Sans_Mono } from 'next/font/google';

const splineSansMono = Spline_Sans_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  display: 'swap',
  variable: '--font-mono',
  fallback: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'Monaco', 'Consolas', 'monospace'],
});

// Apply `${splineSansMono.variable}` to <html>, and bind --font-mono in CSS:
// .font-mono { font-family: var(--font-mono), ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; }
```

**Option B: Plain Google Fonts `<link>` (Astro, Vite, plain HTML, etc.)**

```html
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link
  href="https://fonts.googleapis.com/css2?family=Spline+Sans+Mono:wght@400;500;600;700&display=swap"
  rel="stylesheet"
/>
```

```css
.ascii-footer {
  font-family: 'Spline Sans Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
}
```

### Screen Reader Accessibility

- The `<canvas>` has `aria-hidden="true"` so assistive technologies skip the decorative character grid.
- A sibling `<span className="sr-only">{text}</span>` exposes the plain slogan string inside `<footer>`. If your project does not use Tailwind, define `.sr-only`:

```css
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border-width: 0;
}
```

## 6. Integration Steps

1. **Copy the files:** Add `lib/ascii/bayer.ts`, `lib/ascii/field.ts`, `lib/ascii/ramp.ts`, `lib/ascii/mask.ts`, `lib/ascii/core.ts`, `components/AsciiFooter.tsx` (or call `createAsciiFooter` directly from a plain script/Astro component), and `tests/ascii.test.ts`.
2. **Load `Spline Sans Mono`:** Wire `Spline Sans Mono` (weights `400`, `500`, `600`, `700`) via `next/font/google` or a Google Fonts `<link>` and apply it to the footer container.
3. **Add the component to the layout:** Place `<AsciiFooter />` at the bottom of your root layout inside a `min-h-screen flex flex-col` body wrapper (with `<div className="flex flex-1 flex-col">{children}</div>` above it).
4. **Set the colours to match that site:** Pass your theme colors via `colors={{ background, slogan, hover }}` and update the footer container background/border CSS tokens (`--ink`, `--rule`) to match your portfolio palette.
5. **Test at `390 px` and `1200 px`:** Verify in browser DevTools or Playwright that `390 px` splits multi-word slogans across two lines at `240 px` height and `1200 px` renders a single horizontal line at `260 px` height, with crisp hover/touch response and normal page scrolling on mobile.
6. **Test reduced motion:** Enable `prefers-reduced-motion: reduce` in DevTools Rendering tab and verify the background stops drifting, the slogan rests at static `0.40` opacity without sweeps or ripples, and pointer hover still highlights characters cleanly.

### Troubleshooting

- **Slogan stretched or squashed vertically:** The grid cells are taller than they are wide (`cellW < rowH`), so the offscreen mask compensates by scaling Y by `cellW / rowH`. If the slogan looks stretched, verify a monospace font is actually active (`font-mono` applied to the footer) and `phoneFont`/`desktopFont` `fontSize` and `rowHeight` match the code defaults (`7/8` on phone, `10/11` on desktop).
- **Slogan too faint:** Resting slogan opacity breathes between `0.35` and `0.50`. Check that `colors.slogan` has high contrast against the footer background color, or pass a brighter hex for `colors.slogan`.
- **Animation too heavy on low-end phones:** The core already caps rendering at 30 fps (`FRAME_INTERVAL_MS = 1000 / 30`), clamps `dpr` to `2`, and pauses off-screen via `IntersectionObserver`. If a device still drops frames, increase `phoneFont.fontSize` / `phoneFont.rowHeight` slightly (fewer cells) or increase `FRAME_INTERVAL_MS` to `1000 / 24`.
- **Font not loaded when the mask is built:** `createAsciiFooter` awaits `document.fonts.ready` before calling `rebuildGrid()`. If the wrong fallback font is still measured on first paint, ensure `Spline Sans Mono` weights `500`, `600`, and `700` are declared in the font loader and that the `font-mono` class / `--font-mono` variable is set on an ancestor element before mount.

## 7. Ready-to-Paste Prompt for Your Portfolio Agent

```text
Read docs/ascii-footer.md in full and add this ASCII footer to the portfolio project using the framework-free core (lib/ascii/core.ts + helpers) and React wrapper (components/AsciiFooter.tsx), or calling createAsciiFooter directly if the project is not React.

Requirements:
- Match the portfolio's existing colour palette for the footer background, top border, background dither characters, resting slogan, and hover/sweep highlight, and set the slogan text via the `text` option.
- Load Spline Sans Mono (weights 400, 500, 600, 700) if not already loaded.
- Place the footer full-width at the bottom of the main layout.
- Do not change anything else in the portfolio (no layout redesigns, no unrelated edits, no new dependencies).
- Run the unit tests for the pure ASCII helpers (`tests/ascii.test.ts`).
- Verify the rendered footer in a real browser with screenshots at both 390 px (mobile) and 1200 px (desktop) widths, plus a `prefers-reduced-motion: reduce` check.
```
