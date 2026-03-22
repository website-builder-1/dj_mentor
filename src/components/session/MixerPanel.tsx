import { useCallback, useRef } from 'react';

interface MixerPanelProps {
  crossfader: number;
  onCrossfaderChange: (value: number) => void;
  volumeA: number;
  volumeB: number;
  onVolumeChange: (deck: 'A' | 'B', value: number) => void;
  levelA: number;
  levelB: number;
  peakA: number;
  peakB: number;
  masterOutputLevel: number;
  masterPeakLevel: number;
  masterLevel: number;
  headphoneLevel: number;
  headphoneMix: number;
  onMasterLevelChange: (value: number) => void;
  onHeadphoneLevelChange: (value: number) => void;
  onHeadphoneMixChange: (value: number) => void;
  eqA: { hi: number; mid: number; lo: number; gain: number };
  eqB: { hi: number; mid: number; lo: number; gain: number };
  onEQChange: (deck: 'A' | 'B', band: 'hi' | 'mid' | 'lo' | 'gain', value: number) => void;
  cfxA: number;
  cfxB: number;
  onCFXChange: (deck: 'A' | 'B', value: number) => void;
  headphoneCueA: boolean;
  headphoneCueB: boolean;
  headphoneCueMaster: boolean;
  onHeadphoneCue: (target: 'A' | 'B' | 'master') => void;
  audioDevices: Array<{ deviceId: string; label: string }>;
  masterOutputDeviceId: string;
  cueOutputDeviceId: string;
  sinkSelectionSupported: boolean;
  onMasterOutputDeviceChange: (deviceId: string) => void;
  onCueOutputDeviceChange: (deviceId: string) => void;
  onRefreshAudioOutputs: () => void;
  smartFader: boolean;
  onSmartFaderToggle: () => void;
  onResetCFX: () => void;
}

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

const sectionTitleClass = 'text-[8px] font-mono uppercase tracking-[0.24em] text-muted-foreground/80';

const RotaryKnob = ({
  label,
  value,
  onChange,
  min = 0,
  max = 100,
  accentClass = 'bg-primary',
  aiTarget,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  accentClass?: string;
  aiTarget?: string;
}) => {
  const knobRef = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  const startY = useRef(0);
  const startValue = useRef(value);
  const normalized = (value - min) / (max - min);
  const rotation = normalized * 270 - 135;

  const onDown = useCallback(
    (event: React.MouseEvent) => {
      dragging.current = true;
      startY.current = event.clientY;
      startValue.current = value;
      const onMove = (moveEvent: MouseEvent) => {
        if (!dragging.current) {
          return;
        }
        const delta = (startY.current - moveEvent.clientY) * ((max - min) / 220);
        onChange(clamp(startValue.current + delta, min, max));
      };
      const onUp = () => {
        dragging.current = false;
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
      };
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    },
    [max, min, onChange, value],
  );

  return (
    <div className="flex flex-col items-center gap-0.5">
      <div
        ref={knobRef}
        className="dj-knob relative h-8 w-8"
        data-ai-target={aiTarget}
        onMouseDown={onDown}
        onWheel={(event) => {
          event.preventDefault();
          const delta = event.deltaY > 0 ? -2 : 2;
          onChange(clamp(value + delta, min, max));
        }}
      >
        <div
          className={`absolute left-1/2 top-0.5 h-2.5 w-0.5 -translate-x-1/2 rounded-full ${accentClass} origin-[center_14px]`}
          style={{ transform: `translateX(-50%) rotate(${rotation}deg)` }}
        />
      </div>
      <span className="text-[8px] font-mono uppercase tracking-wider text-muted-foreground">{label}</span>
    </div>
  );
};

const VUMeter = ({ level, peak }: { level: number; peak: number }) => {
  const segments = 16;
  const activeCount = Math.floor((level / 100) * segments);
  const peakIndex = clamp(Math.floor((peak / 100) * segments) - 1, 0, segments - 1);
  return (
    <div className="flex w-3 flex-col-reverse gap-px">
      {Array.from({ length: segments }).map((_, index) => {
        const active = index < activeCount;
        const isRed = index >= 13;
        const isYellow = index >= 10 && index < 13;
        return (
          <div
            key={index}
            className={`h-1 w-full rounded-[1px] transition-colors duration-75 ${
              active ? (isRed ? 'bg-destructive' : isYellow ? 'bg-accent' : 'bg-primary') : 'bg-secondary/40'
            } ${peakIndex === index ? 'ring-1 ring-foreground/80' : ''}`}
          />
        );
      })}
    </div>
  );
};

const VerticalFader = ({
  value,
  onChange,
  height = 120,
  aiTarget,
}: {
  value: number;
  onChange: (value: number) => void;
  height?: number;
  aiTarget?: string;
}) => {
  const trackRef = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);

  const getValueFromY = useCallback(
    (clientY: number) => {
      if (!trackRef.current) {
        return value;
      }
      const rect = trackRef.current.getBoundingClientRect();
      const y = clientY - rect.top;
      return clamp((1 - y / rect.height) * 100, 0, 100);
    },
    [value],
  );

  const onDown = useCallback(
    (event: React.MouseEvent) => {
      dragging.current = true;
      onChange(getValueFromY(event.clientY));
      const onMove = (moveEvent: MouseEvent) => {
        if (!dragging.current) {
          return;
        }
        onChange(getValueFromY(moveEvent.clientY));
      };
      const onUp = () => {
        dragging.current = false;
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
      };
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    },
    [getValueFromY, onChange],
  );

  const thumbY = (1 - value / 100) * (height - 16);

  return (
    <div ref={trackRef} className="relative w-5 cursor-pointer rounded-sm" style={{ height }} onMouseDown={onDown} data-ai-target={aiTarget}>
      <div className="absolute left-1/2 h-full w-1.5 -translate-x-1/2 rounded-full border border-border/30 bg-dj-surface" />
      <div className="absolute bottom-0 left-1/2 w-1.5 -translate-x-1/2 rounded-full bg-primary/40" style={{ height: `${value}%` }} />
      <div
        className="absolute left-1/2 h-4 w-5 -translate-x-1/2 rounded-sm border border-border/60"
        style={{
          top: thumbY,
          background: 'linear-gradient(180deg, hsl(220 12% 30%), hsl(220 12% 18%))',
        }}
      />
    </div>
  );
};

export const MixerPanel = ({
  crossfader,
  onCrossfaderChange,
  volumeA,
  volumeB,
  onVolumeChange,
  levelA,
  levelB,
  peakA,
  peakB,
  masterOutputLevel,
  masterPeakLevel,
  masterLevel,
  headphoneLevel,
  headphoneMix,
  onMasterLevelChange,
  onHeadphoneLevelChange,
  onHeadphoneMixChange,
  eqA,
  eqB,
  onEQChange,
  cfxA,
  cfxB,
  onCFXChange,
  headphoneCueA,
  headphoneCueB,
  headphoneCueMaster,
  onHeadphoneCue,
  audioDevices,
  masterOutputDeviceId,
  cueOutputDeviceId,
  sinkSelectionSupported,
  onMasterOutputDeviceChange,
  onCueOutputDeviceChange,
  onRefreshAudioOutputs,
  smartFader,
  onSmartFaderToggle,
  onResetCFX,
}: MixerPanelProps) => {
  return (
    <div className="mixer-panel flex w-[228px] flex-col gap-3 border-x border-border/20 bg-card px-3 py-3">
      <div className="rounded-md border border-border/20 bg-dj-surface/60 px-3 py-3">
        <div className="mb-3 flex items-center justify-between">
          <span className={sectionTitleClass}>Deck EQ</span>
          <span className="text-[7px] font-mono uppercase tracking-[0.2em] text-muted-foreground/60">Centered Mixer</span>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div className="flex flex-col items-center gap-2">
            <span className="text-[8px] font-mono uppercase tracking-[0.24em] text-neon-cyan">Deck A</span>
            <div className="grid grid-cols-2 gap-x-3 gap-y-2">
              <RotaryKnob label="HI" value={eqA.hi} onChange={(value) => onEQChange('A', 'hi', value)} aiTarget="deck-a-eq-high" />
              <RotaryKnob label="MID" value={eqA.mid} onChange={(value) => onEQChange('A', 'mid', value)} aiTarget="deck-a-eq-mid" />
              <RotaryKnob label="LOW" value={eqA.lo} onChange={(value) => onEQChange('A', 'lo', value)} aiTarget="deck-a-eq-low" />
              <RotaryKnob label="CFX" value={cfxA} onChange={(value) => onCFXChange('A', value)} accentClass="bg-accent" />
            </div>
          </div>
          <div className="flex flex-col items-center gap-2">
            <span className="text-[8px] font-mono uppercase tracking-[0.24em] text-accent">Deck B</span>
            <div className="grid grid-cols-2 gap-x-3 gap-y-2">
              <RotaryKnob label="HI" value={eqB.hi} onChange={(value) => onEQChange('B', 'hi', value)} aiTarget="deck-b-eq-high" />
              <RotaryKnob label="MID" value={eqB.mid} onChange={(value) => onEQChange('B', 'mid', value)} aiTarget="deck-b-eq-mid" />
              <RotaryKnob label="LOW" value={eqB.lo} onChange={(value) => onEQChange('B', 'lo', value)} aiTarget="deck-b-eq-low" />
              <RotaryKnob label="CFX" value={cfxB} onChange={(value) => onCFXChange('B', value)} accentClass="bg-accent" />
            </div>
          </div>
        </div>
      </div>

      <div className="rounded-md border border-border/20 bg-dj-surface/60 px-3 py-3">
        <div className="mb-3">
          <span className={sectionTitleClass}>Monitoring</span>
        </div>
        <div className="grid grid-cols-3 justify-items-center gap-2">
          <RotaryKnob label="MASTER" value={masterLevel} onChange={onMasterLevelChange} />
          <RotaryKnob label="PHONES" value={headphoneLevel} onChange={onHeadphoneLevelChange} />
          <RotaryKnob label="CUE MIX" value={headphoneMix} min={-100} max={100} onChange={onHeadphoneMixChange} accentClass="bg-accent" />
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button
            onClick={onSmartFaderToggle}
            className={`rounded border py-1.5 text-[8px] font-mono font-medium uppercase tracking-[0.2em] transition-colors ${
              smartFader ? 'border-primary/40 bg-primary/20 text-primary' : 'border-border/30 bg-black/20 text-muted-foreground'
            }`}
          >
            Smart Fader
          </button>
          <button
            onClick={onResetCFX}
            className={`rounded border py-1.5 text-[8px] font-mono font-medium uppercase tracking-[0.2em] transition-colors ${
              cfxA !== 50 || cfxB !== 50 ? 'border-accent/40 bg-accent/15 text-accent' : 'border-border/30 bg-black/20 text-muted-foreground'
            }`}
          >
            Reset CFX
          </button>
        </div>
        <div className="mt-3 grid grid-cols-3 gap-1.5">
          <button
            onClick={() => onHeadphoneCue('A')}
            className={`h-6 rounded border px-1.5 text-[8px] font-mono font-bold uppercase tracking-[0.18em] transition-colors ${
              headphoneCueA ? 'border-primary/40 bg-primary/20 text-primary' : 'border-border/30 bg-black/20 text-muted-foreground'
            }`}
          >
            Cue A
          </button>
          <button
            onClick={() => onHeadphoneCue('master')}
            className={`h-6 rounded border px-1.5 text-[8px] font-mono font-bold uppercase tracking-[0.18em] transition-colors ${
              headphoneCueMaster ? 'border-primary/40 bg-primary/20 text-primary' : 'border-border/30 bg-black/20 text-muted-foreground'
            }`}
          >
            Master
          </button>
          <button
            onClick={() => onHeadphoneCue('B')}
            className={`h-6 rounded border px-1.5 text-[8px] font-mono font-bold uppercase tracking-[0.18em] transition-colors ${
              headphoneCueB ? 'border-primary/40 bg-primary/20 text-primary' : 'border-border/30 bg-black/20 text-muted-foreground'
            }`}
          >
            Cue B
          </button>
        </div>
      </div>

      <div className="rounded-md border border-border/20 bg-dj-surface/60 px-3 py-3">
        <div className="mb-3 flex items-center justify-between">
          <span className={sectionTitleClass}>Channel Levels</span>
          <span className="text-[7px] font-mono uppercase tracking-[0.18em] text-muted-foreground/60">Trim + Meter</span>
        </div>
        <div className="grid grid-cols-[20px_1fr_1px_1fr_20px] items-end gap-3">
          <VUMeter level={levelA} peak={peakA} />
          <div className="flex flex-col items-center gap-2">
            <span className="text-[8px] font-mono uppercase tracking-[0.18em] text-neon-cyan">A</span>
            <VerticalFader value={volumeA} onChange={(value) => onVolumeChange('A', value)} height={104} aiTarget="deck-a-volume" />
          </div>
          <div className="h-full w-px bg-border/20" />
          <div className="flex flex-col items-center gap-2">
            <span className="text-[8px] font-mono uppercase tracking-[0.18em] text-accent">B</span>
            <VerticalFader value={volumeB} onChange={(value) => onVolumeChange('B', value)} height={104} aiTarget="deck-b-volume" />
          </div>
          <VUMeter level={levelB} peak={peakB} />
        </div>
      </div>

      <div className="rounded-md border border-border/20 bg-dj-surface/60 px-3 py-2">
        <div className="mb-2 flex items-center justify-between">
          <span className={sectionTitleClass}>Master Meter</span>
          <span className="text-[8px] font-mono tabular-nums text-muted-foreground">{Math.round(masterOutputLevel)}%</span>
        </div>
        <div className="flex items-center gap-px">
          {Array.from({ length: 20 }).map((_, index) => {
            const active = index < Math.floor((masterOutputLevel / 100) * 20);
            const peak = index === clamp(Math.floor((masterPeakLevel / 100) * 20) - 1, 0, 19);
            return (
              <div
                key={index}
                className={`h-2.5 flex-1 rounded-[1px] ${
                  active ? (index > 16 ? 'bg-destructive' : index > 12 ? 'bg-accent' : 'bg-primary') : 'bg-secondary/50'
                } ${peak ? 'ring-1 ring-foreground/80' : ''}`}
              />
            );
          })}
        </div>
      </div>

      <div className="rounded-md border border-border/20 bg-dj-surface/60 px-3 py-3">
        <div className="mb-2 flex items-center justify-between">
          <span className={sectionTitleClass}>Crossfader</span>
          <span className="text-[8px] font-mono tabular-nums text-muted-foreground">{Math.round(crossfader)}</span>
        </div>
        <input
          type="range"
          min={0}
          max={100}
          step={1}
          value={crossfader}
          onChange={(event) => onCrossfaderChange(Number(event.target.value))}
          data-ai-target="crossfader"
          className="w-full accent-primary"
        />
      </div>

      <div className="w-full rounded-md border border-border/20 bg-dj-surface/60 px-3 py-3">
        <div className="mb-2 flex items-center justify-between text-[8px] font-mono uppercase tracking-widest text-muted-foreground">
          <span>Audio Output</span>
          <button
            type="button"
            onClick={onRefreshAudioOutputs}
            className="rounded border border-border/30 px-1.5 py-0.5 text-[7px] text-muted-foreground hover:text-foreground"
          >
            Refresh
          </button>
        </div>
        {sinkSelectionSupported ? (
          <div className="space-y-2">
            <label className="block text-[8px] font-mono uppercase tracking-widest text-muted-foreground">
              Master Out
              <select
                value={masterOutputDeviceId}
                onChange={(event) => onMasterOutputDeviceChange(event.target.value)}
                className="mt-1 h-7 w-full rounded border border-border/30 bg-[#10131a] px-2 text-[10px] text-foreground outline-none"
              >
                {audioDevices.map((device) => (
                  <option key={device.deviceId} value={device.deviceId}>
                    {device.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-[8px] font-mono uppercase tracking-widest text-muted-foreground">
              Cue Out
              <select
                value={cueOutputDeviceId}
                onChange={(event) => onCueOutputDeviceChange(event.target.value)}
                className="mt-1 h-7 w-full rounded border border-border/30 bg-[#10131a] px-2 text-[10px] text-foreground outline-none"
              >
                {audioDevices.map((device) => (
                  <option key={device.deviceId} value={device.deviceId}>
                    {device.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
        ) : (
          <p className="text-[9px] font-mono text-muted-foreground">
            Output switching is not available on this device, so audio will use the system default output.
          </p>
        )}
      </div>
    </div>
  );
};
