"use client";

import { AsciiFooter } from "./AsciiFooter";

export default function Footer() {
  return (
    <footer className="footer-viewport relative flex w-full flex-col justify-between bg-[var(--ink)]">
      {/* Expandable space for upcoming footer content */}
      <div className="mx-auto w-full max-w-6xl flex-1 px-6 py-10 sm:py-14" />

      {/* ASCII art anchored at the bottom of the footer */}
      <AsciiFooter
        as="div"
        text="made in shadows"
        className="relative h-[240px] w-full shrink-0 overflow-hidden bg-[var(--ink)] select-none min-[600px]:h-[260px]"
      />
    </footer>
  );
}
