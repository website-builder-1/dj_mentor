import { ArrowRight, Check } from "lucide-react";

const tiers = [
  {
    name: "Practice",
    price: "Free",
    description: "For first mixes and browser-based practice sessions.",
    cta: "Start Mixing",
    featured: false,
    highlights: [
      "Dual-deck DJ workspace",
      "Waveform and phrase guidance",
      "Core practice tools",
      "Session launch in browser",
    ],
  },
  {
    name: "Mentor Pro",
    price: "£24",
    suffix: "/month",
    description: "For regular practice with real-time AI coaching and deeper review.",
    cta: "Choose Pro",
    featured: true,
    highlights: [
      "Everything in Practice",
      "AI mentor suggestions",
      "Session review summary",
      "Session Vault with saved showreels",
      "Controller-first workflows",
    ],
  },
  {
    name: "Studio",
    price: "£59",
    suffix: "/month",
    description: "For teachers, studios, and advanced users managing multiple setups.",
    cta: "Launch Studio",
    featured: false,
    highlights: [
      "Everything in Mentor Pro",
      "Multi-rig setup support",
      "Priority diagnostics",
      "Branded vault exports for studios",
      "Team onboarding help",
    ],
  },
];

const comparisonRows = [
  {
    feature: "Dual-deck mixing engine",
    values: ["Included", "Included", "Included"],
  },
  {
    feature: "Controller support",
    values: ["Core", "Advanced", "Advanced"],
  },
  {
    feature: "Real-time AI coaching",
    values: ["Rules only", "Full mentor", "Full mentor"],
  },
  {
    feature: "Session review",
    values: ["Basic", "Detailed", "Detailed"],
  },
  {
    feature: "Onboarding support",
    values: ["Self-serve", "Priority docs", "Guided setup"],
  },
];

interface PricingCardsProps {
  onStartMixing: () => void;
}

export function PricingCards({ onStartMixing }: PricingCardsProps) {
  return (
    <div className="space-y-14">
      <section id="pricing-overview" className="grid gap-6 lg:grid-cols-3">
        {tiers.map((tier) => (
          <article
            key={tier.name}
            className={
              tier.featured
                ? "marketing-signature rounded-[2rem] p-8 sm:p-10"
                : "marketing-card rounded-[2rem] p-8 sm:p-10"
            }
          >
            <div className="space-y-6">
              <div>
                <div className={`text-sm font-semibold uppercase tracking-[0.28em] ${tier.featured ? "text-[#e5e2e1]/70" : "text-[#5e5e5e]"}`}>
                  {tier.name}
                </div>
                <div className={`mt-4 ${tier.featured ? "text-[#e5e2e1]" : "text-black"}`}>
                  <div className="marketing-display text-4xl font-extrabold sm:text-5xl">
                    {tier.price}
                    {tier.suffix ? <span className="ml-2 text-xl font-semibold">{tier.suffix}</span> : null}
                  </div>
                  <p className={`mt-4 max-w-sm text-base leading-7 ${tier.featured ? "text-[#e5e2e1]/78" : "text-[#474747]"}`}>
                    {tier.description}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onStartMixing}
                className={
                  tier.featured
                    ? "inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-semibold text-black transition-transform hover:scale-[1.01]"
                    : "inline-flex items-center gap-2 rounded-full bg-[#e8e8e8] px-6 py-3 text-sm font-semibold text-black transition-colors hover:bg-[#e2e2e2]"
                }
              >
                {tier.cta}
                <ArrowRight className="h-4 w-4" />
              </button>

              <div className="space-y-3">
                {tier.highlights.map((highlight) => (
                  <div key={highlight} className="flex items-start gap-3">
                    <div
                      className={
                        tier.featured
                          ? "mt-1 flex h-5 w-5 items-center justify-center rounded-full bg-white/12 text-white"
                          : "mt-1 flex h-5 w-5 items-center justify-center rounded-full bg-[#f3f3f4] text-black"
                      }
                    >
                      <Check className="h-3.5 w-3.5" />
                    </div>
                    <span className={`text-sm leading-6 ${tier.featured ? "text-[#e5e2e1]/88" : "text-[#1a1c1c]"}`}>
                      {highlight}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </article>
        ))}
      </section>

      <section id="pricing-details" className="rounded-[2rem] bg-[#f3f3f4] p-6 sm:p-8 lg:p-10">
        <div className="space-y-3">
          <div className="text-xs font-semibold uppercase tracking-[0.3em] text-[#5e5e5e]">
            Feature Breakdown
          </div>
          <h2 className="marketing-display text-3xl font-extrabold tracking-tight text-black sm:text-4xl">
            A clear split between practice, coaching, and studio support.
          </h2>
        </div>

        <div className="mt-8 space-y-4">
          {comparisonRows.map((row) => (
            <div key={row.feature} className="grid gap-4 rounded-[1.5rem] bg-white p-5 lg:grid-cols-[1.4fr_repeat(3,minmax(0,1fr))] lg:items-center">
              <div>
                <div className="text-base font-semibold text-black">{row.feature}</div>
              </div>
              {row.values.map((value, index) => (
                <div
                  key={`${row.feature}-${tiers[index].name}`}
                  className="rounded-full bg-[#f3f3f4] px-4 py-2 text-sm font-medium text-[#1a1c1c]"
                >
                  <span className="mr-2 text-xs font-semibold uppercase tracking-[0.22em] text-[#777777]">
                    {tiers[index].name}
                  </span>
                  {value}
                </div>
              ))}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
