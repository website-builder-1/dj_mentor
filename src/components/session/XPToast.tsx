import { useEffect, useMemo, useRef, useState } from 'react';

import { XPEvent } from '@/lib/xpSystem';

interface VisibleXPToast extends XPEvent {
  exiting: boolean;
}

interface XPToastProps {
  events: XPEvent[];
}

const MAX_VISIBLE_TOASTS = 3;
const MAX_NEW_EVENTS_PER_TICK = 8;

export const XPToast = ({ events }: XPToastProps) => {
  const [visible, setVisible] = useState<VisibleXPToast[]>([]);
  const seenIdsRef = useRef<Set<string>>(new Set());
  const timeoutIdsRef = useRef<number[]>([]);

  const nextEvents = useMemo(
    () => events.filter((event) => event.id && !seenIdsRef.current.has(event.id)),
    [events],
  );

  useEffect(() => {
    return () => {
      timeoutIdsRef.current.forEach((id) => window.clearTimeout(id));
      timeoutIdsRef.current = [];
    };
  }, []);

  useEffect(() => {
    if (nextEvents.length === 0) {
      return;
    }

    const toProcess = nextEvents.slice(0, MAX_NEW_EVENTS_PER_TICK);

    toProcess.forEach((event) => {
      if (event.id) {
        seenIdsRef.current.add(event.id);
      }

      setVisible((current) => [{ ...event, exiting: false }, ...current].slice(0, MAX_VISIBLE_TOASTS));

      const exitId = window.setTimeout(() => {
        timeoutIdsRef.current = timeoutIdsRef.current.filter((id) => id !== exitId);
        setVisible((current) =>
          current.map((entry) => (entry.id === event.id ? { ...entry, exiting: true } : entry)),
        );
      }, 2200);

      const removeId = window.setTimeout(() => {
        timeoutIdsRef.current = timeoutIdsRef.current.filter((id) => id !== removeId);
        setVisible((current) => current.filter((entry) => entry.id !== event.id));
      }, 2600);

      timeoutIdsRef.current.push(exitId, removeId);
    });
  }, [nextEvents]);

  if (visible.length === 0) {
    return null;
  }

  return (
    <div className="pointer-events-none fixed bottom-28 right-4 z-40 flex w-80 flex-col gap-2">
      {visible.map((event) => (
        <div
          key={event.id}
          className={`rounded-xl border border-amber-400/30 bg-[#221606]/95 px-4 py-3 shadow-[0_14px_30px_rgba(0,0,0,0.32)] backdrop-blur-sm transition-all duration-300 ${
            event.exiting ? 'translate-y-2 opacity-0' : 'translate-y-0 opacity-100 animate-slide-up'
          }`}
        >
          <div className="text-xs font-mono font-semibold uppercase tracking-[0.14em] text-amber-200">
            {event.emoji} +{event.xp} XP
          </div>
          <div className="mt-1 text-sm font-medium text-amber-50">
            {event.label}
          </div>
        </div>
      ))}
    </div>
  );
};
