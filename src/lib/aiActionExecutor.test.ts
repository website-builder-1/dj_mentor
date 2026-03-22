import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { AIAction } from '@/lib/aiProviderService';

vi.mock('@/lib/audioEngine', () => ({
  audioEngine: {
    setCrossfader: vi.fn(),
    setDeckVolume: vi.fn(),
    setDeckEQ: vi.fn(),
    setDeckTempo: vi.fn(),
    nudge: vi.fn(),
    syncDeck: vi.fn(),
    setDeckFilter: vi.fn(),
    play: vi.fn(),
    pause: vi.fn(),
    cueTap: vi.fn(),
    setLoop: vi.fn(),
    clearLoop: vi.fn(),
    setDeckFXType: vi.fn(),
    setDeckFXWet: vi.fn(),
  },
  DeckFXType: {},
}));

import { executeAIAction, executeAIDecisionActions } from '@/lib/aiActionExecutor';
import { audioEngine } from '@/lib/audioEngine';

function makeState(overrides: { deckA?: Partial<{ bpm: number; manualBpm: number | null; playbackRate: number; currentTime: number }>; deckB?: Partial<{ bpm: number; manualBpm: number | null; playbackRate: number; currentTime: number }> } = {}) {
  return () => ({
    deckA: { bpm: 128, manualBpm: null, playbackRate: 1, currentTime: 10, ...overrides.deckA },
    deckB: { bpm: 125, manualBpm: null, playbackRate: 1, currentTime: 5, ...overrides.deckB },
  });
}

describe('aiActionExecutor', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe('executeAIAction', () => {
    it('sets crossfader with value clamped to 0-1 and scaled to 0-100', async () => {
      const action: AIAction = { type: 'set_crossfader', params: { value: 0.75 } };
      const result = await executeAIAction(action, makeState());
      expect(result.success).toBe(true);
      expect(audioEngine.setCrossfader).toHaveBeenCalledWith(75);
    });

    it('rejects crossfader values outside 0-1', async () => {
      const result = await executeAIAction(
        { type: 'set_crossfader', params: { value: 1.5 } },
        makeState(),
      );
      expect(result.success).toBe(false);
      expect(result.error).toContain('Invalid crossfader');
    });

    it('sets volume on the correct deck', async () => {
      const result = await executeAIAction(
        { type: 'set_volume', deck: 'B', params: { value: 0.8 } },
        makeState(),
      );
      expect(result.success).toBe(true);
      expect(audioEngine.setDeckVolume).toHaveBeenCalledWith('B', 0.8);
    });

    it('rejects volume without a valid deck', async () => {
      const result = await executeAIAction(
        { type: 'set_volume', params: { value: 0.5 } } as AIAction,
        makeState(),
      );
      expect(result.success).toBe(false);
    });

    it('maps EQ band names correctly', async () => {
      const result = await executeAIAction(
        { type: 'set_eq', deck: 'A', params: { band: 'low', value: 30 } },
        makeState(),
      );
      expect(result.success).toBe(true);
      expect(audioEngine.setDeckEQ).toHaveBeenCalledWith('A', 'lo', 30);
    });

    it('rejects EQ with invalid band', async () => {
      const result = await executeAIAction(
        { type: 'set_eq', deck: 'A', params: { band: 'treble', value: 50 } },
        makeState(),
      );
      expect(result.success).toBe(false);
      expect(result.error).toContain('Invalid EQ');
    });

    it('sets tempo within 10% of current BPM', async () => {
      const result = await executeAIAction(
        { type: 'set_tempo', deck: 'A', params: { bpm: 130 } },
        makeState({ deckA: { bpm: 128, manualBpm: null, playbackRate: 1, currentTime: 0 } }),
      );
      expect(result.success).toBe(true);
      expect(audioEngine.setDeckTempo).toHaveBeenCalled();
    });

    it('rejects tempo change exceeding 10%', async () => {
      const result = await executeAIAction(
        { type: 'set_tempo', deck: 'A', params: { bpm: 160 } },
        makeState({ deckA: { bpm: 128, manualBpm: null, playbackRate: 1, currentTime: 0 } }),
      );
      expect(result.success).toBe(false);
      expect(result.error).toContain('Tempo change too large');
    });

    it('nudges tempo within bounds', async () => {
      const result = await executeAIAction(
        { type: 'nudge_tempo', deck: 'A', params: { direction: 'up', amount: 0.5 } },
        makeState(),
      );
      expect(result.success).toBe(true);
      expect(audioEngine.nudge).toHaveBeenCalledWith('A', 0.5);
    });

    it('rejects nudge amount outside 0.1-2', async () => {
      const result = await executeAIAction(
        { type: 'nudge_tempo', deck: 'A', params: { direction: 'up', amount: 5 } },
        makeState(),
      );
      expect(result.success).toBe(false);
      expect(result.error).toContain('Invalid nudge');
    });

    it('syncs BPM on a valid deck', async () => {
      const result = await executeAIAction(
        { type: 'sync_bpm', deck: 'B', params: {} },
        makeState(),
      );
      expect(result.success).toBe(true);
      expect(audioEngine.syncDeck).toHaveBeenCalledWith('B');
    });

    it('sets filter with decimal-to-percentage conversion', async () => {
      const result = await executeAIAction(
        { type: 'set_filter', deck: 'A', params: { value: 0.6 } },
        makeState(),
      );
      expect(result.success).toBe(true);
      expect(audioEngine.setDeckFilter).toHaveBeenCalledWith('A', 60);
    });

    it('executes play on a deck', async () => {
      const result = await executeAIAction(
        { type: 'play', deck: 'A', params: {} },
        makeState(),
      );
      expect(result.success).toBe(true);
      expect(audioEngine.play).toHaveBeenCalledWith('A');
    });

    it('executes pause on a deck', async () => {
      const result = await executeAIAction(
        { type: 'pause', deck: 'B', params: {} },
        makeState(),
      );
      expect(result.success).toBe(true);
      expect(audioEngine.pause).toHaveBeenCalledWith('B');
    });

    it('sets loop with correct beat calculation', async () => {
      const result = await executeAIAction(
        { type: 'set_loop', deck: 'A', params: { bars: 4, active: true } },
        makeState({ deckA: { bpm: 120, manualBpm: null, playbackRate: 1, currentTime: 10 } }),
      );
      expect(result.success).toBe(true);
      // 4 bars * 4 beats = 16 beats, at 120 BPM = 0.5s/beat, duration = 8s
      expect(audioEngine.setLoop).toHaveBeenCalledWith('A', 10, 18, 16);
    });

    it('clears loop when active is false', async () => {
      const result = await executeAIAction(
        { type: 'set_loop', deck: 'A', params: { bars: 4, active: false } },
        makeState(),
      );
      expect(result.success).toBe(true);
      expect(audioEngine.clearLoop).toHaveBeenCalledWith('A');
    });

    it('rejects invalid loop bar counts', async () => {
      const result = await executeAIAction(
        { type: 'set_loop', deck: 'A', params: { bars: 3, active: true } },
        makeState(),
      );
      expect(result.success).toBe(false);
      expect(result.error).toContain('Invalid loop size');
    });

    it('sets FX type and wet amount', async () => {
      const result = await executeAIAction(
        { type: 'set_fx', deck: 'A', params: { type: 'reverb', wet: 0.4 } },
        makeState(),
      );
      expect(result.success).toBe(true);
      expect(audioEngine.setDeckFXType).toHaveBeenCalledWith('A', 'reverb');
      expect(audioEngine.setDeckFXWet).toHaveBeenCalledWith('A', 0.4);
    });

    it('sets reverb with default wet when omitted', async () => {
      const result = await executeAIAction(
        { type: 'set_reverb', deck: 'B', params: {} },
        makeState(),
      );
      expect(result.success).toBe(true);
      expect(audioEngine.setDeckFXType).toHaveBeenCalledWith('B', 'reverb');
      expect(audioEngine.setDeckFXWet).toHaveBeenCalledWith('B', 0.35);
    });

    it('returns error for load_next_track', async () => {
      const result = await executeAIAction(
        { type: 'load_next_track', params: {} },
        makeState(),
      );
      expect(result.success).toBe(false);
      expect(result.error).toContain('NOT AVAILABLE');
    });

    it('returns error for unknown action types', async () => {
      const result = await executeAIAction(
        { type: 'unknown' as AIAction['type'], params: {} },
        makeState(),
      );
      expect(result.success).toBe(false);
      expect(result.error).toContain('Unknown action type');
    });
  });

  describe('executeAIDecisionActions', () => {
    it('executes multiple actions sequentially', async () => {
      const actions: AIAction[] = [
        { type: 'sync_bpm', deck: 'A', params: {} },
        { type: 'nudge_tempo', deck: 'B', params: { direction: 'up', amount: 0.5 } },
      ];
      const results = await executeAIDecisionActions(actions, makeState());
      expect(results).toHaveLength(2);
      expect(results.every((r) => r.success)).toBe(true);
    });

    it('calls onActionStart for each action', async () => {
      const onStart = vi.fn();
      const actions: AIAction[] = [
        { type: 'sync_bpm', deck: 'A', params: {} },
        { type: 'sync_bpm', deck: 'B', params: {} },
      ];
      await executeAIDecisionActions(actions, makeState(), { onActionStart: onStart });
      expect(onStart).toHaveBeenCalledTimes(2);
    });

    it('continues executing even after a failed action', async () => {
      const actions: AIAction[] = [
        { type: 'set_crossfader', params: { value: 999 } }, // will fail
        { type: 'sync_bpm', deck: 'A', params: {} }, // should still run
      ];
      const results = await executeAIDecisionActions(actions, makeState());
      expect(results[0].success).toBe(false);
      expect(results[1].success).toBe(true);
    });
  });
});
