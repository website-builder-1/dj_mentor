import { useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";

import { MarketingCursorNotes } from "@/components/marketing/MarketingCursorNotes";
import { HeroSection } from "@/components/marketing/HeroSection";
import {
  ClosingCtaSection,
  FeatureGridSection,
  MentorSection,
  PlatformSection,
  ShowcaseSection,
  WorkflowSection,
} from "@/components/marketing/HomeSections";
import { MarketingFooter } from "@/components/marketing/MarketingFooter";
import { MarketingNavbar } from "@/components/marketing/MarketingNavbar";

const Index = () => {
  const navigate = useNavigate();
  const location = useLocation();

  const scrollToSection = (sectionId: string) => {
    document.getElementById(sectionId)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  useEffect(() => {
    const scrollTarget = (location.state as { scrollTo?: string } | null)?.scrollTo;
    if (!scrollTarget) {
      window.scrollTo({ top: 0 });
      return;
    }

    requestAnimationFrame(() => {
      scrollToSection(scrollTarget);
    });
  }, [location.state]);

  return (
    <div className="marketing-theme min-h-screen">
      <MarketingCursorNotes />
      <MarketingNavbar
        items={[
          { label: "Features", scrollTo: "features", active: true },
          { label: "Learn", to: "/learn" },
          { label: "Vault", to: "/vault" },
          { label: "Pricing", to: "/pricing" },
        ]}
        onScrollTo={scrollToSection}
      />

      <main>
        <HeroSection
          onStartMixing={() => navigate("/session")}
          onViewPricing={() => navigate("/pricing")}
        />
        <FeatureGridSection />
        <MentorSection />
        <WorkflowSection />
        <ShowcaseSection />
        <PlatformSection />
        <ClosingCtaSection
          onStartMixing={() => navigate("/session")}
          onViewPricing={() => navigate("/pricing")}
        />
      </main>

      <MarketingFooter onScrollTo={scrollToSection} />
    </div>
  );
};

export default Index;
