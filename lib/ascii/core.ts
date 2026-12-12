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
    fontSize: 8,
    rowHeight: 9,
    fallbackFontSize: 7,
    fallbackRowHeight: 8,
  },
  sloganWidthRatio: {
    phone: 0.84,
    desktop: 0.78,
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

    const isSingleLine = lines.length === 1;
    const maskWeight = 600;
    const trackingRatio = isSingleLine ? 0.08 : 0;

    function measureLineWidth(
      context: CanvasRenderingContext2D,
      line: string,
      tracking: number
    ): number {
      if (tracking <= 0 || line.length <= 1) {
        return context.measureText(line).width;
      }
      let total = 0;
      for (let i = 0; i < line.length; i++) {
        total += context.measureText(line[i]).width;
        if (i < line.length - 1) {
          total += tracking;
        }
      }
      return total;
    }

    function drawTrackedLine(
      context: CanvasRenderingContext2D,
      line: string,
      y: number,
      tracking: number,
      withStroke: boolean
    ) {
      if (tracking <= 0 || line.length <= 1) {
        if (withStroke) context.strokeText(line, 0, y);
        context.fillText(line, 0, y);
        return;
      }
      const totalWidth = measureLineWidth(context, line, tracking);
      let cursorX = -totalWidth * 0.5;
      const prevAlign = context.textAlign;
      context.textAlign = 'left';
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (withStroke) context.strokeText(ch, cursorX, y);
        context.fillText(ch, cursorX, y);
        cursorX += context.measureText(ch).width + tracking;
      }
      context.textAlign = prevAlign;
    }

    const probePx = 40;
    const probeTracking = probePx * trackingRatio;
    offCtx.font = `${maskWeight} ${probePx}px ${fontFamily}`;
    let maxProbeW = 1;
    for (let i = 0; i < lines.length; i++) {
      const w = measureLineWidth(offCtx, lines[i], probeTracking);
      if (w > maxProbeW) maxProbeW = w;
    }

    const baseAspectScaleY = cellW / rowH;
    let sloganFontPx = Math.max(6, probePx * (targetCols / maxProbeW));
    if (isSingleLine) {
      // Prevent vertical clipping on ultrawide viewports while preserving full-height clarity
      const maxVerticalPx = (rows * 0.68) / Math.max(0.01, baseAspectScaleY);
      sloganFontPx = Math.min(sloganFontPx, maxVerticalPx);
    }

    const trackingPx = sloganFontPx * trackingRatio;
    offCtx.font = `${maskWeight} ${sloganFontPx}px ${fontFamily}`;
    offCtx.textAlign = 'center';
    offCtx.textBaseline = 'middle';
    offCtx.fillStyle = '#ffffff';
    offCtx.strokeStyle = '#ffffff';
    offCtx.lineJoin = 'round';
    offCtx.lineWidth = isSingleLine ? 0 : 0.35;

    const xMetrics = offCtx.measureText('x');
    const rawXHeight =
      typeof xMetrics.actualBoundingBoxAscent === 'number' &&
      xMetrics.actualBoundingBoxAscent > 0
        ? xMetrics.actualBoundingBoxAscent
        : sloganFontPx * 0.54;
    const naturalXHeightRows = rawXHeight * baseAspectScaleY;
    const maxCondenseRatio = isSingleLine ? 1.25 : 1.3;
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

    if (isSingleLine) {
      drawTrackedLine(offCtx, lines[0], 0, trackingPx, false);
    } else {
      const maxHalfSpan = ((rows - 3) / Math.max(0.01, aspectScaleY)) * 0.28;
      const halfGap = Math.min(sloganFontPx * 0.62, maxHalfSpan);
      drawTrackedLine(offCtx, lines[0], -halfGap, 0, true);
      drawTrackedLine(offCtx, lines[1], halfGap, 0, true);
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
