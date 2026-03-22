import { beforeEach, describe, expect, it } from 'vitest';

import { clearPracticeVaultEntries, buildPracticeVaultEntry, loadPracticeVaultEntries, savePracticeVaultEntry } from '@/lib/practiceVault';
import type { SessionSummary } from '@/lib/aiCoach';

function makeSummary(): SessionSummary {
  return {
    scoreTimeline: [
      { timestamp: 1, score: 60, delta: 0, eventType: 'session_start', note: 'Session ready' },
      { timestamp: 2, score: 74, delta: 14, eventType: 'phrase_match', note: 'Phrase timing locked in.' },
      { timestamp: 3, score: 81, delta: 7, eventType: 'crossfader_move', note: 'Transition landed cleanly.' },
    ],
    mistakeCounts: [],
    successfulTransitions: 2,
    trackHistory: [
      {
        id: 'track-a',
        deckId: 'A',
        fileName: 'Artist - Intro Tool.mp3',
        loadedAt: 1,
        bpm: 124,
        key: 'Am',
        duration: 180,
      },
    ],
    modeUsed: 'assist',
    currentStreak: 2,
    bestStreak: 4,
    recordingMeta: {
      active: false,
      startedAt: 1,
      stoppedAt: 3,
      durationMs: 240000,
      fileName: 'mix.webm',
    },
    recordingInsights: {
      transcript: {
        text: null,
        source: null,
        model: null,
        generatedAt: null,
        status: 'idle',
      },
      labels: [],
      classificationModel: null,
      classificationGeneratedAt: null,
    },
    feedbackTimeline: [
      { id: 'feedback-1', type: 'success', text: 'Transition landed cleanly.', timestamp: 3, category: 'transition' },
    ],
    aiSummary: {
      text: JSON.stringify({
        headline: 'Strong session with confident phrase control.',
        strengths: 'You stayed patient and let the mix breathe.',
        improvement: 'Wait a little longer before the blend opens.',
        nextChallenge: 'Try three 16-bar transitions with no rushed crossfader entries.',
        mentorQuote: 'The cleanest DJs sound like they had more time than everyone else.',
      }),
      source: 'rule',
      generatedAt: 3,
    },
  };
}

describe('practiceVault', () => {
  beforeEach(() => {
    clearPracticeVaultEntries();
  });

  it('builds a showreel and persists it without duplicates', () => {
    const summary = makeSummary();
    const entry = buildPracticeVaultEntry({
      reviewSummary: summary,
      gamification: {
        totalXP: 960,
        sessionXP: 220,
        level: 4,
        levelTitle: 'Festival Floor',
      },
      mode: 'assist',
      recordingFileName: 'mix.webm',
    });

    expect(entry.title).toBe('Strong session with confident phrase control.');
    expect(entry.showreelMoments.length).toBeGreaterThan(0);
    expect(entry.shareText).toContain('DJ Mentor showreel');

    const savedFirst = savePracticeVaultEntry(entry);
    const savedSecond = savePracticeVaultEntry({ ...entry, updatedAt: Date.now() + 1000 });

    expect(savedFirst.sourceSignature).toBe(entry.sourceSignature);
    expect(savedSecond.sourceSignature).toBe(entry.sourceSignature);
    expect(loadPracticeVaultEntries()).toHaveLength(1);
  });
});
