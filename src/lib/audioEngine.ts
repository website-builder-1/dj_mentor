import { SoundTouchNode } from '@soundtouchjs/audio-worklet';
const soundTouchProcessorUrl = '/soundtouch-processor.js';

import { PAD_FX_SLOTS, PAD_LOOP_BEATS, formatLoopLabel } from './padSystem';
import { analyzeBuffer as analyzeBufferWithEssentia } from './essentiaWrapper';

export type DeckId = 'A' | 'B';
export type PadMode = 'hotcue' | 'padfx' | 'beatloop' | 'sampler';
export type FilterType = 'off' | 'hpf' | 'lpf';
export type DeckFXType = 'none' | 'filter' | 'echo' | 'reverb' | 'stutter' | 'flanger' | 'sweep' | 'roll' | 'brake';
export type JogActionMode = 'scratch' | 'seek';

export interface WaveformBands {
  low: Float32Array;
  mid: Float32Array;
  high: Float32Array;
}

export interface LoopState {
  active: boolean;
  start: number;
  end: number;
  beats: number;
}

export interface SamplerSlotState {
  loaded: boolean;
  playing: boolean;
  playbackMode: 'one-shot' | 'loop';
  start: number;
  duration: number;
  volume: number;
  rate: number;
  name: string;
}

export type PadLedState = 'off' | 'dim' | 'on' | 'flash';
export type PadSlotValue = number | PadMode | SamplerSlotState | { effect: DeckFXType; wet: number; beatFraction: number } | null;

export interface PadSlotState {
  index: number;
  active: boolean;
  filled: boolean;
  label: string;
  ledState: PadLedState;
  value: PadSlotValue;
}

export interface DeckFXState {
  active: boolean;
  type: DeckFXType;
  wet: number;
  beatFraction: number;
  filterType: FilterType;
  hold: boolean;
}

export interface DeckState {
  loaded: boolean;
  playing: boolean;
  currentTime: number;
  duration: number;
  bpm: number;
  manualBpm: number | null;
  key: string;
  tempo: number;
  playbackRate: number;
  cuePoint: number;
  volume: number;
  eq: { hi: number; mid: number; lo: number; gain: number };
  filter: { type: FilterType; frequency: number; resonance: number; knob: number };
  loop: LoopState;
  waveformPeaks: Float32Array | null;
  waveformBands: WaveformBands | null;
  audioBuffer: AudioBuffer | null;
  fileName: string;
  hotCues: Array<number | null>;
  padMode: PadMode;
  pads: PadSlotState[];
  activePads: number[];
  jogAngle: number;
  jogTouched: boolean;
  cueEnabled: boolean;
  beatPhase: number;
  waveformPosition: number;
  waveformZoom: number;
  waveformOffset: number;
  keyLockEnabled: boolean;
  slipMode: boolean;
  quantizeEnabled: boolean;
  syncEnabled: boolean;
  masterDeck: boolean;
  fx: DeckFXState;
  sampler: SamplerSlotState[];
}

export interface MixerState {
  crossfader: number;
  masterGain: number;
  headphoneLevel: number;
  headphoneMix: number;
  smartFader: boolean;
  cueMaster: boolean;
  masterDeck: DeckId | null;
  cfxA: number;
  cfxB: number;
  curve: number;
  levels: {
    levelA: number;
    levelB: number;
    master: number;
    cue: number;
    peakA: number;
    peakB: number;
    masterPeak: number;
    cuePeak: number;
  };
}

export interface TrackAnalysis {
  waveformPeaks: Float32Array;
  waveformBands: WaveformBands;
  bpm: number;
  key: string;
  duration: number;
  analysisSource: 'essentia' | 'fallback';
  beats: number[];
  chroma: number[];
  mfcc: number[];
  loudness: number | null;
  confidence: number | null;
}

export interface AudioOutputDevice {
  deviceId: string;
  label: string;
}

export interface AssistTransitionNoiseRecipe {
  seed: number;
  family: 'riser' | 'wash' | 'stutter' | 'pulse' | 'spark';
  durationMs: number;
  bursts: number;
  burstSpacingMs: number;
  gain: number;
  sweepStartHz: number;
  sweepEndHz: number;
  bandpassHz: number;
  color: 'white' | 'pink';
}

type DeckListener = (deck: DeckId, state: DeckState) => void;
type MixerListener = (state: MixerState) => void;

interface SamplerSlotRuntime {
  state: SamplerSlotState;
  gainNode: GainNode;
  source: AudioBufferSourceNode | null;
  buffer: AudioBuffer | null;
}

interface PadFXSnapshot {
  loop: LoopState;
  filter: DeckState['filter'];
}

function createDefaultSamplerState(): SamplerSlotState[] {
  return Array.from({ length: 8 }, (_, index) => ({
    loaded: false,
    playing: false,
    playbackMode: 'one-shot',
    start: 0,
    duration: 0.5,
    volume: 0.8,
    rate: 1,
    name: `Slot ${index + 1}`,
  }));
}

function createDefaultPadSlots(): PadSlotState[] {
  return Array.from({ length: 8 }, (_, index) => ({
    index,
    active: false,
    filled: false,
    label: `${index + 1}`,
    ledState: 'off' as PadLedState,
    value: null,
  }));
}

export function createDefaultDeckState(): DeckState {
  return {
    loaded: false,
    playing: false,
    currentTime: 0,
    duration: 0,
    bpm: 120,
    manualBpm: null,
    key: '-',
    tempo: 0,
    playbackRate: 1,
    cuePoint: 0,
    volume: 0.85,
    eq: { hi: 50, mid: 50, lo: 50, gain: 100 },
    filter: { type: 'off', frequency: 1200, resonance: 0.707, knob: 50 },
    loop: { active: false, start: 0, end: 0, beats: 0 },
    waveformPeaks: null,
    waveformBands: null,
    audioBuffer: null,
    fileName: '',
    hotCues: Array.from({ length: 8 }, () => null),
    padMode: 'hotcue',
    pads: createDefaultPadSlots(),
    activePads: [],
    jogAngle: 0,
    jogTouched: false,
    cueEnabled: false,
    beatPhase: 0,
    waveformPosition: 0,
    waveformZoom: 1,
    waveformOffset: 0,
    keyLockEnabled: false,
    slipMode: false,
    quantizeEnabled: true,
    syncEnabled: false,
    masterDeck: false,
    fx: { active: false, type: 'none', wet: 0.35, beatFraction: 0.5, filterType: 'off', hold: false },
    sampler: createDefaultSamplerState(),
  };
}

export function createDefaultMixerState(): MixerState {
  return {
    crossfader: 50,
    masterGain: 0.9,
    headphoneLevel: 0.75,
    headphoneMix: 0,
    smartFader: false,
    cueMaster: false,
    masterDeck: 'A',
    cfxA: 50,
    cfxB: 50,
    curve: 50,
    levels: { levelA: 0, levelB: 0, master: 0, cue: 0, peakA: 0, peakB: 0, masterPeak: 0, cuePeak: 0 },
  };
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function rampAudioParam(param: AudioParam, value: number, now: number, duration = 0.02) {
  param.cancelScheduledValues(now);
  param.setValueAtTime(param.value, now);
  param.linearRampToValueAtTime(value, now + duration);
}

function decayPeak(previous: number, next: number, falloff = 1.25) {
  if (next >= previous) {
    return next;
  }
  return Math.max(next, previous - falloff);
}

function createImpulseResponse(ctx: AudioContext, duration = 1.8, decay = 2.4) {
  const length = Math.floor(ctx.sampleRate * duration);
  const impulse = ctx.createBuffer(2, length, ctx.sampleRate);

  for (let channel = 0; channel < impulse.numberOfChannels; channel += 1) {
    const data = impulse.getChannelData(channel);
    for (let index = 0; index < length; index += 1) {
      const envelope = Math.pow(1 - index / length, decay);
      data[index] = (Math.random() * 2 - 1) * envelope;
    }
  }

  return impulse;
}

function createNoiseBuffer(ctx: AudioContext, durationMs: number, seed: number, color: AssistTransitionNoiseRecipe['color']) {
  const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * (durationMs / 1000)));
  const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let state = seed || 0x12345678;
  let pinkFilter = 0;

  for (let index = 0; index < sampleCount; index += 1) {
    state = (1664525 * state + 1013904223) >>> 0;
    const white = ((state / 0xffffffff) * 2) - 1;
    const shaped = color === 'pink'
      ? (pinkFilter = pinkFilter * 0.97 + white * 0.03)
      : white;
    const fade = Math.sin((index / sampleCount) * Math.PI);
    data[index] = shaped * fade;
  }

  return buffer;
}

class DeckRuntime {
  readonly state: DeckState = createDefaultDeckState();
  readonly analyser: AnalyserNode;
  readonly channelGain: GainNode;
  readonly crossfaderGain: GainNode;
  readonly cueSendGain: GainNode;

  private readonly ctx: AudioContext;
  private readonly eqLo: BiquadFilterNode;
  private readonly eqMid: BiquadFilterNode;
  private readonly eqHi: BiquadFilterNode;
  private readonly filterNode: BiquadFilterNode;
  private readonly dryGain: GainNode;
  private readonly fxMix: GainNode;
  private readonly echoSend: GainNode;
  private readonly delayNode: DelayNode;
  private readonly delayFeedback: GainNode;
  private readonly delayWet: GainNode;
  private readonly flangerSend: GainNode;
  private readonly flangerDelay: DelayNode;
  private readonly flangerFeedback: GainNode;
  private readonly flangerWet: GainNode;
  private readonly flangerLfo: OscillatorNode;
  private readonly flangerDepth: GainNode;
  private readonly reverbSend: GainNode;
  private readonly reverbConvolver: ConvolverNode;
  private readonly reverbWet: GainNode;
  private readonly samplerBus: GainNode;
  private readonly samplerSlots: SamplerSlotRuntime[];
  private readonly soundTouchNode: SoundTouchNode | null;
  private source: AudioBufferSourceNode | null = null;
  private startOffset = 0;
  private startTime = 0;
  private cuePreviewing = false;
  private cfxValue = 50;
  private padFxSnapshot: PadFXSnapshot | null = null;
  private padFxPadIndex: number | null = null;
  private slipReference: { offset: number; contextTime: number } | null = null;
  private brakeTimeoutId: number | null = null;
  private lastJogEventAt = 0;
  private readonly pressedPads = new Set<number>();
  private readonly pulsingPads = new Set<number>();

  constructor(ctx: AudioContext, masterBus: AudioNode, cueBus: AudioNode, soundTouchReady: boolean) {
    this.ctx = ctx;
    this.eqLo = ctx.createBiquadFilter();
    this.eqLo.type = 'lowshelf';
    this.eqLo.frequency.value = 300;

    this.eqMid = ctx.createBiquadFilter();
    this.eqMid.type = 'peaking';
    this.eqMid.frequency.value = 1000;
    this.eqMid.Q.value = 0.7;

    this.eqHi = ctx.createBiquadFilter();
    this.eqHi.type = 'highshelf';
    this.eqHi.frequency.value = 3200;

    this.filterNode = ctx.createBiquadFilter();
    this.filterNode.type = 'allpass';
    this.filterNode.frequency.value = 1200;
    this.filterNode.Q.value = 0.707;

    this.dryGain = ctx.createGain();
    this.fxMix = ctx.createGain();
    this.echoSend = ctx.createGain();
    this.delayNode = ctx.createDelay(2);
    this.delayFeedback = ctx.createGain();
    this.delayWet = ctx.createGain();
    this.flangerSend = ctx.createGain();
    this.flangerDelay = ctx.createDelay(0.03);
    this.flangerFeedback = ctx.createGain();
    this.flangerWet = ctx.createGain();
    this.flangerLfo = ctx.createOscillator();
    this.flangerDepth = ctx.createGain();
    this.reverbSend = ctx.createGain();
    this.reverbConvolver = ctx.createConvolver();
    this.reverbConvolver.buffer = createImpulseResponse(ctx);
    this.reverbWet = ctx.createGain();
    this.samplerBus = ctx.createGain();
    this.channelGain = ctx.createGain();
    this.crossfaderGain = ctx.createGain();
    this.cueSendGain = ctx.createGain();
    this.analyser = ctx.createAnalyser();

    this.analyser.fftSize = 256;
    this.delayNode.delayTime.value = 0.125;
    this.delayFeedback.gain.value = 0.2;
    this.delayWet.gain.value = 0;
    this.reverbWet.gain.value = 0;
    this.echoSend.gain.value = 0;
    this.flangerSend.gain.value = 0;
    this.flangerDelay.delayTime.value = 0.004;
    this.flangerFeedback.gain.value = 0.18;
    this.flangerWet.gain.value = 0;
    this.flangerLfo.frequency.value = 0.16;
    this.flangerDepth.gain.value = 0.0015;
    this.reverbSend.gain.value = 0;
    this.channelGain.gain.value = this.state.volume * (this.state.eq.gain / 100);
    this.crossfaderGain.gain.value = 0.707;
    this.cueSendGain.gain.value = 0;

    this.eqLo.connect(this.eqMid);
    this.eqMid.connect(this.eqHi);
    this.eqHi.connect(this.filterNode);
    this.filterNode.connect(this.dryGain);
    this.filterNode.connect(this.echoSend);
    this.filterNode.connect(this.flangerSend);
    this.filterNode.connect(this.reverbSend);
    this.dryGain.connect(this.fxMix);
    this.echoSend.connect(this.delayNode);
    this.delayNode.connect(this.delayFeedback);
    this.delayFeedback.connect(this.delayNode);
    this.delayNode.connect(this.delayWet);
    this.delayWet.connect(this.fxMix);
    this.flangerSend.connect(this.flangerDelay);
    this.flangerDelay.connect(this.flangerFeedback);
    this.flangerFeedback.connect(this.flangerDelay);
    this.flangerDelay.connect(this.flangerWet);
    this.flangerWet.connect(this.fxMix);
    this.flangerLfo.connect(this.flangerDepth);
    this.flangerDepth.connect(this.flangerDelay.delayTime);
    this.flangerLfo.start();
    this.reverbSend.connect(this.reverbConvolver);
    this.reverbConvolver.connect(this.reverbWet);
    this.reverbWet.connect(this.fxMix);
    this.samplerBus.connect(this.fxMix);
    this.fxMix.connect(this.cueSendGain);
    this.cueSendGain.connect(cueBus);
    this.fxMix.connect(this.channelGain);
    this.channelGain.connect(this.crossfaderGain);
    this.crossfaderGain.connect(this.analyser);
    this.analyser.connect(masterBus);
    this.soundTouchNode = soundTouchReady ? new SoundTouchNode(ctx) : null;
    if (this.soundTouchNode) {
      this.soundTouchNode.connect(this.eqLo);
    }

    this.samplerSlots = createDefaultSamplerState().map((state) => {
      const gainNode = ctx.createGain();
      gainNode.gain.value = state.volume;
      gainNode.connect(this.samplerBus);
      return {
        state,
        gainNode,
        source: null,
        buffer: null,
      };
    });
    this.state.sampler = this.samplerSlots.map((slot) => ({ ...slot.state }));
    this.refreshPadState();
  }

  loadBuffer(buffer: AudioBuffer, fileName: string, analysis: TrackAnalysis) {
    this.resetLoadedSource();
    this.applyLoadedTrackState(fileName, {
      ...analysis,
      duration: buffer.duration,
    });
    this.state.audioBuffer = buffer;
    this.populateSamplerSlots();
    this.refreshPadState();
  }

  private applyLoadedTrackState(fileName: string, analysis: TrackAnalysis) {
    this.state.audioBuffer = null;
    this.state.waveformPeaks = analysis.waveformPeaks;
    this.state.waveformBands = analysis.waveformBands;
    this.state.bpm = analysis.bpm;
    this.state.manualBpm = null;
    this.state.key = analysis.key;
    this.state.duration = analysis.duration;
    this.state.fileName = fileName;
    this.state.loaded = true;
    this.state.playing = false;
    this.state.currentTime = 0;
    this.state.cuePoint = 0;
    this.state.loop = { active: false, start: 0, end: 0, beats: 0 };
    this.state.hotCues = Array.from({ length: 8 }, () => null);
    this.state.jogAngle = 0;
    this.state.waveformOffset = 0;
    this.state.waveformPosition = 0;
    this.state.beatPhase = 0;
    this.state.syncEnabled = false;
    this.padFxPadIndex = null;
    this.pressedPads.clear();
    this.pulsingPads.clear();
    this.lastJogEventAt = 0;
    this.startOffset = 0;
  }

  private clearSamplerSlots() {
    this.samplerSlots.forEach((slot, index) => {
      if (slot.source) {
        try {
          slot.source.stop();
        } catch {
          // Ignore sampler sources that are already stopping.
        }
        slot.source.disconnect();
      }
      slot.source = null;
      slot.buffer = null;
      slot.state = {
        ...slot.state,
        loaded: false,
        playing: false,
        start: 0,
        duration: 0.5,
        name: `Slot ${index + 1}`,
      };
      this.state.sampler[index] = { ...slot.state };
    });
  }

  private resetLoadedSource() {
    this.cuePreviewing = false;
    this.applyChannelGain();
    this.disconnectSource();
    this.clearSamplerSlots();
  }

  private disconnectSource() {
    if (!this.source) {
      return;
    }
    this.source.onended = null;
    try {
      this.source.stop();
    } catch {
      // Source may already be stopped while recreating transport state.
    }
    this.source.disconnect();
    this.source = null;
  }

  private createSource(startAt: number) {
    if (!this.state.audioBuffer) {
      return null;
    }

    const source = this.ctx.createBufferSource();
    source.buffer = this.state.audioBuffer;
    source.playbackRate.value = this.state.playbackRate;
    if (this.soundTouchNode && this.state.keyLockEnabled) {
      this.soundTouchNode.playbackRate.value = this.state.playbackRate;
      this.soundTouchNode.pitch.value = 1;
      source.connect(this.soundTouchNode);
    } else {
      source.connect(this.eqLo);
    }

    if (this.state.loop.active) {
      source.loop = true;
      source.loopStart = this.state.loop.start;
      source.loopEnd = this.state.loop.end;
    } else {
      source.loop = false;
    }

    source.start(0, clamp(startAt, 0, this.state.duration));
    return source;
  }

  private startSource(startAt: number) {
    const source = this.createSource(startAt);
    if (!source) {
      return;
    }

    this.disconnectSource();
    this.source = source;
    this.startOffset = clamp(startAt, 0, this.state.duration);
    this.startTime = this.ctx.currentTime;
    this.state.currentTime = this.startOffset;
    this.state.playing = true;
    source.onended = () => {
      if (this.source !== source || source.loop) {
        return;
      }
      this.source = null;
      this.state.playing = false;
      this.cuePreviewing = false;
      this.applyChannelGain();
      this.startOffset = 0;
      this.state.currentTime = 0;
    };
  }

  private effectiveBpm() {
    return this.state.manualBpm ?? this.state.bpm;
  }

  private beatDuration() {
    const bpm = this.effectiveBpm() * this.state.playbackRate;
    return bpm > 0 ? 60 / bpm : 0.5;
  }

  isCuePreviewing() {
    return this.cuePreviewing;
  }

  private quantizeTime(time: number) {
    if (!this.state.quantizeEnabled) {
      return clamp(time, 0, this.state.duration);
    }
    const beatDuration = this.beatDuration();
    if (beatDuration <= 0) {
      return clamp(time, 0, this.state.duration);
    }
    const quantized = Math.round(time / beatDuration) * beatDuration;
    return clamp(quantized, 0, this.state.duration);
  }

  private startSlipWindow() {
    if (!this.state.slipMode || !this.state.playing || this.slipReference) {
      return;
    }
    this.slipReference = {
      offset: this.getCurrentTime(),
      contextTime: this.ctx.currentTime,
    };
  }

  private resumeSlipWindow() {
    if (!this.slipReference) {
      return;
    }
    const resumeTo = this.slipReference.offset + (this.ctx.currentTime - this.slipReference.contextTime) * this.state.playbackRate;
    this.slipReference = null;
    this.seekTo(resumeTo);
  }

  private buildHotCuePads() {
    return this.state.hotCues.map((cue, index) => ({
      index,
      active: false,
      filled: cue !== null,
      label: String.fromCharCode(65 + index),
      ledState: cue !== null ? 'on' as PadLedState : 'off' as PadLedState,
      value: cue,
    }));
  }

  private buildLoopPads() {
    return PAD_LOOP_BEATS.map((beats, index) => {
      const active = this.state.loop.active && Math.abs(this.state.loop.beats - beats) < 0.0001;
      return {
        index,
        active,
        filled: active,
        label: formatLoopLabel(beats),
        ledState: active ? 'on' as PadLedState : 'off' as PadLedState,
        value: beats,
      };
    });
  }

  private buildPadFxPads() {
    return PAD_FX_SLOTS.map((slot, index) => {
      const active = this.padFxPadIndex === index && this.state.fx.active;
      return {
        index,
        active,
        filled: true,
        label: slot.label,
        ledState: active ? 'on' as PadLedState : 'off' as PadLedState,
        value: { effect: slot.type, wet: slot.wet, beatFraction: slot.beatFraction },
      };
    });
  }

  private buildSamplerPads() {
    return this.state.sampler.map((slot, index) => ({
      index,
      active: slot.playing,
      filled: slot.loaded,
      label: slot.loaded ? `S${index + 1}` : `L${index + 1}`,
      ledState: slot.playing ? (slot.playbackMode === 'loop' ? 'on' as PadLedState : 'flash' as PadLedState) : slot.loaded ? 'dim' as PadLedState : 'off' as PadLedState,
      value: slot.loaded ? { ...slot } : null,
    }));
  }

  private refreshPadState() {
    const basePads = ({
      hotcue: this.buildHotCuePads.bind(this),
      beatloop: this.buildLoopPads.bind(this),
      padfx: this.buildPadFxPads.bind(this),
      sampler: this.buildSamplerPads.bind(this),
    })[this.state.padMode]();

    this.state.pads = basePads.map((pad) => {
      const padNumber = pad.index + 1;
      const pressed = this.pressedPads.has(padNumber);
      const pulsing = this.pulsingPads.has(padNumber);
      return {
        ...pad,
        active: pad.active || pressed || pulsing,
        ledState: pulsing ? 'flash' : pressed ? 'on' : pad.ledState,
      };
    });
    this.state.activePads = this.state.pads.filter((pad) => pad.active).map((pad) => pad.index + 1);
  }

  play() {
    if (!this.state.loaded || this.state.playing) {
      return;
    }
    this.cuePreviewing = false;
    this.applyChannelGain();
    this.startSource(this.startOffset);
  }

  pause() {
    if (!this.state.playing) {
      return;
    }
    this.startOffset = this.getCurrentTime();
    this.disconnectSource();
    this.state.playing = false;
    this.state.currentTime = this.startOffset;
  }

  stop() {
    this.pause();
    this.cuePreviewing = false;
    this.applyChannelGain();
    this.startOffset = 0;
    this.state.currentTime = 0;
  }

  cueTap() {
    if (!this.state.loaded) {
      return;
    }
    if (this.state.playing) {
      this.state.cuePoint = this.getCurrentTime();
      this.pause();
      this.seekTo(this.state.cuePoint);
      return;
    }
    this.seekTo(this.state.cuePoint);
  }

  cuePress() {
    if (!this.state.loaded) {
      return;
    }
    if (this.state.playing) {
      this.state.cuePoint = this.getCurrentTime();
      this.pause();
      this.seekTo(this.state.cuePoint);
      return;
    }
    this.seekTo(this.state.cuePoint);
    this.startSlipWindow();
    this.cuePreviewing = true;
    this.applyChannelGain();
    this.startSource(this.startOffset);
  }

  cueRelease() {
    if (!this.cuePreviewing) {
      return;
    }
    this.pause();
    this.cuePreviewing = false;
    this.applyChannelGain();
    if (this.state.slipMode) {
      this.resumeSlipWindow();
    } else {
      this.seekTo(this.state.cuePoint);
    }
  }

  seekTo(time: number) {
    const nextTime = clamp(time, 0, this.state.duration);
    if (this.state.playing) {
      this.startSource(nextTime);
      return;
    }
    this.startOffset = nextTime;
    this.state.currentTime = nextTime;
  }

  getCurrentTime() {
    if (!this.state.playing || !this.source) {
      return this.startOffset;
    }

    const elapsed = (this.ctx.currentTime - this.startTime) * this.state.playbackRate;
    let time = this.startOffset + elapsed;

    if (this.state.loop.active) {
      const loopLength = this.state.loop.end - this.state.loop.start;
      if (loopLength > 0 && time >= this.state.loop.start) {
        time = this.state.loop.start + ((time - this.state.loop.start) % loopLength);
      }
    }

    return clamp(time, 0, this.state.duration);
  }

  updateTransportState() {
    this.state.currentTime = this.getCurrentTime();
    this.state.waveformPosition = this.state.duration > 0 ? this.state.currentTime / this.state.duration : 0;
    const bpm = this.effectiveBpm() * this.state.playbackRate;
    if (bpm > 0) {
      const beatDuration = 60 / bpm;
      this.state.beatPhase = (this.state.currentTime / beatDuration) % 1;
    } else {
      this.state.beatPhase = 0;
    }
  }

  setTempo(tempo: number) {
    this.state.tempo = clamp(tempo, -10, 10);
    this.state.playbackRate = 1 + this.state.tempo / 100;
    if (this.source) {
      this.source.playbackRate.value = this.state.playbackRate;
    }
    if (this.soundTouchNode && this.state.keyLockEnabled) {
      this.soundTouchNode.playbackRate.value = this.state.playbackRate;
      this.soundTouchNode.pitch.value = 1;
    }
  }

  setManualBpm(bpm: number | null) {
    this.state.manualBpm = bpm;
  }

  setSyncEnabled(enabled: boolean) {
    this.state.syncEnabled = enabled;
  }

  private applyChannelGain() {
    const target = this.cuePreviewing ? 0 : this.state.volume * (this.state.eq.gain / 100);
    rampAudioParam(this.channelGain.gain, target, this.ctx.currentTime, 0.02);
  }

  setVolume(volume: number) {
    this.state.volume = clamp(volume, 0, 1);
    this.applyChannelGain();
  }

  setEQ(band: 'hi' | 'mid' | 'lo' | 'gain', value: number) {
    const nextValue = clamp(value, 0, 100);
    this.state.eq = { ...this.state.eq, [band]: nextValue };
    const dbRange = 18;
    const db = ((nextValue - 50) / 50) * dbRange;

    switch (band) {
      case 'hi':
        this.eqHi.gain.value = db;
        break;
      case 'mid':
        this.eqMid.gain.value = db;
        break;
      case 'lo':
        this.eqLo.gain.value = db;
        break;
      case 'gain':
        this.applyChannelGain();
        break;
    }
  }

  private applyFilter(type: FilterType, frequency: number, resonance = 0.707) {
    this.state.filter = {
      type,
      frequency,
      resonance,
      knob: this.state.filter.knob,
    };

    if (type === 'off') {
      this.filterNode.type = 'allpass';
      return;
    }

    this.filterNode.type = type === 'hpf' ? 'highpass' : 'lowpass';
    this.filterNode.frequency.value = frequency;
    this.filterNode.Q.value = resonance;
  }

  setFilterKnob(value: number) {
    const knob = clamp(value, 0, 100);
    this.state.filter.knob = knob;
    this.cfxValue = knob;
    const centered = knob - 50;

    if (Math.abs(centered) < 3) {
      this.applyFilter('off', 1200, 0.707);
      return;
    }

    if (centered < 0) {
      const amount = Math.abs(centered) / 50;
      this.applyFilter('hpf', 80 + amount * 3920, 0.9);
      return;
    }

    const amount = centered / 50;
    this.applyFilter('lpf', 18000 - amount * 17400, 0.9);
  }

  private applyEcho(beats: number, wet: number) {
    const bpm = this.effectiveBpm() * this.state.playbackRate || 120;
    const beatDuration = 60 / bpm;
    this.delayNode.delayTime.value = clamp(beatDuration * beats, 0.05, 1.5);
    this.echoSend.gain.value = wet;
    this.delayWet.gain.value = wet;
    this.delayFeedback.gain.value = clamp(0.2 + wet * 0.55, 0.2, 0.75);
  }

  private applyReverb(wet: number) {
    this.reverbSend.gain.value = wet;
    this.reverbWet.gain.value = wet * 0.9;
  }

  playTransitionNoise(recipe: AssistTransitionNoiseRecipe) {
    if (!this.ctx) {
      return;
    }

    const burstCount = Math.max(1, Math.min(4, recipe.bursts));
    const spacing = Math.max(90, recipe.burstSpacingMs);
    for (let burst = 0; burst < burstCount; burst += 1) {
      const burstOffset = (spacing * burst) / 1000;
      const start = this.ctx.currentTime + burstOffset;
      const stop = start + Math.max(0.2, recipe.durationMs / 1000);
      const source = this.ctx.createBufferSource();
      source.buffer = createNoiseBuffer(
        this.ctx,
        Math.max(180, recipe.durationMs / burstCount),
        recipe.seed + burst * 17,
        recipe.color,
      );

      const bandpass = this.ctx.createBiquadFilter();
      bandpass.type = 'bandpass';
      bandpass.frequency.value = clamp(recipe.bandpassHz + burst * 70, 180, 3200);
      bandpass.Q.value = recipe.family === 'stutter' ? 2.2 : recipe.family === 'wash' ? 1 : 1.35;

      const sweep = this.ctx.createBiquadFilter();
      sweep.type = recipe.family === 'wash' ? 'lowpass' : 'highpass';
      sweep.frequency.setValueAtTime(clamp(recipe.sweepStartHz, 60, 12000), start);
      sweep.frequency.exponentialRampToValueAtTime(clamp(recipe.sweepEndHz, 60, 12000), stop);

      const gain = this.ctx.createGain();
      const peak = clamp(recipe.gain * (1.08 - burst * 0.06), 0.06, 0.36);
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(peak, start + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.001, stop);

      source.connect(bandpass);
      bandpass.connect(sweep);
      sweep.connect(gain);
      gain.connect(this.fxMix);
      source.start(start);
      source.stop(stop);
    }
  }

  private clearFx() {
    this.echoSend.gain.value = 0;
    this.delayWet.gain.value = 0;
    this.reverbSend.gain.value = 0;
    this.reverbWet.gain.value = 0;
    this.flangerSend.gain.value = 0;
    this.flangerWet.gain.value = 0;
    this.padFxPadIndex = null;
    this.state.fx = { ...this.state.fx, active: false, filterType: 'off', hold: false };

    if (this.padFxSnapshot) {
      const snapshot = this.padFxSnapshot;
      this.padFxSnapshot = null;
      if (snapshot.loop.active) {
        this.setLoop(snapshot.loop.start, snapshot.loop.end, snapshot.loop.beats);
      } else {
        this.clearLoop();
      }
      this.state.filter.knob = snapshot.filter.knob;
      this.applyFilter(snapshot.filter.type, snapshot.filter.frequency, snapshot.filter.resonance);
      this.refreshPadState();
      return;
    }

    this.setFilterKnob(this.cfxValue);
    this.refreshPadState();
  }

  engagePadFx(pad: number) {
    const padIndex = clamp(pad - 1, 0, 7);
    const slot = PAD_FX_SLOTS[padIndex];
    if (!slot) {
      return;
    }
    this.padFxSnapshot = {
      loop: { ...this.state.loop },
      filter: { ...this.state.filter },
    };
    this.padFxPadIndex = padIndex;

    switch (slot.type) {
      case 'echo':
        this.applyEcho(slot.beatFraction, slot.wet);
        this.state.fx = { active: true, type: 'echo', wet: slot.wet, beatFraction: slot.beatFraction, filterType: 'off', hold: true };
        break;
      case 'reverb':
        this.applyReverb(slot.wet);
        this.state.fx = { active: true, type: 'reverb', wet: slot.wet, beatFraction: slot.beatFraction, filterType: 'off', hold: true };
        break;
      case 'filter':
        if (slot.filterType === 'lpf') {
          this.applyFilter('lpf', 16000 - slot.wet * 12000, 0.95);
          this.state.fx = { active: true, type: 'filter', wet: slot.wet, beatFraction: slot.beatFraction, filterType: 'lpf', hold: true };
        } else {
          this.applyFilter('hpf', 450 + slot.wet * 2600, 0.95);
          this.state.fx = { active: true, type: 'filter', wet: slot.wet, beatFraction: slot.beatFraction, filterType: 'hpf', hold: true };
        }
        break;
      case 'roll':
        this.applyStutter(slot.beatFraction);
        this.state.fx = { active: true, type: 'roll', wet: slot.wet, beatFraction: slot.beatFraction, filterType: 'off', hold: true };
        break;
    }
    this.refreshPadState();
  }

  releasePadFx() {
    this.clearFx();
    this.refreshPadState();
  }

  private applyStutter(beats: number) {
    const bpm = this.effectiveBpm() * this.state.playbackRate || 120;
    const beatDuration = 60 / bpm;
    const length = beatDuration * beats;
    const current = this.getCurrentTime();
    const loopStart = Math.max(0, current - (current % length));
    this.setLoop(loopStart, Math.min(this.state.duration, loopStart + length), beats);
  }

  setLoop(start: number, end: number, beats: number) {
    const safeStart = this.quantizeTime(start);
    const safeEnd = clamp(end, safeStart + 0.01, this.state.duration);
    this.state.loop = { active: true, start: safeStart, end: safeEnd, beats };
    if (this.source) {
      this.source.loop = true;
      this.source.loopStart = safeStart;
      this.source.loopEnd = safeEnd;
    }
    if (!this.state.playing) {
      this.seekTo(safeStart);
    }
    this.refreshPadState();
  }

  clearLoop() {
    this.state.loop = { active: false, start: 0, end: 0, beats: 0 };
    if (this.source) {
      this.source.loop = false;
    }
    if (this.state.slipMode) {
      this.resumeSlipWindow();
    }
    this.refreshPadState();
  }

  setHotCue(index: number, time = this.getCurrentTime()) {
    this.state.hotCues[index] = this.quantizeTime(time);
    this.refreshPadState();
  }

  clearHotCue(index: number) {
    this.state.hotCues[index] = null;
    this.refreshPadState();
  }

  jumpHotCue(index: number) {
    const cue = this.state.hotCues[index];
    if (cue === null) {
      this.setHotCue(index);
      return;
    }
    if (this.state.slipMode && this.state.playing) {
      this.startSlipWindow();
    }
    this.seekTo(this.quantizeTime(cue));
    this.refreshPadState();
  }

  nudge(direction: number) {
    if (!this.state.playing) {
      return;
    }
    if (!this.source) {
      return;
    }

    const baseRate = this.state.playbackRate;
    const jogResponse = this.getJogResponse(direction, 'scratch');
    const shapedDelta = Math.sign(direction) * clamp(0.003 + Math.pow(Math.abs(jogResponse), 1.08) * 0.009, 0.003, 0.045);
    const now = this.ctx.currentTime;
    this.source.playbackRate.cancelScheduledValues(now);
    this.source.playbackRate.setValueAtTime(this.source.playbackRate.value, now);
    this.source.playbackRate.linearRampToValueAtTime(clamp(baseRate + shapedDelta, 0.7, 1.3), now + 0.03);
    window.setTimeout(() => {
      if (this.source) {
        const releaseNow = this.ctx.currentTime;
        this.source.playbackRate.cancelScheduledValues(releaseNow);
        this.source.playbackRate.setValueAtTime(this.source.playbackRate.value, releaseNow);
        this.source.playbackRate.linearRampToValueAtTime(this.state.playbackRate, releaseNow + 0.11);
      }
    }, 110);
  }

  scratch(delta: number, mode: JogActionMode = 'scratch') {
    if (mode === 'scratch' && this.state.playing) {
      this.startSlipWindow();
    }
    const beatSize = this.beatDuration();
    const jogResponse = this.getJogResponse(delta, mode);
    const travel = mode === 'seek' ? 0.16 : 0.055;
    this.seekTo(this.getCurrentTime() + jogResponse * beatSize * travel);
  }

  setJogTouched(touched: boolean) {
    this.state.jogTouched = touched;
    if (touched) {
      this.startSlipWindow();
    } else if (this.state.slipMode) {
      this.resumeSlipWindow();
    }
  }

  updateJogAngle(delta: number) {
    this.state.jogAngle += delta * 6;
  }

  private getJogResponse(delta: number, mode: JogActionMode) {
    const now = this.ctx.currentTime;
    const elapsedMs = this.lastJogEventAt > 0 ? (now - this.lastJogEventAt) * 1000 : 120;
    this.lastJogEventAt = now;

    const magnitude = clamp(Math.abs(delta), 0, 8);
    const baseResponse = 0.25 + Math.pow(magnitude / 4, 1.1);
    const speedBoost = clamp(1 + (magnitude / Math.max(elapsedMs, 16)) * (mode === 'seek' ? 28 : 18), 1, mode === 'seek' ? 3.2 : 2.4);
    return Math.sign(delta) * baseResponse * speedBoost;
  }

  setCueEnabled(enabled: boolean) {
    this.state.cueEnabled = enabled;
  }

  setPadMode(mode: PadMode) {
    this.state.padMode = mode;
    this.refreshPadState();
  }

  setWaveformZoom(zoom: number) {
    this.state.waveformZoom = clamp(zoom, 1, 16);
  }

  setWaveformOffset(offset: number) {
    const maxOffset = Math.max(0, 1 - 1 / this.state.waveformZoom);
    this.state.waveformOffset = clamp(offset, 0, maxOffset);
  }

  setKeyLock(enabled: boolean) {
    if (this.state.keyLockEnabled === enabled) {
      return;
    }
    this.state.keyLockEnabled = enabled && Boolean(this.soundTouchNode);
    if (this.soundTouchNode) {
      this.soundTouchNode.playbackRate.value = this.state.playbackRate;
      this.soundTouchNode.pitch.value = 1;
    }
    if (this.state.playing) {
      this.startSource(this.getCurrentTime());
    }
  }

  setSlipMode(enabled: boolean) {
    this.state.slipMode = enabled;
    if (!enabled) {
      this.slipReference = null;
    }
  }

  setQuantize(enabled: boolean) {
    this.state.quantizeEnabled = enabled;
  }

  setMasterDeck(enabled: boolean) {
    this.state.masterDeck = enabled;
    if (enabled) {
      this.state.syncEnabled = false;
    }
  }

  private applyFlanger(wet: number) {
    this.flangerSend.gain.value = wet;
    this.flangerWet.gain.value = wet;
    this.flangerFeedback.gain.value = 0.1 + wet * 0.25;
    this.flangerDepth.gain.value = 0.0008 + wet * 0.0018;
    this.flangerLfo.frequency.value = 0.08 + wet * 0.3;
  }

  setFXType(type: DeckFXType) {
    this.state.fx = { ...this.state.fx, type };
    if (this.state.fx.active) {
      this.activateFX();
    }
  }

  setFXWet(wet: number) {
    this.state.fx = { ...this.state.fx, wet: clamp(wet, 0, 1) };
    if (this.state.fx.active) {
      this.activateFX();
    }
  }

  setFXBeatFraction(beatFraction: number) {
    this.state.fx = { ...this.state.fx, beatFraction: clamp(beatFraction, 0.125, 4) };
    if (this.state.fx.active) {
      this.activateFX();
    }
  }

  activateFX(hold = false) {
    const type = this.state.fx.type;
    const wet = clamp(this.state.fx.wet, 0, 1);
    const beats = clamp(this.state.fx.beatFraction, 0.125, 4);
    if (this.state.fx.active) {
      this.clearFx();
    }
    this.padFxSnapshot = {
      loop: { ...this.state.loop },
      filter: { ...this.state.filter },
    };

    switch (type) {
      case 'echo':
        this.applyEcho(beats, wet);
        this.state.fx = { ...this.state.fx, type, wet, beatFraction: beats, active: true, hold, filterType: 'off' };
        break;
      case 'reverb':
        this.applyReverb(wet);
        this.state.fx = { ...this.state.fx, type, wet, beatFraction: beats, active: true, hold, filterType: 'off' };
        break;
      case 'filter':
        this.applyFilter(wet >= 0.5 ? 'hpf' : 'lpf', wet >= 0.5 ? 400 + wet * 3200 : 19000 - wet * 16000, 0.95);
        this.state.fx = { ...this.state.fx, type, wet, beatFraction: beats, active: true, hold, filterType: wet >= 0.5 ? 'hpf' : 'lpf' };
        break;
      case 'flanger':
        this.applyFlanger(wet);
        this.state.fx = { ...this.state.fx, type, wet, beatFraction: beats, active: true, hold, filterType: 'off' };
        break;
      case 'sweep':
        this.applyFilter('hpf', 300 + wet * 3500, 0.9);
        this.applyReverb(wet * 0.45);
        this.state.fx = { ...this.state.fx, type, wet, beatFraction: beats, active: true, hold, filterType: 'hpf' };
        break;
      case 'roll':
      case 'stutter':
        this.startSlipWindow();
        this.applyStutter(beats);
        this.state.fx = { ...this.state.fx, type, wet, beatFraction: beats, active: true, hold, filterType: 'off' };
        break;
      case 'brake':
        this.state.fx = { ...this.state.fx, type, wet, beatFraction: beats, active: true, hold: false, filterType: 'off' };
        this.applyBrake();
        break;
      default:
        this.state.fx = { ...this.state.fx, type: 'none', active: false, hold: false };
        break;
    }
    this.refreshPadState();
  }

  deactivateFX() {
    this.clearFx();
    this.refreshPadState();
  }

  private applyBrake() {
    if (!this.source) {
      return;
    }
    const startRate = this.state.playbackRate;
    const now = this.ctx.currentTime;
    this.source.playbackRate.cancelScheduledValues(now);
    this.source.playbackRate.setValueAtTime(startRate, now);
    this.source.playbackRate.exponentialRampToValueAtTime(0.05, now + 0.8);
    if (this.brakeTimeoutId !== null) {
      window.clearTimeout(this.brakeTimeoutId);
    }
    this.brakeTimeoutId = window.setTimeout(() => {
      this.pause();
      if (this.source) {
        this.source.playbackRate.value = this.state.playbackRate;
      }
      this.state.fx = { ...this.state.fx, active: false, hold: false };
    }, 820);
  }

  setPadPressed(pad: number, pressed: boolean) {
    if (pressed) {
      this.pressedPads.add(pad);
    } else {
      this.pressedPads.delete(pad);
    }
    this.refreshPadState();
  }

  setPadPulse(pad: number, pulsing: boolean) {
    if (pulsing) {
      this.pulsingPads.add(pad);
    } else {
      this.pulsingPads.delete(pad);
    }
    this.refreshPadState();
  }

  populateSamplerSlots() {
    if (!this.state.audioBuffer) {
      return;
    }
    const bpm = this.effectiveBpm() || 120;
    const sliceLength = clamp((60 / bpm) * 2, 0.2, 1.5);
    const usableDuration = Math.max(this.state.duration - sliceLength, 0);

    this.samplerSlots.forEach((slot, index) => {
      slot.buffer = this.state.audioBuffer;
      slot.state = {
        ...slot.state,
        loaded: true,
        playing: false,
        playbackMode: slot.state.playbackMode,
        start: usableDuration > 0 ? (usableDuration / 7) * index : 0,
        duration: sliceLength,
      };
      this.state.sampler[index] = { ...slot.state };
    });
    this.refreshPadState();
  }

  loadSamplerSlot(slotIndex: number, start: number, duration: number) {
    const slot = this.samplerSlots[slotIndex];
    if (!slot || !this.state.audioBuffer) {
      return false;
    }

    slot.buffer = this.state.audioBuffer;
    slot.state = {
      ...slot.state,
      loaded: true,
      playing: false,
      start: clamp(start, 0, this.state.duration),
      duration: clamp(duration, 0.1, Math.max(this.state.duration - start, 0.1)),
      name: `${this.state.fileName || 'Track'} ${slotIndex + 1}`,
    };
    this.state.sampler[slotIndex] = { ...slot.state };
    this.refreshPadState();
    return true;
  }

  playSamplerSlot(slotIndex: number) {
    const slot = this.samplerSlots[slotIndex];
    if (!slot?.buffer) {
      return false;
    }

    if (slot.source) {
      try {
        slot.source.stop();
      } catch {
        // Source may already be finishing.
      }
      slot.source.disconnect();
    }

    const source = this.ctx.createBufferSource();
    source.buffer = slot.buffer;
    source.playbackRate.value = slot.state.rate;
    source.loop = slot.state.playbackMode === 'loop';
    if (source.loop) {
      source.loopStart = slot.state.start;
      source.loopEnd = slot.state.start + slot.state.duration;
    }
    source.connect(slot.gainNode);
    if (source.loop) {
      source.start(0, slot.state.start);
    } else {
      source.start(0, slot.state.start, slot.state.duration);
    }
    slot.source = source;
    slot.state = { ...slot.state, playing: true };
    this.state.sampler[slotIndex] = { ...slot.state };
    this.refreshPadState();
    source.onended = () => {
      if (slot.source !== source) {
        return;
      }
      slot.source = null;
      slot.state = { ...slot.state, playing: false };
      this.state.sampler[slotIndex] = { ...slot.state };
      this.refreshPadState();
    };
    return true;
  }

  stopSamplerSlot(slotIndex: number) {
    const slot = this.samplerSlots[slotIndex];
    if (!slot?.source) {
      return false;
    }
    try {
      slot.source.stop();
    } catch {
      // Source may already be stopped.
    }
    slot.source.disconnect();
    slot.source = null;
    slot.state = { ...slot.state, playing: false };
    this.state.sampler[slotIndex] = { ...slot.state };
    this.refreshPadState();
    return true;
  }

  setSamplerVolume(slotIndex: number, volume: number) {
    const slot = this.samplerSlots[slotIndex];
    if (!slot) {
      return;
    }
    slot.state = { ...slot.state, volume: clamp(volume, 0, 1) };
    slot.gainNode.gain.value = slot.state.volume;
    this.state.sampler[slotIndex] = { ...slot.state };
    this.refreshPadState();
  }

  setSamplerRate(slotIndex: number, rate: number) {
    const slot = this.samplerSlots[slotIndex];
    if (!slot) {
      return;
    }
    slot.state = { ...slot.state, rate: clamp(rate, 0.5, 2) };
    this.state.sampler[slotIndex] = { ...slot.state };
    if (slot.source) {
      slot.source.playbackRate.value = slot.state.rate;
    }
    this.refreshPadState();
  }

  getLevel() {
    const data = new Uint8Array(this.analyser.frequencyBinCount);
    this.analyser.getByteFrequencyData(data);
    const total = data.reduce((sum, value) => sum + value, 0);
    return (total / data.length / 255) * 100;
  }

  destroy() {
    this.resetLoadedSource();
  }
}

export class AudioEngine {
  ctx: AudioContext | null = null;
  private readonly deckListeners: DeckListener[] = [];
  private readonly mixerListeners: MixerListener[] = [];
  private rafId: number | null = null;
  private decks: Record<DeckId, DeckRuntime> | null = null;
  private mixerState: MixerState = createDefaultMixerState();
  private masterGainNode: GainNode | null = null;
  private masterAnalyser: AnalyserNode | null = null;
  private cueAnalyser: AnalyserNode | null = null;
  private masterDestination: MediaStreamAudioDestinationNode | null = null;
  private cueDestination: MediaStreamAudioDestinationNode | null = null;
  private masterOutput: HTMLAudioElement | null = null;
  private cueOutput: HTMLAudioElement | null = null;
  private cueMasterSend: GainNode | null = null;
  private soundTouchReady = false;
  private readonly padPulseTimers: Record<DeckId, Partial<Record<number, number>>> = { A: {}, B: {} };

  async init() {
    if (this.ctx) {
      return;
    }

    this.ctx = new AudioContext();
    try {
      await SoundTouchNode.register(this.ctx, soundTouchProcessorUrl);
      this.soundTouchReady = true;
    } catch {
      this.soundTouchReady = false;
    }
    this.masterGainNode = this.ctx.createGain();
    this.masterAnalyser = this.ctx.createAnalyser();
    this.cueAnalyser = this.ctx.createAnalyser();
    this.masterDestination = this.ctx.createMediaStreamDestination();
    this.cueDestination = this.ctx.createMediaStreamDestination();

    const masterBus = this.ctx.createGain();
    const cueBus = this.ctx.createGain();
    this.cueMasterSend = this.ctx.createGain();

    this.masterGainNode.gain.value = this.mixerState.masterGain;
    masterBus.connect(this.masterGainNode);
    this.masterGainNode.connect(this.masterAnalyser);
    this.masterAnalyser.connect(this.masterDestination);

    cueBus.connect(this.cueAnalyser);
    this.cueAnalyser.connect(this.cueDestination);

    this.decks = {
      A: new DeckRuntime(this.ctx, masterBus, cueBus, this.soundTouchReady),
      B: new DeckRuntime(this.ctx, masterBus, cueBus, this.soundTouchReady),
    };
    this.setMasterDeck(this.mixerState.masterDeck ?? 'A');

    this.masterAnalyser.fftSize = 256;
    this.cueAnalyser.fftSize = 256;

    this.masterGainNode.connect(this.cueMasterSend);
    this.cueMasterSend.connect(cueBus);

    this.masterOutput = new Audio();
    this.masterOutput.autoplay = false;
    this.masterOutput.srcObject = this.masterDestination.stream;
    this.masterOutput.volume = 1;
    this.masterOutput.setAttribute('playsinline', 'true');

    this.cueOutput = new Audio();
    this.cueOutput.autoplay = false;
    this.cueOutput.srcObject = this.cueDestination.stream;
    this.cueOutput.volume = this.mixerState.headphoneLevel;
    this.cueOutput.setAttribute('playsinline', 'true');

    this.applyCrossfader();
    this.applyHeadphoneMix();
    this.startTicker();
  }

  private startTicker() {
    const tick = () => {
      if (!this.decks) {
        return;
      }
      this.decks.A.updateTransportState();
      this.decks.B.updateTransportState();
      this.applyBeatSync();
      const levelA = this.decks.A.getLevel();
      const levelB = this.decks.B.getLevel();
      const masterLevel = this.getAnalyserLevel(this.masterAnalyser);
      const cueLevel = this.getAnalyserLevel(this.cueAnalyser);

      this.mixerState.levels = {
        levelA,
        levelB,
        master: masterLevel,
        cue: cueLevel,
        peakA: decayPeak(this.mixerState.levels.peakA, levelA),
        peakB: decayPeak(this.mixerState.levels.peakB, levelB),
        masterPeak: decayPeak(this.mixerState.levels.masterPeak, masterLevel),
        cuePeak: decayPeak(this.mixerState.levels.cuePeak, cueLevel),
      };

      this.emitState({ decks: ['A', 'B'], mixer: true });
      this.rafId = window.requestAnimationFrame(tick);
    };
    this.rafId = window.requestAnimationFrame(tick);
  }

  private getAnalyserLevel(analyser: AnalyserNode | null) {
    if (!analyser) {
      return 0;
    }
    const data = new Uint8Array(analyser.frequencyBinCount);
    analyser.getByteFrequencyData(data);
    const total = data.reduce((sum, value) => sum + value, 0);
    return (total / data.length / 255) * 100;
  }

  private emitState(options?: { decks?: DeckId[]; mixer?: boolean }) {
    if (!this.decks) {
      return;
    }

    const decksToEmit = options?.decks ?? ['A', 'B'];
    decksToEmit.forEach((deckId) => {
      const snapshot = structuredCloneDeckState(this.decks![deckId].state);
      this.deckListeners.forEach((listener) => listener(deckId, snapshot));
    });

    if (options?.mixer ?? true) {
      const snapshot = structuredCloneMixerState(this.mixerState);
      this.mixerListeners.forEach((listener) => listener(snapshot));
    }
  }

  async resume() {
    if (this.ctx?.state === 'suspended') {
      await this.ctx.resume().catch(() => undefined);
    }
    await this.masterOutput?.play().catch(() => undefined);
    if (this.hasCueMonitorSource()) {
      await this.cueOutput?.play().catch(() => undefined);
    }
  }

  getDeck(id: DeckId) {
    return this.decks?.[id] ?? null;
  }

  getMixerState() {
    return structuredCloneMixerState(this.mixerState);
  }

  async inspectFile(file: File): Promise<TrackAnalysis> {
    await this.init();
    const arrayBuffer = await file.arrayBuffer();
    const audioBuffer = await this.ctx!.decodeAudioData(arrayBuffer.slice(0));
    return await analyzeBuffer(audioBuffer);
  }

  async loadArrayBuffer(deckId: DeckId, arrayBuffer: ArrayBuffer, fileName: string) {
    await this.init();
    const audioBuffer = await this.ctx!.decodeAudioData(arrayBuffer.slice(0));
    const analysis = await analyzeBuffer(audioBuffer);
    const deck = this.getDeck(deckId);
    if (!deck) {
      throw new Error(`Missing deck ${deckId}`);
    }
    deck.loadBuffer(audioBuffer, fileName, analysis);
    this.applySmartFaderAssist();
    this.emitState({ decks: [deckId], mixer: true });
    return analysis;
  }

  async loadFile(deckId: DeckId, file: File) {
    const arrayBuffer = await file.arrayBuffer();
    return this.loadArrayBuffer(deckId, arrayBuffer, file.name);
  }

  setCrossfader(value: number) {
    this.mixerState.crossfader = clamp(value, 0, 100);
    this.applyCrossfader();
    this.applySmartFaderAssist();
    this.emitState({ decks: ['A', 'B'], mixer: true });
  }

  private applyCrossfader() {
    if (!this.decks) {
      return;
    }
    const position = this.mixerState.crossfader / 100;
    const deckAGain = Math.cos(position * (Math.PI / 2));
    const deckBGain = Math.sin(position * (Math.PI / 2));
    this.decks.A.crossfaderGain.gain.value = deckAGain;
    this.decks.B.crossfaderGain.gain.value = deckBGain;
  }

  private applyHeadphoneMix() {
    if (!this.decks) {
      return;
    }
    const masterAmount = (this.mixerState.headphoneMix + 1) / 2;
    const cueAmount = 1 - masterAmount;
    const cueGain = Math.sqrt(cueAmount);
    const masterGain = this.mixerState.cueMaster ? Math.sqrt(masterAmount) : 0;

    this.decks.A.cueSendGain.gain.value = this.decks.A.state.cueEnabled || this.decks.A.isCuePreviewing() ? cueGain : 0;
    this.decks.B.cueSendGain.gain.value = this.decks.B.state.cueEnabled || this.decks.B.isCuePreviewing() ? cueGain : 0;
    if (this.cueMasterSend) {
      this.cueMasterSend.gain.value = masterGain;
    }
  }

  private hasCueMonitorSource() {
    if (!this.decks) {
      return this.mixerState.cueMaster;
    }

    return (
      this.mixerState.cueMaster ||
      this.decks.A.state.cueEnabled ||
      this.decks.B.state.cueEnabled ||
      this.decks.A.isCuePreviewing() ||
      this.decks.B.isCuePreviewing()
    );
  }

  setMasterGain(value: number) {
    this.mixerState.masterGain = clamp(value, 0, 1.2);
    if (this.masterGainNode) {
      rampAudioParam(this.masterGainNode.gain, this.mixerState.masterGain, this.ctx?.currentTime ?? 0, 0.02);
    }
    this.emitState({ mixer: true });
  }

  setHeadphoneLevel(value: number) {
    this.mixerState.headphoneLevel = clamp(value, 0, 1);
    if (this.cueOutput) {
      this.cueOutput.volume = this.mixerState.headphoneLevel;
    }
    this.emitState({ mixer: true });
  }

  setHeadphoneMix(value: number) {
    this.mixerState.headphoneMix = clamp(value, -1, 1);
    this.applyHeadphoneMix();
    this.emitState({ decks: ['A', 'B'], mixer: true });
  }

  toggleHeadphoneCue(deckId: DeckId) {
    const deck = this.getDeck(deckId);
    if (!deck) {
      return;
    }
    deck.setCueEnabled(!deck.state.cueEnabled);
    this.applyHeadphoneMix();
    this.emitState({ decks: [deckId] });
  }

  setHeadphoneCue(deckId: DeckId, enabled: boolean) {
    const deck = this.getDeck(deckId);
    if (!deck) {
      return;
    }
    deck.setCueEnabled(enabled);
    this.applyHeadphoneMix();
    this.emitState({ decks: [deckId] });
  }

  setHeadphoneCueMaster(enabled: boolean) {
    this.mixerState.cueMaster = enabled;
    this.applyHeadphoneMix();
    this.emitState({ decks: ['A', 'B'], mixer: true });
  }

  setSmartFader(enabled: boolean) {
    this.mixerState.smartFader = enabled;
    this.applySmartFaderAssist();
    this.emitState({ decks: ['A', 'B'], mixer: true });
  }

  setDeckVolume(deckId: DeckId, value: number) {
    this.getDeck(deckId)?.setVolume(value);
    this.emitState({ decks: [deckId] });
  }

  setDeckEQ(deckId: DeckId, band: 'hi' | 'mid' | 'lo' | 'gain', value: number) {
    this.getDeck(deckId)?.setEQ(band, value);
    this.emitState({ decks: [deckId] });
  }

  setDeckTempo(deckId: DeckId, tempo: number) {
    const deck = this.getDeck(deckId);
    if (!deck) {
      return;
    }
    deck.setSyncEnabled(false);
    deck.setTempo(tempo);
    this.emitState({ decks: [deckId] });
  }

  setDeckManualBpm(deckId: DeckId, bpm: number | null) {
    const deck = this.getDeck(deckId);
    if (!deck) {
      return;
    }
    deck.setSyncEnabled(false);
    deck.setManualBpm(bpm);
    this.emitState({ decks: [deckId] });
  }

  setDeckFilter(deckId: DeckId, knobValue: number) {
    const deck = this.getDeck(deckId);
    if (!deck) {
      return;
    }
    deck.setFilterKnob(knobValue);
    if (deckId === 'A') {
      this.mixerState.cfxA = knobValue;
    } else {
      this.mixerState.cfxB = knobValue;
    }
    this.emitState({ decks: [deckId], mixer: true });
  }

  setDeckWaveformZoom(deckId: DeckId, zoom: number) {
    this.getDeck(deckId)?.setWaveformZoom(zoom);
    this.emitState({ decks: [deckId] });
  }

  setDeckWaveformOffset(deckId: DeckId, offset: number) {
    this.getDeck(deckId)?.setWaveformOffset(offset);
    this.emitState({ decks: [deckId] });
  }

  setDeckKeyLock(deckId: DeckId, enabled: boolean) {
    this.getDeck(deckId)?.setKeyLock(enabled);
    this.emitState({ decks: [deckId] });
  }

  setDeckSlipMode(deckId: DeckId, enabled: boolean) {
    this.getDeck(deckId)?.setSlipMode(enabled);
    this.emitState({ decks: [deckId] });
  }

  setDeckQuantize(deckId: DeckId, enabled: boolean) {
    this.getDeck(deckId)?.setQuantize(enabled);
    this.emitState({ decks: [deckId] });
  }

  setMasterDeck(deckId: DeckId) {
    this.mixerState.masterDeck = deckId;
    if (this.decks) {
      this.decks.A.setMasterDeck(deckId === 'A');
      this.decks.B.setMasterDeck(deckId === 'B');
    }
    this.applySmartFaderAssist();
    this.emitState({ decks: ['A', 'B'], mixer: true });
  }

  setDeckFXType(deckId: DeckId, type: DeckFXType) {
    this.getDeck(deckId)?.setFXType(type);
    this.emitState({ decks: [deckId] });
  }

  setDeckFXWet(deckId: DeckId, wet: number) {
    this.getDeck(deckId)?.setFXWet(wet);
    this.emitState({ decks: [deckId] });
  }

  setDeckFXBeatFraction(deckId: DeckId, beatFraction: number) {
    this.getDeck(deckId)?.setFXBeatFraction(beatFraction);
    this.emitState({ decks: [deckId] });
  }

  activateDeckFX(deckId: DeckId, hold = false) {
    this.getDeck(deckId)?.activateFX(hold);
    this.emitState({ decks: [deckId] });
  }

  deactivateDeckFX(deckId: DeckId) {
    this.getDeck(deckId)?.deactivateFX();
    this.emitState({ decks: [deckId] });
  }

  setPadMode(deckId: DeckId, mode: PadMode) {
    this.getDeck(deckId)?.setPadMode(mode);
    this.emitState({ decks: [deckId] });
  }

  setPadPressed(deckId: DeckId, pad: number, pressed: boolean) {
    this.getDeck(deckId)?.setPadPressed(pad, pressed);
    this.emitState({ decks: [deckId] });
  }

  pulsePad(deckId: DeckId, pad: number, duration = 140) {
    const deck = this.getDeck(deckId);
    if (!deck) {
      return;
    }
    const existingTimer = this.padPulseTimers[deckId][pad];
    if (existingTimer !== undefined) {
      window.clearTimeout(existingTimer);
    }
    deck.setPadPulse(pad, true);
    this.emitState({ decks: [deckId] });
    this.padPulseTimers[deckId][pad] = window.setTimeout(() => {
      const activeDeck = this.getDeck(deckId);
      if (!activeDeck) {
        return;
      }
      activeDeck.setPadPulse(pad, false);
      delete this.padPulseTimers[deckId][pad];
      this.emitState({ decks: [deckId] });
    }, duration);
  }

  play(deckId: DeckId) {
    this.getDeck(deckId)?.play();
    this.applySmartFaderAssist();
    this.emitState({ decks: ['A', 'B'], mixer: true });
  }

  pause(deckId: DeckId) {
    this.getDeck(deckId)?.pause();
    this.applySmartFaderAssist();
    this.emitState({ decks: ['A', 'B'], mixer: true });
  }

  cueTap(deckId: DeckId) {
    this.getDeck(deckId)?.cueTap();
    this.emitState({ decks: [deckId] });
  }

  cuePress(deckId: DeckId) {
    this.getDeck(deckId)?.cuePress();
    this.applyHeadphoneMix();
    void this.enableCueMonitor(this.hasCueMonitorSource()).catch(() => undefined);
    this.emitState({ decks: [deckId] });
  }

  cueRelease(deckId: DeckId) {
    this.getDeck(deckId)?.cueRelease();
    this.applyHeadphoneMix();
    void this.enableCueMonitor(this.hasCueMonitorSource()).catch(() => undefined);
    this.emitState({ decks: [deckId] });
  }

  nudge(deckId: DeckId, direction: number) {
    this.getDeck(deckId)?.nudge(direction);
  }

  scratch(deckId: DeckId, delta: number, mode: JogActionMode = 'scratch') {
    const deck = this.getDeck(deckId);
    if (!deck) {
      return;
    }
    deck.scratch(delta, mode);
    deck.updateJogAngle(delta);
    this.emitState({ decks: [deckId] });
  }

  playTransitionNoise(deckId: DeckId, recipe: AssistTransitionNoiseRecipe) {
    this.getDeck(deckId)?.playTransitionNoise(recipe);
  }

  touchJog(deckId: DeckId, touched: boolean) {
    this.getDeck(deckId)?.setJogTouched(touched);
    this.emitState({ decks: [deckId] });
  }

  rotateJog(deckId: DeckId, delta: number) {
    const deck = this.getDeck(deckId);
    if (!deck) {
      return;
    }
    deck.updateJogAngle(delta);
    this.emitState({ decks: [deckId] });
  }

  syncDeck(deckId: DeckId) {
    const deck = this.getDeck(deckId);
    const targetDeckId = this.mixerState.masterDeck && this.mixerState.masterDeck !== deckId
      ? this.mixerState.masterDeck
      : deckId === 'A' ? 'B' : 'A';
    const other = this.getDeck(targetDeckId);
    if (!deck || !other || !deck.state.loaded || !other.state.loaded) {
      return;
    }

    if (deck.state.masterDeck) {
      deck.setSyncEnabled(false);
      this.emitState({ decks: [deckId] });
      return;
    }

    if (deck.state.syncEnabled) {
      deck.setSyncEnabled(false);
      this.emitState({ decks: [deckId] });
      return;
    }

    const targetBpm = other.state.manualBpm ?? other.state.bpm;
    const baseBpm = deck.state.manualBpm ?? deck.state.bpm;
    if (baseBpm <= 0 || targetBpm <= 0) {
      return;
    }

    deck.setSyncEnabled(true);
    this.alignDeckToMaster(deckId, targetDeckId, true);
    this.applySmartFaderAssist();
    this.emitState({ decks: ['A', 'B'], mixer: true });
  }

  jumpToTrackStart(deckId: DeckId) {
    const deck = this.getDeck(deckId);
    if (!deck) {
      return;
    }
    deck.seekTo(0);
    this.emitState({ decks: [deckId] });
  }

  seekTo(deckId: DeckId, time: number) {
    const deck = this.getDeck(deckId);
    if (!deck) {
      return;
    }
    deck.seekTo(time);
    deck.updateTransportState();
    this.emitState({ decks: [deckId] });
  }

  private alignDeckToMaster(deckId: DeckId, masterDeckId: DeckId, alignPhase: boolean) {
    const deck = this.getDeck(deckId);
    const masterDeck = this.getDeck(masterDeckId);
    if (!deck || !masterDeck || !deck.state.loaded || !masterDeck.state.loaded) {
      return;
    }

    const targetBpm = masterDeck.state.manualBpm ?? masterDeck.state.bpm;
    const baseBpm = deck.state.manualBpm ?? deck.state.bpm;
    if (baseBpm <= 0 || targetBpm <= 0) {
      return;
    }

    const newTempo = ((targetBpm / baseBpm) - 1) * 100;
    deck.setTempo(newTempo);

    if (!alignPhase) {
      return;
    }

    const beatDuration = 60 / targetBpm;
    const otherPhase = masterDeck.state.beatPhase;
    const currentBeats = deck.getCurrentTime() / beatDuration;
    let alignedBeats = Math.floor(currentBeats) + otherPhase;
    if (alignedBeats < currentBeats - 0.5) {
      alignedBeats += 1;
    }
    deck.seekTo(alignedBeats * beatDuration);
  }

  private applyBeatSync() {
    if (!this.decks) {
      return;
    }

    const masterDeckId = this.mixerState.masterDeck;
    if (!masterDeckId) {
      return;
    }

    const masterDeck = this.getDeck(masterDeckId);
    if (!masterDeck || !masterDeck.state.loaded) {
      return;
    }

    (['A', 'B'] as DeckId[]).forEach((deckId) => {
      if (deckId === masterDeckId) {
        return;
      }
      const deck = this.getDeck(deckId);
      if (!deck || !deck.state.syncEnabled || !deck.state.loaded) {
        return;
      }
      this.alignDeckToMaster(deckId, masterDeckId, false);
    });
  }

  private applySmartFaderAssist() {
    if (!this.decks || !this.mixerState.smartFader) {
      return;
    }

    const deckA = this.decks.A;
    const deckB = this.decks.B;
    if (deckA.state.playing && !deckB.state.playing) {
      this.mixerState.crossfader = 0;
      this.applyCrossfader();
    } else if (deckB.state.playing && !deckA.state.playing) {
      this.mixerState.crossfader = 100;
      this.applyCrossfader();
    }

    const position = this.mixerState.crossfader / 100;
    const weightA = Math.cos(position * (Math.PI / 2)) ** 2;
    const weightB = Math.sin(position * (Math.PI / 2)) ** 2;

    if (deckA.state.loaded) {
      deckA.setEQ('lo', 18 + weightA * 67);
    }
    if (deckB.state.loaded) {
      deckB.setEQ('lo', 18 + weightB * 67);
    }

    const masterDeckId = this.mixerState.masterDeck ?? (weightA >= weightB ? 'A' : 'B');
    const followerDeckId = masterDeckId === 'A' ? 'B' : 'A';
    const masterDeck = this.getDeck(masterDeckId);
    const followerDeck = this.getDeck(followerDeckId);
    if (!masterDeck || !followerDeck || !masterDeck.state.loaded || !followerDeck.state.loaded) {
      return;
    }

    const targetBpm = (masterDeck.state.manualBpm ?? masterDeck.state.bpm) * masterDeck.state.playbackRate;
    const followerBaseBpm = followerDeck.state.manualBpm ?? followerDeck.state.bpm;
    if (targetBpm <= 0 || followerBaseBpm <= 0) {
      return;
    }

    const matchedTempo = clamp(((targetBpm / followerBaseBpm) - 1) * 100, -10, 10);
    followerDeck.setTempo(matchedTempo);
  }

  setHotCue(deckId: DeckId, index: number, time?: number) {
    this.getDeck(deckId)?.setHotCue(index, time);
    this.emitState({ decks: [deckId] });
  }

  clearHotCue(deckId: DeckId, index: number) {
    this.getDeck(deckId)?.clearHotCue(index);
    this.emitState({ decks: [deckId] });
  }

  jumpHotCue(deckId: DeckId, index: number) {
    this.getDeck(deckId)?.jumpHotCue(index);
    this.emitState({ decks: [deckId] });
  }

  setLoop(deckId: DeckId, start: number, end: number, beats: number) {
    this.getDeck(deckId)?.setLoop(start, end, beats);
    this.emitState({ decks: [deckId] });
  }

  clearLoop(deckId: DeckId) {
    this.getDeck(deckId)?.clearLoop();
    this.emitState({ decks: [deckId] });
  }

  engagePadFx(deckId: DeckId, pad: number) {
    this.getDeck(deckId)?.engagePadFx(pad);
    this.emitState({ decks: [deckId] });
  }

  releasePadFx(deckId: DeckId) {
    this.getDeck(deckId)?.releasePadFx();
    this.emitState({ decks: [deckId] });
  }

  loadSamplerSlotFromDeck(deckId: DeckId, slotIndex: number, start: number, duration: number) {
    const loaded = this.getDeck(deckId)?.loadSamplerSlot(slotIndex, start, duration) ?? false;
    this.emitState({ decks: [deckId] });
    return loaded;
  }

  playSamplerSlot(deckId: DeckId, slotIndex: number) {
    const played = this.getDeck(deckId)?.playSamplerSlot(slotIndex) ?? false;
    this.emitState({ decks: [deckId] });
    return played;
  }

  stopSamplerSlot(deckId: DeckId, slotIndex: number) {
    const stopped = this.getDeck(deckId)?.stopSamplerSlot(slotIndex) ?? false;
    this.emitState({ decks: [deckId] });
    return stopped;
  }

  setSamplerSlotVolume(deckId: DeckId, slotIndex: number, volume: number) {
    this.getDeck(deckId)?.setSamplerVolume(slotIndex, volume);
    this.emitState({ decks: [deckId] });
  }

  setSamplerSlotRate(deckId: DeckId, slotIndex: number, rate: number) {
    this.getDeck(deckId)?.setSamplerRate(slotIndex, rate);
    this.emitState({ decks: [deckId] });
  }

  getRecordingStream() {
    return this.masterDestination?.stream ?? null;
  }

  getHeadphoneStream() {
    return this.cueDestination?.stream ?? null;
  }

  supportsSinkSelection() {
    return Boolean(this.masterOutput && 'setSinkId' in this.masterOutput);
  }

  async getAudioOutputDevices(): Promise<AudioOutputDevice[]> {
    if (!navigator.mediaDevices?.enumerateDevices) {
      return [];
    }

    const devices = await navigator.mediaDevices.enumerateDevices().catch(() => []);
    return devices
      .filter((device) => device.kind === 'audiooutput')
      .map((device) => ({
        deviceId: device.deviceId || 'default',
        label: device.label || 'System Default',
      }));
  }

  async setMasterSink(deviceId: string) {
    if (!this.masterOutput || !('setSinkId' in this.masterOutput)) {
      return false;
    }
    try {
      await (this.masterOutput as HTMLAudioElement & { setSinkId(device: string): Promise<void> }).setSinkId(deviceId);
      await this.masterOutput.play().catch(() => undefined);
      return true;
    } catch {
      return false;
    }
  }

  async setHeadphoneSink(deviceId: string) {
    if (!this.cueOutput || !('setSinkId' in this.cueOutput)) {
      return false;
    }
    try {
      await (this.cueOutput as HTMLAudioElement & { setSinkId(device: string): Promise<void> }).setSinkId(deviceId);
      return true;
    } catch {
      return false;
    }
  }

  async enableCueMonitor(enabled: boolean) {
    if (!this.cueOutput) {
      return;
    }
    if (enabled) {
      await this.cueOutput.play().catch(() => undefined);
      return;
    }
    this.cueOutput.pause();
  }

  onDeckUpdate(listener: DeckListener) {
    this.deckListeners.push(listener);
  }

  offDeckUpdate(listener: DeckListener) {
    const index = this.deckListeners.indexOf(listener);
    if (index >= 0) {
      this.deckListeners.splice(index, 1);
    }
  }

  onMixerUpdate(listener: MixerListener) {
    this.mixerListeners.push(listener);
  }

  offMixerUpdate(listener: MixerListener) {
    const index = this.mixerListeners.indexOf(listener);
    if (index >= 0) {
      this.mixerListeners.splice(index, 1);
    }
  }

  destroy() {
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.decks?.A.destroy();
    this.decks?.B.destroy();
    this.masterOutput?.pause();
    this.masterOutput = null;
    this.cueOutput?.pause();
    this.cueOutput = null;
    this.ctx?.close().catch(() => undefined);
    this.ctx = null;
    this.decks = null;
  }
}

function structuredCloneDeckState(state: DeckState): DeckState {
  return {
    ...state,
    eq: { ...state.eq },
    filter: { ...state.filter },
    loop: { ...state.loop },
    hotCues: [...state.hotCues],
    pads: state.pads.map((pad) => ({
      ...pad,
      value: pad.value && typeof pad.value === 'object' ? { ...pad.value } : pad.value,
    })),
    activePads: [...state.activePads],
    sampler: state.sampler.map((slot) => ({ ...slot })),
    fx: { ...state.fx },
    waveformBands: state.waveformBands
      ? {
          low: state.waveformBands.low,
          mid: state.waveformBands.mid,
          high: state.waveformBands.high,
        }
      : null,
  };
}

function structuredCloneMixerState(state: MixerState): MixerState {
  return {
    ...state,
    levels: { ...state.levels },
  };
}

function buildBeatGrid(duration: number, bpm: number) {
  if (!Number.isFinite(duration) || duration <= 0 || !Number.isFinite(bpm) || bpm <= 0) {
    return [];
  }

  const interval = 60 / bpm;
  const beats: number[] = [];
  for (let time = 0; time < duration; time += interval) {
    beats.push(Number(time.toFixed(3)));
    if (beats.length >= 512) {
      break;
    }
  }
  return beats;
}

function hashWaveformSeed(seed: string) {
  return Array.from(seed).reduce((hash, character) => {
    return ((hash << 5) - hash + character.charCodeAt(0)) >>> 0;
  }, 2166136261);
}

function createSyntheticWaveform(duration: number, seed: string, count = 1024) {
  const waveformPeaks = new Float32Array(count);
  const low = new Float32Array(count);
  const mid = new Float32Array(count);
  const high = new Float32Array(count);
  let state = hashWaveformSeed(seed || `stream:${duration}`);

  for (let index = 0; index < count; index += 1) {
    state = (state * 1664525 + 1013904223) >>> 0;
    const noise = state / 0xffffffff;
    const position = index / Math.max(count - 1, 1);
    const phraseContour = Math.abs(Math.sin(position * Math.PI * 5.5));
    const sectionEnergy = 0.3 + 0.35 * Math.abs(Math.sin(position * Math.PI * 2.2 + noise));
    const accent = 0.2 + 0.18 * Math.abs(Math.sin(position * Math.PI * duration * 0.09));
    const peak = clamp(sectionEnergy + phraseContour * 0.22 + accent * noise, 0.08, 0.96);
    waveformPeaks[index] = peak;
    low[index] = clamp(peak * (0.72 + noise * 0.18), 0, 1);
    mid[index] = clamp(peak * (0.58 + (1 - noise) * 0.24), 0, 1);
    high[index] = clamp(peak * (0.34 + noise * 0.42), 0, 1);
  }

  return {
    waveformPeaks,
    waveformBands: { low, mid, high },
  };
}

async function analyzeBuffer(buffer: AudioBuffer): Promise<TrackAnalysis> {
  const fallbackBpm = detectBPM(buffer);
  const fallbackKey = detectKey(buffer);
  const waveformPeaks = extractPeaks(buffer, 1024);
  const waveformBands = extractWaveformBands(buffer, 1024);
  const essentiaAnalysis = await analyzeBufferWithEssentia(buffer);

  return {
    waveformPeaks,
    waveformBands,
    bpm: essentiaAnalysis?.bpm ?? fallbackBpm,
    key: essentiaAnalysis?.key ?? fallbackKey,
    duration: buffer.duration,
    analysisSource: essentiaAnalysis?.analysisSource ?? 'fallback',
    beats: essentiaAnalysis?.beats.length ? essentiaAnalysis.beats : buildBeatGrid(buffer.duration, fallbackBpm),
    chroma: essentiaAnalysis?.chroma.length ? essentiaAnalysis.chroma : Array.from({ length: 12 }, () => 0),
    mfcc: essentiaAnalysis?.mfcc.length ? essentiaAnalysis.mfcc : Array.from({ length: 13 }, () => 0),
    loudness: essentiaAnalysis?.loudness ?? null,
    confidence: essentiaAnalysis?.confidence ?? null,
  };
}

function detectBPM(buffer: AudioBuffer): number {
  const data = buffer.getChannelData(0);
  const sampleRate = buffer.sampleRate;
  const envelope = new Float32Array(data.length);
  let running = 0;

  for (let index = 0; index < data.length; index += 1) {
    running += (Math.abs(data[index]) - running) * 0.04;
    envelope[index] = running;
  }

  const windowSize = Math.floor(sampleRate * 0.05);
  const peaks: number[] = [];
  for (let cursor = windowSize; cursor < envelope.length - windowSize; cursor += windowSize) {
    let maxValue = 0;
    let peakIndex = cursor;
    for (let sample = cursor; sample < Math.min(cursor + windowSize, envelope.length); sample += 1) {
      if (envelope[sample] > maxValue) {
        maxValue = envelope[sample];
        peakIndex = sample;
      }
    }
    if (maxValue > 0.01) {
      peaks.push(peakIndex);
    }
  }

  const candidates = new Map<number, number>();
  for (let index = 1; index < peaks.length; index += 1) {
    const intervalSeconds = (peaks[index] - peaks[index - 1]) / sampleRate;
    if (intervalSeconds <= 0) {
      continue;
    }
    let bpm = 60 / intervalSeconds;
    while (bpm < 70) bpm *= 2;
    while (bpm > 160) bpm /= 2;
    const rounded = Math.round(bpm);
    candidates.set(rounded, (candidates.get(rounded) ?? 0) + 1);
  }

  let bestBpm = 120;
  let bestCount = 0;
  candidates.forEach((count, bpm) => {
    if (count > bestCount) {
      bestCount = count;
      bestBpm = bpm;
    }
  });

  return bestBpm;
}

function detectKey(buffer: AudioBuffer): string {
  const keys = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const data = buffer.getChannelData(0);
  const sampleRate = buffer.sampleRate;
  const chroma = new Float32Array(12);
  const fftWindow = 4096;
  const limit = Math.min(data.length, sampleRate * 12);

  for (let offset = 0; offset + fftWindow < limit; offset += fftWindow) {
    for (let index = 1; index < fftWindow; index += 1) {
      const value = data[offset + index];
      const frequency = (index * sampleRate) / fftWindow;
      if (frequency < 60 || frequency > 2000) {
        continue;
      }
      const noteNumber = 69 + 12 * Math.log2(frequency / 440);
      const chromaIndex = ((Math.round(noteNumber) % 12) + 12) % 12;
      chroma[chromaIndex] += value * value;
    }
  }

  let root = 0;
  for (let index = 1; index < chroma.length; index += 1) {
    if (chroma[index] > chroma[root]) {
      root = index;
    }
  }

  const majorThird = chroma[(root + 4) % 12];
  const minorThird = chroma[(root + 3) % 12];
  return `${keys[root]}${minorThird > majorThird ? 'm' : ''}`;
}

function extractPeaks(buffer: AudioBuffer, count: number) {
  const data = buffer.getChannelData(0);
  const block = Math.max(1, Math.floor(data.length / count));
  const peaks = new Float32Array(count);
  let maxPeak = 0;

  for (let index = 0; index < count; index += 1) {
    const start = index * block;
    let peak = 0;
    for (let sample = 0; sample < block && start + sample < data.length; sample += 1) {
      peak = Math.max(peak, Math.abs(data[start + sample]));
    }
    peaks[index] = peak;
    maxPeak = Math.max(maxPeak, peak);
  }

  if (maxPeak > 0) {
    for (let index = 0; index < peaks.length; index += 1) {
      const normalized = peaks[index] / maxPeak;
      peaks[index] = Math.min(1, Math.pow(normalized, 0.72));
    }
  }

  return peaks;
}

function extractWaveformBands(buffer: AudioBuffer, count: number): WaveformBands {
  const data = buffer.getChannelData(0);
  const block = Math.max(1, Math.floor(data.length / count));
  const low = new Float32Array(count);
  const mid = new Float32Array(count);
  const high = new Float32Array(count);
  let maxLow = 0;
  let maxMid = 0;
  let maxHigh = 0;

  for (let index = 0; index < count; index += 1) {
    const start = index * block;
    let lowEnergy = 0;
    let midEnergy = 0;
    let highEnergy = 0;
    let lowPass = 0;
    let midPass = 0;
    let previous = 0;

    for (let sample = 0; sample < block && start + sample < data.length; sample += 1) {
      const value = data[start + sample];
      const absValue = Math.abs(value);
      lowPass += (absValue - lowPass) * 0.02;
      midPass += (absValue - midPass) * 0.15;
      const highPass = Math.abs(value - previous);
      previous = value;

      lowEnergy = Math.max(lowEnergy, lowPass);
      midEnergy = Math.max(midEnergy, Math.max(midPass - lowPass, 0));
      highEnergy = Math.max(highEnergy, highPass);
    }

    low[index] = lowEnergy;
    mid[index] = midEnergy;
    high[index] = highEnergy;
    maxLow = Math.max(maxLow, lowEnergy);
    maxMid = Math.max(maxMid, midEnergy);
    maxHigh = Math.max(maxHigh, highEnergy);
  }

  for (let index = 0; index < count; index += 1) {
    low[index] = maxLow > 0 ? clamp(Math.pow(low[index] / maxLow, 0.75), 0, 1) : 0;
    mid[index] = maxMid > 0 ? clamp(Math.pow(mid[index] / maxMid, 0.75), 0, 1) : 0;
    high[index] = maxHigh > 0 ? clamp(Math.pow(high[index] / maxHigh, 0.75), 0, 1) : 0;
  }

  return { low, mid, high };
}

export const audioEngine = new AudioEngine();
