"use client";

import { useEffect, useRef, useState } from "react";
import { createShadowCreep } from "@/lib/ascii/shadowCreep";

export interface ShadowTransitionProps {
  className?: string;
}

const LIGHT_GRADIENT =
  "linear-gradient(to bottom, rgba(18, 16, 24, 0) 0%, rgba(18, 16, 24, 0) 24%, rgba(18, 16, 24, 0.08) 48%, rgba(18, 16, 24, 0.28) 66%, rgba(18, 16, 24, 0.64) 83%, rgba(18, 16, 24, 0.93) 94%, #121018 100%)";

const DARK_GRADIENT =
  "linear-gradient(to bottom, rgba(18, 16, 24, 0) 0%, rgba(18, 16, 24, 0.18) 38%, rgba(18, 16, 24, 0.62) 72%, #121018 100%)";

export default function ShadowTransition({
  className,
}: ShadowTransitionProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isDark, setIsDark] = useState(true);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }

    return createShadowCreep(canvas, {
      onThemeChange: setIsDark,
    });
  }, []);

  return (
    <div
      aria-hidden="true"
      className={
        className ??
        "pointer-events-none absolute inset-x-0 bottom-0 z-0 h-[192px] overflow-hidden select-none"
      }
    >
      <div
        className="absolute inset-0 transition-opacity duration-300"
        style={{
          background: isDark ? DARK_GRADIENT : LIGHT_GRADIENT,
        }}
      />
      <canvas ref={canvasRef} className="relative block h-full w-full" />
    </div>
  );
}
