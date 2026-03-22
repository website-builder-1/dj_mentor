import { describe, expect, it } from 'vitest';

import { buildTransitionPlan } from '@/lib/aiTransitionEngine';
import { createDefaultDeckState, createDefaultMixerState } from '@/lib/audioEngine';

describe('aiTransitionEngine', () => {
  it('builds a track-specific transition plan with overlays and a noise recipe', () => {
    const deckA = createDefaultDeckState();
    const deckB = createDefaultDeckState();
    const mixer = createDefaultMixerState();

    deckA.loaded = true;
    deckA.playing = true;
    deckA.currentTime = 92;
    deckA.duration = 128;
    deckA.bpm = 124;
    deckA.beatPhase = 0.42;
    deckA.eq.lo = 66;

    deckB.loaded = true;
    deckB.playing = true;
    deckB.currentTime = 12;
    deckB.duration = 124;
    deckB.bpm = 126;
    deckB.beatPhase = 0.15;
    deckB.eq.lo = 72;

    mixer.crossfader = 55;

    const referenceTrack = {
      id: 'track-a',
      title: 'Reference Track',
      artist: 'Artist A',
      bpm: 124,
      key: 'Am',
      duration: 128,
      beats: Array.from({ length: 512 }, (_, index) => index * 0.5),
      loudness: -9,
      analysisConfidence: 0.92,
      waveformPeaks: new Float32Array([0.2, 0.6, 0.8, 0.3]),
      waveformBands: null,
      styleProfile: {
        style: 'house',
        label: 'House',
        confidence: 0.8,
        energy: 72,
        transitionLabel: 'Long EQ blend',
        preferredFx: 'filter',
        transitionLengthBars: 16,
        coachingFocus: 'Blend over phrases, keep the groove stable, and swap the lows with patience.',
      },
      mixRecommendation: null,
    } as const;

    const incomingTrack = {
      id: 'track-b',
      title: 'Incoming Track',
      artist: 'Artist B',
      bpm: 126,
      key: 'Em',
      duration: 124,
      beats: Array.from({ length: 512 }, (_, index) => index * 0.48),
      loudness: -7,
      analysisConfidence: 0.9,
      waveformPeaks: new Float32Array([0.3, 0.7, 0.9, 0.5]),
      waveformBands: null,
      styleProfile: {
        style: 'house',
        label: 'House',
        confidence: 0.8,
        energy: 74,
        transitionLabel: 'Long EQ blend',
        preferredFx: 'filter',
        transitionLengthBars: 16,
        coachingFocus: 'Blend over phrases, keep the groove stable, and swap the lows with patience.',
      },
      mixRecommendation: null,
    } as const;

    const plan = buildTransitionPlan({
      mode: 'assist',
      deckA,
      deckB,
      mixer,
      referenceTrack,
      incomingTrack,
    });

    expect(plan).not.toBeNull();
    expect(plan?.overlays.length).toBeGreaterThan(0);
    expect(plan?.noiseRecipe).toBeTruthy();
    expect(plan?.noiseRecipe?.family).toMatch(/riser|wash|stutter|pulse|spark/);
    expect(plan?.recommendedActions).toContain('noise_burst');
  });
});
