"use client";

import { useState, useCallback, useEffect } from "react";
import LoadingScreen from "@/components/LoadingScreen";
import ScrollProgress from "@/components/ScrollProgress";
import Navbar from "@/components/Navbar";
import AboutSection from "@/components/AboutSection";
import ExperienceSection from "@/components/ExperienceSection";
import ProjectsSection from "@/components/ProjectsSection";
import ContactSection from "@/components/ContactSection";
import Footer from "@/components/Footer";

export default function Home() {
  const [loaded, setLoaded] = useState(false);
  const [showContent, setShowContent] = useState(false);

  const handleLoadComplete = useCallback(() => {
    setLoaded(true);
    setTimeout(() => setShowContent(true), 100);
  }, []);

  // Dark mode on by default
  useEffect(() => {
    document.documentElement.classList.add("dark");
  }, []);

  return (
    <>
      {!loaded && <LoadingScreen onComplete={handleLoadComplete} />}

      <div
        className="min-h-screen flex flex-col pb-[58px] transition-opacity duration-700"
        style={{ opacity: showContent ? 1 : 0 }}
      >
        {/* Top scroll-progress bar */}
        <ScrollProgress />

        {/* Bottom navbar */}
        <Navbar />

        {/* All sections */}
        <main className="flex-1">
          <AboutSection />
          <ExperienceSection />
          <ProjectsSection />
          <ContactSection />
        </main>

        <Footer />
      </div>
    </>
  );
}
