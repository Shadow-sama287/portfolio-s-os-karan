"use client";

import { useEffect, useRef, useState } from "react";
import { Moon, Sun } from "@/components/icons";
import { ditherIndex } from "@/lib/ascii/bayer";
import { clamp01, flowField } from "@/lib/ascii/field";

const NAV_ITEMS = [
  { label: "About", href: "about" },
  { label: "Experience", href: "experience" },
  { label: "Projects", href: "projects" },
  { label: "Contact", href: "contact" },
];

const NAVBAR_HEIGHT_PX = 58;
const SHADOW_ACTIVE_THRESHOLD = 0.02;
const SHADOW_CELL_PX = 4;
const FRAME_INTERVAL_MS = 1000 / 30;
const CONTRAST_LUMINANCE_CROSSOVER = 0.1654;

type Rgb = readonly [number, number, number];
type Rgba = readonly [number, number, number, number];

interface SurfacePalette {
  bg: Rgb;
  toggleBg: Rgb;
  border: Rgb;
  text: Rgb;
  textMuted: Rgb;
}

const LIGHT_PALETTE: SurfacePalette = {
  bg: [218, 214, 226], // #dad6e2 (--bg)
  toggleBg: [206, 201, 216], // #cec9d8 (--bg-2)
  border: [152, 144, 167], // #9890a7 (--border)
  text: [13, 11, 18], // #0d0b12 (--text)
  textMuted: [71, 66, 86], // #474256 (--text-muted)
};

const DARK_PALETTE: SurfacePalette = {
  bg: [10, 10, 10], // #0a0a0a (--bg)
  toggleBg: [17, 17, 17], // #111111 (--bg-2)
  border: [51, 51, 51], // #333333 (--border)
  text: [245, 245, 245], // #f5f5f5 (--text)
  textMuted: [136, 136, 136], // #888888 (--text-muted)
};

const SHADOW_PALETTE: SurfacePalette = {
  bg: [18, 16, 24], // #121018 (--ink)
  toggleBg: [28, 24, 38], // #1c1826
  border: [46, 40, 57], // #2e2839 (--rule)
  text: [236, 231, 242], // #ece7f2 (--vellum)
  textMuted: [142, 135, 155], // #8e879b (--mist)
};

// Bayer-dithered pixel tendril ramps (index 0 = transparent)
const LIGHT_TENDRIL_RAMP: readonly Rgba[] = [
  [0, 0, 0, 0],
  [46, 40, 57, 22],
  [34, 29, 44, 38],
  [18, 16, 24, 56],
  [18, 16, 24, 78],
];

const SHADOW_TENDRIL_RAMP: readonly Rgba[] = [
  [0, 0, 0, 0],
  [28, 24, 38, 115],
  [36, 30, 48, 145],
  [46, 40, 57, 175],
  [54, 46, 68, 195],
];

function smoothstep(t: number): number {
  const c = clamp01(t);
  return c * c * (3 - 2 * c);
}

function lerpRgb(a: Rgb, b: Rgb, t: number): Rgb {
  const k = clamp01(t);
  return [
    Math.round(a[0] + (b[0] - a[0]) * k),
    Math.round(a[1] + (b[1] - a[1]) * k),
    Math.round(a[2] + (b[2] - a[2]) * k),
  ];
}

function rgbCss(c: Rgb): string {
  return `rgb(${c[0]}, ${c[1]}, ${c[2]})`;
}

function toLinearChannel(channel255: number): number {
  const s = channel255 / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

function relativeLuminance(c: Rgb): number {
  return (
    0.2126 * toLinearChannel(c[0]) +
    0.7152 * toLinearChannel(c[1]) +
    0.0722 * toLinearChannel(c[2])
  );
}

function computeShadowSurface(dark: boolean, progress: number) {
  const e = smoothstep(progress);
  const base = dark ? DARK_PALETTE : LIGHT_PALETTE;

  const bg = lerpRgb(base.bg, SHADOW_PALETTE.bg, e);
  const toggleBg = lerpRgb(base.toggleBg, SHADOW_PALETTE.toggleBg, e);
  const border = lerpRgb(base.border, SHADOW_PALETTE.border, e);

  if (dark) {
    const text = lerpRgb(base.text, SHADOW_PALETTE.text, e);
    const textMuted = lerpRgb(base.textMuted, SHADOW_PALETTE.textMuted, e);
    return {
      bg: rgbCss(bg),
      toggleBg: rgbCss(toggleBg),
      border: rgbCss(border),
      text: rgbCss(text),
      textMuted: rgbCss(textMuted),
      pillText: rgbCss(bg),
      toggleText: rgbCss(text),
      isDarkSurface: true,
    };
  }

  // Keep foreground contrast >= 4:1 across light -> mid -> shadow by switching
  // polarity at the WCAG equal-contrast luminance crossover (~0.1654) instead
  // of dragging foreground text through an unreadable mid-grey midpoint.
  const bgLuminance = relativeLuminance(bg);
  const isShadowPolarity = bgLuminance < CONTRAST_LUMINANCE_CROSSOVER;
  const text = isShadowPolarity ? SHADOW_PALETTE.text : LIGHT_PALETTE.text;
  const pillText = isShadowPolarity ? SHADOW_PALETTE.bg : LIGHT_PALETTE.bg;

  const crossoverProgress = 0.5177;
  const textMuted = isShadowPolarity
    ? lerpRgb(
        SHADOW_PALETTE.text,
        SHADOW_PALETTE.textMuted,
        (e - crossoverProgress) / (1 - crossoverProgress)
      )
    : lerpRgb(LIGHT_PALETTE.textMuted, LIGHT_PALETTE.text, e / crossoverProgress);

  const toggleLuminance = relativeLuminance(toggleBg);
  const toggleText =
    toggleLuminance < CONTRAST_LUMINANCE_CROSSOVER
      ? SHADOW_PALETTE.text
      : LIGHT_PALETTE.text;

  return {
    bg: rgbCss(bg),
    toggleBg: rgbCss(toggleBg),
    border: rgbCss(border),
    text: rgbCss(text),
    textMuted: rgbCss(textMuted),
    pillText: rgbCss(pillText),
    toggleText: rgbCss(toggleText),
    isDarkSurface: isShadowPolarity,
  };
}

function measureShadowProgress(): number {
  const footer = document.querySelector("footer");
  const contact = document.getElementById("contact");
  const anchorTop = footer
    ? footer.getBoundingClientRect().top
    : contact
      ? contact.getBoundingClientRect().bottom
      : Number.POSITIVE_INFINITY;

  if (!Number.isFinite(anchorTop)) {
    return 0;
  }

  const navTop = window.innerHeight - NAVBAR_HEIGHT_PX;
  const delta = navTop - anchorTop;
  const leadInPx = 96;
  const fullShadowPx = Math.max(120, Math.min(240, navTop * 0.38));
  return clamp01((delta + leadInPx) / (leadInPx + fullShadowPx));
}

function renderShadowFrame(
  ctx: CanvasRenderingContext2D,
  imageData: ImageData,
  cols: number,
  rows: number,
  progress: number,
  isDarkSurface: boolean,
  timeSec: number
): void {
  const data = imageData.data;
  const ramp = isDarkSurface ? SHADOW_TENDRIL_RAMP : LIGHT_TENDRIL_RAMP;
  const reach = 0.28 + 0.92 * progress;
  const ambient = progress * progress * 0.28;
  const rowDenom = Math.max(1, rows - 1);

  for (let row = 0; row < rows; row++) {
    const yNorm = row / rowDenom;
    const vMask = clamp01(1 - yNorm / reach);
    // Keep top 2 rows richer under the border while keeping text band subtle
    const rowGain = row <= 1 ? 1.15 : 0.85;

    for (let col = 0; col < cols; col++) {
      const primary = flowField(col * 0.55, row * 0.75, timeSec);
      const tendril = flowField(col * 0.35 + 17, row * 0.4, timeSec * 0.65);
      const wave = 0.62 * primary + 0.38 * tendril;
      const density = clamp01(
        progress * (wave * 0.85 + 0.15) * (vMask * 0.85 + ambient) * rowGain
      );

      const level = ditherIndex(density, col, row, ramp.length);
      const color = ramp[level];
      const offset = (row * cols + col) * 4;
      data[offset] = color[0];
      data[offset + 1] = color[1];
      data[offset + 2] = color[2];
      data[offset + 3] = color[3];
    }
  }

  ctx.putImageData(imageData, 0, 0);
}

export default function Navbar() {
  const [dark, setDark] = useState(true);
  const [activeSection, setActiveSection] = useState("about");
  const [shadowProgress, setShadowProgress] = useState(0);

  const navRef = useRef<HTMLElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const progressRef = useRef(0);
  const isDarkSurfaceRef = useRef(true);
  const syncCanvasRef = useRef<(() => void) | null>(null);

  const surface = computeShadowSurface(dark, shadowProgress);
  isDarkSurfaceRef.current = surface.isDarkSurface;

  // Apply dark mode class
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
  }, [dark]);

  // IntersectionObserver to track active section
  useEffect(() => {
    const observers: IntersectionObserver[] = [];

    NAV_ITEMS.forEach(({ href }) => {
      const el = document.getElementById(href);
      if (!el) return;

      const obs = new IntersectionObserver(
        ([entry]) => {
          if (entry.isIntersecting) setActiveSection(href);
        },
        { rootMargin: "-40% 0px -55% 0px", threshold: 0 }
      );
      obs.observe(el);
      observers.push(obs);
    });

    return () => observers.forEach((o) => o.disconnect());
  }, []);

  // Scroll-aware shadowProgress tracking (coalesced via RAF)
  useEffect(() => {
    let scrollRafId: number | null = null;

    const updateProgress = () => {
      scrollRafId = null;
      const next = measureShadowProgress();
      const prev = progressRef.current;
      progressRef.current = next;

      if (
        Math.abs(next - prev) >= 0.004 ||
        (next === 0 && prev !== 0) ||
        (next === 1 && prev !== 1)
      ) {
        setShadowProgress(next);
      }

      syncCanvasRef.current?.();
    };

    const scheduleUpdate = () => {
      if (scrollRafId !== null) return;
      scrollRafId = window.requestAnimationFrame(updateProgress);
    };

    updateProgress();
    window.addEventListener("scroll", scheduleUpdate, { passive: true });
    window.addEventListener("resize", scheduleUpdate, { passive: true });

    return () => {
      if (scrollRafId !== null) {
        window.cancelAnimationFrame(scrollRafId);
      }
      window.removeEventListener("scroll", scheduleUpdate);
      window.removeEventListener("resize", scheduleUpdate);
    };
  }, []);

  // Bayer-dithered lurking & moving shadow tendrils canvas (30fps cap, idle-paused)
  useEffect(() => {
    const nav = navRef.current;
    const canvas = canvasRef.current;
    if (!nav || !canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reducedMotion = motionQuery.matches;
    let rafId: number | null = null;
    let lastDrawMs = 0;
    let cols = 0;
    let rows = 0;
    let imageData: ImageData | null = null;
    let cleared = true;

    const ensureBuffer = () => {
      const width = canvas.clientWidth || nav.clientWidth;
      const height = canvas.clientHeight || nav.clientHeight;
      const nextCols = Math.max(1, Math.ceil(width / SHADOW_CELL_PX));
      const nextRows = Math.max(1, Math.ceil(height / SHADOW_CELL_PX));
      if (nextCols !== cols || nextRows !== rows || !imageData) {
        cols = nextCols;
        rows = nextRows;
        canvas.width = cols;
        canvas.height = rows;
        imageData = ctx.createImageData(cols, rows);
        cleared = false;
      }
    };

    const stopLoop = () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    const clearCanvas = () => {
      if (cleared || cols === 0 || rows === 0) return;
      ctx.clearRect(0, 0, cols, rows);
      cleared = true;
    };

    const drawAt = (timeSec: number) => {
      ensureBuffer();
      if (!imageData) return;
      renderShadowFrame(
        ctx,
        imageData,
        cols,
        rows,
        progressRef.current,
        isDarkSurfaceRef.current,
        timeSec
      );
      cleared = false;
    };

    const tick = (nowMs: number) => {
      rafId = null;
      if (
        reducedMotion ||
        document.hidden ||
        progressRef.current <= SHADOW_ACTIVE_THRESHOLD
      ) {
        if (progressRef.current <= SHADOW_ACTIVE_THRESHOLD) {
          clearCanvas();
        }
        return;
      }

      if (nowMs - lastDrawMs >= FRAME_INTERVAL_MS) {
        lastDrawMs = nowMs;
        drawAt(nowMs * 0.001);
      }

      rafId = window.requestAnimationFrame(tick);
    };

    const sync = () => {
      if (progressRef.current <= SHADOW_ACTIVE_THRESHOLD) {
        stopLoop();
        clearCanvas();
        return;
      }

      if (reducedMotion) {
        stopLoop();
        drawAt(0);
        return;
      }

      if (document.hidden) {
        stopLoop();
        return;
      }

      if (rafId === null) {
        lastDrawMs = 0;
        rafId = window.requestAnimationFrame(tick);
      }
    };

    syncCanvasRef.current = sync;
    sync();

    const onVisibilityChange = () => sync();
    const onMotionChange = (e: MediaQueryListEvent) => {
      reducedMotion = e.matches;
      sync();
    };
    const onResize = () => {
      if (progressRef.current > SHADOW_ACTIVE_THRESHOLD && reducedMotion) {
        drawAt(0);
      }
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    motionQuery.addEventListener("change", onMotionChange);
    window.addEventListener("resize", onResize, { passive: true });

    return () => {
      syncCanvasRef.current = null;
      stopLoop();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      motionQuery.removeEventListener("change", onMotionChange);
      window.removeEventListener("resize", onResize);
    };
  }, []);

  // Re-render static shadow frame on theme toggle when reduced motion is active
  useEffect(() => {
    syncCanvasRef.current?.();
  }, [dark]);

  const scrollTo = (href: string) => {
    document.getElementById(href)?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <nav
      ref={navRef}
      className="fixed bottom-0 left-0 right-0 z-50 border-t-2 overflow-hidden"
      style={{
        backgroundColor: surface.bg,
        borderColor: surface.border,
      }}
    >
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full"
        style={{ imageRendering: "pixelated" }}
      />

      {/* Inner container — matches page content width */}
      <div className="relative z-10 max-w-3xl mx-auto px-4 sm:px-6 flex items-center justify-between h-14">

        {/* Logo / monogram - hidden on mobile to give links more room */}
        <span
          className="font-mono font-bold text-base tracking-widest hidden sm:inline-block transition-colors duration-150"
          style={{ color: surface.text }}
        >
          K
        </span>

        {/* Nav items */}
        <ul className="flex items-center gap-1 sm:gap-1.5">
          {NAV_ITEMS.map(({ label, href }) => {
            const isActive = activeSection === href;
            return (
              <li key={href}>
                <button
                  id={`nav-${href}`}
                  onClick={() => scrollTo(href)}
                  className="font-mono text-[9px] sm:text-[11px] font-bold uppercase tracking-widest px-2 sm:px-3 py-1 sm:py-1.5 transition-all duration-150 border-2"
                  style={{
                    borderColor: isActive ? surface.text : "transparent",
                    color: isActive ? surface.pillText : surface.textMuted,
                    backgroundColor: isActive ? surface.text : "transparent",
                  }}
                >
                  {label}
                </button>
              </li>
            );
          })}
        </ul>

        {/* Theme toggle */}
        <button
          id="theme-toggle"
          onClick={() => setDark((d) => !d)}
          className="p-2 border-2 transition-colors duration-150"
          style={{
            borderColor: surface.border,
            color: surface.toggleText,
            backgroundColor: surface.toggleBg,
          }}
          aria-label="Toggle theme"
        >
          {dark ? <Sun size={13} /> : <Moon size={13} />}
        </button>

      </div>
    </nav>
  );
}
