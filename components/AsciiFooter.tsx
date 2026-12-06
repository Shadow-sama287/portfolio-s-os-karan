'use client';

import { useEffect, useRef } from 'react';
import {
  createAsciiFooter,
  DEFAULT_ASCII_FOOTER_OPTIONS,
  type AsciiFooterOptions,
} from '../lib/ascii/core';

export interface AsciiFooterProps extends AsciiFooterOptions {
  as?: 'footer' | 'div';
  className?: string;
}

export function AsciiFooter({
  as: Component = 'footer',
  className,
  text = DEFAULT_ASCII_FOOTER_OPTIONS.text,
  fontFamily,
  colors,
  mobileBreakpointPx,
  heights,
  phoneFont,
  desktopFont,
  sloganWidthRatio,
  sweepIntervalSec,
  reducedMotion,
}: AsciiFooterProps = {}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const phoneHeight =
    heights?.phone ?? DEFAULT_ASCII_FOOTER_OPTIONS.heights.phone;
  const desktopHeight =
    heights?.desktop ?? DEFAULT_ASCII_FOOTER_OPTIONS.heights.desktop;
  const breakpoint =
    mobileBreakpointPx ?? DEFAULT_ASCII_FOOTER_OPTIONS.mobileBreakpointPx;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }
    return createAsciiFooter(canvas, {
      text,
      fontFamily,
      colors,
      mobileBreakpointPx,
      heights,
      phoneFont,
      desktopFont,
      sloganWidthRatio,
      sweepIntervalSec,
      reducedMotion,
    });
  }, [
    text,
    fontFamily,
    colors,
    mobileBreakpointPx,
    heights,
    phoneFont,
    desktopFont,
    sloganWidthRatio,
    sweepIntervalSec,
    reducedMotion,
  ]);

  return (
    <Component
      className={
        className ??
        'relative h-[240px] w-full overflow-hidden border-t border-[var(--rule)] bg-[var(--ink)] select-none min-[600px]:h-[260px]'
      }
      style={{
        fontFamily:
          'var(--font-ascii-mono), "Spline Sans Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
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
    </Component>
  );
}
