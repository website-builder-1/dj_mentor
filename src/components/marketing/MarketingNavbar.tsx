import { useNavigate } from "react-router-dom";

import { cn } from "@/lib/utils";

type MarketingNavItem = {
  label: string;
  to?: string;
  scrollTo?: string;
  active?: boolean;
};

interface MarketingNavbarProps {
  items: MarketingNavItem[];
  onScrollTo?: (sectionId: string) => void;
}

export function MarketingNavbar({ items, onScrollTo }: MarketingNavbarProps) {
  const navigate = useNavigate();

  const handleItemClick = (item: MarketingNavItem) => {
    if (item.scrollTo && onScrollTo) {
      onScrollTo(item.scrollTo);
      return;
    }

    if (item.scrollTo) {
      navigate("/", { state: { scrollTo: item.scrollTo } });
      return;
    }

    if (item.to) {
      navigate(item.to);
    }
  };

  return (
    <nav className="marketing-glass-nav fixed inset-x-0 top-0 z-50">
      <div className="marketing-container flex items-center justify-between gap-4 px-4 py-5 sm:px-6">
        <button
          type="button"
          onClick={() => navigate("/")}
          className="marketing-display text-left text-xl font-extrabold text-black sm:text-2xl"
        >
          DJ Mentor
        </button>

        <div className="hidden items-center gap-8 md:flex">
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => handleItemClick(item)}
              className={cn(
                "text-sm font-medium tracking-tight transition-colors duration-200",
                item.active ? "text-black" : "text-[#5e5e5e] hover:text-black",
              )}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate("/learn")}
            className="rounded-full bg-[#e8e8e8] px-4 py-2 text-sm font-semibold text-[#1a1c1c] transition-colors hover:bg-[#e2e2e2] sm:px-5"
          >
            Learn
          </button>
          <button
            type="button"
            onClick={() => navigate("/vault")}
            className="rounded-full bg-[#e8e8e8] px-4 py-2 text-sm font-semibold text-[#1a1c1c] transition-colors hover:bg-[#e2e2e2] sm:px-5"
          >
            Vault
          </button>
          <button
            type="button"
            onClick={() => navigate("/pricing")}
            className="rounded-full bg-[#e8e8e8] px-4 py-2 text-sm font-semibold text-[#1a1c1c] transition-colors hover:bg-[#e2e2e2] sm:px-5"
          >
            Pricing
          </button>
          <button
            type="button"
            onClick={() => navigate("/download")}
            className="rounded-full bg-[#e8e8e8] px-4 py-2 text-sm font-semibold text-[#1a1c1c] transition-colors hover:bg-[#e2e2e2] sm:px-5"
          >
            Download
          </button>
          <button
            type="button"
            onClick={() => navigate("/session")}
            className="marketing-signature rounded-full px-5 py-2.5 text-sm font-semibold tracking-tight sm:px-6"
          >
            Start Mixing
          </button>
        </div>
      </div>
    </nav>
  );
}
