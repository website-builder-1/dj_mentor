import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import App from '@/App';
import { SessionSummary } from '@/lib/aiCoach';
import { useDjSessionStore } from '@/store/useDjSessionStore';

function makeSummary(): SessionSummary {
  return {
    scoreTimeline: [
      { timestamp: 1, score: 60, delta: 0, eventType: 'session_start', note: 'Session ready' },
      { timestamp: 2, score: 63, delta: 3, eventType: 'phrase_match', note: 'Phrase timing locked in at the center of the blend.' },
      { timestamp: 3, score: 66, delta: 3, eventType: 'crossfader_move', note: 'Transition landed cleanly on the new deck.' },
    ],
    mistakeCounts: [
      {
        type: 'transition_start',
        description: 'Started transitions before the decks were aligned.',
        count: 1,
      },
    ],
    successfulTransitions: 1,
    trackHistory: [
      {
        id: 'track-1',
        deckId: 'A',
        fileName: 'Artist - Intro Tool.mp3',
        loadedAt: new Date('2026-03-21T10:30:00.000Z').getTime(),
        bpm: 124,
        key: 'Am',
        duration: 180,
      },
    ],
    modeUsed: 'assist',
    currentStreak: 2,
    bestStreak: 3,
    recordingMeta: {
      active: false,
      startedAt: new Date('2026-03-21T10:20:00.000Z').getTime(),
      stoppedAt: new Date('2026-03-21T10:25:00.000Z').getTime(),
      durationMs: 300000,
      fileName: 'dj-mentor-mix.webm',
    },
    recordingInsights: {
      transcript: {
        text: 'Great transition timing after 2:00.',
        source: 'huggingface-asr',
        model: 'openai/whisper-large-v3-turbo',
        generatedAt: new Date('2026-03-21T10:26:00.000Z').getTime(),
        status: 'ready',
      },
      labels: [
        {
          label: 'Electronic music',
          score: 0.91,
        },
      ],
      classificationModel: 'MIT/ast-finetuned-audioset-10-10-0.4593',
      classificationGeneratedAt: new Date('2026-03-21T10:26:01.000Z').getTime(),
    },
    feedbackTimeline: [
      {
        id: 'feedback-1',
        type: 'success',
        text: 'Transition landed cleanly on the new deck.',
        timestamp: 3,
        category: 'transition',
      },
    ],
    aiSummary: {
      text: null,
      source: null,
      generatedAt: null,
    },
  };
}

describe('App review route', () => {
  beforeEach(() => {
    useDjSessionStore.getState().resetSession();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders the session review route from persisted review summary data', async () => {
    act(() => {
      useDjSessionStore.setState((state) => ({
        ai: {
          ...state.ai,
          reviewSummary: makeSummary(),
        },
      }));
    });

    window.history.pushState({}, '', '/review');
    render(<App />);

    expect(await screen.findByText('Session Review')).toBeInTheDocument();
    expect(screen.getByText('Started transitions before the decks were aligned.')).toBeInTheDocument();
    expect(screen.getByText('Artist - Intro Tool.mp3')).toBeInTheDocument();
    expect(screen.getByText('Mode:')).toBeInTheDocument();
    expect(screen.getByText('assist')).toBeInTheDocument();
  });

  it('renders the marketing homepage on the root route', () => {
    window.history.pushState({}, '', '/');
    render(<App />);

    expect(
      screen.getByText('A powerful AI-driven DJ platform that lets you mix, learn, and improve in real time.'),
    ).toBeInTheDocument();
    expect(screen.getAllByText('Start Mixing')[0]).toBeInTheDocument();
  });

  it('renders the pricing route separately from the DJ session route', () => {
    window.history.pushState({}, '', '/pricing');
    render(<App />);

    expect(
      screen.getByText('Choose the plan that matches your pace, then jump straight into the same DJ workspace.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Feature Breakdown')).toBeInTheDocument();
  });

  it('renders the dedicated download route with desktop installers', () => {
    window.history.pushState({}, '', '/download');
    render(<App />);

    expect(
      screen.getByText('Pick your desktop build and install DJ Mentor in one click.'),
    ).toBeInTheDocument();
    expect(screen.getByText('DJ Mentor for Windows')).toBeInTheDocument();
    expect(screen.getByText('DJ Mentor for Mac')).toBeInTheDocument();
  });

  it('renders the practice vault route', async () => {
    window.history.pushState({}, '', '/vault');
    render(<App />);

    expect(await screen.findByText('Practice Vault')).toBeInTheDocument();
    expect(screen.getByText('Keep your best sessions as polished showreels.')).toBeInTheDocument();
  });
});
