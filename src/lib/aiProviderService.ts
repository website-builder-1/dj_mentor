export type AIProviderMode = 'ollama' | 'openai' | 'rules';
export type AIProviderSource = 'llm-local' | 'llm-openai' | 'rule';

export interface AIProviderConfig {
  mode: AIProviderMode;
  openaiKey?: string;
  ollamaModel?: string;
  ollamaBaseUrl?: string;
}

export interface AIAction {
  type:
    | 'set_crossfader'
    | 'set_volume'
    | 'set_eq'
    | 'set_tempo'
    | 'play'
    | 'pause'
    | 'sync_bpm'
    | 'set_filter'
    | 'set_fx'
    | 'set_loop'
    | 'load_next_track'
    | 'set_reverb'
    | 'set_echo'
    | 'cue'
    | 'nudge_tempo';
  deck?: 'A' | 'B' | 'both';
  params: Record<string, number | string | boolean>;
}

export interface AIDecision {
  action: string;
  confidence: number;
  reason: string;
  urgency: 'immediate' | 'next_phrase' | 'advisory';
  coachTip?: string;
  targetDeck?: 'A' | 'B' | 'both' | null;
  highlightElement?: string | null;
  highlightInstruction?: string | null;
  executableActions?: AIAction[];
  requiresUserConfirmation?: boolean;
  autoExecute?: boolean;
}

export interface SessionReviewNarrative {
  headline: string;
  strengths: string;
  improvement: string;
  nextChallenge: string;
  mentorQuote: string;
}

export interface QueuedTrackContext {
  trackName: string;
  bpm?: number;
  key?: string;
  genre?: string;
  energy?: number;
  compatibilityScore?: number;
}

export interface AudienceContext {
  venue: 'Club' | 'Festival' | 'House Party' | 'Bar' | 'Wedding' | 'Online Stream' | 'Practice';
  crowdEnergy: number;
  genres: string[];
  crowdExperience: 'Beginners' | 'Mixed' | 'Experienced' | 'Industry';
  notes?: string;
}

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  timestamp?: number;
}

export interface DeckContext {
  bpm: number;
  key: string;
  volume: number;
  eqLow: number;
  eqMid: number;
  eqHigh: number;
  filter?: number;
  tempoAdjustPercent?: number;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  trackName?: string;
  timeRemainingSeconds?: number;
  trackProgressPercent?: number;
  genre?: string;
  energy?: number;
  isNearEnd?: boolean;
  beatPhase?: number;
  loopActive?: boolean;
}

export interface MixContext {
  deckA: DeckContext;
  deckB: DeckContext;
  crossfader: number;
  bpmDiff: number;
  beatPhaseA: number;
  beatPhaseB: number;
  energyLevel: number;
  mistakeCount: number;
  recentMistakes: string[];
  nextQueuedTracks?: QueuedTrackContext[];
  sessionDurationMinutes?: number;
  transitionInProgress?: boolean;
  crossfaderMovingDirection?: 'toA' | 'toB' | 'stable';
  lastSuccessfulTransition?: number;
  audienceContext?: AudienceContext | null;
  nonNeutralControls?: string[];
  assistMode?: boolean;
}

export interface SessionReviewInput {
  score: number;
  sessionDurationMinutes: number;
  successfulTransitions: number;
  mistakeCounts: Record<string, number>;
  topMistake?: string;
  totalXP: number;
  level: number;
  levelTitle: string;
  levelledUp: boolean;
  badges: string[];
  trackHistory: string[];
  averageBPM?: number;
}

const DEFAULT_OLLAMA_MODEL = 'mistral';
const DEFAULT_OLLAMA_BASE_URL = 'http://localhost:11434';
const DEFAULT_OPENAI_MODEL = 'gpt-5.2-chat-latest';

let resolvedConfig: AIProviderConfig = {
  mode: 'rules',
  ollamaModel: DEFAULT_OLLAMA_MODEL,
  ollamaBaseUrl: DEFAULT_OLLAMA_BASE_URL,
};

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function sanitizeKey(key?: string) {
  const normalized = typeof key === 'string' ? key.trim() : '';
  return normalized.length > 0 ? normalized : undefined;
}

function getElectronBridge() {
  if (typeof window === 'undefined') {
    return null;
  }

  const candidate = window.electronAPI ?? window.desktop;
  if (!candidate) {
    return null;
  }

  return candidate;
}

function mapProviderModeToSource(mode: AIProviderMode): AIProviderSource {
  if (mode === 'ollama') return 'llm-local';
  if (mode === 'openai') return 'llm-openai';
  return 'rule';
}

function withTimeout(timeoutMs: number) {
  const controller = new AbortController();
  const timeoutId = globalThis.setTimeout(() => controller.abort(), timeoutMs);
  return {
    controller,
    clear: () => globalThis.clearTimeout(timeoutId),
  };
}

function extractJsonObject(text: string) {
  const trimmed = text.trim();
  try {
    return JSON.parse(trimmed) as unknown;
  } catch {
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(trimmed.slice(start, end + 1)) as unknown;
      } catch {
        return null;
      }
    }
    return null;
  }
}

const VALID_EXECUTABLE_ACTION_TYPES = new Set<AIAction['type']>([
  'set_crossfader',
  'set_volume',
  'set_eq',
  'set_tempo',
  'play',
  'pause',
  'sync_bpm',
  'set_filter',
  'set_fx',
  'set_loop',
  'load_next_track',
  'set_reverb',
  'set_echo',
  'cue',
  'nudge_tempo',
]);

function toNumber(value: unknown) {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === 'string' && value.trim().length > 0) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function getDeckContext(context: MixContext, deck?: 'A' | 'B' | 'both') {
  if (deck === 'B') {
    return context.deckB;
  }
  return context.deckA;
}

function normalizeExecutableAction(action: unknown, context: MixContext): AIAction | null {
  if (!action || typeof action !== 'object') {
    return null;
  }

  const candidate = action as Partial<AIAction> & { params?: Record<string, unknown> };
  if (!VALID_EXECUTABLE_ACTION_TYPES.has(candidate.type as AIAction['type'])) {
    return null;
  }

  const deck =
    candidate.deck === 'A' || candidate.deck === 'B' || candidate.deck === 'both'
      ? candidate.deck
      : undefined;
  const params = candidate.params && typeof candidate.params === 'object' ? candidate.params : {};

  switch (candidate.type) {
    case 'set_crossfader': {
      const value = toNumber(params.value);
      if (value === null || value < 0 || value > 1) {
        return null;
      }
      return {
        type: candidate.type,
        params: { value: Number(value.toFixed(3)) },
      };
    }
    case 'set_volume': {
      const value = toNumber(params.value);
      if ((deck !== 'A' && deck !== 'B') || value === null || value < 0 || value > 1) {
        return null;
      }
      return {
        type: candidate.type,
        deck,
        params: { value: Number(value.toFixed(3)) },
      };
    }
    case 'set_eq': {
      const band = typeof params.band === 'string' ? params.band.trim().toLowerCase() : '';
      const value = toNumber(params.value);
      if ((deck !== 'A' && deck !== 'B') || !['low', 'mid', 'high'].includes(band) || value === null || value < 0 || value > 100) {
        return null;
      }
      return {
        type: candidate.type,
        deck,
        params: { band, value: Number(value.toFixed(1)) },
      };
    }
    case 'set_tempo': {
      const bpm = toNumber(params.bpm);
      if ((deck !== 'A' && deck !== 'B') || bpm === null || bpm <= 0) {
        return null;
      }
      const currentBpm = getDeckContext(context, deck).bpm;
      if (currentBpm <= 0 || Math.abs(bpm - currentBpm) / currentBpm > 0.1) {
        return null;
      }
      return {
        type: candidate.type,
        deck,
        params: { bpm: Number(bpm.toFixed(2)) },
      };
    }
    case 'nudge_tempo': {
      const direction = params.direction === 'down' ? 'down' : params.direction === 'up' ? 'up' : null;
      const amount = toNumber(params.amount);
      if ((deck !== 'A' && deck !== 'B') || !direction || amount === null || amount < 0.1 || amount > 2) {
        return null;
      }
      return {
        type: candidate.type,
        deck,
        params: { direction, amount: Number(amount.toFixed(2)) },
      };
    }
    case 'set_filter': {
      const value = toNumber(params.value);
      if ((deck !== 'A' && deck !== 'B') || value === null || value < 0 || value > 1) {
        return null;
      }
      return {
        type: candidate.type,
        deck,
        params: { value: Number(value.toFixed(3)) },
      };
    }
    case 'set_loop': {
      const bars = toNumber(params.bars);
      const active = typeof params.active === 'boolean' ? params.active : true;
      if ((deck !== 'A' && deck !== 'B') || bars === null || ![1, 2, 4, 8, 16].includes(bars)) {
        return null;
      }
      return {
        type: candidate.type,
        deck,
        params: { bars, active },
      };
    }
    case 'set_fx': {
      const type = typeof params.type === 'string' ? params.type.trim().toLowerCase() : '';
      const wet = toNumber(params.wet);
      if ((deck !== 'A' && deck !== 'B') || !['filter', 'echo', 'reverb', 'stutter', 'flanger', 'sweep', 'roll', 'brake', 'none'].includes(type)) {
        return null;
      }
      if (wet !== null && (wet < 0 || wet > 1)) {
        return null;
      }
      return {
        type: candidate.type,
        deck,
        params: wet === null ? { type } : { type, wet: Number(wet.toFixed(3)) },
      };
    }
    case 'set_reverb':
    case 'set_echo': {
      const wet = toNumber(params.wet);
      if ((deck !== 'A' && deck !== 'B') || (wet !== null && (wet < 0 || wet > 1))) {
        return null;
      }
      return {
        type: candidate.type,
        deck,
        params: wet === null ? {} : { wet: Number(wet.toFixed(3)) },
      };
    }
    case 'play':
    case 'pause':
    case 'sync_bpm':
    case 'cue':
      if (deck !== 'A' && deck !== 'B') {
        return null;
      }
      return {
        type: candidate.type,
        deck,
        params: {},
      };
    case 'load_next_track':
      if (deck !== 'A' && deck !== 'B') {
        return null;
      }
      return {
        type: candidate.type,
        deck,
        params: {},
      };
    default:
      return null;
  }
}

function getControlValue(context: MixContext, controlName: string) {
  switch (controlName) {
    case 'crossfader':
      return context.crossfader.toFixed(2);
    case 'deckA.volume':
      return `${Math.round(context.deckA.volume * 100)}%`;
    case 'deckB.volume':
      return `${Math.round(context.deckB.volume * 100)}%`;
    case 'deckA.eqLow':
      return context.deckA.eqLow.toFixed(0);
    case 'deckA.eqMid':
      return context.deckA.eqMid.toFixed(0);
    case 'deckA.eqHigh':
      return context.deckA.eqHigh.toFixed(0);
    case 'deckB.eqLow':
      return context.deckB.eqLow.toFixed(0);
    case 'deckB.eqMid':
      return context.deckB.eqMid.toFixed(0);
    case 'deckB.eqHigh':
      return context.deckB.eqHigh.toFixed(0);
    case 'deckA.filter':
      return (context.deckA.filter ?? 0.5).toFixed(2);
    case 'deckB.filter':
      return (context.deckB.filter ?? 0.5).toFixed(2);
    case 'deckA.tempoAdjustPercent':
      return `${(context.deckA.tempoAdjustPercent ?? 0).toFixed(1)}%`;
    case 'deckB.tempoAdjustPercent':
      return `${(context.deckB.tempoAdjustPercent ?? 0).toFixed(1)}%`;
    default:
      return 'n/a';
  }
}

function normalizeDecision(data: unknown, context: MixContext): AIDecision | null {
  if (!data || typeof data !== 'object') {
    return null;
  }

  const candidate = data as Partial<AIDecision>;
  const validActions = new Set<AIDecision['action']>([
    'wait',
    'lower_bass',
    'raise_bass',
    'start_transition',
    'adjust_eq',
    'sync_bpm',
    'hold',
    'load_next_track',
    'none',
  ]);
  const validUrgencies = new Set<AIDecision['urgency']>(['immediate', 'next_phrase', 'advisory']);

  if (!validActions.has(candidate.action as AIDecision['action'])) {
    return null;
  }
  if (!validUrgencies.has(candidate.urgency as AIDecision['urgency'])) {
    return null;
  }
  if (typeof candidate.reason !== 'string' || candidate.reason.trim().length === 0) {
    return null;
  }

  const normalizedActions = Array.isArray(candidate.executableActions)
    ? candidate.executableActions
        .map((action) => normalizeExecutableAction(action, context))
        .filter((action): action is AIAction => Boolean(action))
        .slice(0, 3)
    : [];

  const AUTO_EXECUTE_SAFE_ACTIONS: Set<AIAction['type']> = new Set(['sync_bpm', 'nudge_tempo']);
  const requiresUserConfirmation = Boolean(candidate.requiresUserConfirmation);
  const hasOnlySafeActions = normalizedActions.length > 0 && normalizedActions.every((a) => AUTO_EXECUTE_SAFE_ACTIONS.has(a.type));
  const autoExecute = requiresUserConfirmation ? false : (Boolean(candidate.autoExecute) && hasOnlySafeActions);

  return {
    action: candidate.action as AIDecision['action'],
    confidence: clamp(typeof candidate.confidence === 'number' ? candidate.confidence : 0.55, 0, 1),
    reason: candidate.reason.trim(),
    urgency: candidate.urgency as AIDecision['urgency'],
    coachTip: typeof candidate.coachTip === 'string' && candidate.coachTip.trim().length > 0 ? candidate.coachTip.trim() : undefined,
    targetDeck:
      candidate.targetDeck === 'A' || candidate.targetDeck === 'B' || candidate.targetDeck === 'both'
        ? candidate.targetDeck
        : null,
    highlightElement:
      typeof candidate.highlightElement === 'string' && candidate.highlightElement.trim().length > 0
        ? candidate.highlightElement.trim().replace(/[^a-z0-9\-_]/gi, '').slice(0, 64)
        : null,
    highlightInstruction:
      typeof candidate.highlightInstruction === 'string' && candidate.highlightInstruction.trim().length > 0
        ? candidate.highlightInstruction.trim()
        : null,
    executableActions: normalizedActions,
    requiresUserConfirmation,
    autoExecute,
  };
}

function normalizeCoachMessage(data: unknown): SessionReviewNarrative | null {
  if (!data || typeof data !== 'object') {
    return null;
  }

  const candidate = data as Partial<SessionReviewNarrative>;
  if (
    typeof candidate.headline !== 'string' ||
    typeof candidate.strengths !== 'string' ||
    typeof candidate.improvement !== 'string' ||
    typeof candidate.nextChallenge !== 'string' ||
    typeof candidate.mentorQuote !== 'string'
  ) {
    return null;
  }
  if (
    candidate.headline.trim().length === 0 ||
    candidate.strengths.trim().length === 0 ||
    candidate.improvement.trim().length === 0 ||
    candidate.nextChallenge.trim().length === 0 ||
    candidate.mentorQuote.trim().length === 0
  ) {
    return null;
  }

  return {
    headline: candidate.headline.trim(),
    strengths: candidate.strengths.trim(),
    improvement: candidate.improvement.trim(),
    nextChallenge: candidate.nextChallenge.trim(),
    mentorQuote: candidate.mentorQuote.trim(),
  };
}

export function getRuleMixDecision(context: MixContext): AIDecision {
  const beatDelta = Math.min(Math.abs(context.beatPhaseA - context.beatPhaseB), 1 - Math.abs(context.beatPhaseA - context.beatPhaseB));
  const bothPlaying = context.deckA.isPlaying && context.deckB.isPlaying;
  const inBlend = context.crossfader > 0.18 && context.crossfader < 0.82;
  const bassClash = inBlend && context.deckA.eqLow > 58 && context.deckB.eqLow > 58;
  const dominantDeck = context.crossfader <= 0.5 ? 'A' : 'B';
  const incomingDeck = dominantDeck === 'A' ? 'B' : 'A';
  const incomingDeckLowTarget = incomingDeck === 'A' ? 'deck-a-eq-low' : 'deck-b-eq-low';
  const incomingDeckSyncTarget = incomingDeck === 'A' ? 'deck-a-sync' : 'deck-b-sync';
  const incomingDeckPlayTarget = incomingDeck === 'A' ? 'deck-a-play' : 'deck-b-play';
  const incomingDeckTempoTarget = incomingDeck === 'A' ? 'deck-a-tempo' : 'deck-b-tempo';
  const outroDeck = context.deckA.isNearEnd ? 'A' : context.deckB.isNearEnd ? 'B' : null;
  const loadDeck = outroDeck === 'A' ? 'B' : outroDeck === 'B' ? 'A' : null;

  if (context.bpmDiff > 0.8) {
    return {
      action: 'sync_bpm',
      confidence: 0.92,
      reason: `Tempo drift is still ${context.bpmDiff.toFixed(1)} BPM.`,
      urgency: 'immediate',
      coachTip: 'Tighten the tempo match first, then touch the blend once the groove stops pulling apart.',
      targetDeck: incomingDeck,
      highlightElement: incomingDeckSyncTarget,
      highlightInstruction: 'Press sync now',
      executableActions: [{ type: 'sync_bpm', deck: incomingDeck, params: {} }],
      requiresUserConfirmation: false,
      autoExecute: true,
    };
  }

  if (bassClash) {
    return {
      action: 'lower_bass',
      confidence: 0.9,
      reason: 'Both low EQ bands are still lifted inside the blend.',
      urgency: 'immediate',
      coachTip: 'Pull the incoming bass down before you push the crossfader any further, or the low end will smear.',
      targetDeck: incomingDeck,
      highlightElement: incomingDeckLowTarget,
      highlightInstruction: 'Cut the bass',
      executableActions: [{ type: 'set_eq', deck: incomingDeck, params: { band: 'low', value: 18 } }],
      requiresUserConfirmation: true,
      autoExecute: false,
    };
  }

  if (bothPlaying && beatDelta > 0.12) {
    return {
      action: 'hold',
      confidence: 0.82,
      reason: 'The decks are still off phrase.',
      urgency: 'next_phrase',
      coachTip: 'Stay patient and wait for the next clean downbeat before you commit any bigger move.',
      targetDeck: incomingDeck,
      highlightElement: incomingDeckTempoTarget,
      highlightInstruction: 'Trim the tempo',
      executableActions: [{ type: 'nudge_tempo', deck: incomingDeck, params: { direction: 'up', amount: 0.4 } }],
      requiresUserConfirmation: false,
      autoExecute: true,
    };
  }

  if (!context.deckB.isPlaying && context.crossfader < 0.2 && context.bpmDiff <= 0.5) {
    return {
      action: 'start_transition',
      confidence: 0.66,
      reason: 'The incoming deck is tempo-safe but not in the blend yet.',
      urgency: 'advisory',
      coachTip: 'You have room to start bringing the next track in gently if you want to build momentum.',
      targetDeck: 'B',
      highlightElement: incomingDeckPlayTarget,
      highlightInstruction: 'Start the deck',
      executableActions: [{ type: 'play', deck: 'B', params: {} }],
      requiresUserConfirmation: true,
      autoExecute: false,
    };
  }

  if (!context.transitionInProgress && loadDeck && context.nextQueuedTracks && context.nextQueuedTracks.length > 0) {
    return {
      action: 'load_next_track',
      confidence: 0.72,
      reason: `Deck ${outroDeck} is near the outro.`,
      urgency: 'advisory',
      coachTip: `Queue ${context.nextQueuedTracks[0].trackName} now so the next handoff stays calm.`,
      targetDeck: loadDeck,
      highlightElement: 'track-library',
      highlightInstruction: 'Load next track',
      executableActions: [{ type: 'load_next_track', deck: loadDeck, params: {} }],
      requiresUserConfirmation: true,
      autoExecute: false,
    };
  }

  if (context.mistakeCount >= 3) {
    return {
      action: 'wait',
      confidence: 0.74,
      reason: 'Recent mistakes suggest the mix needs a steadier hand.',
      urgency: 'advisory',
      coachTip: 'Keep everything simple for a bar or two and let the mix settle before making another correction.',
      targetDeck: null,
      highlightElement: null,
      highlightInstruction: null,
      executableActions: [],
      requiresUserConfirmation: false,
      autoExecute: false,
    };
  }

  return {
    action: 'wait',
    confidence: 0.62,
    reason: 'The mix is stable enough right now.',
    urgency: 'advisory',
    coachTip: 'Hold the groove, keep the crossfader calm, and only move when the handoff feels earned.',
    targetDeck: null,
    highlightElement: null,
    highlightInstruction: null,
    executableActions: [],
    requiresUserConfirmation: false,
    autoExecute: false,
  };
}

export function getRuleCoachMessage(sessionData: SessionReviewInput): SessionReviewNarrative {
  const mainMistake = sessionData.topMistake ?? Object.keys(sessionData.mistakeCounts)[0] ?? 'phrase timing';
  const badgeLine = sessionData.badges.length > 0 ? `You also picked up ${sessionData.badges.join(', ')}.` : '';
  const trackLine = sessionData.trackHistory.length > 0
    ? `You moved through ${sessionData.trackHistory.join(' → ')}.`
    : 'You kept the focus on the decks instead of overloading the set.';

  if (sessionData.score >= 82 && sessionData.successfulTransitions >= 2) {
    return {
      headline: 'Confident session with real control.',
      strengths: `Your transitions stayed controlled and musical, especially once the handoff settled into phrase. ${badgeLine}`.trim(),
      improvement: `The next jump is consistency: keep tightening ${mainMistake.replace(/_/g, ' ')} so every handoff feels as calm as your best one.`,
      nextChallenge: 'Land three 16-bar transitions with no bass clash.',
      mentorQuote: 'The crowd trusts the DJ who never sounds rushed.',
    };
  }

  if (sessionData.topMistake) {
    return {
      headline: 'Good instincts, but one habit is costing you.',
      strengths: `You still found ${sessionData.successfulTransitions} clean transition${sessionData.successfulTransitions === 1 ? '' : 's'} and kept the set moving. ${trackLine}`.trim(),
      improvement: `Your biggest priority now is ${sessionData.topMistake.replace(/_/g, ' ')}. Fix that first and the rest of the mix will feel more deliberate.`,
      nextChallenge: `Run a 20-minute practice set focused only on correcting ${sessionData.topMistake.replace(/_/g, ' ')}.`,
      mentorQuote: 'A strong set is usually one repeated habit done well.',
    };
  }

  return {
    headline: 'Solid foundation, now make it more intentional.',
    strengths: `You kept the session moving and built up ${sessionData.totalXP} total XP at Level ${sessionData.level}. ${badgeLine}`.trim(),
    improvement: 'Focus on cleaner phrase timing before you worry about extra flair. One controlled transition teaches more than three rushed ones.',
    nextChallenge: 'Try one 32-bar mix-in using only EQ and fader discipline.',
    mentorQuote: 'Style sounds expensive when the timing is cheap-proof.',
  };
}

function buildMixDecisionPrompt(context: MixContext) {
  const nonNeutralLines = context.nonNeutralControls?.length
    ? context.nonNeutralControls.map((control) => `  - ${control}: ${getControlValue(context, control)}`).join('\n')
    : '  - All controls at neutral position';
  const queueLines = context.nextQueuedTracks?.length
    ? context.nextQueuedTracks
        .map((track, index) => `${index + 1}. ${track.trackName} — BPM: ${track.bpm ?? '-'}, Key: ${track.key ?? '-'}, Compatibility: ${track.compatibilityScore ?? '-'}`)
        .join('\n  ')
    : 'No queue data';
  const audienceLines = context.audienceContext
    ? [
        'AUDIENCE CONTEXT:',
        `  Venue: ${context.audienceContext.venue}`,
        `  Energy level: ${context.audienceContext.crowdEnergy}/10`,
        `  Genres: ${context.audienceContext.genres.join(', ')}`,
        `  Experience: ${context.audienceContext.crowdExperience}`,
        `  Notes: ${context.audienceContext.notes || 'none'}`,
        '',
      ]
    : [];

  return [
    'You are an expert DJ mentor AI. You receive real-time data about a live DJ mix and must decide the single most helpful action right now.',
    '',
    `DECK A — "${context.deckA.trackName || 'Track A'}":`,
    `  BPM: ${context.deckA.bpm} | Key: ${context.deckA.key} | Volume: ${Math.round(context.deckA.volume * 100)}%`,
    `  EQ: Low ${context.deckA.eqLow} / Mid ${context.deckA.eqMid} / High ${context.deckA.eqHigh}`,
    `  Filter: ${((context.deckA.filter ?? 0.5) * 100).toFixed(0)} | Tempo adjust: ${(context.deckA.tempoAdjustPercent ?? 0).toFixed(1)}%`,
    `  Progress: ${context.deckA.trackProgressPercent?.toFixed(0) ?? '-'}% | ${context.deckA.timeRemainingSeconds?.toFixed(0) ?? '-'}s remaining`,
    `  Genre: ${context.deckA.genre ?? 'unknown'} | Energy: ${context.deckA.energy?.toFixed(0) ?? '-'} | Beat phase: ${context.deckA.beatPhase?.toFixed(2) ?? '-'}`,
    context.deckA.isNearEnd ? '  ⚠️ NEAR END OF TRACK' : '  ',
    context.deckA.loopActive ? '  🔁 Loop active' : '  ',
    '',
    `DECK B — "${context.deckB.trackName || 'Track B'}":`,
    `  BPM: ${context.deckB.bpm} | Key: ${context.deckB.key} | Volume: ${Math.round(context.deckB.volume * 100)}%`,
    `  EQ: Low ${context.deckB.eqLow} / Mid ${context.deckB.eqMid} / High ${context.deckB.eqHigh}`,
    `  Filter: ${((context.deckB.filter ?? 0.5) * 100).toFixed(0)} | Tempo adjust: ${(context.deckB.tempoAdjustPercent ?? 0).toFixed(1)}%`,
    `  Progress: ${context.deckB.trackProgressPercent?.toFixed(0) ?? '-'}% | ${context.deckB.timeRemainingSeconds?.toFixed(0) ?? '-'}s remaining`,
    `  Genre: ${context.deckB.genre ?? 'unknown'} | Energy: ${context.deckB.energy?.toFixed(0) ?? '-'} | Beat phase: ${context.deckB.beatPhase?.toFixed(2) ?? '-'}`,
    context.deckB.isNearEnd ? '  ⚠️ NEAR END OF TRACK' : '  ',
    context.deckB.loopActive ? '  🔁 Loop active' : '  ',
    '',
    'MIX STATE:',
    `  Crossfader: ${context.crossfader} (0=full A, 1=full B) | Moving: ${context.crossfaderMovingDirection || 'stable'}`,
    `  BPM difference: ${context.bpmDiff} | Transition in progress: ${context.transitionInProgress ?? false}`,
    `  Assist mode: ${context.assistMode ? 'on' : 'off'}`,
    `  Session energy: ${context.energyLevel}/100`,
    `  Session duration: ${context.sessionDurationMinutes?.toFixed(1) ?? '-'} minutes`,
    `  Last successful transition: ${context.lastSuccessfulTransition ? new Date(context.lastSuccessfulTransition).toISOString() : 'none'}`,
    `  Recent mistakes: ${context.recentMistakes.join(', ') || 'none'}`,
    '',
    'CURRENT MIX STATE (only non-neutral controls listed):',
    nonNeutralLines,
    'Controls not listed are at their neutral/default position. Only suggest actions for controls that genuinely need to change.',
    'Respond with executableActions ONLY for controls that need adjustment. Do NOT suggest returning a control to neutral unless it is causing a specific audible problem right now.',
    '',
    ...audienceLines,
    'UPCOMING QUEUE:',
    `  ${queueLines}`,
    '',
    'HIGHLIGHTING RULES:',
    '- Only set highlightElement when action requires direct user interaction',
    '- Only highlight when confidence > 0.65',
    '- Use null for highlightElement when action is advisory only',
    '- highlightInstruction must be under 6 words',
    '- Only set executableActions for controls in the nonNeutralControls list, unless an urgent correction is required',
    '- Maximum 3 executableActions',
    '- requiresUserConfirmation: true for drastic changes like muting a deck, deep EQ cuts, or tempo shifts over 5%',
    '- autoExecute: true only for small safe adjustments like EQ nudges under 10 points, tempo nudges under 1 BPM, or filter shifts under 0.1',
    '',
    'Respond ONLY with valid JSON. No markdown. No explanation:',
    '{',
    '  "action": "wait|lower_bass|raise_bass|start_transition|adjust_eq|sync_bpm|hold|load_next_track|none",',
    '  "confidence": 0.0-1.0,',
    '  "reason": "short technical reason (max 10 words)",',
    '  "urgency": "immediate|next_phrase|advisory",',
    '  "coachTip": "One sentence mentor coaching voice — specific, human, like a real DJ teacher",',
    '  "targetDeck": "A|B|both|null",',
    '  "highlightElement": "crossfader|deck-a-eq-low|deck-b-volume|deck-a-sync|null — which UI element should the user interact with",',
    '  "highlightInstruction": "short imperative instruction like \'Move left slowly\' or \'Press to sync BPM\' or null",',
    '  "executableActions": [',
    '    { "type": "set_crossfader|set_volume|set_eq|set_tempo|play|pause|sync_bpm|set_filter|set_fx|set_loop|load_next_track|set_reverb|set_echo|cue|nudge_tempo", "deck": "A|B|both|null", "params": { "value": 0.0 } }',
    '  ],',
    '  "requiresUserConfirmation": false,',
    '  "autoExecute": false',
    '}',
  ].join('\n');
}

function buildCoachPrompt(sessionData: SessionReviewInput) {
  return [
    'You are a DJ mentor giving end-of-session feedback. Be specific, honest, encouraging, and sound like a real human teacher — not a chatbot.',
    '',
    'Session summary:',
    '',
    `Score: ${sessionData.score}/100`,
    `Duration: ${sessionData.sessionDurationMinutes} minutes`,
    `Successful transitions: ${sessionData.successfulTransitions}`,
    `XP earned: ${sessionData.totalXP} — now Level ${sessionData.level} "${sessionData.levelTitle}"`,
    sessionData.levelledUp ? '🎉 They levelled up this session!' : '',
    `Badges earned: ${sessionData.badges.join(', ') || 'none this session'}`,
    `Main mistakes: ${JSON.stringify(sessionData.mistakeCounts)}`,
    `Tracks played: ${sessionData.trackHistory.join(' → ') || 'none recorded'}`,
    sessionData.averageBPM ? `Average BPM: ${sessionData.averageBPM.toFixed(1)}` : '',
    '',
    'Write a session review with THREE sections. Respond ONLY in JSON:',
    '{',
    '  "headline": "One punchy sentence summarizing their session (max 12 words)",',
    '  "strengths": "2-3 sentences on what they did well, be specific",',
    '  "improvement": "1-2 sentences on the single most important thing to work on next session",',
    '  "nextChallenge": "One specific actionable challenge for their next session (e.g. Try a 32-bar mix-in with no EQ cuts)",',
    '  "mentorQuote": "A short motivational quote a real DJ mentor would say, keep it authentic not cheesy"',
    '}',
  ].filter(Boolean).join('\n');
}

async function callJsonApi(url: string, init: RequestInit, timeoutMs: number) {
  const { controller, clear } = withTimeout(timeoutMs);
  try {
    const response = await fetch(url, {
      ...init,
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`Request failed with ${response.status}`);
    }
    try {
      return await response.json();
    } catch {
      throw new Error('Invalid JSON in response body');
    }
  } finally {
    clear();
  }
}

async function callOllama(prompt: string) {
  const messages = [
    { role: 'system' as const, content: 'You are DJ Mentor. Return only valid JSON.' },
    { role: 'user' as const, content: prompt },
  ];
  const electronBridge = getElectronBridge();

  if (electronBridge?.ollamaRequest) {
    const result = await electronBridge.ollamaRequest(
      `${(resolvedConfig.ollamaBaseUrl ?? DEFAULT_OLLAMA_BASE_URL).replace(/\/$/, '')}/api/chat`,
      {
        model: resolvedConfig.ollamaModel ?? DEFAULT_OLLAMA_MODEL,
        messages,
        stream: false,
        format: 'json',
        options: {
          temperature: 0.2,
        },
      },
    );
    if (!result.ok || !result.text) {
      throw new Error(result.error ?? `Ollama returned ${result.status ?? 'unknown status'}`);
    }
    const parsed = JSON.parse(result.text) as { message?: { content?: string } };
    const responseText = typeof parsed.message?.content === 'string' ? parsed.message.content.trim() : '';
    if (!responseText) {
      throw new Error('Ollama returned an empty response');
    }
    return extractJsonObject(responseText);
  }

  const data = await callJsonApi(
    `${(resolvedConfig.ollamaBaseUrl ?? DEFAULT_OLLAMA_BASE_URL).replace(/\/$/, '')}/api/chat`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: resolvedConfig.ollamaModel ?? DEFAULT_OLLAMA_MODEL,
        messages,
        stream: false,
        format: 'json',
        options: {
          temperature: 0.2,
        },
      }),
    },
    3500,
  );

  const responseText = typeof (data as { message?: { content?: unknown } })?.message?.content === 'string'
    ? ((data as { message: { content: string } }).message.content ?? '').trim()
    : '';
  if (!responseText) {
    throw new Error('Ollama returned an empty response');
  }
  return extractJsonObject(responseText);
}

async function callOpenAI(prompt: string) {
  const key = sanitizeKey(resolvedConfig.openaiKey);
  if (!key) {
    throw new Error('Missing OpenAI key');
  }

  const data = await callJsonApi(
    'https://api.openai.com/v1/chat/completions',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: DEFAULT_OPENAI_MODEL,
        temperature: 0.2,
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'system',
            content: 'You are DJ Mentor. Return only valid JSON.',
          },
          {
            role: 'user',
            content: prompt,
          },
        ],
      }),
    },
    5000,
  );

  const content = Array.isArray((data as { choices?: unknown[] })?.choices)
    ? (((data as { choices: Array<{ message?: { content?: string } }> }).choices[0]?.message?.content) ?? '').trim()
    : '';
  if (!content) {
    throw new Error('OpenAI returned an empty response');
  }
  return extractJsonObject(content);
}

async function callOllamaChat(messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>) {
  const electronBridge = getElectronBridge();
  if (electronBridge?.ollamaRequest) {
    const result = await electronBridge.ollamaRequest(
      `${(resolvedConfig.ollamaBaseUrl ?? DEFAULT_OLLAMA_BASE_URL).replace(/\/$/, '')}/api/chat`,
      {
        model: resolvedConfig.ollamaModel ?? DEFAULT_OLLAMA_MODEL,
        messages,
        stream: false,
        options: {
          temperature: 0.4,
        },
      },
    );
    if (!result.ok || !result.text) {
      throw new Error(result.error ?? `Ollama returned ${result.status ?? 'unknown status'}`);
    }
    const parsed = JSON.parse(result.text) as { message?: { content?: string } };
    const content = typeof parsed.message?.content === 'string' ? parsed.message.content.trim() : '';
    if (!content) {
      throw new Error('Ollama returned an empty chat response');
    }
    return content;
  }

  const data = await callJsonApi(
    `${(resolvedConfig.ollamaBaseUrl ?? DEFAULT_OLLAMA_BASE_URL).replace(/\/$/, '')}/api/chat`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: resolvedConfig.ollamaModel ?? DEFAULT_OLLAMA_MODEL,
        messages,
        stream: false,
        options: {
          temperature: 0.4,
        },
      }),
    },
    10000,
  );

  const content =
    typeof (data as { message?: { content?: unknown } })?.message?.content === 'string'
      ? ((data as { message: { content: string } }).message.content ?? '').trim()
      : '';
  if (!content) {
    throw new Error('Ollama returned an empty chat response');
  }
  return content;
}

async function callOpenAIChat(messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>) {
  const key = sanitizeKey(resolvedConfig.openaiKey);
  if (!key) {
    throw new Error('Missing OpenAI key');
  }

  const data = await callJsonApi(
    'https://api.openai.com/v1/chat/completions',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: DEFAULT_OPENAI_MODEL,
        temperature: 0.4,
        messages,
      }),
    },
    10000,
  );

  const content = Array.isArray((data as { choices?: unknown[] })?.choices)
    ? (((data as { choices: Array<{ message?: { content?: string } }> }).choices[0]?.message?.content) ?? '').trim()
    : '';
  if (!content) {
    throw new Error('OpenAI returned an empty chat response');
  }
  return content;
}

async function resolveModelJson(prompt: string) {
  if (resolvedConfig.mode === 'ollama') {
    return callOllama(prompt);
  }
  if (resolvedConfig.mode === 'openai') {
    return callOpenAI(prompt);
  }
  return null;
}

export async function detectOllama(): Promise<boolean> {
  const electronBridge = getElectronBridge();
  if (electronBridge?.ollamaPing) {
    const result = await electronBridge.ollamaPing();
    return Boolean(result?.ok);
  }

  const { controller, clear } = withTimeout(1500);
  try {
    const response = await fetch(`${DEFAULT_OLLAMA_BASE_URL}/api/tags`, {
      method: 'GET',
      signal: controller.signal,
    });
    return response.ok;
  } catch {
    return false;
  } finally {
    clear();
  }
}

export async function initProvider(config: Partial<AIProviderConfig> = {}): Promise<AIProviderMode> {
  const nextOpenAIKey = Object.prototype.hasOwnProperty.call(config, 'openaiKey')
    ? sanitizeKey(config.openaiKey)
    : resolvedConfig.openaiKey;
  const nextOllamaModel = Object.prototype.hasOwnProperty.call(config, 'ollamaModel')
    ? (config.ollamaModel?.trim() || DEFAULT_OLLAMA_MODEL)
    : (resolvedConfig.ollamaModel || DEFAULT_OLLAMA_MODEL);
  const nextOllamaBaseUrl = Object.prototype.hasOwnProperty.call(config, 'ollamaBaseUrl')
    ? (config.ollamaBaseUrl?.trim() || DEFAULT_OLLAMA_BASE_URL)
    : (resolvedConfig.ollamaBaseUrl || DEFAULT_OLLAMA_BASE_URL);

  resolvedConfig = {
    ...resolvedConfig,
    ...config,
    openaiKey: nextOpenAIKey,
    ollamaModel: nextOllamaModel,
    ollamaBaseUrl: nextOllamaBaseUrl,
  };

  const hasOllama = await detectOllama();
  if (hasOllama) {
    resolvedConfig = {
      ...resolvedConfig,
      mode: 'ollama',
    };
    return 'ollama';
  }

  if (sanitizeKey(resolvedConfig.openaiKey)?.startsWith('sk-')) {
    resolvedConfig = {
      ...resolvedConfig,
      mode: 'openai',
    };
    return 'openai';
  }

  resolvedConfig = {
    ...resolvedConfig,
    mode: 'rules',
  };
  return 'rules';
}

export function getCurrentProviderMode() {
  return resolvedConfig.mode;
}

export function getCurrentProviderConfig() {
  return { ...resolvedConfig };
}

export async function getMixDecision(context: MixContext): Promise<AIDecision> {
  const fallback = getRuleMixDecision(context);
  if (resolvedConfig.mode === 'rules') {
    return fallback;
  }

  try {
    const payload = await resolveModelJson(buildMixDecisionPrompt(context));
    const decision = normalizeDecision(payload, context) ?? fallback;
    return decision;
  } catch {
    return fallback;
  }
}

export async function getCoachMessage(sessionData: SessionReviewInput): Promise<SessionReviewNarrative> {
  const fallback = getRuleCoachMessage(sessionData);
  if (resolvedConfig.mode === 'rules') {
    return fallback;
  }

  try {
    const payload = await resolveModelJson(buildCoachPrompt(sessionData));
    return normalizeCoachMessage(payload) ?? fallback;
  } catch {
    return fallback;
  }
}

export async function getChatResponse(
  userMessage: string,
  systemPrompt: string,
  history: ChatMessage[],
): Promise<string> {
  const trimmed = userMessage.trim();
  if (!trimmed) {
    return "I'm currently in rules mode. Try asking about BPM matching, EQ techniques, or transition timing — I can give basic tips on those topics.";
  }

  const fallback =
    "I'm currently in rules mode. Try asking about BPM matching, EQ techniques, or transition timing — I can give basic tips on those topics.";
  const messages = [
    { role: 'system' as const, content: systemPrompt },
    ...history.slice(-10).map((message) => ({
      role: message.role,
      content: message.content,
    })),
    { role: 'user' as const, content: trimmed },
  ];

  try {
    if (resolvedConfig.mode === 'ollama') {
      try {
        return await callOllamaChat(messages);
      } catch (error) {
        if (sanitizeKey(resolvedConfig.openaiKey)?.startsWith('sk-')) {
          return await callOpenAIChat(messages);
        }
        throw error;
      }
    }

    if (resolvedConfig.mode === 'openai') {
      return await callOpenAIChat(messages);
    }

    return fallback;
  } catch (error) {
    if (error instanceof Error && /aborted|timeout/i.test(error.message)) {
      return 'Taking too long, try again';
    }
    return fallback;
  }
}

export function setOpenAIKey(key: string): void {
  resolvedConfig = {
    ...resolvedConfig,
    openaiKey: sanitizeKey(key),
  };

  if (!sanitizeKey(key)) {
    void initProvider({ openaiKey: undefined });
    return;
  }

  if (key.trim().startsWith('sk-')) {
    void initProvider({ openaiKey: key.trim() });
  }
}

export function setOllamaModel(model: string): void {
  resolvedConfig = {
    ...resolvedConfig,
    ollamaModel: model.trim() || DEFAULT_OLLAMA_MODEL,
  };
}

export function getProviderSource(mode: AIProviderMode = resolvedConfig.mode): AIProviderSource {
  return mapProviderModeToSource(mode);
}
