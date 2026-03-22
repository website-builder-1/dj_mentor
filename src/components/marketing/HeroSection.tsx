import { ArrowRight, Disc3, Radio, Sparkles } from "lucide-react";

interface HeroSectionProps {
  onStartMixing: () => void;
  onViewPricing: () => void;
}

const highlights = [
  { icon: Disc3, label: "Dual decks" },
  { icon: Sparkles, label: "AI mentor live" },
  { icon: Radio, label: "DDJ-FLX2 ready" },
];

export function HeroSection({ onStartMixing, onViewPricing }: HeroSectionProps) {
  return (
    <section className="marketing-container overflow-hidden px-4 pb-20 pt-36 sm:px-6 sm:pb-24 sm:pt-44">
      <div className="grid items-center gap-14 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:gap-20">
        <div className="space-y-8">
          <div className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-[0.72rem] font-semibold uppercase tracking-[0.28em] text-[#5e5e5e] shadow-[0_20px_40px_rgba(0,0,0,0.04)]">
            <span className="h-2 w-2 rounded-full bg-[#000000]" />
            Editorial Precision in Sound
          </div>

          <div className="space-y-6">
            <h1 className="marketing-display max-w-3xl text-5xl font-extrabold leading-[1.02] text-black sm:text-6xl xl:text-[4.5rem]">
              A powerful AI-driven DJ platform that lets you mix, learn, and improve in real time.
            </h1>
            <p className="max-w-2xl text-lg leading-8 text-[#474747] sm:text-xl">
              DJ Mentor pairs a real mixing workspace with live coaching, controller
              integration, and post-session review so beginners can practice with
              professional feedback from the first transition onward.
            </p>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row">
            <button
              type="button"
              onClick={onStartMixing}
              className="marketing-signature inline-flex items-center justify-center gap-2 rounded-full px-7 py-4 text-base font-semibold tracking-tight"
            >
              Start Mixing
              <ArrowRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onViewPricing}
              className="inline-flex items-center justify-center rounded-full bg-[#e8e8e8] px-7 py-4 text-base font-semibold text-[#1a1c1c] transition-colors hover:bg-[#e2e2e2]"
            >
              View Pricing
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            {highlights.map(({ icon: Icon, label }) => (
              <div key={label} className="marketing-card flex items-center gap-3 rounded-[1.25rem] px-4 py-4">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#f3f3f4] text-black">
                  <Icon className="h-4 w-4" />
                </div>
                <span className="text-sm font-medium text-[#1a1c1c]">{label}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="relative">
          <div className="absolute -left-8 top-10 h-40 w-40 rounded-full bg-black/5 blur-3xl" />
          <div className="absolute -bottom-8 right-4 h-52 w-52 rounded-full bg-[#3c3b3b]/10 blur-3xl" />
          <div className="relative rounded-[1.75rem] bg-black p-2 shadow-[0_35px_80px_rgba(0,0,0,0.18)]">
            <div className="overflow-hidden rounded-[1.45rem] bg-[#111111]">
              <div className="flex items-center gap-2 bg-[#1c1c1c] px-4 py-3">
                <div className="flex gap-2">
                  <span className="h-3 w-3 rounded-full bg-[#ff5f57]/70" />
                  <span className="h-3 w-3 rounded-full bg-[#febc2e]/70" />
                  <span className="h-3 w-3 rounded-full bg-[#28c840]/70" />
                </div>
                <div className="mx-auto rounded-full bg-white/8 px-4 py-1 text-[0.65rem] uppercase tracking-[0.2em] text-white/50">
                  djmentor.app/live
                </div>
              </div>
              <img
                src="/marketing/session-view.webp"
                alt="DJ Mentor interface preview"
                className="aspect-[4/3] w-full object-cover object-top"
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
