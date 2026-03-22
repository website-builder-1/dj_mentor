import { useEffect, useMemo, useState } from 'react';
import { Flame, Repeat2 } from 'lucide-react';

import { getLevelProgress } from '@/lib/xpSystem';

type HudCorner = 'bottom-left' | 'bottom-right' | 'top-left' | 'top-right';

const HUD_CORNER_STORAGE_KEY = 'dj-hud-corner';
const HUD_CORNERS: HudCorner[] = ['bottom-left', 'bottom-right', 'top-right', 'top-left'];
const HUD_POSITIONS: Record<HudCorner, string> = {
  'bottom-left': 'bottom-20 left-3',
  'bottom-right': 'bottom-20 right-3',
  'top-left': 'left-3 top-12',
  'top-right': 'right-3 top-12',
};

interface GamificationHudProps {
  gamification: {
    totalXP: number;
    sessionXP: number;
    level: number;
    levelTitle: string;
    nextLevelXP: number;
  };
  streak: number;
}

export const GamificationHud = ({ gamification, streak }: GamificationHudProps) => {
  const [corner, setCorner] = useState<HudCorner>(() => {
    if (typeof window === 'undefined') {
      return 'bottom-left';
    }
    try {
      const stored = window.localStorage.getItem(HUD_CORNER_STORAGE_KEY);
      return stored === 'bottom-right' || stored === 'top-left' || stored === 'top-right' ? stored : 'bottom-left';
    } catch {
      return 'bottom-left';
    }
  });
  const hasXP = gamification.totalXP > 0 || gamification.sessionXP > 0;
  const progress = getLevelProgress(gamification.totalXP);
  const xpToNextLevel = Math.max(0, progress.nextLevelXP - gamification.totalXP);
  const progressPercent = Math.round(progress.progress * 100);
  const positionClass = useMemo(() => HUD_POSITIONS[corner], [corner]);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }
    try {
      window.localStorage.setItem(HUD_CORNER_STORAGE_KEY, corner);
    } catch {
      // Ignore persistence failures and keep the live HUD position.
    }
  }, [corner]);

  const cycleCorner = () => {
    setCorner((current) => HUD_CORNERS[(HUD_CORNERS.indexOf(current) + 1) % HUD_CORNERS.length]);
  };

  return (
    <div className={`fixed z-30 w-full max-w-[250px] ${positionClass}`}>
      <div className="rounded-xl border border-white/8 bg-[#0b0f14]/92 px-4 py-3 shadow-[0_18px_40px_rgba(0,0,0,0.34)] backdrop-blur-sm">
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-[10px] font-mono uppercase tracking-[0.2em] text-white/45">Progression</div>
            <div className="mt-1 text-sm font-semibold text-white/88">
              Lv.{gamification.level} {gamification.levelTitle}
            </div>
          </div>
          <div className="flex items-center gap-2">
            {streak > 0 && (
              <div className="flex items-center gap-1 rounded-full border border-amber-400/20 bg-amber-400/10 px-2 py-1 text-[10px] font-mono uppercase tracking-[0.16em] text-amber-200">
                <Flame className="h-3.5 w-3.5" />
                {streak} streak
              </div>
            )}
            <button
              type="button"
              title="Move HUD"
              onClick={cycleCorner}
              className="flex h-7 w-7 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-white/58 transition-colors hover:text-white/88"
            >
              <Repeat2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="mt-3">
          <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-[0.14em] text-white/45">
            <span>{progressPercent}% to next level</span>
            <span>{xpToNextLevel} XP left</span>
          </div>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full bg-[linear-gradient(90deg,#22c55e_0%,#f59e0b_100%)] transition-[width] duration-300 ease-out"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>

        <div className="mt-3 text-[11px] font-mono text-emerald-300">
          {hasXP ? `+${gamification.sessionXP} XP this session` : 'Start mixing to earn XP'}
        </div>
      </div>
    </div>
  );
};
