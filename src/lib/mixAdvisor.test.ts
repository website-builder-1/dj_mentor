import { describe, expect, it } from 'vitest';

import { evaluateMixCompatibility, inferStyleProfile } from '@/lib/mixAdvisor';

describe('mixAdvisor', () => {
  it('marks close house tracks as green recommendations', () => {
    const reference = {
      id: 'ref',
      title: 'Peak Hour',
      artist: 'DJ Alpha',
      bpm: 124,
      key: 'Am',
      duration: 360,
      audioLabels: [{ label: 'House music', score: 0.96 }],
    };
    const candidate = {
      id: 'cand',
      title: 'Warehouse Lift',
      artist: 'DJ Beta',
      bpm: 125,
      key: 'C',
      duration: 372,
      audioLabels: [{ label: 'Electronic music', score: 0.88 }],
    };

    const recommendation = evaluateMixCompatibility(reference, candidate);

    expect(recommendation.status).toBe('green');
    expect(recommendation.score).toBeGreaterThanOrEqual(72);
    expect(recommendation.transitionSummary).toContain('House');
  });

  it('flags large style and tempo gaps as red and produces reset guidance', () => {
    const reference = {
      id: 'ref',
      title: 'Late Night Roll',
      artist: 'Selector One',
      bpm: 174,
      key: 'Fm',
      duration: 320,
      audioLabels: [{ label: 'Drum and bass', score: 0.95 }],
    };
    const candidate = {
      id: 'cand',
      title: 'Slow Jam',
      artist: 'Selector Two',
      bpm: 92,
      key: 'E',
      duration: 240,
      audioLabels: [{ label: 'R&B', score: 0.91 }],
    };

    const recommendation = evaluateMixCompatibility(reference, candidate);

    expect(recommendation.status).toBe('red');
    expect(recommendation.transitionSteps.join(' ')).toContain('reset');
  });

  it('infers styles from labels and BPM fallback', () => {
    expect(
      inferStyleProfile({
        id: 'one',
        title: 'Club Tool',
        artist: 'A',
        bpm: 128,
        key: null,
        duration: null,
        audioLabels: [{ label: 'Techno', score: 0.7 }],
      }).style,
    ).toBe('techno');

    expect(
      inferStyleProfile({
        id: 'two',
        title: 'Unknown',
        artist: 'B',
        bpm: 98,
        key: null,
        duration: null,
        audioLabels: [],
      }).style,
    ).toBe('hip-hop');
  });
});
