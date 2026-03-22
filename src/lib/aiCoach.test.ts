import { beforeEach, describe, expect, it } from 'vitest';

import { aiCoach } from '@/lib/aiCoach';
import { createDefaultDeckState, createDefaultMixerState, DeckState, MixerState } from '@/lib/audioEngine';

function makeDeck(overrides: Partial<DeckState> = {}): DeckState {
  const nextEq = {
    hi: 50,
    mid: 50,
    lo: 50,
    gain: 100,
    ...overrides.eq,
  };

  return {
    ...createDefaultDeckState(),
    loaded: true,
    playing: true,
    bpm: 120,
    beatPhase: 0,
    ...overrides,
    eq: nextEq,
  };
}

function makeMixer(overrides: Partial<MixerState> = {}): MixerState {
  return {
    ...createDefaultMixerState(),
    crossfader: 50,
    ...overrides,
  };
}

describe('aiCoach', () => {
  beforeEach(() => {
    aiCoach.resetSession('learning');
  });

  it('keeps polling feedback separate from score mutation and rewards completed mix actions', () => {
    const deckA = makeDeck({ eq: { hi: 50, mid: 50, lo: 68, gain: 100 } });
    const deckB = makeDeck();
    const centeredMixer = makeMixer({ crossfader: 50 });

    const initialScore = aiCoach.getScore();
    aiCoach.analyze(deckA, deckB, centeredMixer, 'learning');
    expect(aiCoach.getScore()).toBe(initialScore);

    aiCoach.recordEvent('transition_start', {
      deckA,
      deckB,
      mixer: makeMixer({ crossfader: 25 }),
      previousMixer: makeMixer({ crossfader: 0 }),
    });
    expect(aiCoach.getScore()).toBe(initialScore);

    aiCoach.recordEvent('phrase_match', {
      deckA,
      deckB,
      mixer: centeredMixer,
      previousMixer: makeMixer({ crossfader: 25 }),
    });

    aiCoach.recordEvent('eq_swap', {
      deckA,
      deckB: makeDeck({ eq: { hi: 50, mid: 50, lo: 25, gain: 100 } }),
      mixer: centeredMixer,
      previousMixer: makeMixer({ crossfader: 50 }),
    });

    aiCoach.recordEvent('crossfader_move', {
      deckA,
      deckB: makeDeck({ eq: { hi: 50, mid: 50, lo: 25, gain: 100 } }),
      mixer: makeMixer({ crossfader: 95 }),
      previousMixer: centeredMixer,
    });

    const summary = aiCoach.getSessionSummary();
    expect(aiCoach.getScore()).toBeGreaterThan(initialScore);
    expect(summary.successfulTransitions).toBe(1);
    expect(summary.mistakeCounts).toHaveLength(0);
    expect(summary.scoreTimeline.map((entry) => entry.eventType)).toEqual(
      expect.arrayContaining(['phrase_match', 'eq_swap', 'crossfader_move']),
    );
  });

  it('tracks bass clashes and recovery in the review summary', () => {
    const deckA = makeDeck({ eq: { hi: 50, mid: 50, lo: 70, gain: 100 } });
    const deckB = makeDeck({ eq: { hi: 50, mid: 50, lo: 72, gain: 100 } });
    const blendMixer = makeMixer({ crossfader: 55 });

    aiCoach.recordEvent('bass_clash', {
      deckA,
      deckB,
      mixer: blendMixer,
      previousMixer: makeMixer({ crossfader: 35 }),
    });

    aiCoach.recordEvent('recovery', {
      deckA,
      deckB: makeDeck({ eq: { hi: 50, mid: 50, lo: 25, gain: 100 } }),
      mixer: blendMixer,
      previousMixer: blendMixer,
    });

    const summary = aiCoach.getSessionSummary();
    expect(summary.mistakeCounts).toEqual([
      expect.objectContaining({
        type: 'bass_clash',
        count: 1,
      }),
    ]);
    expect(summary.scoreTimeline.at(-1)).toEqual(
      expect.objectContaining({
        eventType: 'recovery',
      }),
    );
  });
});
