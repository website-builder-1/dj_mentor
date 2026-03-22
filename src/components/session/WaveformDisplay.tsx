import { useEffect, useMemo, useRef } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import { useWavesurfer } from "@wavesurfer/react";
import { Music2 } from "lucide-react";

import { LoopState, WaveformBands } from "@/lib/audioEngine";
import { WaveformOverlay } from "@/components/session/WaveformOverlay";
import { useDjSessionStore } from "@/store/useDjSessionStore";
import { clamp, getLiveWindowSeconds } from "@/components/session/waveformViewport";

interface WaveformDisplayProps {
  deck: "A" | "B";
  waveformPeaks: Float32Array | null;
  waveformBands: WaveformBands | null;
  currentTime: number;
  duration: number;
  playing: boolean;
  bpm: number;
  trackName: string;
  color: "cyan" | "purple";
  hotCues: Array<number | null>;
  loop: LoopState;
  waveformZoom: number;
  waveformOffset: number;
  onZoomChange: (zoom: number) => void;
  onOffsetChange: (offset: number) => void;
  onSeek?: (time: number) => void;
}

function formatTime(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  const remainder = Math.floor(seconds % 60);
  return `${minutes}:${remainder.toString().padStart(2, "0")}`;
}

export const WaveformDisplay = ({
  deck,
  waveformPeaks,
  waveformBands,
  currentTime,
  duration,
  playing,
  bpm,
  trackName,
  color,
  loop,
  waveformZoom,
  waveformOffset,
  onZoomChange,
  onOffsetChange,
  onSeek,
}: WaveformDisplayProps) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{ dragging: boolean; pointerId: number | null }>({ dragging: false, pointerId: null });
  const windowPointerHandlersRef = useRef<{
    move: (event: PointerEvent) => void;
    up: (event: PointerEvent) => void;
  } | null>(null);
  const peaks = useMemo(() => (waveformPeaks ? [waveformPeaks] : undefined), [waveformPeaks]);
  const deckBeatPhase = useDjSessionStore((state) => (deck === "A" ? state.deckA.beatPhase : state.deckB.beatPhase));
  const deckAPhase = useDjSessionStore((state) => state.deckA.beatPhase);
  const deckBPhase = useDjSessionStore((state) => state.deckB.beatPhase);
  const hasFrequencyBands = useMemo(
    () =>
      Boolean(
        waveformBands &&
          waveformBands.low.length > 0 &&
          waveformBands.mid.length > 0 &&
          waveformBands.high.length > 0,
      ),
    [waveformBands],
  );
  const liveWindowSeconds = useMemo(
    () => getLiveWindowSeconds(duration, bpm, waveformZoom),
    [duration, bpm, waveformZoom],
  );
  const playheadColor = deckBeatPhase <= 0.05 || deckBeatPhase >= 0.95
    ? "rgba(74, 222, 128, 0.98)"
    : "rgba(255, 255, 255, 0.94)";
  const phaseDiff = useMemo(() => {
    const delta = Math.abs(deckAPhase - deckBPhase);
    return Math.min(delta, 1 - delta);
  }, [deckAPhase, deckBPhase]);
  const phaseStatus = useMemo(() => {
    if (phaseDiff < 0.05) {
      return { label: "In sync", color: "#22c55e" };
    }
    if (phaseDiff < 0.15) {
      return { label: "Close", color: "#eab308" };
    }
    return { label: "Out of sync", color: "#ef4444" };
  }, [phaseDiff]);
  const phaseFillPercent = useMemo(() => clamp((1 - phaseDiff) * 100, 0, 100), [phaseDiff]);
  const waveColor = hasFrequencyBands
    ? "rgba(148, 163, 184, 0.14)"
    : color === "cyan"
      ? "rgba(84, 230, 255, 0.70)"
      : "rgba(255, 191, 71, 0.70)";
  const progressColor = hasFrequencyBands
    ? "rgba(226, 232, 240, 0.24)"
    : color === "cyan"
      ? "rgba(255, 255, 255, 0.98)"
      : "rgba(255, 239, 205, 0.98)";

  const { wavesurfer, isReady } = useWavesurfer({
    container: containerRef,
    peaks,
    duration,
    height: "auto",
    normalize: true,
    fillParent: true,
    interact: false,
    hideScrollbar: true,
    waveColor,
    progressColor,
    cursorColor: "rgba(255,255,255,0.92)",
    cursorWidth: 2,
    barWidth: 2.1,
    barGap: 1.1,
    barRadius: 2,
    barMinHeight: 4,
    autoScroll: true,
    autoCenter: true,
  });

  const seekFromClientX = (clientX: number) => {
    if (!containerRef.current || !onSeek || duration <= 0) {
      return;
    }
    const rect = containerRef.current.getBoundingClientRect();
    const relative = clamp((clientX - rect.left) / Math.max(rect.width, 1), 0, 1) - 0.5;
    onSeek(clamp(currentTime + relative * liveWindowSeconds, 0, duration));
  };

  useEffect(() => {
    if (!wavesurfer || !isReady || !waveformPeaks || duration <= 0) {
      return;
    }
    const nextTime = clamp(currentTime, 0, duration);
    if (Math.abs(wavesurfer.getCurrentTime() - nextTime) > 0.03) {
      wavesurfer.setTime(nextTime);
    }
  }, [wavesurfer, isReady, waveformPeaks, currentTime, duration]);

  useEffect(() => {
    if (!wavesurfer || !isReady || !waveformPeaks || !containerRef.current || duration <= 0) {
      return;
    }

    const applyViewport = () => {
      if (!containerRef.current) {
        return;
      }
      const width = Math.max(containerRef.current.clientWidth, 1);
      wavesurfer.setOptions({ autoScroll: true, autoCenter: true });
      wavesurfer.zoom(width / Math.max(liveWindowSeconds, 0.001));
    };

    applyViewport();
    const resizeObserver = new ResizeObserver(() => applyViewport());
    resizeObserver.observe(containerRef.current);
    return () => {
      resizeObserver.disconnect();
    };
  }, [wavesurfer, isReady, waveformPeaks, duration, liveWindowSeconds]);

  useEffect(() => {
    return () => {
      const handlers = windowPointerHandlersRef.current;
      if (handlers) {
        window.removeEventListener("pointermove", handlers.move);
        window.removeEventListener("pointerup", handlers.up);
        window.removeEventListener("pointercancel", handlers.up);
        windowPointerHandlersRef.current = null;
      }
      dragStateRef.current = { dragging: false, pointerId: null };
    };
  }, []);

  const beginScrub = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!onSeek || event.pointerType !== "mouse" || duration <= 0) {
      return;
    }

    const target = event.target as HTMLElement | null;
    if (target?.closest("button, input")) {
      return;
    }

    event.preventDefault();
    dragStateRef.current.dragging = true;
    dragStateRef.current.pointerId = event.pointerId;
    seekFromClientX(event.clientX);

    const handleMove = (moveEvent: PointerEvent) => {
      if (!dragStateRef.current.dragging || moveEvent.pointerId !== dragStateRef.current.pointerId) {
        return;
      }
      seekFromClientX(moveEvent.clientX);
    };

    const handleUp = (upEvent: PointerEvent) => {
      if (upEvent.pointerId !== dragStateRef.current.pointerId) {
        return;
      }
      dragStateRef.current.dragging = false;
      dragStateRef.current.pointerId = null;
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
      window.removeEventListener("pointercancel", handleUp);
      windowPointerHandlersRef.current = null;
    };

    windowPointerHandlersRef.current = { move: handleMove, up: handleUp };
    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
    window.addEventListener("pointercancel", handleUp);
  };

  return (
    <div
      className="relative h-full min-h-[150px] overflow-hidden border-b border-white/6 bg-[#090b0f]"
      onPointerDown={beginScrub}
    >
      <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(0,0,0,0.32),rgba(0,0,0,0.05))]" />
      <div ref={containerRef} className="absolute inset-0 z-[1]" />
      <WaveformOverlay
        deck={deck}
        currentTime={currentTime}
        duration={duration}
        bpm={bpm}
        waveformPeaks={waveformPeaks}
        waveformBands={waveformBands}
        waveformZoom={waveformZoom}
        waveformOffset={waveformOffset}
        displayMode="live"
        showSyncBadge={false}
      />
      <div className="waveform-center-playhead absolute inset-y-0 left-1/2 z-[12] w-[2px] -translate-x-1/2" style={{ backgroundColor: playheadColor, boxShadow: `0 0 18px ${playheadColor}` }}>
        <div className="absolute left-1/2 top-0 h-3 w-3 -translate-x-1/2 rounded-b-full" style={{ backgroundColor: playheadColor, boxShadow: `0 0 12px ${playheadColor}` }} />
      </div>

      {!waveformPeaks && (
        <div className="absolute inset-0 z-[3] flex items-center justify-center px-4">
          <div className="flex min-w-[220px] max-w-sm flex-col items-center gap-3 rounded-xl border border-white/8 bg-[#0b0f14]/95 px-6 py-6 text-center shadow-[0_12px_40px_rgba(0,0,0,0.28)]">
            <div className="flex h-12 w-12 items-center justify-center rounded-full border border-white/10 bg-white/[0.04]">
              <Music2 className="h-5 w-5 text-white/55" />
            </div>
            <div>
              <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-white/45">Deck {deck} standby</div>
              <div className="mt-1 text-sm font-medium text-white/72">Load a track to render the waveform.</div>
            </div>
          </div>
        </div>
      )}

      <div className="absolute left-3 top-2 z-10 flex items-center gap-2">
        <span className={`text-[10px] font-mono font-bold tracking-[0.24em] ${color === "cyan" ? "text-neon-cyan" : "text-accent"} opacity-80`}>
          DECK {deck}
        </span>
        {trackName && <span className="max-w-[260px] truncate text-[10px] font-mono uppercase text-white/45">{trackName}</span>}
      </div>
      <div className="absolute right-3 top-2 z-10 flex items-center gap-3">
        {bpm > 0 && <span className="text-[10px] font-mono tabular-nums text-neon-green">{bpm} BPM</span>}
        {duration > 0 && (
          <span className="text-[10px] font-mono tabular-nums text-white/55">
            {formatTime(currentTime)} / {formatTime(duration)}
          </span>
        )}
      </div>
      {playing && (
        <div className="absolute bottom-2 left-3 z-10 flex items-center gap-1">
          <span className="h-1.5 w-1.5 rounded-full bg-primary animate-pulse-glow" />
          <span className="text-[9px] font-mono uppercase tracking-[0.18em] text-primary">Playing</span>
        </div>
      )}
      {loop.active && (
        <div className="absolute bottom-2 right-3 z-10 text-[9px] font-mono uppercase tracking-[0.18em] text-accent">
          LOOP {loop.beats >= 1 ? `${loop.beats}` : `${loop.beats.toFixed(2)}`} BEATS
        </div>
      )}
      <div className="absolute bottom-2 left-24 z-10 flex items-center gap-1 rounded-sm border border-white/6 bg-black/30 px-1.5 py-1">
        <button
          onClick={() => onZoomChange(Math.max(1, waveformZoom / 2))}
          className="rounded border border-white/10 bg-black/35 px-1.5 text-[9px] font-mono text-white/55"
        >
          -
        </button>
        <span className="text-[9px] font-mono text-white/55">{waveformZoom.toFixed(1)}x</span>
        <button
          onClick={() => onZoomChange(Math.min(16, waveformZoom * 2))}
          className="rounded border border-white/10 bg-black/35 px-1.5 text-[9px] font-mono text-white/55"
        >
          +
        </button>
      </div>
      {deck === "A" && (
        <div className="waveform-phase-indicator absolute right-3 top-1/2 z-[13] -translate-y-1/2 rounded-md border border-white/8 bg-black/45 px-2 py-1.5 backdrop-blur-sm">
          <div className="text-[8px] font-mono uppercase tracking-[0.18em] text-white/55">{phaseStatus.label}</div>
          <div className="mt-1 h-1.5 w-24 overflow-hidden rounded-full bg-white/8">
            <div
              className="h-full rounded-full transition-[width] duration-150 ease-out"
              style={{ width: `${phaseFillPercent}%`, backgroundColor: phaseStatus.color }}
            />
          </div>
        </div>
      )}
      <input
        type="range"
        min={0}
        max={100}
        step={1}
        value={waveformOffset * 100}
        onChange={(event) => onOffsetChange(Number(event.target.value) / 100)}
        className="sr-only"
      />
    </div>
  );
};
