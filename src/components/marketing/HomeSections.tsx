import {
  Blend,
  BrainCircuit,
  Cable,
  Check,
  Layers3,
  LibraryBig,
  ListMusic,
  Sparkles,
  Waves,
} from "lucide-react";

const featureCards = [
  {
    title: "AI Mentor Live",
    description: "Intelligent feedback as you mix, identifying clashes before the audience does.",
    icon: BrainCircuit,
  },
  {
    title: "Smart Assist",
    description: "Guided transitions that help you learn the geometry of a cleaner blend.",
    icon: Sparkles,
  },
  {
    title: "Session Showreels",
    description: "Automatically turn your best mixes into polished recap cards you can revisit later.",
    icon: Waves,
  },
  {
    title: "Performance FX",
    description: "Studio-style effects and timing tools built directly into the mixing engine.",
    icon: Waves,
  },
];

const workflowSteps = [
  {
    step: "01",
    title: "Connect your controller or use the on-screen decks",
    description: "Practice with the browser interface or plug in a DDJ-FLX2 and map the same core moves to hardware.",
  },
  {
    step: "02",
    title: "Load tracks and build the transition",
    description: "Cue, align, and shape the handoff with waveforms, EQ, and timing feedback in the same workspace.",
  },
  {
    step: "03",
    title: "Receive real-time coaching and improve naturally",
    description: "The AI mentor flags clashes, unstable phrasing, and recovery opportunities while the mix is still moving.",
  },
];

const performanceTools = [
  "Hot cues and looping",
  "Pad FX and sampler",
  "Jog wheel control",
  "Tempo sync and beat matching",
];

const libraryTools = [
  "Browse and load tracks quickly",
  "Drag and drop tracks into decks",
  "Organize by BPM, key, or energy",
];

export function FeatureGridSection() {
  return (
    <section id="features" className="bg-[#f3f3f4] py-20 sm:py-24">
      <div className="marketing-container grid gap-6 px-4 sm:px-6 md:grid-cols-6 xl:grid-cols-12">
        <article className="marketing-card rounded-[1.75rem] p-8 md:col-span-6 lg:col-span-8 sm:p-10">
          <div className="flex h-full flex-col justify-between gap-10">
            <div className="space-y-4">
              <span className="text-xs font-semibold uppercase tracking-[0.28em] text-[#5e5e5e]">
                Performance Deck
              </span>
              <h2 className="marketing-display max-w-3xl text-3xl font-bold leading-tight text-black sm:text-4xl">
                Real DJ mixing with two decks, crossfader, and EQ control.
              </h2>
              <p className="max-w-2xl text-base leading-7 text-[#474747] sm:text-lg">
                The marketing shell now reflects the editorial UI export, while the live
                mixing engine stays behind the separate session route.
              </p>
            </div>

            <div className="flex flex-wrap gap-3 text-sm font-medium text-[#5e5e5e]">
              <span className="rounded-full bg-[#f3f3f4] px-4 py-2">Waveforms</span>
              <span className="rounded-full bg-[#f3f3f4] px-4 py-2">EQ control</span>
              <span className="rounded-full bg-[#f3f3f4] px-4 py-2">Looping</span>
            </div>
          </div>
        </article>

        <article className="marketing-signature rounded-[1.75rem] p-8 md:col-span-6 lg:col-span-4 sm:p-10">
          <div className="space-y-6">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/10">
              <Cable className="h-7 w-7" />
            </div>
            <h3 className="marketing-display text-3xl font-bold leading-tight sm:text-[2rem]">
              Full controller integration with DDJ-FLX2.
            </h3>
            <p className="max-w-sm text-base leading-7 text-[#e5e2e1]/78">
              Use browser controls when you need speed, then move the same workflow to hardware without changing the marketing layer.
            </p>
          </div>
        </article>

        {featureCards.map(({ title, description, icon: Icon }) => (
          <article key={title} className="marketing-card rounded-[1.5rem] p-8 md:col-span-3 lg:col-span-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#f3f3f4] text-black">
              <Icon className="h-5 w-5" />
            </div>
            <h3 className="marketing-display mt-6 text-2xl font-bold text-black">{title}</h3>
            <p className="mt-4 text-base leading-7 text-[#474747]">{description}</p>
          </article>
        ))}
      </div>
    </section>
  );
}

export function MentorSection() {
  return (
    <section className="marketing-container overflow-hidden px-4 py-20 sm:px-6 sm:py-28">
      <div className="grid items-center gap-14 lg:grid-cols-2 lg:gap-20">
        <div className="order-2 flex justify-center lg:order-1">
          <div className="relative flex aspect-square w-full max-w-[34rem] items-center justify-center rounded-full bg-[#f3f3f4]">
            <div className="marketing-card relative flex aspect-square w-[74%] items-center justify-center rounded-full">
              <BrainCircuit className="h-24 w-24 text-black/10 sm:h-28 sm:w-28" />

              <div className="marketing-card absolute right-3 top-8 max-w-[14rem] rounded-[1.25rem] p-4 sm:right-6">
                <div className="flex items-center gap-3">
                  <Check className="h-5 w-5 text-[#0f9d58]" />
                  <div>
                    <div className="text-[0.65rem] font-semibold uppercase tracking-[0.24em] text-[#777777]">
                      Beat Grid
                    </div>
                    <div className="text-sm font-semibold text-black">Perfectly synced</div>
                  </div>
                </div>
              </div>

              <div className="marketing-card absolute -left-2 bottom-10 max-w-[15rem] rounded-[1.25rem] p-4 sm:left-2">
                <div className="flex items-center gap-3">
                  <Blend className="h-5 w-5 text-[#d93025]" />
                  <div>
                    <div className="text-[0.65rem] font-semibold uppercase tracking-[0.24em] text-[#777777]">
                      EQ Balance
                    </div>
                    <div className="text-sm font-semibold text-black">Low frequency clash</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="order-1 space-y-8 lg:order-2">
          <h2 className="marketing-display text-4xl font-extrabold leading-tight text-black sm:text-5xl">
            Get real-time feedback while you mix and improve your skills naturally.
          </h2>

          <div className="space-y-5">
            {[
              "Detects timing and rhythm issues across tracks.",
              "Identifies rough transitions and EQ clashes instantly.",
              "Suggests corrections while the mix is still live.",
            ].map((item) => (
              <div key={item} className="flex items-start gap-4">
                <div className="mt-1 flex h-7 w-7 items-center justify-center rounded-full bg-black text-white">
                  <Check className="h-4 w-4" />
                </div>
                <p className="text-lg leading-8 text-[#1a1c1c]">{item}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

export function WorkflowSection() {
  return (
    <section id="methodology" className="bg-black py-20 text-white sm:py-24">
      <div className="marketing-container grid gap-12 px-4 sm:px-6 md:grid-cols-3 md:gap-10">
        {workflowSteps.map((step) => (
          <article key={step.step} className="space-y-5">
            <div className="text-5xl font-extrabold tracking-tight text-white/20">{step.step}</div>
            <h3 className="marketing-display text-2xl font-bold leading-tight">{step.title}</h3>
            <p className="text-base leading-7 text-white/62">{step.description}</p>
          </article>
        ))}
      </div>
    </section>
  );
}

export function ShowcaseSection() {
  return (
    <section id="showcase" className="marketing-container px-4 py-20 sm:px-6 sm:py-28">
      <div className="grid gap-10 lg:grid-cols-[1fr_1fr] lg:gap-16">
        <article className="space-y-8">
          <div className="space-y-4">
            <span className="text-xs font-semibold uppercase tracking-[0.3em] text-[#5e5e5e]">
              Performance Tools
            </span>
            <h2 className="marketing-display text-4xl font-extrabold tracking-tight text-black">
              Built for the hands-on part of practice.
            </h2>
          </div>

          <div className="space-y-4">
            {performanceTools.map((item) => (
              <div key={item} className="marketing-card flex items-center gap-4 rounded-[1.35rem] px-5 py-5">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#f3f3f4] text-black">
                  <Layers3 className="h-5 w-5" />
                </div>
                <div>
                  <div className="text-lg font-semibold text-black">{item}</div>
                  <div className="text-sm text-[#474747]">
                    Fast control for repetition, correction, and cleaner transitions.
                  </div>
                </div>
              </div>
            ))}
          </div>
        </article>

        <article className="rounded-[2rem] bg-[#f3f3f4] p-8 sm:p-10">
          <div className="space-y-4">
            <span className="text-xs font-semibold uppercase tracking-[0.3em] text-[#5e5e5e]">
              Library and Track Control
            </span>
            <h2 className="marketing-display text-4xl font-extrabold tracking-tight text-black">
              The browsing workflow stays simple.
            </h2>
          </div>

          <div className="mt-8 space-y-4">
            {libraryTools.map((item, index) => (
              <div key={item} className="marketing-card rounded-[1.35rem] px-5 py-5">
                <div className="flex items-start gap-4">
                  <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#f3f3f4] text-black">
                    {index === 0 ? <LibraryBig className="h-5 w-5" /> : <ListMusic className="h-5 w-5" />}
                  </div>
                  <div>
                    <div className="text-lg font-semibold text-black">{item}</div>
                    <div className="mt-1 text-sm leading-6 text-[#474747]">
                      Keep library actions clear and separate from the live deck interface.
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </article>
      </div>
    </section>
  );
}

export function PlatformSection() {
  return (
    <section className="marketing-container px-4 pb-8 sm:px-6 sm:pb-12">
      <div className="rounded-[2rem] bg-[#e8e8e8] px-8 py-14 text-center sm:px-12 sm:py-20">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-white text-black shadow-[0_20px_40px_rgba(0,0,0,0.04)]">
          <Sparkles className="h-7 w-7" />
        </div>
        <h2 className="marketing-display mx-auto mt-8 max-w-3xl text-4xl font-extrabold tracking-tight text-black sm:text-5xl">
          Works in browser and desktop app.
        </h2>
        <p className="mx-auto mt-6 max-w-2xl text-lg leading-8 text-[#474747]">
          The landing experience is responsive and editorial, while the session workspace
          continues to run in its existing browser and Electron routes.
        </p>
      </div>
    </section>
  );
}

interface ClosingCtaSectionProps {
  onStartMixing: () => void;
  onViewPricing: () => void;
}

export function ClosingCtaSection({ onStartMixing, onViewPricing }: ClosingCtaSectionProps) {
  return (
    <section className="marketing-container px-4 py-20 text-center sm:px-6 sm:py-28">
      <h2 className="marketing-display text-5xl font-black tracking-tight text-black sm:text-6xl xl:text-[5.5rem]">
        Start DJing now.
      </h2>
      <p className="mx-auto mt-6 max-w-2xl text-lg leading-8 text-[#474747] sm:text-xl">
        Move from the new marketing shell into the same DJ session application when you are ready to practice.
      </p>
      <div className="mt-10 flex flex-col items-center justify-center gap-3 sm:flex-row">
        <button
          type="button"
          onClick={onStartMixing}
          className="marketing-signature rounded-full px-7 py-4 text-base font-semibold tracking-tight"
        >
          Start Mixing Now
        </button>
        <button
          type="button"
          onClick={onViewPricing}
          className="rounded-full bg-[#e8e8e8] px-7 py-4 text-base font-semibold text-[#1a1c1c] transition-colors hover:bg-[#e2e2e2]"
        >
          Explore Pricing
        </button>
      </div>
    </section>
  );
}
