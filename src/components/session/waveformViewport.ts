export type WaveformDisplayMode = 'overview' | 'live';

export function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

export function getLiveWindowSeconds(duration: number, bpm: number, waveformZoom: number) {
  const beatDuration = bpm > 0 ? 60 / bpm : 0;
  if (beatDuration > 0) {
    return clamp((32 * beatDuration) / Math.max(waveformZoom, 1), 6, 24);
  }
  return clamp(duration * (0.08 / Math.max(waveformZoom, 1)), 6, 24);
}

export function getWaveformViewport({
  duration,
  currentTime,
  bpm,
  waveformZoom,
  waveformOffset,
  displayMode,
}: {
  duration: number;
  currentTime: number;
  bpm: number;
  waveformZoom: number;
  waveformOffset: number;
  displayMode: WaveformDisplayMode;
}) {
  if (!Number.isFinite(duration) || duration <= 0) {
    return {
      startTime: 0,
      endTime: 0,
      visibleWindowSeconds: 0,
    };
  }

  if (displayMode === 'live') {
    const visibleWindowSeconds = getLiveWindowSeconds(duration, bpm, waveformZoom);
    const maxStart = Math.max(0, duration - visibleWindowSeconds);
    const startTime = clamp(currentTime - visibleWindowSeconds / 2, 0, maxStart);
    return {
      startTime,
      endTime: Math.min(duration, startTime + visibleWindowSeconds),
      visibleWindowSeconds,
    };
  }

  const visibleWindowSeconds = duration / Math.max(waveformZoom, 1);
  const maxOffsetSeconds = Math.max(0, duration - visibleWindowSeconds);
  const startTime = waveformOffset * maxOffsetSeconds;
  return {
    startTime,
    endTime: Math.min(duration, startTime + visibleWindowSeconds),
    visibleWindowSeconds,
  };
}
