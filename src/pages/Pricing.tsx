import { useNavigate } from "react-router-dom";

import { MarketingCursorNotes } from "@/components/marketing/MarketingCursorNotes";
import { MarketingFooter } from "@/components/marketing/MarketingFooter";
import { MarketingNavbar } from "@/components/marketing/MarketingNavbar";
import { PricingCards } from "@/components/marketing/PricingCards";

const Pricing = () => {
  const navigate = useNavigate();

  const scrollToSection = (sectionId: string) => {
    document.getElementById(sectionId)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className="marketing-theme min-h-screen">
      <MarketingCursorNotes />
      <MarketingNavbar
        items={[
          { label: "Overview", scrollTo: "pricing-overview", active: true },
          { label: "Breakdown", scrollTo: "pricing-details" },
          { label: "Home", to: "/" },
        ]}
        onScrollTo={scrollToSection}
      />

      <main className="marketing-container px-4 pb-20 pt-36 sm:px-6 sm:pb-24 sm:pt-44">
        <section className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(20rem,0.7fr)] lg:items-end">
          <div className="space-y-6">
            <div className="inline-flex rounded-full bg-white px-4 py-2 text-[0.72rem] font-semibold uppercase tracking-[0.28em] text-[#5e5e5e] shadow-[0_20px_40px_rgba(0,0,0,0.04)]">
              Pricing
            </div>
            <h1 className="marketing-display max-w-4xl text-5xl font-extrabold leading-[1.02] text-black sm:text-6xl xl:text-[4.5rem]">
              Choose the plan that matches your pace, then jump straight into the same DJ workspace.
            </h1>
            <p className="max-w-2xl text-lg leading-8 text-[#474747] sm:text-xl">
              The pricing page stays in the marketing layer. Every CTA routes into the existing
              DJ application without changing the session engine, audio flow, or controller logic.
            </p>
          </div>

          <aside className="rounded-[2rem] bg-[#f3f3f4] p-8">
            <div className="text-xs font-semibold uppercase tracking-[0.3em] text-[#5e5e5e]">
              Included in every plan
            </div>
            <div className="mt-5 space-y-4 text-base leading-7 text-[#1a1c1c]">
              <p>Responsive browser and desktop entry points.</p>
              <p>Marketing routes separated cleanly from the live DJ session.</p>
              <p>Direct navigation to <span className="font-semibold">/session</span> from every CTA.</p>
            </div>
            <button
              type="button"
              onClick={() => navigate("/session")}
              className="marketing-signature mt-8 rounded-full px-6 py-3 text-sm font-semibold tracking-tight"
            >
              Start Mixing
            </button>
          </aside>
        </section>

        <div className="mt-16 sm:mt-20">
          <PricingCards onStartMixing={() => navigate("/session")} />
        </div>
      </main>

      <MarketingFooter />
    </div>
  );
};

export default Pricing;
