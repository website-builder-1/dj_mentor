import { useEffect, useMemo, useRef } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import { useWavesurfer } from "@wavesurfer/react";
import { Music2 } from "lucide-react";

import { LoopState, WaveformBands } from "@/lib/audioEngine";
import { WaveformOverlay } from "@/components/session/WaveformOverlay";
import { useDjSessionStore } from "@/store/useDjSessionStore";
import { clamp, getLiveWindowSeconds } from "@/components/session/waveformViewport";

interface SeekableWaveformProps {
  deck: "A" | "B";
  waveformPeaks: Float32Array | null;
  waveformBands: WaveformBands | null;
  currentTime: number;
  duration: number;
  bpm: number;
  trackName: string;
  color: "cyan" | "purple";
  hotCues: Array<number | null>;
  loop: LoopState;
  waveformZoom: number;
  waveformOffset: number;
  compact?: boolean;
  displayMode?: "overview" | "live";
  onSeek?: (time: number) => void;
}

function formatTime(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  const remainder = Math.floor(seconds % 60);
  return `${minutes}:${remainder.toString().padStart(2, "0")}`;
}

export const SeekableWaveform = ({
  deck,
  waveformPeaks,
  waveformBands,
  currentTime,
  duration,
  bpm,
  trackName,
  color,
  waveformZoom,
  waveformOffset,
  compact = false,
  displayMode = "overview",
  onSeek,
}: SeekableWaveformProps) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{ dragging: boolean; pointerId: number | null }>({ dragging: false, pointerId: null });
  const windowPointerHandlersRef = useRef<{
    move: (event: PointerEvent) => void;
    up: (event: PointerEvent) => void;
  } | null>(null);
  const heightClass = compact ? "h-14" : "h-28";
  const accentClass = color === "cyan" ? "text-neon-cyan" : "text-accent";
  const progress = duration > 0 ? clamp(currentTime / duration, 0, 1) : 0;
  const peaks = useMemo(() => (waveformPeaks ? [waveformPeaks] : undefined), [waveformPeaks]);
  const liveMode = displayMode === "live";
  const deckBeatPhase = useDjSessionStore((state) => (deck === "A" ? state.deckA.beatPhase : state.deckB.beatPhase));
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
  const waveColor = hasFrequencyBands
    ? "rgba(148, 163, 184, 0.14)"
    : color === "cyan"
      ? "rgba(84, 230, 255, 0.68)"
      : "rgba(255, 191, 71, 0.68)";
  const progressColor = hasFrequencyBands
    ? "rgba(226, 232, 240, 0.22)"
    : color === "cyan"
      ? "rgba(255, 255, 255, 0.96)"
      : "rgba(255, 238, 202, 0.96)";

  const waveOptions = useMemo(() => ({
    container: containerRef,
    peaks,
    duration,
    height: "auto" as const,
    normalize: true,
    fillParent: true,
    interact: false,
    dragToSeek: false,
    hideScrollbar: true,
    waveColor,
    progressColor,
    cursorColor: "rgba(255,255,255,0.92)",
    cursorWidth: compact ? 1 : 2,
    barWidth: compact ? 1.35 : 2.2,
    barGap: compact ? 0.8 : 1.4,
    barRadius: compact ? 1 : 2,
    barMinHeight: compact ? 2 : 4,
    autoScroll: liveMode,
    autoCenter: liveMode,
  }), [compact, duration, liveMode, peaks, progressColor, waveColor]);

  const { wavesurfer, isReady } = useWavesurfer(waveOptions);

  const seekFromClientX = (clientX: number) => {
    if (!containerRef.current || !onSeek || duration <= 0) {
      return;
    }
    const rect = containerRef.current.getBoundingClientRect();
    const ratio = clamp((clientX - rect.left) / Math.max(rect.width, 1), 0, 1);
    if (liveMode) {
      const relative = ratio - 0.5;
      onSeek(clamp(currentTime + relative * liveWindowSeconds, 0, duration));
      return;
    }
    onSeek(ratio * duration);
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
      if (liveMode) {
        const liveWindowSeconds = getLiveWindowSeconds(duration, bpm, waveformZoom);
        wavesurfer.setOptions({ autoScroll: true, autoCenter: true });
        wavesurfer.zoom(width / Math.max(liveWindowSeconds, 0.001));
        return;
      }

      const visibleWindowSeconds = duration / Math.max(waveformZoom, 1);
      wavesurfer.setOptions({ autoScroll: false, autoCenter: false });
      wavesurfer.zoom(width / Math.max(visibleWindowSeconds, 0.001));
      const maxOffsetSeconds = Math.max(0, duration - visibleWindowSeconds);
      wavesurfer.setScrollTime(waveformOffset * maxOffsetSeconds);
    };

    applyViewport();
    const resizeObserver = new ResizeObserver(() => applyViewport());
    resizeObserver.observe(containerRef.current);
    return () => {
      resizeObserver.disconnect();
    };
  }, [wavesurfer, isReady, waveformPeaks, duration, bpm, waveformZoom, waveformOffset, liveMode]);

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

  const beginScrub = (event: ReactPointerEvent<HTMLElement>) => {
    if (!onSeek || event.pointerType !== "mouse" || duration <= 0) {
      return;
    }

    const target = event.target as HTMLElement | null;
    if (event.currentTarget === containerRef.current && target?.closest("button, input")) {
      return;
    }

    event.preventDefault();
    if (event.currentTarget !== containerRef.current) {
      event.stopPropagation();
    }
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
      className={`relative ${heightClass} overflow-hidden bg-dj-surface ${compact ? "rounded-md border border-border/20" : "rounded-lg border border-border/10"}`}
      onPointerDown={beginScrub}
    >
      <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(18,22,28,0.95),rgba(10,13,18,0.96))]" />
      <div ref={containerRef} className="absolute inset-0 z-[2]" />
      <WaveformOverlay
        deck={deck}
        currentTime={currentTime}
        duration={duration}
        bpm={bpm}
        waveformPeaks={waveformPeaks}
        waveformBands={waveformBands}
        waveformZoom={waveformZoom}
        waveformOffset={waveformOffset}
        displayMode={displayMode}
        compact={compact}
        showSyncBadge={!compact}
      />
      {liveMode ? (
        <div
          className="waveform-center-playhead absolute inset-y-0 left-1/2 z-[12] w-[2px] -translate-x-1/2"
          style={{ backgroundColor: playheadColor, boxShadow: `0 0 18px ${playheadColor}` }}
        >
          <div
            className="absolute left-1/2 top-0 h-3 w-3 -translate-x-1/2 rounded-b-full"
            style={{ backgroundColor: playheadColor, boxShadow: `0 0 12px ${playheadColor}` }}
          />
        </div>
      ) : (
        <div className={`absolute left-2 right-2 z-10 h-1 rounded-full bg-white/6 ${compact ? 'top-2' : 'top-8'}`}>
          <div className="absolute inset-y-0 left-0 rounded-full bg-primary/30" style={{ width: `${progress * 100}%` }} />
          {onSeek && duration > 0 && (
            <button
              type="button"
              aria-label={`Seek deck ${deck}`}
              onPointerDown={beginScrub}
              className="absolute top-1/2 h-8 w-8 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/0 bg-transparent cursor-ew-resize"
              style={{ left: `calc(${progress * 100}% )` }}
            >
              <span className="absolute left-1/2 top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/70 bg-primary shadow-[0_0_14px_rgba(34,197,94,0.45)]" />
            </button>
          )}
          {!onSeek && (
            <div
              className="absolute top-1/2 h-2.5 w-2.5 -translate-y-1/2 rounded-full border border-white/70 bg-primary"
              style={{ left: `calc(${progress * 100}% - 5px)` }}
            />
          )}
        </div>
      )}

      {!waveformPeaks && (
        <div className="absolute inset-0 z-[3] flex items-center justify-center px-3">
          <div className={`flex items-center justify-center gap-2 rounded-lg border border-white/8 bg-[#0b0f14]/92 px-4 py-3 text-center ${compact ? 'flex-row' : 'flex-col'}`}>
            <div className="flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-white/[0.04]">
              <Music2 className="h-4 w-4 text-white/50" />
            </div>
            <div className="text-[10px] font-mono text-muted-foreground">
              {trackName ? `Load a track into Deck ${deck}` : `No track for Deck ${deck}`}
            </div>
          </div>
        </div>
      )}

      {!compact && (
        <div className="absolute left-3 top-2 z-10 flex items-center gap-2">
          <span className={`text-[10px] font-mono font-bold tracking-widest ${accentClass} opacity-80`}>
            DECK {deck}
          </span>
          {trackName && <span className="max-w-[220px] truncate text-[10px] font-mono text-muted-foreground">{trackName}</span>}
        </div>
      )}
      {!compact && (
        <div className="absolute right-3 top-2 z-10 flex items-center gap-3">
          {bpm > 0 && <span className="text-[10px] font-mono tabular-nums text-neon-green">{bpm} BPM</span>}
          {duration > 0 && (
            <span className="text-[10px] font-mono tabular-nums text-muted-foreground">
              {formatTime(currentTime)} / {formatTime(duration)}
            </span>
          )}
        </div>
      )}
      {!compact && (
        <div className="absolute bottom-2 left-3 z-10 flex items-center gap-1">
          <span className="h-1.5 w-1.5 rounded-full bg-primary animate-pulse-glow" />
          <span className="text-[9px] font-mono text-primary">{liveMode ? "CENTER PLAYHEAD" : "LIVE WAVE"}</span>
        </div>
      )}
      {!compact && liveMode && (
        <div className="absolute bottom-2 right-3 z-10 text-[9px] font-mono text-muted-foreground">
          Click or drag around the center marker to scrub the track
        </div>
      )}
      {compact && (
        <div className="absolute left-2 top-1 z-10 flex items-center gap-2">
          <span className={`text-[8px] font-mono uppercase tracking-widest ${accentClass} opacity-80`}>
            Deck {deck}
          </span>
          {trackName && <span className="max-w-[160px] truncate text-[8px] font-mono text-muted-foreground">{trackName}</span>}
        </div>
      )}
      {compact && duration > 0 && (
        <div className="absolute right-2 top-1 z-10 text-[8px] font-mono text-muted-foreground tabular-nums">
          {formatTime(currentTime)}
        </div>
      )}
    </div>
  );
};
