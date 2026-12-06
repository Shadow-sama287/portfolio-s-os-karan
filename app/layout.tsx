import type { Metadata } from "next";
import { Spline_Sans_Mono } from "next/font/google";
import "./globals.css";
import { Analytics } from "@vercel/analytics/react";

const splineSansMono = Spline_Sans_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
  variable: "--font-ascii-mono",
  fallback: ["ui-monospace", "SFMono-Regular", "Menlo", "Monaco", "Consolas", "monospace"],
});

export const metadata: Metadata = {
  title: "Karan | Full-Stack Developer",
  description:
    "Portfolio of Karan — Full-Stack Developer specializing in real-time systems, interactive 3D graphics, and WebSocket-driven applications.",
  keywords: [
    "Full-Stack Developer",
    "Three.js",
    "WebSockets",
    "React",
    "Next.js",
    "3D Graphics",
    "Real-Time Systems",
  ],
  authors: [{ name: "Karan" }],
  openGraph: {
    title: "Karan | Full-Stack Developer",
    description:
      "Portfolio showcasing real-time systems, interactive 3D graphics, and full-stack engineering by Karan.",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={splineSansMono.variable} suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
      </head>
      <body className="scanlines">
        {children}
        <Analytics />
      </body>
    </html>
  );
}
