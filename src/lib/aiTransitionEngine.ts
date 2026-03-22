import type { DeckId, DeckState, MixerState } from './audioEngine';
import type { MixRecommendation, StyleProfile } from './mixAdvisor';

export interface TransitionTrackSnapshot {
  id: string;
  title: string;
  artist: string;
  bpm: number | null;
  key: string | null;
  duration: number | null;
  beats: number[];
  loudness: number | null;
  analysisConfidence: number | null;
  waveformPeaks: Float32Array | null;
  waveformBands: { low: Float32Array; mid: Float32Array; high: Float32Array } | null;
  styleProfile: StyleProfile | null;
  mixRecommendation: MixRecommendation | null;
}

export interface TransitionNoiseRecipe {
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

export interface TransitionPlan {
  id: string;
  mode: 'learning' | 'assist';
  status: 'idle' | 'waiting' | 'ready' | 'executing';
  confidence: number;
  referenceDeckId: DeckId | null;
  incomingDeckId: DeckId | null;
  referenceTrackId: string | null;
  incomingTrackId: string | null;
  referenceTrackTitle: string | null;
  incomingTrackTitle: string | null;
  reason: string;
  overlays: string[];
  waitBars: number;
  phraseBoundaryBars: number;
  barsUntilBoundary: number;
  energyGap: number;
  bpmDiff: number;
  lowClash: boolean;
  recommendedActions: Array<'sync' | 'bass_swap' | 'fade' | 'tempo_trim' | 'noise_burst'>;
  noiseRecipe: TransitionNoiseRecipe | null;
  assistNarration: string[];
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function hashString(input: string) {
  let hash = 2166136261;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function inferReferenceDeck(deckA: DeckState, deckB: DeckState, mixer: MixerState): DeckId | null {
  if (deckA.playing && !deckB.playing) return 'A';
  if (deckB.playing && !deckA.playing) return 'B';
  if (mixer.masterDeck && ((mixer.masterDeck === 'A' && deckA.loaded) || (mixer.masterDeck === 'B' && deckB.loaded))) {
    return mixer.masterDeck;
  }
  if (deckA.loaded && !deckB.loaded) return 'A';
  if (!deckA.loaded && deckB.loaded) return 'B';
  if (deckA.loaded && deckB.loaded) return mixer.crossfader <= 50 ? 'A' : 'B';
  return null;
}

function getBeatDuration(deck: DeckState) {
  const bpm = (deck.manualBpm ?? deck.bpm) * deck.playbackRate;
  return bpm > 0 ? 60 / bpm : 0.5;
}

function estimateBarsFromBeats(deck: DeckState, track: TransitionTrackSnapshot | null) {
  if (!track || track.beats.length === 0) {
    const beatDuration = getBeatDuration(deck);
    return beatDuration > 0 ? deck.currentTime / (beatDuration * 4) : 0;
  }

  const beatDuration = getBeatDuration(deck);
  if (beatDuration <= 0) {
    return 0;
  }

  const beatIndex = clamp(deck.currentTime / beatDuration, 0, Math.max(track.beats.length - 1, 0));
  return beatIndex / 4;
}

function estimateTrackEnergy(track: TransitionTrackSnapshot | null, deck: DeckState) {
  if (!track) {
    return 50;
  }

  const waveformEnergy = track.waveformPeaks && track.waveformPeaks.length > 0
    ? Array.from(track.waveformPeaks.slice(0, Math.min(track.waveformPeaks.length, 64))).reduce((sum, value) => sum + Math.abs(value), 0) / Math.min(track.waveformPeaks.length, 64)
    : 0.45;
  const bandEnergy = track.waveformBands
    ? (Array.from(track.waveformBands.low.slice(0, 32)).reduce((sum, value) => sum + value, 0)
      + Array.from(track.waveformBands.mid.slice(0, 32)).reduce((sum, value) => sum + value, 0)
      + Array.from(track.waveformBands.high.slice(0, 32)).reduce((sum, value) => sum + value, 0)) / 96
    : 0.4;
  const loudness = track.loudness !== null ? clamp((track.loudness + 60) / 60, 0, 1) : 0.5;
  const playingBoost = deck.playing ? 0.08 : 0;
  return clamp(((waveformEnergy + bandEnergy) / 2) * 100 + loudness * 18 + playingBoost * 100, 0, 100);
}

function buildNoiseRecipe(
  track: TransitionTrackSnapshot,
  seedSource: string,
  intensity: number,
  familyHint: TransitionNoiseRecipe['family'],
  bpmDiff: number,
): TransitionNoiseRecipe {
  const seed = hashString(seedSource);
  const styleBars = track.styleProfile?.transitionLengthBars ?? 8;
  const baseDuration = clamp(styleBars * 220, 700, 3200);
  const bursts = clamp(Math.round(styleBars / 4), 1, 4);
  const burstSpacingMs = clamp(baseDuration / Math.max(bursts, 1), 150, 1100);
  const color = track.styleProfile?.preferredFx === 'reverb' ? 'pink' : 'white';
  const family = bpmDiff > 2.5 ? 'stutter' : familyHint;
  const gain = clamp(0.12 + intensity * 0.003, 0.12, 0.34);
  const sweepStartHz = clamp(140 + (seed % 220), 110, 620);
  const sweepEndHz = clamp(2200 + (seed % 2600), 1800, 6200);
  const bandpassHz = clamp(400 + (seed % 1600), 280, 2400);

  return {
    seed,
    family,
    durationMs: baseDuration,
    bursts,
    burstSpacingMs,
    gain,
    sweepStartHz,
    sweepEndHz,
    bandpassHz,
    color,
  };
}

function buildActionList(plan: Pick<TransitionPlan, 'bpmDiff' | 'lowClash' | 'energyGap' | 'waitBars'>) {
  const actions: Array<'sync' | 'bass_swap' | 'fade' | 'tempo_trim' | 'noise_burst'> = [];
  if (plan.bpmDiff > 0.75) actions.push('sync');
  if (plan.bpmDiff > 0.4) actions.push('tempo_trim');
  if (plan.lowClash) actions.push('bass_swap');
  if (plan.energyGap > 18) actions.push('fade');
  actions.push('noise_burst');
  return actions;
}

function describePlan(plan: Pick<TransitionPlan, 'waitBars' | 'lowClash' | 'bpmDiff' | 'energyGap' | 'incomingTrackTitle'>) {
  const overlays: string[] = [];
  if (plan.waitBars > 0) {
    overlays.push(`Wait ${plan.waitBars} bars`);
  } else {
    overlays.push('Start transition now');
  }
  if (plan.bpmDiff > 0.75) {
    overlays.push(`Sync BPM for ${plan.incomingTrackTitle ?? 'incoming deck'}`);
  }
  if (plan.lowClash) {
    overlays.push('Cut bass on the outgoing deck');
  }
  if (plan.energyGap > 18) {
    overlays.push('Ease the crossfader more slowly');
  }
  return overlays;
}

export function buildTransitionPlan(params: {
  mode: 'learning' | 'assist';
  deckA: DeckState;
  deckB: DeckState;
  mixer: MixerState;
  referenceTrack: TransitionTrackSnapshot | null;
  incomingTrack: TransitionTrackSnapshot | null;
}): TransitionPlan | null {
  const { mode, deckA, deckB, mixer, referenceTrack, incomingTrack } = params;
  if (!referenceTrack || !incomingTrack) {
    return null;
  }

  const referenceDeckId = inferReferenceDeck(deckA, deckB, mixer);
  const incomingDeckId = referenceDeckId ? (referenceDeckId === 'A' ? 'B' : 'A') : null;
  const referenceDeck = referenceDeckId === 'A' ? deckA : referenceDeckId === 'B' ? deckB : deckA;
  const incomingDeck = incomingDeckId === 'A' ? deckA : incomingDeckId === 'B' ? deckB : deckB;

  const referenceBpm = (referenceDeck.manualBpm ?? referenceDeck.bpm) * referenceDeck.playbackRate;
  const incomingBpm = (incomingDeck.manualBpm ?? incomingDeck.bpm) * incomingDeck.playbackRate;
  const bpmDiff = Math.abs(referenceBpm - incomingBpm);
  const referenceBars = estimateBarsFromBeats(referenceDeck, referenceTrack);
  const barsToPhrase = 16 - (Math.floor(referenceBars) % 16);
  const barsUntilBoundary = clamp(Math.ceil(barsToPhrase), 0, 16);
  const waitBars = referenceDeck.playing ? barsUntilBoundary : 0;
  const referenceEnergy = estimateTrackEnergy(referenceTrack, referenceDeck);
  const incomingEnergy = estimateTrackEnergy(incomingTrack, incomingDeck);
  const energyGap = Math.abs(referenceEnergy - incomingEnergy);
  const lowClash = mixer.crossfader > 20 && mixer.crossfader < 80 && referenceDeck.eq.lo > 58 && incomingDeck.eq.lo > 58;
  const confidence = clamp(
    100
      - bpmDiff * 12
      - energyGap * 1.2
      - (lowClash ? 18 : 0)
      - (barsUntilBoundary > 0 && barsUntilBoundary < 4 ? 0 : 6),
    35,
    98,
  );
  const familyHint: TransitionNoiseRecipe['family'] = lowClash ? 'stutter' : bpmDiff > 1.25 ? 'riser' : energyGap > 14 ? 'wash' : 'spark';
  const noiseRecipe = buildNoiseRecipe(
    incomingTrack,
    `${incomingTrack.id}:${referenceTrack.id}:${incomingTrack.bpm ?? 0}:${incomingTrack.key ?? ''}:${referenceTrack.key ?? ''}`,
    energyGap + confidence,
    familyHint,
    bpmDiff,
  );

  const planId = `transition:${referenceTrack.id}:${incomingTrack.id}:${Math.max(0, barsUntilBoundary)}:${Math.round(confidence)}`;
  const plan: TransitionPlan = {
    id: planId,
    mode,
    status: waitBars > 0 ? 'waiting' : 'ready',
    confidence,
    referenceDeckId,
    incomingDeckId,
    referenceTrackId: referenceTrack.id,
    incomingTrackId: incomingTrack.id,
    referenceTrackTitle: referenceTrack.title,
    incomingTrackTitle: incomingTrack.title,
    reason: bpmDiff > 0.75
      ? 'Tempo mismatch is the main risk.'
      : lowClash
        ? 'Bass energy needs a cleaner swap.'
        : 'Phrase alignment and energy are good enough for a musical handoff.',
    overlays: describePlan({
      waitBars,
      lowClash,
      bpmDiff,
      energyGap,
      incomingTrackTitle: incomingTrack.title,
    }),
    waitBars,
    phraseBoundaryBars: 16,
    barsUntilBoundary,
    energyGap,
    bpmDiff,
    lowClash,
    recommendedActions: buildActionList({ bpmDiff, lowClash, energyGap, waitBars }),
    noiseRecipe,
    assistNarration: [
      `${incomingTrack.title} is ${bpmDiff > 0.75 ? 'tempo-corrected' : 'phrase-locked'} for a ${incomingTrack.styleProfile?.transitionLengthBars ?? 8}-bar handoff.`,
      lowClash ? 'Bass is being swapped with a cleaner low-end curve.' : 'Low end is staying open for a smooth blend.',
      `A ${noiseRecipe.family} effect is derived from this song's beat and energy fingerprint.`,
    ],
  };

  if (referenceDeck.playing && incomingDeck.playing && barsUntilBoundary === 0) {
    plan.status = 'executing';
  }

  return plan;
}
