import { bayerThreshold, ditherIndex } from './bayer';
import { clamp01, flowField } from './field';

export interface ShadowCreepOptions {
  /** Overrides system `prefers-reduced-motion` when provided. */
  reducedMotion?: boolean;
  /** Optional callback invoked whenever `.dark` class changes on `<html>`. */
  onThemeChange?: (isDark: boolean) => void;
}

const FRAME_INTERVAL_MS = 1000 / 30;
const DECAY_DURATION_MS = 450;
const HOVER_RADIUS_CELLS = 9;
const HOVER_RADIUS_SQ = HOVER_RADIUS_CELLS * HOVER_RADIUS_CELLS;
const LUT_STEPS = 24;
const WISPY_GLYPHS = '.:-+*';
const RAMP_LEVELS = 5;

const INK_COLOR = '#121018';
const INK_RGB = [18, 16, 24] as const;
const RULE_RGB = [46, 40, 57] as const;
const MIST_RGB = [142, 135, 155] as const;
const MOON_RGB = [201, 232, 255] as const;

interface ThemePalette {
  /** Level 1..4 base colors: [wispy glyph, mid block, dense block, solid ink] */
  levels: readonly [string, string, string, string];
  /** Precomputed moonlit mist glow LUT for hovered cells */
  moonGlowLut: readonly string[];
  /** Precomputed subtle dust LUT for sparse hovered cells */
  dustGlowLut: readonly string[];
}

function buildPalette(isDark: boolean): ThemePalette {
  const levels: readonly [string, string, string, string] = isDark
    ? [
        `rgba(${MIST_RGB[0]}, ${MIST_RGB[1]}, ${MIST_RGB[2]}, 0.26)`,
        `rgba(${RULE_RGB[0]}, ${RULE_RGB[1]}, ${RULE_RGB[2]}, 0.52)`,
        `rgba(${INK_RGB[0]}, ${INK_RGB[1]}, ${INK_RGB[2]}, 0.82)`,
        INK_COLOR,
      ]
    : [
        `rgba(${MIST_RGB[0]}, ${MIST_RGB[1]}, ${MIST_RGB[2]}, 0.68)`,
        `rgba(${RULE_RGB[0]}, ${RULE_RGB[1]}, ${RULE_RGB[2]}, 0.78)`,
        `rgba(${INK_RGB[0]}, ${INK_RGB[1]}, ${INK_RGB[2]}, 0.92)`,
        INK_COLOR,
      ];

  const moonGlowLut = Array.from({ length: LUT_STEPS }, (_, i) => {
    const t = i / (LUT_STEPS - 1);
    const r = Math.round(MIST_RGB[0] + (MOON_RGB[0] - MIST_RGB[0]) * t);
    const g = Math.round(MIST_RGB[1] + (MOON_RGB[1] - MIST_RGB[1]) * t);
    const b = Math.round(MIST_RGB[2] + (MOON_RGB[2] - MIST_RGB[2]) * t);
    const a = isDark ? 0.22 + 0.42 * t : 0.35 + 0.45 * t;
    return `rgba(${r}, ${g}, ${b}, ${a.toFixed(3)})`;
  });

  const dustGlowLut = Array.from({ length: LUT_STEPS }, (_, i) => {
    const t = i / (LUT_STEPS - 1);
    const a = isDark ? 0.12 + 0.32 * t : 0.18 + 0.36 * t;
    return `rgba(${MOON_RGB[0]}, ${MOON_RGB[1]}, ${MOON_RGB[2]}, ${a.toFixed(3)})`;
  });

  return { levels, moonGlowLut, dustGlowLut };
}

const LIGHT_PALETTE = buildPalette(false);
const DARK_PALETTE = buildPalette(true);

interface GridState {
  width: number;
  height: number;
  dpr: number;
  cellSize: number;
  cols: number;
  rows: number;
  font: string;
  glow: Float32Array;
  colReach: Float32Array;
}

/**
 * Mounts the Bayer-dithered creeping shadow canvas shader onto a `<canvas>`
 * element and returns a teardown callback.
 */
export function createShadowCreep(
  canvas: HTMLCanvasElement,
  options?: ShadowCreepOptions
): () => void {
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return () => {};
  }

  const host = canvas.parentElement ?? canvas;
  let disposed = false;
  let isVisible = true;
  let rafId: number | null = null;
  let resizeTimer: ReturnType<typeof setTimeout> | null = null;
  let lastDrawMs = 0;
  const startMs = performance.now();

  const motionQuery =
    typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)')
      : null;
  let reducedMotion =
    typeof options?.reducedMotion === 'boolean'
      ? options.reducedMotion
      : (motionQuery?.matches ?? false);

  let isDark =
    typeof document !== 'undefined' &&
    document.documentElement.classList.contains('dark');
  options?.onThemeChange?.(isDark);

  let pointerActive = false;
  let pointerCol = -1;
  let pointerRow = -1;
  let grid: GridState | null = null;

  function rebuildGrid() {
    const width = host.clientWidth || canvas.clientWidth;
    const height = host.clientHeight || canvas.clientHeight;
    if (width <= 0 || height <= 0) {
      return;
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cellSize = width < 600 ? 6 : 8;
    const cols = Math.max(1, Math.ceil(width / cellSize));
    const rows = Math.max(1, Math.ceil(height / cellSize));

    canvas.width = Math.max(1, Math.floor(width * dpr));
    canvas.height = Math.max(1, Math.floor(height * dpr));

    const fontPx = Math.max(7, cellSize + 1);
    const font = `500 ${fontPx}px "Space Mono", ui-monospace, SFMono-Regular, Menlo, monospace`;

    grid = {
      width,
      height,
      dpr,
      cellSize,
      cols,
      rows,
      font,
      glow: new Float32Array(cols * rows),
      colReach: new Float32Array(cols),
    };
  }

  function drawFrame(nowMs: number, dtMs: number) {
    if (!grid || !ctx) {
      return;
    }

    const { width, height, dpr, cellSize, cols, rows, font, glow, colReach } =
      grid;
    const palette = isDark ? DARK_PALETTE : LIGHT_PALETTE;
    const tSeconds = reducedMotion ? 0 : (nowMs - startMs) * 0.001;
    const decayStep = dtMs > 0 ? dtMs / DECAY_DURATION_MS : 0;

    // Precompute vertical reach of creeping shadow tendrils for each column.
    for (let col = 0; col < cols; col++) {
      const macroWave = flowField(col * 0.35, 1.5, tSeconds * 0.22);
      const tendrilWave = flowField(col * 0.9 + 13, 7.2, tSeconds * 0.38);
      colReach[col] =
        0.24 + 0.42 * macroWave + 0.28 * Math.pow(tendrilWave, 1.4);
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.font = font;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const halfCell = cellSize * 0.5;
    const blockSpan = cellSize + 0.25;

    for (let row = 0; row < rows; row++) {
      const h = 1 - (row + 0.5) / rows;
      const bottomSeal = h < 0.14 ? (1 - h / 0.14) * 0.72 : 0;
      const py = row * cellSize;
      const dyPointer = pointerActive ? row - pointerRow : 0;

      for (let col = 0; col < cols; col++) {
        const idx = row * cols + col;

        let g = reducedMotion ? 0 : Math.max(0, glow[idx] - decayStep);
        if (pointerActive && !reducedMotion) {
          const dx = col - pointerCol;
          const distSq = dx * dx + dyPointer * dyPointer;
          if (distSq < HOVER_RADIUS_SQ) {
            const u = 1 - Math.sqrt(distSq) / HOVER_RADIUS_CELLS;
            const hoverTarget = u * u;
            if (hoverTarget > g) {
              g = hoverTarget;
            }
          }
        }
        g = g < 0.005 ? 0 : clamp01(g);
        glow[idx] = g;

        const reach = colReach[col];
        const base = clamp01(1 - h / Math.max(0.05, reach));
        const churn = flowField(col * 0.85, row * 0.85, tSeconds * 0.45);

        const rawDensity = clamp01(
          Math.pow(base, 1.18) * (0.62 + 0.55 * churn) + bottomSeal
        );
        const density = clamp01(rawDensity - g * 0.32 * (1 - bottomSeal));

        let level = ditherIndex(density, col, row, RAMP_LEVELS);
        if (h < 0.05) {
          level = 4;
        }

        const px = col * cellSize;

        if (level === 0) {
          if (g > 0.22 && bayerThreshold(col, row) >= 8) {
            const lutIdx = Math.min(
              LUT_STEPS - 1,
              Math.floor(g * (LUT_STEPS - 1))
            );
            ctx.fillStyle = palette.dustGlowLut[lutIdx];
            ctx.fillText('·', px + halfCell, py + halfCell);
          }
          continue;
        }

        if (g > 0.06 && level < 4) {
          const lutIdx = Math.min(
            LUT_STEPS - 1,
            Math.floor(g * (LUT_STEPS - 1))
          );
          ctx.fillStyle = palette.moonGlowLut[lutIdx];
          if (level === 1) {
            const chIdx = ditherIndex(churn, col, row, WISPY_GLYPHS.length);
            ctx.fillText(
              WISPY_GLYPHS[chIdx] ?? '+',
              px + halfCell,
              py + halfCell
            );
          } else {
            ctx.fillRect(px, py, blockSpan, blockSpan);
          }
          continue;
        }

        ctx.fillStyle = palette.levels[level - 1];
        if (level === 1) {
          const chIdx = ditherIndex(churn, col, row, WISPY_GLYPHS.length);
          ctx.fillText(
            WISPY_GLYPHS[chIdx] ?? ':',
            px + halfCell,
            py + halfCell
          );
        } else {
          ctx.fillRect(px, py, blockSpan, blockSpan);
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

  function handlePointerMove(event: PointerEvent) {
    if (!grid || !isVisible || reducedMotion) {
      return;
    }
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    const marginY = 64;
    if (
      x < -marginY ||
      x > rect.width + marginY ||
      y < -marginY ||
      y > rect.height + marginY
    ) {
      pointerActive = false;
      return;
    }
    pointerActive = true;
    pointerCol = x / grid.cellSize;
    pointerRow = y / grid.cellSize;
  }

  function handlePointerLeave() {
    pointerActive = false;
    pointerCol = -1;
    pointerRow = -1;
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
      startLoopIfActive();
    }
  }

  const themeObserver =
    typeof MutationObserver !== 'undefined'
      ? new MutationObserver(() => {
          const nextDark = document.documentElement.classList.contains('dark');
          if (nextDark !== isDark) {
            isDark = nextDark;
            options?.onThemeChange?.(isDark);
            drawFrame(performance.now(), 0);
          }
        })
      : null;

  const intersectionObserver =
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

  rebuildGrid();
  drawFrame(performance.now(), 0);
  if (!reducedMotion) {
    startLoopIfActive();
  }

  if (typeof document !== 'undefined' && document.fonts?.ready) {
    void document.fonts.ready.then(() => {
      if (!disposed) {
        drawFrame(performance.now(), 0);
      }
    });
  }

  window.addEventListener('pointermove', handlePointerMove, { passive: true });
  document.documentElement.addEventListener('pointerleave', handlePointerLeave);
  document.addEventListener('visibilitychange', handleVisibilityChange);
  motionQuery?.addEventListener('change', handleMotionChange);
  themeObserver?.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['class'],
  });
  intersectionObserver?.observe(host);
  resizeObserver?.observe(host);

  return () => {
    disposed = true;
    stopLoop();
    if (resizeTimer !== null) {
      clearTimeout(resizeTimer);
    }
    window.removeEventListener('pointermove', handlePointerMove);
    document.documentElement.removeEventListener(
      'pointerleave',
      handlePointerLeave
    );
    document.removeEventListener('visibilitychange', handleVisibilityChange);
    motionQuery?.removeEventListener('change', handleMotionChange);
    themeObserver?.disconnect();
    intersectionObserver?.disconnect();
    resizeObserver?.disconnect();
  };
}
