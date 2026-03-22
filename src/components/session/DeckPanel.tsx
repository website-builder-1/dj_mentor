import { useRef, useCallback, useEffect, useState } from "react";
import { Disc, Music2, Pause, Play, SkipBack, Upload } from "lucide-react";

import { SeekableWaveform } from "@/components/session/SeekableWaveform";
import { DeckFXRack } from "@/components/session/DeckFXRack";
import { Button } from "@/components/ui/button";
import { DeckDragTrackData, readDeckDragData } from "@/lib/deckDragData";
import { isDesktopBridgeAvailable, openDesktopAudioFiles } from "@/lib/desktopBridge";
import { DeckFXType, DeckState, PadMode } from "@/lib/audioEngine";

interface DeckPanelProps {
  deck: "A" | "B";
  state: DeckState;
  onPlay: () => void;
  onPause: () => void;
  onCue: () => void;
  onCuePress?: () => void;
  onCueRelease?: () => void;
  onSync: () => void;
  onSetMaster: () => void;
  onToggleKeyLock: () => void;
  onToggleSlip: () => void;
  onToggleQuantize: () => void;
  onTempoChange: (v: number) => void;
  onNudge: (dir: number) => void;
  onScratch: (delta: number, mode?: 'scratch' | 'seek') => void;
  onLoadFile: (file: File) => void;
  onLoadDraggedTrack: (track: DeckDragTrackData) => void | Promise<void>;
  onPadTrigger: (pad: number, shifted: boolean, pressed?: boolean) => void;
  onSeekTo: (time: number) => void;
  onFXTypeChange: (type: DeckFXType) => void;
  onFXWetChange: (wet: number) => void;
  onFXBeatChange: (beats: number) => void;
  onFXActivate: () => void;
  onFXDeactivate: () => void;
  padMode: PadMode;
  onPadModeChange: (mode: PadMode) => void;
  activePads: number[];
  samplerLoaded: boolean[];
  jogAngle: number;
  loading: boolean;
}

function formatTime(value: number) {
  const minutes = Math.floor(value / 60);
  const seconds = Math.floor(value % 60);
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

function stripExtension(fileName: string) {
  return fileName.replace(/\.[a-z0-9]+$/i, "");
}

export const DeckPanel = ({
  deck,
  state,
  onPlay,
  onPause,
  onCue,
  onSync,
  onCuePress,
  onCueRelease,
  onSetMaster,
  onToggleKeyLock,
  onToggleSlip,
  onToggleQuantize,
  onTempoChange,
  onNudge,
  onScratch,
  onLoadFile,
  onLoadDraggedTrack,
  onPadTrigger,
  onSeekTo,
  onFXTypeChange,
  onFXWetChange,
  onFXBeatChange,
  onFXActivate,
  onFXDeactivate,
  padMode,
  onPadModeChange,
  activePads,
  samplerLoaded,
  jogAngle,
  loading,
}: DeckPanelProps) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const jogRef = useRef<HTMLDivElement>(null);
  const [displayJogAngle, setDisplayJogAngle] = useState(jogAngle);
  const lastAngleRef = useRef(0);
  const isDraggingRef = useRef(false);
  const [shiftHeld, setShiftHeld] = useState(false);

  useEffect(() => {
    if (!isDraggingRef.current) {
      setDisplayJogAngle(jogAngle);
    }
  }, [jogAngle]);

  const handleFileSelect = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onLoadFile(file);
    }
  }, [onLoadFile]);

  const handleLoadAction = useCallback(async () => {
    if (isDesktopBridgeAvailable()) {
      const [file] = await openDesktopAudioFiles();
      if (file) {
        onLoadFile(file);
      }
      return;
    }
    fileInputRef.current?.click();
  }, [onLoadFile]);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    const draggedTrack = readDeckDragData(e);
    if (draggedTrack) {
      void onLoadDraggedTrack(draggedTrack);
      return;
    }
    const file = e.dataTransfer.files[0];
    if (file && (file.type.includes("audio") || file.name.match(/\.(mp3|wav|ogg|m4a|flac)$/i))) {
      onLoadFile(file);
    }
  }, [onLoadDraggedTrack, onLoadFile]);

  const handleJogDown = useCallback((e: React.MouseEvent) => {
    isDraggingRef.current = true;
    const rect = jogRef.current?.getBoundingClientRect();
    if (!rect) {
      return;
    }
    lastAngleRef.current = Math.atan2(
      e.clientY - rect.top - rect.height / 2,
      e.clientX - rect.left - rect.width / 2,
    );

    const handleMove = (ev: MouseEvent) => {
      if (!isDraggingRef.current || !jogRef.current) {
        return;
      }
      const nextRect = jogRef.current.getBoundingClientRect();
      const angle = Math.atan2(
        ev.clientY - nextRect.top - nextRect.height / 2,
        ev.clientX - nextRect.left - nextRect.width / 2,
      );
      const delta = angle - lastAngleRef.current;
      lastAngleRef.current = angle;
      setDisplayJogAngle((prev) => prev + delta * 30);
      onScratch(delta, ev.shiftKey ? 'seek' : 'scratch');
    };

    const handleUp = () => {
      isDraggingRef.current = false;
      setDisplayJogAngle(jogAngle);
      window.removeEventListener("mousemove", handleMove);
      window.removeEventListener("mouseup", handleUp);
    };

    window.addEventListener("mousemove", handleMove);
    window.addEventListener("mouseup", handleUp);
  }, [jogAngle, onScratch]);

  const handlePadPress = (padIdx: number, pressed = true) => {
    onPadTrigger(padIdx, shiftHeld, pressed);
  };

  const isLeft = deck === "A";
  const deckColor = isLeft ? "cyan" : "purple";
  const deckAccentText = isLeft ? "text-neon-cyan" : "text-accent";
  const deckAccentBorder = isLeft ? "border-neon-cyan/30" : "border-accent/30";
  const deckAccentGlow = isLeft ? "shadow-[0_0_18px_rgba(34,211,238,0.08)]" : "shadow-[0_0_18px_rgba(251,191,36,0.08)]";
  const padModes: { key: PadMode; label: string }[] = [
    { key: "hotcue", label: "HOT CUE" },
    { key: "beatloop", label: "BEAT LOOP" },
    { key: "padfx", label: "PAD FX" },
    { key: "sampler", label: "SAMPLER" },
  ];
  const displayTitle = state.loaded ? stripExtension(state.fileName) : `Deck ${deck}`;
  const elapsed = formatTime(state.currentTime);
  const total = formatTime(state.duration);
  const remaining = formatTime(Math.max(0, state.duration - state.currentTime));

  return (
    <section
      className={`deck-panel flex min-h-0 flex-col overflow-hidden border border-white/5 bg-[#181a1f] ${deckAccentGlow}`}
      onDragOver={(e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
      }}
      onDrop={handleDrop}
    >
      <div className="border-b border-white/6 bg-[#222226] px-3 py-3">
        <div className="flex items-start gap-3">
          <div className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-sm border bg-black/50 ${deckAccentBorder}`}>
            {state.loaded ? <Disc className={`h-6 w-6 ${deckAccentText}`} /> : <Music2 className={`h-6 w-6 ${deckAccentText} opacity-80`} />}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className={`text-[10px] font-mono uppercase tracking-[0.28em] ${deckAccentText}`}>Deck {deck}</span>
              {state.masterDeck && (
                <span className="rounded-sm border border-primary/40 bg-primary/10 px-1.5 py-0.5 text-[9px] font-mono uppercase tracking-widest text-primary">
                  Master
                </span>
              )}
              {state.syncEnabled && (
                <span className="rounded-sm border border-white/10 bg-white/5 px-1.5 py-0.5 text-[9px] font-mono uppercase tracking-widest text-white/80">
                  Sync
                </span>
              )}
            </div>
            <div className="mt-1 flex flex-wrap items-end justify-between gap-3">
              <div className="min-w-0">
                <p className="deck-panel-title truncate text-[1.75rem] font-semibold uppercase leading-none tracking-tight text-white">
                  {displayTitle}
                </p>
                <div className="mt-1 flex items-center gap-2 text-[10px] font-mono uppercase tracking-widest text-white/45">
                  <span>{loading ? "Analyzing" : state.loaded ? "Loaded" : "Waiting"}</span>
                  <span className="text-white/15">/</span>
                  <span>{state.key}</span>
                  <span className="text-white/15">/</span>
                  <span>{state.bpm} BPM</span>
                </div>
              </div>

              <div className="grid shrink-0 grid-cols-3 gap-3 text-right">
                <div>
                  <div className="text-[9px] font-mono uppercase tracking-[0.22em] text-white/35">Elapsed</div>
                  <div className="text-xl font-semibold tabular-nums text-white">{elapsed}</div>
                </div>
                <div>
                  <div className="text-[9px] font-mono uppercase tracking-[0.22em] text-white/35">Remain</div>
                  <div className="text-xl font-semibold tabular-nums text-white/80">-{remaining}</div>
                </div>
                <div>
                  <div className="text-[9px] font-mono uppercase tracking-[0.22em] text-white/35">Total</div>
                  <div className="text-xl font-semibold tabular-nums text-white/55">{total}</div>
                </div>
              </div>
            </div>
          </div>

          <div className="flex shrink-0 flex-col items-end gap-2">
            <input ref={fileInputRef} type="file" accept="audio/*" className="hidden" onChange={handleFileSelect} />
            <Button
              variant="deck"
              size="sm"
              data-ai-target={deck === "A" ? "deck-a-load" : "deck-b-load"}
              className="h-7 border border-white/10 bg-black/30 px-2.5 text-[9px] text-white/80 hover:bg-black/50"
              onClick={() => void handleLoadAction()}
            >
              <Upload className="h-3 w-3" />
              LOAD
            </Button>
            <div className="flex items-center gap-1.5">
              <button
                onClick={onSetMaster}
                disabled={!state.loaded}
                className={`rounded-sm border px-2 py-1 text-[9px] font-mono uppercase tracking-widest transition-colors ${
                  state.masterDeck
                    ? "border-primary/50 bg-primary/15 text-primary"
                    : "border-white/10 bg-black/25 text-white/55 hover:text-white/85"
                }`}
              >
                MASTER
              </button>
              <button
                onClick={onSync}
                disabled={!state.loaded}
                data-ai-target={deck === "A" ? "deck-a-sync" : "deck-b-sync"}
                className="rounded-sm border border-white/10 bg-black/25 px-2 py-1 text-[9px] font-mono uppercase tracking-widest text-white/55 transition-colors hover:text-white/85 disabled:opacity-30"
              >
                BEAT SYNC
              </button>
            </div>
          </div>
        </div>

        <div className="mt-3">
          <SeekableWaveform
            deck={deck}
            waveformPeaks={state.waveformPeaks}
            waveformBands={state.waveformBands}
            currentTime={state.currentTime}
            duration={state.duration}
            bpm={state.bpm}
            trackName={state.fileName}
            color={deckColor}
            hotCues={state.hotCues}
            loop={state.loop}
            waveformZoom={state.waveformZoom}
            waveformOffset={state.waveformOffset}
            compact
            onSeek={onSeekTo}
          />
        </div>
      </div>

      <div className="flex-1 overflow-hidden p-3">
        <div className={`deck-panel-body grid h-full min-h-0 gap-3 ${isLeft ? "xl:grid-cols-[minmax(0,1fr)_188px]" : "xl:grid-cols-[188px_minmax(0,1fr)]"}`}>
          <div className={`flex min-h-0 flex-col gap-3 ${isLeft ? "" : "xl:order-2"}`}>
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-md border border-white/6 bg-black/25 px-3 py-2">
                <div className="text-[9px] font-mono uppercase tracking-[0.22em] text-white/35">Tempo</div>
                <div className={`mt-1 text-lg font-semibold tabular-nums ${state.tempo === 0 ? "text-white/70" : state.tempo > 0 ? "text-neon-green" : "text-amber-300"}`}>
                  {state.tempo > 0 ? "+" : ""}{state.tempo.toFixed(1)}%
                </div>
              </div>
              <div className="rounded-md border border-white/6 bg-black/25 px-3 py-2">
                <div className="text-[9px] font-mono uppercase tracking-[0.22em] text-white/35">Beat Phase</div>
                <div className="mt-1 text-lg font-semibold tabular-nums text-white/80">{state.beatPhase.toFixed(2)}</div>
              </div>
              <div className="rounded-md border border-white/6 bg-black/25 px-3 py-2">
                <div className="text-[9px] font-mono uppercase tracking-[0.22em] text-white/35">Playback</div>
                <div className="mt-1 text-lg font-semibold tabular-nums text-white/80">{state.playbackRate.toFixed(2)}x</div>
              </div>
            </div>

            <SeekableWaveform
              deck={deck}
              waveformPeaks={state.waveformPeaks}
              waveformBands={state.waveformBands}
              currentTime={state.currentTime}
              duration={state.duration}
              bpm={state.bpm}
              trackName={state.fileName}
              color={deckColor}
              hotCues={state.hotCues}
              loop={state.loop}
              waveformZoom={state.waveformZoom}
              waveformOffset={state.waveformOffset}
              displayMode="live"
              onSeek={onSeekTo}
            />

            <div className="grid grid-cols-2 gap-2">
              <button
                onMouseDown={onCuePress}
                onMouseUp={onCueRelease}
                onMouseLeave={onCueRelease}
                onClick={onCuePress ? undefined : onCue}
                disabled={!state.loaded}
                data-ai-target={deck === "A" ? "deck-a-cue" : "deck-b-cue"}
                className={`flex h-12 items-center justify-center gap-2 rounded-md border text-sm font-bold uppercase tracking-[0.18em] transition-all disabled:opacity-30 ${
                  isLeft
                    ? "border-amber-400/35 bg-amber-400/10 text-amber-300 hover:bg-amber-400/18"
                    : "border-rose-400/30 bg-rose-400/8 text-rose-300 hover:bg-rose-400/16"
                }`}
              >
                <SkipBack className="h-4 w-4" />
                Cue
              </button>
              <button
                onClick={state.playing ? onPause : onPlay}
                disabled={!state.loaded}
                data-ai-target={deck === "A" ? "deck-a-play" : "deck-b-play"}
                className={`flex h-12 items-center justify-center gap-2 rounded-md border text-sm font-bold uppercase tracking-[0.18em] transition-all disabled:opacity-30 ${
                  state.playing
                    ? "border-primary/50 bg-primary/20 text-primary"
                    : "border-primary/25 bg-primary/8 text-primary/75 hover:bg-primary/16"
                }`}
              >
                {state.playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                {state.playing ? "Pause" : "Play"}
              </button>
            </div>

            <div className="rounded-md border border-white/6 bg-black/25 px-3 py-3">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-[10px] font-mono uppercase tracking-[0.22em] text-white/40">Tempo / Pitch</span>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => onNudge(-1)}
                    disabled={!state.loaded}
                    className="rounded-sm border border-white/10 bg-black/30 px-2 py-1 text-[10px] font-mono text-white/65 hover:text-white disabled:opacity-30"
                  >
                    &lt;
                  </button>
                  <button
                    onClick={() => onNudge(1)}
                    disabled={!state.loaded}
                    className="rounded-sm border border-white/10 bg-black/30 px-2 py-1 text-[10px] font-mono text-white/65 hover:text-white disabled:opacity-30"
                  >
                    &gt;
                  </button>
                </div>
              </div>
              <input
                type="range"
                min={-10}
                max={10}
                step={0.1}
                value={state.tempo}
                onChange={(e) => onTempoChange(Number(e.target.value))}
                data-ai-target={deck === "A" ? "deck-a-tempo" : "deck-b-tempo"}
                className="w-full cursor-pointer appearance-none rounded-full bg-white/10 h-1.5
                  [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:h-5 [&::-webkit-slider-thumb]:w-3
                  [&::-webkit-slider-thumb]:rounded-sm [&::-webkit-slider-thumb]:border [&::-webkit-slider-thumb]:border-white/10
                  [&::-webkit-slider-thumb]:bg-white"
              />
            </div>

            <div className="rounded-md border border-white/6 bg-black/20 p-2">
              <DeckFXRack
                deck={deck}
                fx={state.fx}
                onTypeChange={onFXTypeChange}
                onWetChange={onFXWetChange}
                onBeatChange={onFXBeatChange}
                onActivate={onFXActivate}
                onDeactivate={onFXDeactivate}
              />
            </div>
          </div>

          <div className={`flex min-h-0 flex-col gap-3 ${isLeft ? "" : "xl:order-1"}`}>
            <div className="rounded-md border border-white/6 bg-[#202229] p-3">
              <div className="mb-3 flex items-center justify-between">
                <span className={`text-[10px] font-mono uppercase tracking-[0.24em] ${deckAccentText}`}>Jog</span>
                <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-white/35">
                  {state.playing ? "Live" : "Standby"}
                </span>
              </div>

              <div
                ref={jogRef}
                className={`relative mx-auto flex h-[clamp(132px,14vw,156px)] w-[clamp(132px,14vw,156px)] cursor-grab select-none items-center justify-center rounded-full border-2 bg-[radial-gradient(circle_at_center,rgba(44,48,56,0.95),rgba(10,12,15,1))] active:cursor-grabbing ${
                  state.playing ? deckAccentBorder : "border-white/10"
                }`}
                onMouseDown={handleJogDown}
                style={{ transform: `rotate(${displayJogAngle}deg)` }}
              >
                {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((deg) => (
                  <div
                    key={deg}
                    className="pointer-events-none absolute h-3 w-px bg-white/20"
                    style={{ transform: `rotate(${deg}deg) translateY(-69px)`, transformOrigin: "center center" }}
                  />
                ))}
                <div className="pointer-events-none flex h-20 w-20 items-center justify-center rounded-full border border-white/10 bg-black/45">
                  <div className="text-center">
                    <div className={`text-3xl font-semibold tabular-nums ${deckAccentText}`}>{state.currentTime.toFixed(1)}</div>
                    <div className="text-[11px] font-mono uppercase tracking-widest text-white/45">
                      {state.tempo > 0 ? "+" : ""}{state.tempo.toFixed(1)}%
                    </div>
                  </div>
                </div>
                <div className={`pointer-events-none absolute left-1/2 top-2 h-3 w-1 -translate-x-1/2 rounded-full ${state.playing ? "bg-primary" : "bg-white/25"}`} />
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2">
                <button
                  onMouseDown={() => setShiftHeld(true)}
                  onMouseUp={() => setShiftHeld(false)}
                  onMouseLeave={() => setShiftHeld(false)}
                  className={`rounded-md border px-2 py-2 text-[10px] font-mono uppercase tracking-[0.22em] transition-colors ${
                    shiftHeld ? "border-white/20 bg-white/10 text-white" : "border-white/10 bg-black/20 text-white/55 hover:text-white/85"
                  }`}
                >
                  Shift
                </button>
                <button
                  onClick={onToggleSlip}
                  disabled={!state.loaded}
                  className={`rounded-md border px-2 py-2 text-[10px] font-mono uppercase tracking-[0.22em] transition-colors ${
                    state.slipMode ? "border-primary/40 bg-primary/15 text-primary" : "border-white/10 bg-black/20 text-white/55 hover:text-white/85"
                  }`}
                >
                  Slip
                </button>
                <button
                  onClick={onToggleKeyLock}
                  disabled={!state.loaded}
                  className={`rounded-md border px-2 py-2 text-[10px] font-mono uppercase tracking-[0.22em] transition-colors ${
                    state.keyLockEnabled ? "border-primary/40 bg-primary/15 text-primary" : "border-white/10 bg-black/20 text-white/55 hover:text-white/85"
                  }`}
                >
                  Key Sync
                </button>
                <button
                  onClick={onToggleQuantize}
                  disabled={!state.loaded}
                  className={`rounded-md border px-2 py-2 text-[10px] font-mono uppercase tracking-[0.22em] transition-colors ${
                    state.quantizeEnabled ? "border-amber-400/35 bg-amber-400/12 text-amber-300" : "border-white/10 bg-black/20 text-white/55 hover:text-white/85"
                  }`}
                >
                  Quantize
                </button>
              </div>
            </div>

            <div className="rounded-md border border-white/6 bg-black/20 p-2">
              <div className="mb-2 flex items-center gap-0.5">
                {padModes.map(({ key, label }) => (
                  <button
                    key={key}
                    onClick={() => onPadModeChange(key)}
                    className={`flex-1 rounded-sm border px-1.5 py-1 text-[8px] font-mono uppercase tracking-[0.18em] transition-colors ${
                      padMode === key
                        ? "border-primary/35 bg-primary/12 text-primary"
                        : "border-transparent text-white/45 hover:text-white/85"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-4 gap-1.5">
                {Array.from({ length: 8 }, (_, index) => {
                  const pad = index + 1;
                  const slot = state.pads[index];
                  const active = slot?.active ?? activePads.includes(pad);
                  const filled = slot?.filled ?? (padMode === "sampler" ? samplerLoaded[index] : false);
                  const label = slot?.label ?? `${pad}`;

                  return (
                    <button
                      key={pad}
                      onMouseDown={() => handlePadPress(pad, true)}
                      onMouseUp={() => handlePadPress(pad, false)}
                      onMouseLeave={() => handlePadPress(pad, false)}
                      disabled={!state.loaded}
                      className={`aspect-square min-h-[54px] rounded-md border px-2 text-left transition-all disabled:opacity-20 ${
                        active
                          ? "border-primary/50 bg-primary/18 text-primary shadow-[0_0_12px_rgba(34,197,94,0.18)]"
                          : filled
                            ? "border-white/10 bg-[#111318] text-white/90"
                            : "border-white/6 bg-[#0f1116] text-white/35 hover:text-white/70"
                      }`}
                    >
                      <div className="text-[16px] font-semibold leading-none">{label}</div>
                      <div className="mt-2 text-[8px] font-mono uppercase tracking-[0.22em] text-white/35">
                        {String.fromCharCode(65 + index)}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
