import { useNavigate } from "react-router-dom";

interface MarketingFooterProps {
  onScrollTo?: (sectionId: string) => void;
}

export function MarketingFooter({ onScrollTo }: MarketingFooterProps) {
  const navigate = useNavigate();

  return (
    <footer className="bg-[#f3f3f4] py-16 sm:py-20">
      <div className="marketing-container grid gap-10 px-4 sm:grid-cols-[1.4fr_1fr_1fr] sm:px-6">
        <div className="space-y-4">
          <div className="marketing-display text-xl font-bold text-black">DJ Mentor</div>
          <p className="max-w-md text-sm leading-6 text-[#5e5e5e]">
            Real-time DJ coaching for practice sessions, controller workflows, and
            performance review.
          </p>
          <p className="text-xs uppercase tracking-[0.24em] text-[#777777]">
            Marketing pages and DJ application remain separate by design.
          </p>
        </div>

        <div className="space-y-4">
          <div className="text-sm font-semibold text-black">Navigate</div>
          <div className="flex flex-col gap-3 text-sm text-[#5e5e5e]">
            <button type="button" onClick={() => navigate("/")} className="text-left transition-colors hover:text-black">
              Home
            </button>
            <button type="button" onClick={() => navigate("/pricing")} className="text-left transition-colors hover:text-black">
              Pricing
            </button>
            <button type="button" onClick={() => navigate("/learn")} className="text-left transition-colors hover:text-black">
              Learn
            </button>
            <button type="button" onClick={() => navigate("/download")} className="text-left transition-colors hover:text-black">
              Download
            </button>
            <button type="button" onClick={() => navigate("/session")} className="text-left transition-colors hover:text-black">
              Start Mixing
            </button>
          </div>
        </div>

        <div className="space-y-4">
          <div className="text-sm font-semibold text-black">Explore</div>
          <div className="flex flex-col gap-3 text-sm text-[#5e5e5e]">
            <button
              type="button"
              onClick={() => (onScrollTo ? onScrollTo("features") : navigate("/", { state: { scrollTo: "features" } }))}
              className="text-left transition-colors hover:text-black"
            >
              Features
            </button>
            <button
              type="button"
              onClick={() => navigate("/learn")}
              className="text-left transition-colors hover:text-black"
            >
              Lessons
            </button>
            <button
              type="button"
              onClick={() => navigate("/download")}
              className="text-left transition-colors hover:text-black"
            >
              Downloads
            </button>
            <button
              type="button"
              onClick={() => navigate("/session")}
              className="text-left transition-colors hover:text-black"
            >
              Launch Session
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
}
