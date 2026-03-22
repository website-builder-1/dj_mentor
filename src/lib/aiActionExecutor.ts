import { audioEngine, DeckFXType } from '@/lib/audioEngine';
import type { AIAction } from '@/lib/aiProviderService';

export interface ExecutionResult {
  action: AIAction;
  success: boolean;
  error?: string;
}

interface ExecutorDeckState {
  bpm: number;
  manualBpm: number | null;
  playbackRate: number;
  currentTime: number;
}

interface ExecutorStoreState {
  deckA: ExecutorDeckState;
  deckB: ExecutorDeckState;
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function getDeckState(getState: () => ExecutorStoreState, deck: 'A' | 'B') {
  const state = getState();
  return deck === 'B' ? state.deckB : state.deckA;
}

function getEffectiveDeckBpm(deckState: ExecutorDeckState) {
  return (deckState.manualBpm ?? deckState.bpm) * deckState.playbackRate;
}

function mapEqBand(band: string) {
  if (band === 'low') return 'lo';
  if (band === 'mid') return 'mid';
  if (band === 'high') return 'hi';
  return null;
}

function mapFxType(type: string): DeckFXType | null {
  if (type === 'none') return 'none';
  if (type === 'filter') return 'filter';
  if (type === 'echo') return 'echo';
  if (type === 'reverb') return 'reverb';
  if (type === 'stutter') return 'stutter';
  if (type === 'flanger') return 'flanger';
  if (type === 'sweep') return 'sweep';
  if (type === 'roll') return 'roll';
  if (type === 'brake') return 'brake';
  return null;
}

export async function executeAIAction(
  action: AIAction,
  getState: () => ExecutorStoreState,
): Promise<ExecutionResult> {
  try {
    switch (action.type) {
      case 'set_crossfader': {
        const value = Number(action.params.value);
        if (Number.isNaN(value) || value < 0 || value > 1) {
          throw new Error('Invalid crossfader value');
        }
        audioEngine.setCrossfader(value * 100);
        return { action, success: true };
      }

      case 'set_volume': {
        const deck = action.deck === 'B' ? 'B' : action.deck === 'A' ? 'A' : null;
        const value = Number(action.params.value);
        if (!deck || Number.isNaN(value) || value < 0 || value > 1) {
          throw new Error('Invalid volume value');
        }
        audioEngine.setDeckVolume(deck, value);
        return { action, success: true };
      }

      case 'set_eq': {
        const deck = action.deck === 'B' ? 'B' : action.deck === 'A' ? 'A' : null;
        const band = mapEqBand(String(action.params.band ?? ''));
        const value = Number(action.params.value);
        if (!deck || !band || Number.isNaN(value) || value < 0 || value > 100) {
          throw new Error('Invalid EQ action');
        }
        audioEngine.setDeckEQ(deck, band, value);
        return { action, success: true };
      }

      case 'set_tempo': {
        const deck = action.deck === 'B' ? 'B' : action.deck === 'A' ? 'A' : null;
        const targetBpm = Number(action.params.bpm);
        if (!deck || Number.isNaN(targetBpm) || targetBpm <= 0) {
          throw new Error('Invalid tempo target');
        }
        const deckState = getDeckState(getState, deck);
        const currentBpm = getEffectiveDeckBpm(deckState);
        if (currentBpm <= 0 || Math.abs(targetBpm - currentBpm) / currentBpm > 0.1) {
          throw new Error('Tempo change too large');
        }
        const baseBpm = deckState.manualBpm ?? deckState.bpm;
        if (baseBpm <= 0) {
          throw new Error('Missing base BPM');
        }
        const tempoPercent = clamp(((targetBpm / baseBpm) - 1) * 100, -10, 10);
        audioEngine.setDeckTempo(deck, tempoPercent);
        return { action, success: true };
      }

      case 'nudge_tempo': {
        const deck = action.deck === 'B' ? 'B' : action.deck === 'A' ? 'A' : null;
        const direction = action.params.direction === 'down' ? -1 : 1;
        const amount = Number(action.params.amount);
        if (!deck || Number.isNaN(amount) || amount < 0.1 || amount > 2) {
          throw new Error('Invalid nudge amount');
        }
        const delta = clamp(amount * direction, -2, 2);
        audioEngine.nudge(deck, delta);
        return { action, success: true };
      }

      case 'sync_bpm': {
        const deck = action.deck === 'B' ? 'B' : action.deck === 'A' ? 'A' : null;
        if (!deck) {
          throw new Error('Missing sync deck');
        }
        audioEngine.syncDeck(deck);
        return { action, success: true };
      }

      case 'set_filter': {
        const deck = action.deck === 'B' ? 'B' : action.deck === 'A' ? 'A' : null;
        const value = Number(action.params.value);
        if (!deck || Number.isNaN(value) || value < 0 || value > 1) {
          throw new Error('Invalid filter value');
        }
        audioEngine.setDeckFilter(deck, value * 100);
        return { action, success: true };
      }

      case 'play': {
        const deck = action.deck === 'B' ? 'B' : action.deck === 'A' ? 'A' : null;
        if (!deck) {
          throw new Error('Missing play deck');
        }
        audioEngine.play(deck);
        return { action, success: true };
      }

      case 'pause': {
        const deck = action.deck === 'B' ? 'B' : action.deck === 'A' ? 'A' : null;
        if (!deck) {
          throw new Error('Missing pause deck');
        }
        audioEngine.pause(deck);
        return { action, success: true };
      }

      case 'cue': {
        const deck = action.deck === 'B' ? 'B' : action.deck === 'A' ? 'A' : null;
        if (!deck) {
          throw new Error('Missing cue deck');
        }
        audioEngine.cueTap(deck);
        return { action, success: true };
      }

      case 'set_loop': {
        const deck = action.deck === 'B' ? 'B' : action.deck === 'A' ? 'A' : null;
        const bars = Number(action.params.bars);
        const active = action.params.active !== false;
        if (!deck || ![1, 2, 4, 8, 16].includes(bars)) {
          throw new Error('Invalid loop size');
        }
        if (!active) {
          audioEngine.clearLoop(deck);
          return { action, success: true };
        }
        const deckState = getDeckState(getState, deck);
        const bpm = getEffectiveDeckBpm(deckState);
        if (bpm <= 0) {
          throw new Error('Missing BPM for loop');
        }
        const beats = bars * 4;
        const beatDuration = 60 / bpm;
        const start = deckState.currentTime;
        const end = start + beats * beatDuration;
        audioEngine.setLoop(deck, start, end, beats);
        return { action, success: true };
      }

      case 'set_fx': {
        const deck = action.deck === 'B' ? 'B' : action.deck === 'A' ? 'A' : null;
        const type = mapFxType(String(action.params.type ?? ''));
        const wet = action.params.wet === undefined ? null : Number(action.params.wet);
        if (!deck || !type || (wet !== null && (Number.isNaN(wet) || wet < 0 || wet > 1))) {
          throw new Error('Invalid FX action');
        }
        audioEngine.setDeckFXType(deck, type);
        if (wet !== null) {
          audioEngine.setDeckFXWet(deck, wet);
        }
        return { action, success: true };
      }

      case 'set_reverb':
      case 'set_echo': {
        const deck = action.deck === 'B' ? 'B' : action.deck === 'A' ? 'A' : null;
        const wet = action.params.wet === undefined ? 0.35 : Number(action.params.wet);
        if (!deck || Number.isNaN(wet) || wet < 0 || wet > 1) {
          throw new Error('Invalid FX wet value');
        }
        audioEngine.setDeckFXType(deck, action.type === 'set_reverb' ? 'reverb' : 'echo');
        audioEngine.setDeckFXWet(deck, wet);
        return { action, success: true };
      }

      case 'load_next_track':
        return { action, success: false, error: 'NOT AVAILABLE: audioEngine has no direct load-next-track method' };

      default:
        return { action, success: false, error: `Unknown action type: ${action.type}` };
    }
  } catch (error) {
    return {
      action,
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

export async function executeAIDecisionActions(
  actions: AIAction[],
  getState: () => ExecutorStoreState,
  options: {
    onlyAutoExecute?: boolean;
    delayBetweenMs?: number;
    onActionStart?: (action: AIAction) => void;
  } = {},
): Promise<ExecutionResult[]> {
  const results: ExecutionResult[] = [];

  for (const action of actions) {
    options.onActionStart?.(action);
    const result = await executeAIAction(action, getState);
    results.push(result);

    if (options.delayBetweenMs && options.delayBetweenMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, options.delayBetweenMs));
    }
  }

  return results;
}
