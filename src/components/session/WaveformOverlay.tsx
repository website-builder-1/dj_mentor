import { memo, useEffect, useMemo, useRef } from 'react';

import { DeckId, WaveformBands } from '@/lib/audioEngine';
import { useDjSessionStore } from '@/store/useDjSessionStore';

import { clamp, getWaveformViewport, WaveformDisplayMode } from './waveformViewport';

interface WaveformOverlayProps {
  deck: DeckId;
  currentTime: number;
  duration: number;
  bpm: number;
  waveformPeaks: Float32Array | null;
  waveformBands: WaveformBands | null;
  waveformZoom: number;
  waveformOffset: number;
  displayMode?: WaveformDisplayMode;
  compact?: boolean;
  showSyncBadge?: boolean;
}

const LOW_COLOR = [239, 68, 68] as const;
const MID_COLOR = [250, 204, 21] as const;
const HIGH_COLOR = [59, 130, 246] as const;
const PHRASE_BEATS = 16;
const EMPTY_BEATS: number[] = [];

function mixBandColor(low: number, mid: number, high: number) {
  const total = Math.max(low + mid + high, 0.0001);
  const normalizedLow = low / total;
  const normalizedMid = mid / total;
  const normalizedHigh = high / total;

  const red = Math.round(LOW_COLOR[0] * normalizedLow + MID_COLOR[0] * normalizedMid + HIGH_COLOR[0] * normalizedHigh);
  const green = Math.round(LOW_COLOR[1] * normalizedLow + MID_COLOR[1] * normalizedMid + HIGH_COLOR[1] * normalizedHigh);
  const blue = Math.round(LOW_COLOR[2] * normalizedLow + MID_COLOR[2] * normalizedMid + HIGH_COLOR[2] * normalizedHigh);

  return { red, green, blue };
}

function getPhaseDelta(a: number, b: number) {
  const rawDelta = Math.abs(a - b);
  return Math.min(rawDelta, 1 - rawDelta);
}

function getSyncState({
  deckBeatPhase,
  otherBeatPhase,
  deckPlaying,
  otherPlaying,
  hasOtherTrack,
}: {
  deckBeatPhase: number;
  otherBeatPhase: number;
  deckPlaying: boolean;
  otherPlaying: boolean;
  hasOtherTrack: boolean;
}) {
  if (!hasOtherTrack || !deckPlaying || !otherPlaying) {
    return {
      label: 'Free',
      tone: 'neutral' as const,
      markerColor: 'rgba(255,255,255,0.5)',
    };
  }

  const delta = getPhaseDelta(deckBeatPhase, otherBeatPhase);
  if (delta <= 0.05) {
    return {
      label: 'Locked',
      tone: 'locked' as const,
      markerColor: 'rgba(74,222,128,0.92)',
    };
  }
  if (delta <= 0.12) {
    return {
      label: 'Tight',
      tone: 'warning' as const,
      markerColor: 'rgba(250,204,21,0.92)',
    };
  }
  return {
    label: 'Off Beat',
    tone: 'off' as const,
    markerColor: 'rgba(248,113,113,0.92)',
  };
}

function buildVisibleBeats({
  beats,
  duration,
  bpm,
  startTime,
  endTime,
}: {
  beats: number[];
  duration: number;
  bpm: number;
  startTime: number;
  endTime: number;
}) {
  if (beats.length > 0) {
    const visible: Array<{ time: number; index: number }> = [];
    for (let index = 0; index < beats.length; index += 1) {
      const beatTime = beats[index];
      if (beatTime < startTime) {
        continue;
      }
      if (beatTime > endTime) {
        break;
      }
      visible.push({ time: beatTime, index });
    }
    return visible;
  }

  if (!Number.isFinite(duration) || duration <= 0 || !Number.isFinite(bpm) || bpm <= 0) {
    return [];
  }

  const beatDuration = 60 / bpm;
  const startIndex = Math.max(0, Math.floor(startTime / beatDuration));
  const endIndex = Math.ceil(endTime / beatDuration);
  const visible: Array<{ time: number; index: number }> = [];
  for (let index = startIndex; index <= endIndex; index += 1) {
    const beatTime = index * beatDuration;
    if (beatTime < startTime || beatTime > endTime) {
      continue;
    }
    visible.push({ time: beatTime, index });
  }
  return visible;
}

export const WaveformOverlay = memo(({
  deck,
  currentTime,
  duration,
  bpm,
  waveformPeaks,
  waveformBands,
  waveformZoom,
  waveformOffset,
  displayMode = 'overview',
  compact = false,
  showSyncBadge = false,
}: WaveformOverlayProps) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const activeTrackId = useDjSessionStore((state) => state.session.activeTrackIds[deck]);
  const beats = useDjSessionStore((state) => {
    if (!activeTrackId) {
      return EMPTY_BEATS;
    }
    return state.libraryTracks.find((track) => track.id === activeTrackId)?.beats ?? EMPTY_BEATS;
  });
  const deckBeatPhase = useDjSessionStore((state) => (deck === 'A' ? state.deckA.beatPhase : state.deckB.beatPhase));
  const otherBeatPhase = useDjSessionStore((state) => (deck === 'A' ? state.deckB.beatPhase : state.deckA.beatPhase));
  const deckPlaying = useDjSessionStore((state) => (deck === 'A' ? state.deckA.playing : state.deckB.playing));
  const otherPlaying = useDjSessionStore((state) => (deck === 'A' ? state.deckB.playing : state.deckA.playing));
  const hasOtherTrack = useDjSessionStore((state) => Boolean(state.session.activeTrackIds[deck === 'A' ? 'B' : 'A']));

  const syncData = useMemo(() => ({
    beats,
    deckBeatPhase,
    otherBeatPhase,
    deckPlaying,
    otherPlaying,
    hasOtherTrack,
  }), [beats, deckBeatPhase, otherBeatPhase, deckPlaying, otherPlaying, hasOtherTrack]);

  const syncState = useMemo(() => getSyncState(syncData), [syncData]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }

    const draw = () => {
      const context = canvas.getContext('2d');
      if (!context) {
        return;
      }

      const rect = canvas.getBoundingClientRect();
      const width = Math.max(Math.round(rect.width), 1);
      const height = Math.max(Math.round(rect.height), 1);
      const dpr = window.devicePixelRatio || 1;

      if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
      }

      context.setTransform(1, 0, 0, 1, 0, 0);
      context.scale(dpr, dpr);
      context.clearRect(0, 0, width, height);

      if (duration <= 0) {
        return;
      }

      const viewport = getWaveformViewport({
        duration,
        currentTime,
        bpm,
        waveformZoom,
        waveformOffset,
        displayMode,
      });

      if (viewport.visibleWindowSeconds <= 0) {
        return;
      }

      const visibleBeats = buildVisibleBeats({
        beats: syncData.beats,
        duration,
        bpm,
        startTime: viewport.startTime,
        endTime: viewport.endTime,
      });

      const timeToX = (time: number) => ((time - viewport.startTime) / viewport.visibleWindowSeconds) * width;

      const waveformMid = height / 2;
      const waveformHeight = compact ? height * 0.74 : height * 0.8;

      if (waveformPeaks && waveformBands) {
        const sampleCount = waveformPeaks.length;
        const sampleMaxIndex = Math.max(sampleCount - 1, 0);
        const visibleStartIndex = clamp(Math.floor((viewport.startTime / duration) * sampleMaxIndex), 0, sampleMaxIndex);
        const visibleEndIndex = clamp(Math.ceil((viewport.endTime / duration) * sampleMaxIndex), visibleStartIndex, sampleMaxIndex);
        const visibleSamples = Math.max(visibleEndIndex - visibleStartIndex + 1, 1);
        const sliceWidth = clamp(width / visibleSamples * 1.45, 1, compact ? 3 : 4);

        for (let index = visibleStartIndex; index <= visibleEndIndex; index += 1) {
          const sampleTime = sampleMaxIndex > 0 ? (index / sampleMaxIndex) * duration : 0;
          const x = timeToX(sampleTime);
          const amplitude = clamp(Math.abs(waveformPeaks[index] ?? 0), 0, 1);
          const low = clamp(waveformBands.low[index] ?? 0, 0, 1);
          const mid = clamp(waveformBands.mid[index] ?? 0, 0, 1);
          const high = clamp(waveformBands.high[index] ?? 0, 0, 1);
          const mixedColor = mixBandColor(low, mid, high);
          const alpha = compact ? 0.12 + amplitude * 0.12 : 0.16 + amplitude * 0.16;
          const barHeight = Math.max(4, amplitude * waveformHeight);

          context.fillStyle = `rgba(${mixedColor.red}, ${mixedColor.green}, ${mixedColor.blue}, ${alpha.toFixed(3)})`;
          context.fillRect(x - sliceWidth / 2, waveformMid - barHeight / 2, sliceWidth, barHeight);
        }
      }

      visibleBeats.forEach(({ time, index }) => {
        const x = timeToX(time);
        const isBarStart = index % 4 === 0;
        const isPhrase = index % PHRASE_BEATS === 0;

        context.save();
        context.beginPath();
        context.moveTo(x, isPhrase ? 0 : compact ? 8 : 14);
        context.lineTo(x, height);
        context.lineWidth = isPhrase ? 2 : isBarStart ? 1.4 : 1;
        context.strokeStyle = isPhrase
          ? 'rgba(255,255,255,0.34)'
          : isBarStart
            ? 'rgba(255,255,255,0.18)'
            : 'rgba(255,255,255,0.08)';
        context.stroke();
        context.restore();

        if (!compact && isPhrase) {
          context.fillStyle = 'rgba(255,255,255,0.46)';
          context.font = '10px monospace';
          context.textBaseline = 'top';
          context.fillText(`P${Math.floor(index / PHRASE_BEATS) + 1}`, x + 4, 4);
        }
      });

      if (displayMode === 'live') {
        const markerX = width / 2;
        context.save();
        context.beginPath();
        context.moveTo(markerX, 0);
        context.lineTo(markerX, height);
        context.lineWidth = compact ? 1.5 : 2;
        context.strokeStyle = syncState.markerColor;
        context.shadowColor = syncState.markerColor;
        context.shadowBlur = compact ? 8 : 14;
        context.stroke();
        context.restore();

        context.fillStyle = syncState.markerColor;
        context.fillRect(markerX - 4, 0, 8, compact ? 5 : 7);
      }
    };

    draw();

    if (typeof ResizeObserver === 'undefined') {
      return;
    }

    const resizeObserver = new ResizeObserver(() => draw());
    resizeObserver.observe(canvas);
    return () => {
      resizeObserver.disconnect();
    };
  }, [
    bpm,
    compact,
    currentTime,
    displayMode,
    duration,
    syncData.beats,
    syncState.markerColor,
    waveformBands,
    waveformOffset,
    waveformPeaks,
    waveformZoom,
  ]);

  const syncBadgeClass = syncState.tone === 'locked'
    ? 'border-emerald-400/25 bg-emerald-400/10 text-emerald-200'
    : syncState.tone === 'warning'
      ? 'border-amber-300/25 bg-amber-300/10 text-amber-100'
      : syncState.tone === 'off'
        ? 'border-rose-300/25 bg-rose-300/10 text-rose-100'
        : 'border-white/10 bg-black/25 text-white/60';

  return (
    <>
      <canvas
        ref={canvasRef}
        className="pointer-events-none absolute inset-0 z-[3]"
      />
      {showSyncBadge && syncData.hasOtherTrack && (
        <div className={`pointer-events-none absolute bottom-2 left-1/2 z-[4] -translate-x-1/2 rounded-full border px-2.5 py-1 text-[9px] font-mono uppercase tracking-[0.22em] ${syncBadgeClass}`}>
          {syncState.label}
        </div>
      )}
    </>
  );
});

WaveformOverlay.displayName = 'WaveformOverlay';
