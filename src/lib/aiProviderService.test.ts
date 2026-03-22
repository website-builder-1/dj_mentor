import { beforeEach, describe, expect, it, vi } from 'vitest';

const fetchMock = vi.fn();

describe('aiProviderService', () => {
  beforeEach(() => {
    vi.resetModules();
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  it('detects Ollama when the local tags endpoint responds', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ models: [] }), { status: 200 }));

    const { detectOllama } = await import('@/lib/aiProviderService');
    await expect(detectOllama()).resolves.toBe(true);
  });

  it('falls back to OpenAI when Ollama is unavailable and a valid key is present', async () => {
    fetchMock.mockRejectedValueOnce(new Error('offline'));

    const { initProvider, getCurrentProviderMode } = await import('@/lib/aiProviderService');
    await expect(initProvider({ openaiKey: 'sk-test-key' })).resolves.toBe('openai');
    expect(getCurrentProviderMode()).toBe('openai');
  });

  it('uses rules mode when neither Ollama nor OpenAI is available', async () => {
    fetchMock.mockRejectedValueOnce(new Error('offline'));

    const { initProvider, getCurrentProviderMode } = await import('@/lib/aiProviderService');
    await expect(initProvider()).resolves.toBe('rules');
    expect(getCurrentProviderMode()).toBe('rules');
  });

  it('returns a deterministic rules decision when no provider is available', async () => {
    fetchMock.mockRejectedValueOnce(new Error('offline'));

    const { initProvider, getMixDecision } = await import('@/lib/aiProviderService');
    await initProvider();

    const decision = await getMixDecision({
      deckA: {
        bpm: 128,
        key: 'Am',
        volume: 85,
        eqLow: 72,
        eqMid: 54,
        eqHigh: 56,
        isPlaying: true,
        currentTime: 64,
        duration: 240,
        trackName: 'Deck A',
      },
      deckB: {
        bpm: 126.4,
        key: 'Am',
        volume: 80,
        eqLow: 71,
        eqMid: 52,
        eqHigh: 55,
        isPlaying: true,
        currentTime: 48,
        duration: 230,
        trackName: 'Deck B',
      },
      crossfader: 0.52,
      bpmDiff: 1.6,
      beatPhaseA: 0.18,
      beatPhaseB: 0.42,
      energyLevel: 68,
      mistakeCount: 2,
      recentMistakes: ['tempo_drift'],
    });

    expect(decision.action).toBe('sync_bpm');
    expect(decision.urgency).toBe('immediate');
  });

  it('returns a deterministic coaching recap when the model response is unavailable', async () => {
    fetchMock
      .mockRejectedValueOnce(new Error('offline'))
      .mockRejectedValueOnce(new Error('offline'));

    const { initProvider, getCoachMessage } = await import('@/lib/aiProviderService');
    await initProvider({ openaiKey: 'sk-test-key' });

    const message = await getCoachMessage({
      score: 74,
      sessionDurationMinutes: 12,
      successfulTransitions: 2,
      mistakeCounts: { tempo_drift: 3 },
      topMistake: 'tempo drift',
      totalXP: 480,
      level: 2,
      levelTitle: 'Bedroom DJ',
      levelledUp: false,
      badges: ['First Mix'],
      trackHistory: ['Intro Tool', 'Peak Track'],
      averageBPM: 124,
    });

    expect(message.improvement.toLowerCase()).toContain('tempo drift');
    expect(message.headline.length).toBeGreaterThan(0);
  });
});
