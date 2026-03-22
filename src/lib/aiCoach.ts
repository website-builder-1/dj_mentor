import { DeckState, DeckId, MixerState } from './audioEngine';

export interface Feedback {
  id: string;
  type: 'success' | 'warning' | 'error' | 'info';
  text: string;
  timestamp: number;
  category: string;
  source?: 'rule' | 'llm-local' | 'llm-openai' | 'llm-hf' | 'system' | 'overlay';
}

export interface PerformanceData {
  score: number;
  trend: 'improving' | 'dropping' | 'stable';
  history: number[];
  streak: number;
  bestStreak: number;
}

export interface TransitionSuggestion {
  id: string;
  description: string;
  steps: string[];
  confidence: number;
}

export type CoachEventType =
  | 'transition_start'
  | 'tempo_adjust'
  | 'crossfader_move'
  | 'eq_swap'
  | 'phrase_match'
  | 'bass_clash'
  | 'recovery';

export type ReviewEventType = CoachEventType | 'session_start';

export interface MistakePattern {
  type: string;
  description: string;
  count: number;
}

export interface ScoreTimelinePoint {
  timestamp: number;
  score: number;
  delta: number;
  eventType: ReviewEventType;
  note: string;
}

export interface TrackHistoryEntry {
  id: string;
  deckId: DeckId;
  fileName: string;
  loadedAt: number;
  bpm: number | null;
  key: string | null;
  duration: number | null;
}

export interface RecordingMeta {
  active: boolean;
  startedAt: number | null;
  stoppedAt: number | null;
  durationMs: number;
  fileName: string | null;
}

export interface RecordingTranscript {
  text: string | null;
  source: 'huggingface-asr' | 'rule' | null;
  model: string | null;
  generatedAt: number | null;
  status: 'idle' | 'generating' | 'ready' | 'error';
}

export interface RecordingLabel {
  label: string;
  score: number;
}

export interface RecordingInsights {
  transcript: RecordingTranscript;
  labels: RecordingLabel[];
  classificationModel: string | null;
  classificationGeneratedAt: number | null;
}

export interface SessionSummary {
  scoreTimeline: ScoreTimelinePoint[];
  mistakeCounts: MistakePattern[];
  successfulTransitions: number;
  trackHistory: TrackHistoryEntry[];
  modeUsed: 'learning' | 'assist';
  currentStreak: number;
  bestStreak: number;
  recordingMeta: RecordingMeta;
  recordingInsights: RecordingInsights;
  feedbackTimeline: Feedback[];
  aiSummary: {
    text: string | null;
    source: Feedback['source'] | null;
    generatedAt: number | null;
  };
}

export interface CoachEventContext {
  deckA: DeckState;
  deckB: DeckState;
  mixer: MixerState;
  previousDeckA?: DeckState;
  previousDeckB?: DeckState;
  previousMixer?: MixerState;
  deckId?: DeckId;
}

interface CoachAction {
  type: 'tempo' | 'eqLow' | 'crossfader';
  deck?: DeckId;
  value: number;
}

interface ActiveTransition {
  fromDeck: DeckId;
  phraseMatched: boolean;
  eqSwapped: boolean;
  hadIssue: boolean;
  startedAt: number;
}

interface ScoreEventConfig {
  delta: number;
  eventType: CoachEventType;
  note: string;
  feedbackType: Feedback['type'];
  category: string;
  mistakeType?: string;
  mistakeDescription?: string;
  scoreCooldownMs?: number;
  scoreKey?: string;
}

type FeedbackListener = (feedback: Feedback) => void;
type ScoreListener = (performance: PerformanceData) => void;

function createFeedback(
  type: Feedback['type'],
  text: string,
  category: string,
  source: Feedback['source'] = 'rule',
): Feedback {
  return {
    id: crypto.randomUUID(),
    type,
    text,
    timestamp: Date.now(),
    category,
    source,
  };
}

function makeIssueKey(category: string, text: string) {
  return `${category}::${text}`;
}

function createInitialSummary(mode: 'learning' | 'assist'): SessionSummary {
  const startedAt = Date.now();
  return {
    scoreTimeline: [
      {
        timestamp: startedAt,
        score: 60,
        delta: 0,
        eventType: 'session_start',
        note: 'Session ready',
      },
    ],
    mistakeCounts: [],
    successfulTransitions: 0,
    trackHistory: [],
    modeUsed: mode,
    currentStreak: 0,
    bestStreak: 0,
    recordingMeta: {
      active: false,
      startedAt: null,
      stoppedAt: null,
      durationMs: 0,
      fileName: null,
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
    feedbackTimeline: [],
    aiSummary: {
      text: null,
      source: null,
      generatedAt: null,
    },
  };
}

function effectiveBpm(deck: DeckState) {
  return (deck.manualBpm ?? deck.bpm) * deck.playbackRate;
}

function getBpmDiff(deckA: DeckState, deckB: DeckState) {
  return Math.abs(effectiveBpm(deckA) - effectiveBpm(deckB));
}

function getWrappedPhaseDiff(deckA: DeckState, deckB: DeckState) {
  const phaseDiff = Math.abs(deckA.beatPhase - deckB.beatPhase);
  return Math.min(phaseDiff, 1 - phaseDiff);
}

function inBlendZone(crossfader: number) {
  return crossfader > 20 && crossfader < 80;
}

function centeredBlend(crossfader: number) {
  return crossfader > 42 && crossfader < 58;
}

function cloneSummary(summary: SessionSummary): SessionSummary {
  return {
    ...summary,
    scoreTimeline: summary.scoreTimeline.map((entry) => ({ ...entry })),
    mistakeCounts: summary.mistakeCounts.map((entry) => ({ ...entry })),
    trackHistory: summary.trackHistory.map((entry) => ({ ...entry })),
    recordingMeta: { ...summary.recordingMeta },
    recordingInsights: {
      transcript: { ...summary.recordingInsights.transcript },
      labels: summary.recordingInsights.labels.map((label) => ({ ...label })),
      classificationModel: summary.recordingInsights.classificationModel,
      classificationGeneratedAt: summary.recordingInsights.classificationGeneratedAt,
    },
    feedbackTimeline: summary.feedbackTimeline.map((entry) => ({ ...entry })),
    aiSummary: { ...summary.aiSummary },
  };
}

class AICoach {
  private feedbackLog: Feedback[] = [];
  private scoreHistory = [60];
  private currentScore = 60;
  private streak = 0;
  private bestStreak = 0;
  private lastCrossfader = 50;
  private lastCrossfaderTime = performance.now();
  private feedbackListeners: FeedbackListener[] = [];
  private scoreListeners: ScoreListener[] = [];
  private readonly issueCooldownMs = 10000;
  private readonly successCooldownMs = 30000;
  private readonly activeIssues = new Map<string, number>();
  private readonly scoreEventCooldowns = new Map<string, number>();
  private readonly emittedFeedbackKeys = new Set<string>();
  private mistakeCounts = new Map<string, MistakePattern>();
  private summary: SessionSummary = createInitialSummary('learning');
  private mode: 'learning' | 'assist' = 'learning';
  private activeTransition: ActiveTransition | null = null;
  private activeBassClash = false;

  onFeedback(listener: FeedbackListener) {
    this.feedbackListeners.push(listener);
  }

  offFeedback(listener: FeedbackListener) {
    this.feedbackListeners = this.feedbackListeners.filter((entry) => entry !== listener);
  }

  onScoreUpdate(listener: ScoreListener) {
    this.scoreListeners.push(listener);
  }

  offScoreUpdate(listener: ScoreListener) {
    this.scoreListeners = this.scoreListeners.filter((entry) => entry !== listener);
  }

  resetSession(mode: 'learning' | 'assist' = this.mode) {
    this.mode = mode;
    this.feedbackLog = [];
    this.scoreHistory = [60];
    this.currentScore = 60;
    this.streak = 0;
    this.bestStreak = 0;
    this.lastCrossfader = 50;
    this.lastCrossfaderTime = performance.now();
    this.activeIssues.clear();
    this.scoreEventCooldowns.clear();
    this.emittedFeedbackKeys.clear();
    this.mistakeCounts.clear();
    this.summary = createInitialSummary(mode);
    this.activeTransition = null;
    this.activeBassClash = false;
    this.emitScore();
  }

  setMode(mode: 'learning' | 'assist') {
    this.mode = mode;
    this.summary.modeUsed = mode;
  }

  registerTrackLoad(entry: Omit<TrackHistoryEntry, 'loadedAt'> & { loadedAt?: number }) {
    this.summary.trackHistory = [
      ...this.summary.trackHistory,
      {
        ...entry,
        loadedAt: entry.loadedAt ?? Date.now(),
      },
    ].slice(-64);
  }

  updateRecording(active: boolean, fileName: string | null = null) {
    const now = Date.now();
    const recordingMeta = this.summary.recordingMeta;
    if (active) {
      this.summary.recordingMeta = {
        ...recordingMeta,
        active: true,
        startedAt: now,
        stoppedAt: null,
        durationMs: 0,
        fileName: null,
      };
      return;
    }

    const durationMs = recordingMeta.startedAt ? Math.max(0, now - recordingMeta.startedAt) : recordingMeta.durationMs;
    this.summary.recordingMeta = {
      active: false,
      startedAt: recordingMeta.startedAt,
      stoppedAt: now,
      durationMs,
      fileName,
    };
  }

  recordEvent(type: CoachEventType, context: CoachEventContext) {
    switch (type) {
      case 'transition_start':
        this.handleTransitionStart(context);
        return;
      case 'tempo_adjust':
        this.handleTempoAdjust(context);
        return;
      case 'crossfader_move':
        this.handleCrossfaderMove(context);
        return;
      case 'eq_swap':
        this.handleEqSwap(context);
        return;
      case 'phrase_match':
        this.handlePhraseMatch(context);
        return;
      case 'bass_clash':
        this.handleBassClash(context);
        return;
      case 'recovery':
        this.handleRecovery(context);
        return;
    }
  }

  addExternalFeedback(
    type: Feedback['type'],
    text: string,
    category: string,
    source: NonNullable<Feedback['source']>,
  ) {
    this.emit(createFeedback(type, text, category, source));
  }

  setAISummary(text: string, source: NonNullable<Feedback['source']>) {
    this.summary.aiSummary = {
      text,
      source,
      generatedAt: Date.now(),
    };
  }

  setRecordingInsights(insights: Partial<RecordingInsights>) {
    this.summary.recordingInsights = {
      transcript: {
        ...this.summary.recordingInsights.transcript,
        ...(insights.transcript ?? {}),
      },
      labels: insights.labels ? insights.labels.map((label) => ({ ...label })) : this.summary.recordingInsights.labels,
      classificationModel: insights.classificationModel ?? this.summary.recordingInsights.classificationModel,
      classificationGeneratedAt:
        insights.classificationGeneratedAt ?? this.summary.recordingInsights.classificationGeneratedAt,
    };
  }

  private emit(feedback: Feedback) {
    const signature = `${feedback.type}:${feedback.category}:${feedback.source ?? 'rule'}:${feedback.text}`;
    if (this.emittedFeedbackKeys.has(signature)) {
      return;
    }
    this.emittedFeedbackKeys.add(signature);
    this.feedbackLog.unshift(feedback);
    this.feedbackLog = this.feedbackLog.slice(0, 64);
    this.summary.feedbackTimeline = [...this.feedbackLog];
    this.feedbackListeners.forEach((listener) => listener(feedback));
  }

  private surfaceAdvice(type: Feedback['type'], text: string, category: string) {
    const now = performance.now();
    const key = makeIssueKey(category, text);
    const lastEmitted = this.activeIssues.get(key) ?? 0;
    const cooldown = type === 'success' ? this.successCooldownMs : this.issueCooldownMs;
    if (now - lastEmitted < cooldown) {
      return false;
    }
    this.activeIssues.set(key, now);
    this.emit(createFeedback(type, text, category));
    return true;
  }

  private emitScore() {
    const previous = this.scoreHistory[Math.max(0, this.scoreHistory.length - 4)];
    const trend =
      this.currentScore > previous ? 'improving' : this.currentScore < previous ? 'dropping' : 'stable';

    this.scoreListeners.forEach((listener) =>
      listener({
        score: this.currentScore,
        trend,
        history: [...this.scoreHistory],
        streak: this.streak,
        bestStreak: this.bestStreak,
      }),
    );
  }

  private canScore(key: string, cooldownMs = 0) {
    if (cooldownMs <= 0) {
      return true;
    }
    const now = performance.now();
    const previous = this.scoreEventCooldowns.get(key) ?? -Infinity;
    if (now - previous < cooldownMs) {
      return false;
    }
    this.scoreEventCooldowns.set(key, now);
    return true;
  }

  private incrementMistake(type: string, description: string) {
    const current = this.mistakeCounts.get(type);
    this.mistakeCounts.set(type, {
      type,
      description,
      count: (current?.count ?? 0) + 1,
    });
    this.summary.mistakeCounts = [...this.mistakeCounts.values()].sort((left, right) => right.count - left.count);
  }

  private pushScoreEvent(config: ScoreEventConfig) {
    const scoreKey = config.scoreKey ?? `${config.eventType}:${config.note}`;
    if (!this.canScore(scoreKey, config.scoreCooldownMs ?? 0)) {
      return;
    }

    this.currentScore = Math.max(0, Math.min(100, this.currentScore + config.delta));
    this.scoreHistory.push(this.currentScore);
    this.scoreHistory = this.scoreHistory.slice(-128);
    this.summary.scoreTimeline = [
      ...this.summary.scoreTimeline,
      {
        timestamp: Date.now(),
        score: this.currentScore,
        delta: config.delta,
        eventType: config.eventType,
        note: config.note,
      },
    ].slice(-128);

    if (config.delta > 0) {
      this.streak += 1;
      this.bestStreak = Math.max(this.bestStreak, this.streak);
    } else if (config.delta < 0) {
      this.streak = 0;
      if (config.mistakeType && config.mistakeDescription) {
        this.incrementMistake(config.mistakeType, config.mistakeDescription);
      }
    }

    this.summary.currentStreak = this.streak;
    this.summary.bestStreak = this.bestStreak;

    this.surfaceAdvice(config.feedbackType, config.note, config.category);
    this.emitScore();
  }

  private bothDecksActive(context: CoachEventContext) {
    return context.deckA.loaded && context.deckB.loaded && context.deckA.playing && context.deckB.playing;
  }

  private handleTransitionStart(context: CoachEventContext) {
    if (!this.bothDecksActive(context)) {
      return;
    }

    const previousCrossfader = context.previousMixer?.crossfader ?? context.mixer.crossfader;
    const fromDeck = previousCrossfader <= 15 ? 'A' : previousCrossfader >= 85 ? 'B' : null;
    if (!fromDeck) {
      return;
    }

    this.activeTransition = {
      fromDeck,
      phraseMatched: false,
      eqSwapped: false,
      hadIssue: false,
      startedAt: Date.now(),
    };

    const bpmDiff = getBpmDiff(context.deckA, context.deckB);
    const phaseDiff = getWrappedPhaseDiff(context.deckA, context.deckB);
    if (bpmDiff > 1.2 || phaseDiff > 0.12) {
      this.activeTransition.hadIssue = true;
      this.pushScoreEvent({
        delta: -2,
        eventType: 'transition_start',
        note: 'Started the blend before tempo and phrase were aligned.',
        feedbackType: 'warning',
        category: 'transition',
        mistakeType: 'transition_start',
        mistakeDescription: 'Started transitions before the decks were aligned.',
        scoreCooldownMs: 3000,
        scoreKey: 'transition_start:misaligned',
      });
      return;
    }

    this.surfaceAdvice('info', 'Transition started. Keep the blend intentional.', 'transition');
  }

  private handleTempoAdjust(context: CoachEventContext) {
    if (!context.deckId) {
      return;
    }

    const previousDeck = context.deckId === 'A' ? context.previousDeckA : context.previousDeckB;
    if (!previousDeck) {
      return;
    }

    const otherPreviousDeck = context.deckId === 'A' ? context.previousDeckB ?? context.deckB : context.previousDeckA ?? context.deckA;
    const currentDeck = context.deckId === 'A' ? context.deckA : context.deckB;
    const otherCurrentDeck = context.deckId === 'A' ? context.deckB : context.deckA;

    const previousDiff = Math.abs(effectiveBpm(previousDeck) - effectiveBpm(otherPreviousDeck));
    const currentDiff = Math.abs(effectiveBpm(currentDeck) - effectiveBpm(otherCurrentDeck));
    const improvement = previousDiff - currentDiff;

    if (improvement >= 0.2 && currentDiff <= 0.4) {
      this.pushScoreEvent({
        delta: 2,
        eventType: 'tempo_adjust',
        note: 'Tempo correction tightened the blend.',
        feedbackType: 'success',
        category: 'bpm',
        scoreCooldownMs: 1500,
        scoreKey: `tempo_adjust:${context.deckId}:tightened`,
      });
      return;
    }

    if (improvement >= 0.2 && currentDiff < previousDiff) {
      this.pushScoreEvent({
        delta: 1,
        eventType: 'tempo_adjust',
        note: 'Tempo adjustment moved the decks closer together.',
        feedbackType: 'success',
        category: 'bpm',
        scoreCooldownMs: 1500,
        scoreKey: `tempo_adjust:${context.deckId}:improved`,
      });
      return;
    }

    if (improvement <= -0.3 && currentDiff > 0.8) {
      this.activeTransition = this.activeTransition ? { ...this.activeTransition, hadIssue: true } : this.activeTransition;
      this.pushScoreEvent({
        delta: -2,
        eventType: 'tempo_adjust',
        note: 'Tempo adjustment pushed the decks further apart.',
        feedbackType: 'warning',
        category: 'bpm',
        mistakeType: 'tempo_adjust',
        mistakeDescription: 'Tempo adjustments increased the BPM mismatch.',
        scoreCooldownMs: 1500,
        scoreKey: `tempo_adjust:${context.deckId}:worse`,
      });
    }
  }

  private handleCrossfaderMove(context: CoachEventContext) {
    if (!this.bothDecksActive(context)) {
      return;
    }

    const previousCrossfader = context.previousMixer?.crossfader ?? context.mixer.crossfader;
    const nextCrossfader = context.mixer.crossfader;
    const delta = Math.abs(nextCrossfader - previousCrossfader);
    const bpmDiff = getBpmDiff(context.deckA, context.deckB);
    const phaseDiff = getWrappedPhaseDiff(context.deckA, context.deckB);

    if (delta >= 18 && phaseDiff > 0.08) {
      if (this.activeTransition) {
        this.activeTransition.hadIssue = true;
      }
      this.pushScoreEvent({
        delta: -2,
        eventType: 'crossfader_move',
        note: 'Crossfader move was too abrupt for the current phrase.',
        feedbackType: 'warning',
        category: 'transition',
        mistakeType: 'crossfader_move',
        mistakeDescription: 'Crossfader moves were too abrupt for the phrase.',
        scoreCooldownMs: 2500,
        scoreKey: 'crossfader_move:abrupt',
      });
    }

    if (!this.activeTransition) {
      return;
    }

    const finishedToB = this.activeTransition.fromDeck === 'A' && nextCrossfader >= 90;
    const finishedToA = this.activeTransition.fromDeck === 'B' && nextCrossfader <= 10;
    if (!(finishedToA || finishedToB)) {
      return;
    }

    if ((this.activeTransition.phraseMatched || this.activeTransition.eqSwapped) && bpmDiff < 0.8) {
      this.summary.successfulTransitions += 1;
      this.pushScoreEvent({
        delta: 3,
        eventType: 'crossfader_move',
        note: 'Transition landed cleanly on the new deck.',
        feedbackType: 'success',
        category: 'transition',
        scoreCooldownMs: 1000,
        scoreKey: `transition_complete:${this.activeTransition.fromDeck}`,
      });
    } else {
      this.pushScoreEvent({
        delta: -2,
        eventType: 'crossfader_move',
        note: 'Transition finished without a controlled handoff.',
        feedbackType: 'warning',
        category: 'transition',
        mistakeType: 'transition_finish',
        mistakeDescription: 'Transitions finished without phrase lock or EQ handoff.',
        scoreCooldownMs: 2000,
        scoreKey: `transition_finish:${this.activeTransition.fromDeck}`,
      });
    }

    this.activeTransition = null;
    this.activeBassClash = false;
  }

  private handleEqSwap(context: CoachEventContext) {
    if (!this.bothDecksActive(context) || !inBlendZone(context.mixer.crossfader)) {
      return;
    }

    const incomingDeckId: DeckId = context.mixer.crossfader >= 50 ? 'B' : 'A';
    const outgoingDeckId: DeckId = incomingDeckId === 'A' ? 'B' : 'A';
    const incomingDeck = incomingDeckId === 'A' ? context.deckA : context.deckB;
    const outgoingDeck = outgoingDeckId === 'A' ? context.deckA : context.deckB;

    if (incomingDeck.eq.lo <= 35 && outgoingDeck.eq.lo >= 55) {
      if (this.activeTransition) {
        this.activeTransition.eqSwapped = true;
      }
      this.pushScoreEvent({
        delta: 2,
        eventType: 'eq_swap',
        note: 'Bass swap was timed cleanly.',
        feedbackType: 'success',
        category: 'eq',
        scoreCooldownMs: 2500,
        scoreKey: 'eq_swap:clean',
      });
    }
  }

  private handlePhraseMatch(context: CoachEventContext) {
    if (!this.activeTransition || !centeredBlend(context.mixer.crossfader)) {
      return;
    }

    const bpmDiff = getBpmDiff(context.deckA, context.deckB);
    const phaseDiff = getWrappedPhaseDiff(context.deckA, context.deckB);
    if (bpmDiff > 0.4 || phaseDiff > 0.04) {
      return;
    }

    if (this.activeTransition.phraseMatched) {
      return;
    }

    this.activeTransition.phraseMatched = true;
    this.pushScoreEvent({
      delta: 3,
      eventType: 'phrase_match',
      note: 'Phrase timing locked in at the center of the blend.',
      feedbackType: 'success',
      category: 'phase',
      scoreCooldownMs: 2500,
      scoreKey: 'phrase_match:locked',
    });
  }

  private handleBassClash(context: CoachEventContext) {
    if (!inBlendZone(context.mixer.crossfader)) {
      return;
    }

    if (!(context.deckA.eq.lo > 58 && context.deckB.eq.lo > 58)) {
      return;
    }

    if (this.activeTransition) {
      this.activeTransition.hadIssue = true;
    }
    this.activeBassClash = true;
    this.pushScoreEvent({
      delta: -4,
      eventType: 'bass_clash',
      note: 'Low-end clash detected. Swap the bass before pushing the blend.',
      feedbackType: 'error',
      category: 'eq',
      mistakeType: 'bass_clash',
      mistakeDescription: 'Both deck lows stayed up during the blend.',
      scoreCooldownMs: 3500,
      scoreKey: 'bass_clash:active',
    });
  }

  private handleRecovery(context: CoachEventContext) {
    const bassResolved = !(context.deckA.eq.lo > 58 && context.deckB.eq.lo > 58);
    const bpmDiff = getBpmDiff(context.deckA, context.deckB);

    if (!this.activeBassClash && !this.activeTransition?.hadIssue) {
      return;
    }

    if (!bassResolved && bpmDiff > 0.8) {
      return;
    }

    this.activeBassClash = false;
    if (this.activeTransition) {
      this.activeTransition.hadIssue = false;
    }
    this.pushScoreEvent({
      delta: 2,
      eventType: 'recovery',
      note: 'Recovery move stabilized the blend.',
      feedbackType: 'success',
      category: 'recovery',
      scoreCooldownMs: 2500,
      scoreKey: 'recovery:stabilized',
    });
  }

  analyze(deckA: DeckState, deckB: DeckState, mixer: MixerState, mode: 'learning' | 'assist') {
    const actions: CoachAction[] = [];
    const overlays: string[] = [];
    const now = performance.now();

    this.setMode(mode);

    if (!(deckA.playing && deckB.playing)) {
      this.lastCrossfader = mixer.crossfader;
      this.lastCrossfaderTime = now;
      return { actions, overlays };
    }

    const bpmA = effectiveBpm(deckA);
    const bpmB = effectiveBpm(deckB);
    const bpmDiff = Math.abs(bpmA - bpmB);
    if (bpmDiff > 0.8) {
      const slowerDeck = bpmA < bpmB ? 'A' : 'B';
      const message = `Align BPM before blending. Deck ${slowerDeck} is ${bpmDiff.toFixed(1)} BPM off.`;
      const surfaced = this.surfaceAdvice(bpmDiff > 2 ? 'error' : 'warning', message, 'bpm');
      if (surfaced) {
        overlays.push(message);
      }
      if (mode === 'assist') {
        const targetDeck = slowerDeck;
        const targetBpm = slowerDeck === 'A' ? bpmB : bpmA;
        const baseBpm = slowerDeck === 'A' ? deckA.manualBpm ?? deckA.bpm : deckB.manualBpm ?? deckB.bpm;
        actions.push({ type: 'tempo', deck: targetDeck, value: ((targetBpm / baseBpm) - 1) * 100 });
      }
    } else {
      this.surfaceAdvice('success', 'Tempo match is stable.', 'bpm');
    }

    const wrappedPhaseDiff = getWrappedPhaseDiff(deckA, deckB);
    if (wrappedPhaseDiff > 0.16) {
      const message = 'Align beats before the transition. The decks are off phrase.';
      if (this.surfaceAdvice('warning', message, 'phase')) {
        overlays.push(message);
      }
    }

    if (inBlendZone(mixer.crossfader) && deckA.eq.lo > 58 && deckB.eq.lo > 58) {
      const message = 'Lower bass on the incoming deck to avoid a low-end clash.';
      if (this.surfaceAdvice('error', message, 'eq')) {
        overlays.push(message);
      }
      if (mode === 'assist') {
        const incomingDeck = mixer.crossfader >= 50 ? 'B' : 'A';
        actions.push({ type: 'eqLow', deck: incomingDeck, value: 28 });
      }
    }

    const crossfaderDelta = Math.abs(mixer.crossfader - this.lastCrossfader);
    const elapsed = now - this.lastCrossfaderTime;
    if (elapsed > 0 && crossfaderDelta / elapsed > 0.12 && wrappedPhaseDiff > 0.08) {
      const message = 'Hold the crossfader a little longer. The move was too abrupt for the phrase.';
      if (this.surfaceAdvice('warning', message, 'transition')) {
        overlays.push(message);
      }
    }

    if (centeredBlend(mixer.crossfader) && wrappedPhaseDiff < 0.04 && bpmDiff < 0.4) {
      this.surfaceAdvice('success', 'Blend timing is locked. Swap EQ over the next 4 bars.', 'transition');
    }

    this.lastCrossfader = mixer.crossfader;
    this.lastCrossfaderTime = now;
    return { actions, overlays };
  }

  generateTransitionSuggestion(deckA: DeckState, deckB: DeckState, mixer: MixerState): TransitionSuggestion | null {
    if (!deckA.loaded || !deckB.loaded) {
      return null;
    }

    const bpmA = deckA.manualBpm ?? deckA.bpm;
    const bpmB = deckB.manualBpm ?? deckB.bpm;
    const bpmDiff = Math.abs(bpmA - bpmB);
    const phaseDiff = getWrappedPhaseDiff(deckA, deckB);
    const incomingDeck = mixer.crossfader >= 50 ? 'B' : 'A';
    const steps: string[] = [];

    if (bpmDiff > 1) {
      steps.push(`Use sync or trim Deck ${incomingDeck} tempo by ${bpmDiff.toFixed(1)} BPM.`);
    }
    if (phaseDiff > 0.08) {
      steps.push('Wait for the next downbeat and nudge the incoming deck into phase.');
    }
    steps.push(`Cut the LOW EQ on Deck ${incomingDeck} before centering the crossfader.`);
    steps.push('Blend for 8 bars, then swap the bass and finish the crossfader move.');

    return {
      id: crypto.randomUUID(),
      description: bpmDiff > 1 ? 'Tempo-matched blend' : 'Phrase-aligned EQ swap',
      steps,
      confidence: Math.max(45, 100 - bpmDiff * 10 - phaseDiff * 100),
    };
  }

  getFeedbackLog() {
    return [...this.feedbackLog];
  }

  getMistakes() {
    return this.summary.mistakeCounts.map((entry) => ({ ...entry }));
  }

  getSessionSummary(): SessionSummary {
    return cloneSummary(this.summary);
  }

  getScore() {
    return this.currentScore;
  }

  getPerformanceData(): PerformanceData {
    const previous = this.scoreHistory[Math.max(0, this.scoreHistory.length - 4)];
    return {
      score: this.currentScore,
      trend: this.currentScore > previous ? 'improving' : this.currentScore < previous ? 'dropping' : 'stable',
      history: [...this.scoreHistory],
      streak: this.streak,
      bestStreak: this.bestStreak,
    };
  }

  getEnergy(deckA: DeckState, deckB: DeckState, mixer: MixerState) {
    let energy = 30;
    if (deckA.playing) energy += 20;
    if (deckB.playing) energy += 20;
    energy += ((deckA.eq.hi + deckB.eq.hi) / 200) * 10;
    energy += centeredBlend(mixer.crossfader) ? 8 : 0;
    energy += (this.currentScore - 50) * 0.4;
    return Math.max(0, Math.min(100, energy));
  }
}

export const aiCoach = new AICoach();
