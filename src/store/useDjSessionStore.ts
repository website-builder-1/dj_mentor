import { create } from 'zustand';

import {
  audioEngine,
  createDefaultDeckState,
  createDefaultMixerState,
  DeckId,
  DeckFXType,
  DeckState,
  JogActionMode,
  MixerState,
  PadMode,
} from '@/lib/audioEngine';
import { aiCoach, Feedback, PerformanceData, ScoreTimelinePoint, SessionSummary, TransitionSuggestion } from '@/lib/aiCoach';
import { DeckDragTrackData } from '@/lib/deckDragData';
import { resolveDdJFlx2PadInput } from '@/lib/ddjFlx2Mapping';
import {
  classifyAudioWithHuggingFace,
  getAICompatibilityReport,
  transcribeAudioWithHuggingFace,
} from '@/lib/huggingFaceAudioService';
import {
  AIAction,
  AIDecision,
  AudienceContext,
  AIProviderMode,
  AIProviderSource,
  ChatMessage,
  MixContext,
  SessionReviewInput,
  getChatResponse,
  getCoachMessage,
  getCurrentProviderMode,
  getProviderSource,
  getRuleCoachMessage,
  getMixDecision,
  initProvider,
} from '@/lib/aiProviderService';
import { ExecutionResult, executeAIDecisionActions } from '@/lib/aiActionExecutor';
import {
  LESSON_LIBRARY,
  LessonProgress,
  OnboardingData,
  TaskCriteria,
  getOnboardingXPMultiplier,
  syncLessonProgress,
} from '@/lib/lessonSystem';
import { evaluateMixCompatibility, inferStyleProfile, MixRecommendation, StyleProfile, TrackProfile } from '@/lib/mixAdvisor';
import { midiController } from '@/lib/midiController';
import { MidiMappedControl, MidiParsedMessage } from '@/lib/midiTypes';
import { PAD_FX_SLOTS, PAD_LOOP_BEATS, getPadSelectionMode } from '@/lib/padSystem';
import { buildTransitionPlan, TransitionTrackSnapshot } from '@/lib/aiTransitionEngine';
import { BADGES, SessionStats, XPEvent, getLevelFromXP, getXPForEvent } from '@/lib/xpSystem';

type PadActionSource = 'midi' | 'ui';

interface PadPressAction {
  type: 'PAD_PRESS';
  deckId: DeckId;
  padIndex: number;
  pressed: boolean;
  velocity: number;
  shifted: boolean;
  source: PadActionSource;
}

interface SetPadModeAction {
  type: 'SET_PAD_MODE';
  deckId: DeckId;
  mode: PadMode;
  source: PadActionSource;
}

interface LibraryTrack {
  id: string;
  source: 'local';
  file: File | null;
  name: string;
  title: string;
  artist: string;
  size: number;
  artworkUrl: string | null;
  metadata: Record<string, unknown>;
  duration: number | null;
  bpm: number | null;
  key: string | null;
  analysisSource: 'essentia' | 'fallback' | null;
  beats: number[];
  chroma: number[];
  mfcc: number[];
  loudness: number | null;
  analysisConfidence: number | null;
  audioLabels: Array<{ label: string; score: number }>;
  audioLabelsStatus: 'idle' | 'generating' | 'ready' | 'error';
  analyzed: boolean;
  loadedTo: DeckId[];
  styleProfile: StyleProfile | null;
  mixRecommendation: MixRecommendation | null;
}

interface MidiState {
  connected: boolean;
  deviceName: string;
  debug: boolean;
  statusMessage: string;
  lastMessage: MidiParsedMessage | null;
  inputs: Array<{ id: string; name: string; manufacturer: string; profileId: string }>;
  debugLog: MidiParsedMessage[];
}

interface AudioOutputState {
  devices: Array<{ deviceId: string; label: string }>;
  masterDeviceId: string;
  cueDeviceId: string;
  sinkSelectionSupported: boolean;
}

interface AIState {
  feedbacks: Feedback[];
  overlays: string[];
  performance: PerformanceData;
  energy: number;
  suggestion: TransitionSuggestion | null;
  reviewSummary: SessionSummary;
  learningGuide: LearningGuideState | null;
  automationCue: AutomationCueState | null;
  recordingTranscriptStatus: 'idle' | 'generating' | 'ready' | 'error';
  libraryFocus: {
    referenceDeckId: DeckId | null;
    referenceTrackId: string | null;
    referenceTrackTitle: string | null;
    referenceStyleLabel: string | null;
    summary: string | null;
  };
  currentGuide: {
    deckId: DeckId;
    trackId: string;
    title: string;
    summary: string;
    steps: string[];
    stylePairing: string;
    source: Feedback['source'];
  } | null;
  transitionPlan: TransitionPlanState | null;
  decision: AIDecision | null;
  pendingActions: AIAction[];
  lastExecutedActions: ExecutionResult[];
  llm: {
    enabled: boolean;
    allowHuggingFaceFallback: boolean;
    status: 'idle' | 'generating-tip' | 'generating-summary' | 'error';
    lastTipSource: AIProviderSource | null;
    lastTipAt: number | null;
    providerMode: AIProviderMode;
    openaiKey: string;
    ollamaModel: string;
  };
}

interface LearningGuideState {
  highlightElement: string | null;
  highlightInstruction: string;
  focus: string;
  coachTip: string;
  detail: string;
  confidence: number;
  targetDeckId: DeckId | null;
}

interface AutomationCueState {
  highlightElement: string | null;
  highlightInstruction: string;
  focus: string;
  detail: string;
  confidence: number;
  targetDeckId: DeckId | null;
  actionLabel: string;
}

interface GamificationState {
  totalXP: number;
  sessionXP: number;
  level: number;
  levelTitle: string;
  nextLevelXP: number;
  recentXPEvents: XPEvent[];
  unlockedBadges: string[];
  sessionBadges: string[];
}

interface ChatState {
  isOpen: boolean;
  isSending: boolean;
  hasUnread: boolean;
  messages: Array<ChatMessage & { id: string; timestamp: number }>;
}

interface LessonModeState {
  active: boolean;
  lessonId: string | null;
  taskId: string | null;
  criteria: TaskCriteria | null;
  startedAt: number | null;
}

interface SessionState {
  initialized: boolean;
  loadingDeck: DeckId | null;
  isRecording: boolean;
  recordingBlob: Blob | null;
  activeTrackIds: Record<DeckId, string | null>;
}

interface InternalState {
  shiftHeld: Record<DeckId, boolean>;
  padModeSelecting: Record<DeckId, boolean>;
  padModePreview: Record<DeckId, boolean>;
}

interface DJSessionStore {
  mode: 'learning' | 'assist';
  deckA: DeckState;
  deckB: DeckState;
  mixer: MixerState;
  libraryTracks: LibraryTrack[];
  libraryQuery: string;
  audio: AudioOutputState;
  midi: MidiState;
  ai: AIState;
  gamification: GamificationState;
  onboarding: OnboardingData | null;
  lessonProgress: LessonProgress[];
  lessonMode: LessonModeState;
  audienceContext: AudienceContext | null;
  chat: ChatState;
  session: SessionState;
  internal: InternalState;
  initialize: (mode: 'learning' | 'assist') => Promise<void>;
  activateAudio: () => Promise<void>;
  setMode: (mode: 'learning' | 'assist') => void;
  setLibraryQuery: (query: string) => void;
  addLibraryFiles: (files: FileList | File[]) => Promise<void>;
  loadTrackToDeck: (trackId: string, deckId: DeckId) => Promise<void>;
  loadDraggedTrackToDeck: (track: DeckDragTrackData, deckId: DeckId) => Promise<void>;
  loadFile: (deckId: DeckId, file: File) => Promise<void>;
  play: (deckId: DeckId) => void;
  pause: (deckId: DeckId) => void;
  cueTap: (deckId: DeckId) => void;
  cuePress: (deckId: DeckId) => void;
  cueRelease: (deckId: DeckId) => void;
  jumpToTrackStart: (deckId: DeckId) => void;
  seekTo: (deckId: DeckId, time: number) => void;
  sync: (deckId: DeckId) => void;
  setTempo: (deckId: DeckId, value: number) => void;
  setVolume: (deckId: DeckId, value: number) => void;
  setEQ: (deckId: DeckId, band: 'hi' | 'mid' | 'lo' | 'gain', value: number) => void;
  setCFX: (deckId: DeckId, value: number) => void;
  setWaveformZoom: (deckId: DeckId, zoom: number) => void;
  setWaveformOffset: (deckId: DeckId, offset: number) => void;
  toggleKeyLock: (deckId: DeckId) => void;
  toggleSlipMode: (deckId: DeckId) => void;
  toggleQuantize: (deckId: DeckId) => void;
  setMasterDeck: (deckId: DeckId) => void;
  setDeckFXType: (deckId: DeckId, type: DeckFXType) => void;
  setDeckFXWet: (deckId: DeckId, wet: number) => void;
  setDeckFXBeatFraction: (deckId: DeckId, beatFraction: number) => void;
  activateDeckFX: (deckId: DeckId, hold?: boolean) => void;
  deactivateDeckFX: (deckId: DeckId) => void;
  resetCFX: () => void;
  updateCrossfader: (value: number) => void;
  setMasterLevel: (value: number) => void;
  toggleSmartFader: () => void;
  toggleHeadphoneCue: (target: DeckId | 'master') => void;
  setHeadphoneLevel: (value: number) => void;
  setHeadphoneMix: (value: number) => void;
  refreshAudioOutputs: () => Promise<void>;
  setMasterOutputDevice: (deviceId: string) => Promise<void>;
  setCueOutputDevice: (deviceId: string) => Promise<void>;
  setPadMode: (deckId: DeckId, mode: PadMode, source?: PadActionSource) => void;
  enterPadModeSelection: (deckId: DeckId, timeoutMs?: number) => void;
  exitPadModeSelection: (deckId: DeckId) => void;
  triggerPad: (deckId: DeckId, pad: number, shifted: boolean, pressed?: boolean, source?: PadActionSource) => void;
  nudge: (deckId: DeckId, direction: number) => void;
  scratch: (deckId: DeckId, delta: number, mode?: JogActionMode) => void;
  rotateJog: (deckId: DeckId, delta: number) => void;
  touchJog: (deckId: DeckId, touched: boolean) => void;
  toggleRecording: () => Promise<void>;
  executeTransition: (plan?: TransitionPlanState | null) => void;
  toggleMidiDebug: () => void;
  refreshMidiDevices: () => Promise<boolean>;
  setLLMEnabled: (enabled: boolean) => void;
  setAllowHuggingFaceFallback: (enabled: boolean) => void;
  initializeAIProvider: () => Promise<AIProviderMode>;
  setOpenAIKey: (key: string) => Promise<void>;
  setOllamaModel: (model: string) => Promise<void>;
  executeAIPendingActions: () => void;
  clearAIPendingActions: () => void;
  setOnboarding: (data: OnboardingData | null) => void;
  updateLessonProgress: (lessonId: string, updater: (current: LessonProgress) => LessonProgress) => void;
  startLessonSession: (lessonId: string, taskId: string, criteria: TaskCriteria | null) => void;
  endLessonSession: () => void;
  setAudienceContext: (context: AudienceContext | null) => void;
  toggleChat: () => void;
  sendChatMessage: (message: string) => Promise<void>;
  generateReviewSummary: () => Promise<void>;
  generateRecordingInsights: () => Promise<void>;
  resetSession: () => void;
}

interface TransitionPlanState {
  id: string;
  mode: 'learning' | 'assist';
  status: 'idle' | 'waiting' | 'ready' | 'executing';
  confidence: number;
  referenceDeckId: DeckId | null;
  incomingDeckId: DeckId | null;
  referenceTrackTitle: string | null;
  incomingTrackTitle: string | null;
  reason: string;
  overlays: string[];
  waitBars: number;
  phraseBoundaryBars: number;
  barsUntilBoundary: number;
  energyGap: number;
  bpmDiff: number;
  lowClash: boolean;
  recommendedActions: Array<'sync' | 'bass_swap' | 'fade' | 'tempo_trim' | 'noise_burst'>;
  assistNarration: string[];
  noiseRecipe: {
    seed: number;
    family: 'riser' | 'wash' | 'stutter' | 'pulse' | 'spark';
    durationMs: number;
    bursts: number;
    burstSpacingMs: number;
    gain: number;
    sweepStartHz: number;
    sweepEndHz: number;
    bandpassHz: number;
    color: 'white' | 'pink';
  } | null;
}

let subscribed = false;
let aiIntervalId: number | null = null;
let recordingUrl: string | null = null;
let mediaRecorder: MediaRecorder | null = null;
let recordingChunks: Blob[] = [];
let llmSummaryInFlight = false;
let mixDecisionInFlight = false;
let assistLoadInFlight = false;
let assistTransitionInFlight = false;
let assistTransitionTimer: number | null = null;
let lastAssistLoadKey = '';
let lastAssistNarrationKey = '';
let lastAssistBringInKey = '';
let lastAssistTransitionKey = '';
let lastScheduledAssistTransitionKey = '';
let lastTransitionNoisePlanId = '';
let lastLearningGuideSignature = '';
let lastAutomationCueSignature = '';
let lastMixDecisionAt = 0;
let previousMixDecisionCrossfader = 0.5;
let lastProcessedGamificationTimelineLength = 1;
let sessionCompleteAwarded = false;
let noClashStreakAwarded = false;
const padModeSelectionTimers: Partial<Record<DeckId, number>> = {};
const padModePreviewTimers: Partial<Record<DeckId, number>> = {};
const MAX_JOG_MIDI_DELTA = 4;
const midiDebugQueue: MidiParsedMessage[] = [];
let midiDebugFlushTimer: number | null = null;
const GAMIFICATION_STORAGE_KEY = 'dj-mentor-gamification';
const ONBOARDING_STORAGE_KEY = 'dj-onboarding';
const ONBOARDING_COMPLETE_STORAGE_KEY = 'dj-onboarding-complete';
const LESSON_PROGRESS_STORAGE_KEY = 'dj-lesson-progress';
const AUDIENCE_CONTEXT_STORAGE_KEY = 'dj-audience-context';
const JOG_SCRATCH_SENSITIVITY = 0.15;
const JOG_NUDGE_SENSITIVITY = 0.2;

function loadPersistedGamification() {
  if (typeof window === 'undefined') {
    return {
      totalXP: 0,
      unlockedBadges: [] as string[],
    };
  }

  try {
    const raw = window.localStorage.getItem(GAMIFICATION_STORAGE_KEY);
    if (!raw) {
      return {
        totalXP: 0,
        unlockedBadges: [] as string[],
      };
    }
    const parsed = JSON.parse(raw) as { totalXP?: number; unlockedBadges?: string[] };
    return {
      totalXP: typeof parsed.totalXP === 'number' ? Math.max(0, parsed.totalXP) : 0,
      unlockedBadges: Array.isArray(parsed.unlockedBadges)
        ? parsed.unlockedBadges.filter((badgeId): badgeId is string => typeof badgeId === 'string')
        : [],
    };
  } catch {
    return {
      totalXP: 0,
      unlockedBadges: [] as string[],
    };
  }
}

function persistGamification(totalXP: number, unlockedBadges: string[]) {
  if (typeof window === 'undefined') {
    return;
  }

  try {
    window.localStorage.setItem(
      GAMIFICATION_STORAGE_KEY,
      JSON.stringify({
        totalXP,
        unlockedBadges,
      }),
    );
  } catch {
    // Ignore persistence failures and keep the session state live.
  }
}

function createInitialGamificationState(): GamificationState {
  const persisted = loadPersistedGamification();
  const levelInfo = getLevelFromXP(persisted.totalXP);
  return {
    totalXP: persisted.totalXP,
    sessionXP: 0,
    level: levelInfo.level,
    levelTitle: levelInfo.title,
    nextLevelXP: levelInfo.nextLevelXP,
    recentXPEvents: [],
    unlockedBadges: persisted.unlockedBadges,
    sessionBadges: [],
  };
}

function normalizeOnboardingData(value: unknown): OnboardingData | null {
  if (!value || typeof value !== 'object') {
    return null;
  }

  const candidate = value as Partial<OnboardingData>;
  if (
    (candidate.experienceLevel !== 'beginner' &&
      candidate.experienceLevel !== 'some' &&
      candidate.experienceLevel !== 'intermediate' &&
      candidate.experienceLevel !== 'advanced') ||
    (candidate.musicKnowledge !== 'none' &&
      candidate.musicKnowledge !== 'little' &&
      candidate.musicKnowledge !== 'comfortable' &&
      candidate.musicKnowledge !== 'strong') ||
    !Array.isArray(candidate.goals) ||
    typeof candidate.completedAt !== 'number'
  ) {
    return null;
  }

  return {
    experienceLevel: candidate.experienceLevel,
    musicKnowledge: candidate.musicKnowledge,
    goals: candidate.goals.filter((goal): goal is string => typeof goal === 'string').slice(0, 3),
    completedAt: candidate.completedAt,
  };
}

function loadPersistedOnboarding(): OnboardingData | null {
  if (typeof window === 'undefined') {
    return null;
  }

  try {
    const complete = window.localStorage.getItem(ONBOARDING_COMPLETE_STORAGE_KEY);
    const raw = window.localStorage.getItem(ONBOARDING_STORAGE_KEY);
    if (complete !== 'true' || !raw) {
      return null;
    }
    return normalizeOnboardingData(JSON.parse(raw));
  } catch {
    return null;
  }
}

function persistOnboarding(data: OnboardingData | null) {
  if (typeof window === 'undefined') {
    return;
  }

  try {
    if (!data) {
      window.localStorage.removeItem(ONBOARDING_STORAGE_KEY);
      window.localStorage.removeItem(ONBOARDING_COMPLETE_STORAGE_KEY);
      return;
    }
    window.localStorage.setItem(ONBOARDING_STORAGE_KEY, JSON.stringify(data));
    window.localStorage.setItem(ONBOARDING_COMPLETE_STORAGE_KEY, 'true');
  } catch {
    // Ignore persistence failures and keep the live lesson state.
  }
}

function normalizeLessonProgress(value: unknown): LessonProgress[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .filter((entry): entry is LessonProgress => Boolean(entry) && typeof entry === 'object')
    .map((entry) => {
      const candidate = entry as Partial<LessonProgress>;
      return {
        lessonId: typeof candidate.lessonId === 'string' ? candidate.lessonId : '',
        status:
          candidate.status === 'completed' ||
          candidate.status === 'available' ||
          candidate.status === 'in_progress' ||
          candidate.status === 'locked'
            ? candidate.status
            : 'locked',
        completedTasks: Array.isArray(candidate.completedTasks)
          ? candidate.completedTasks.filter((taskId): taskId is string => typeof taskId === 'string')
          : [],
        attempts: typeof candidate.attempts === 'number' ? Math.max(0, candidate.attempts) : 0,
        bestScore: typeof candidate.bestScore === 'number' ? candidate.bestScore : undefined,
        completedAt: typeof candidate.completedAt === 'number' ? candidate.completedAt : undefined,
        xpEarned: typeof candidate.xpEarned === 'number' ? Math.max(0, candidate.xpEarned) : 0,
      };
    })
    .filter((entry) => entry.lessonId.length > 0);
}

function loadPersistedLessonProgress(): LessonProgress[] {
  if (typeof window === 'undefined') {
    return syncLessonProgress(LESSON_LIBRARY, []);
  }

  try {
    const raw = window.localStorage.getItem(LESSON_PROGRESS_STORAGE_KEY);
    if (!raw) {
      return syncLessonProgress(LESSON_LIBRARY, []);
    }
    return syncLessonProgress(LESSON_LIBRARY, normalizeLessonProgress(JSON.parse(raw)));
  } catch {
    return syncLessonProgress(LESSON_LIBRARY, []);
  }
}

function persistLessonProgress(progress: LessonProgress[]) {
  if (typeof window === 'undefined') {
    return;
  }

  try {
    window.localStorage.setItem(LESSON_PROGRESS_STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore persistence failures and keep the live lesson state.
  }
}

function normalizeAudienceContext(value: unknown): AudienceContext | null {
  if (!value || typeof value !== 'object') {
    return null;
  }

  const candidate = value as Partial<AudienceContext>;
  const validVenues: AudienceContext['venue'][] = ['Club', 'Festival', 'House Party', 'Bar', 'Wedding', 'Online Stream', 'Practice'];
  const validCrowdExperience: AudienceContext['crowdExperience'][] = ['Beginners', 'Mixed', 'Experienced', 'Industry'];
  if (
    !validVenues.includes(candidate.venue as AudienceContext['venue']) ||
    !validCrowdExperience.includes(candidate.crowdExperience as AudienceContext['crowdExperience']) ||
    typeof candidate.crowdEnergy !== 'number' ||
    !Array.isArray(candidate.genres)
  ) {
    return null;
  }

  const genres = candidate.genres.filter((genre): genre is string => typeof genre === 'string' && genre.trim().length > 0);
  if (genres.length === 0) {
    return null;
  }

  return {
    venue: candidate.venue,
    crowdEnergy: clamp(Math.round(candidate.crowdEnergy), 1, 10),
    genres,
    crowdExperience: candidate.crowdExperience,
    notes: typeof candidate.notes === 'string' ? candidate.notes.trim().slice(0, 200) : undefined,
  };
}

function loadPersistedAudienceContext(): AudienceContext | null {
  if (typeof window === 'undefined') {
    return null;
  }

  try {
    const raw = window.localStorage.getItem(AUDIENCE_CONTEXT_STORAGE_KEY);
    if (!raw) {
      return null;
    }
    return normalizeAudienceContext(JSON.parse(raw));
  } catch {
    return null;
  }
}

function persistAudienceContext(context: AudienceContext | null) {
  if (typeof window === 'undefined') {
    return;
  }

  try {
    if (!context) {
      window.localStorage.removeItem(AUDIENCE_CONTEXT_STORAGE_KEY);
      return;
    }
    window.localStorage.setItem(AUDIENCE_CONTEXT_STORAGE_KEY, JSON.stringify(context));
  } catch {
    // Ignore persistence failures and keep the live session state.
  }
}

function buildInitialState(): Pick<DJSessionStore, 'deckA' | 'deckB' | 'mixer' | 'libraryTracks' | 'libraryQuery' | 'audio' | 'midi' | 'ai' | 'gamification' | 'onboarding' | 'lessonProgress' | 'lessonMode' | 'audienceContext' | 'chat' | 'session' | 'internal' | 'mode'> {
  const persistedOnboarding = loadPersistedOnboarding();
  const persistedLessonProgress = loadPersistedLessonProgress();
  const persistedAudienceContext = loadPersistedAudienceContext();
  return {
    mode: 'learning',
    deckA: createDefaultDeckState(),
    deckB: createDefaultDeckState(),
    mixer: createDefaultMixerState(),
    libraryTracks: [],
    libraryQuery: '',
    audio: {
      devices: [{ deviceId: 'default', label: 'System Default' }],
      masterDeviceId: 'default',
      cueDeviceId: 'default',
      sinkSelectionSupported: false,
    },
    midi: {
      connected: false,
      deviceName: '',
      debug: false,
      statusMessage: 'Searching for MIDI devices...',
      lastMessage: null,
      inputs: [],
      debugLog: [],
    },
    ai: {
      feedbacks: [],
      overlays: [],
      performance: aiCoach.getPerformanceData(),
      energy: 0,
      suggestion: null,
      reviewSummary: aiCoach.getSessionSummary(),
      learningGuide: null,
      automationCue: null,
      recordingTranscriptStatus: 'idle',
      libraryFocus: {
        referenceDeckId: null,
        referenceTrackId: null,
        referenceTrackTitle: null,
        referenceStyleLabel: null,
        summary: null,
      },
      currentGuide: null,
      transitionPlan: null,
      decision: null,
      pendingActions: [],
      lastExecutedActions: [],
      llm: {
        enabled: false,
        allowHuggingFaceFallback: false,
        status: 'idle',
        lastTipSource: null,
        lastTipAt: null,
        providerMode: 'rules',
        openaiKey: '',
        ollamaModel: 'mistral',
      },
    },
    gamification: createInitialGamificationState(),
    onboarding: persistedOnboarding,
    lessonProgress: persistedLessonProgress,
    lessonMode: {
      active: false,
      lessonId: null,
      taskId: null,
      criteria: null,
      startedAt: null,
    },
    audienceContext: persistedAudienceContext,
    chat: {
      isOpen: false,
      isSending: false,
      hasUnread: false,
      messages: [],
    },
    session: {
      initialized: false,
      loadingDeck: null,
      isRecording: false,
      recordingBlob: null,
      activeTrackIds: { A: null, B: null },
    },
    internal: {
      shiftHeld: { A: false, B: false },
      padModeSelecting: { A: false, B: false },
      padModePreview: { A: false, B: false },
    },
  };
}

function deckKey(deckId: DeckId) {
  return deckId === 'A' ? 'deckA' : 'deckB';
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function normalizeJogMidiDelta(rawValue: number) {
  const signedDelta =
    rawValue >= -63 && rawValue <= 63
      ? rawValue
      : rawValue < 64
        ? rawValue
        : rawValue - 128;
  return clamp(signedDelta / 63, -1, 1);
}

function getScratchDelta(delta: number) {
  // Sensitivity tuned for DDJ-FLX2
  return delta * JOG_SCRATCH_SENSITIVITY;
}

function getNudgeDelta(delta: number) {
  // Sensitivity tuned for DDJ-FLX2
  return delta * JOG_NUDGE_SENSITIVITY;
}

async function syncAudioOutputs(
  set: (partial: Partial<DJSessionStore> | ((state: DJSessionStore) => Partial<DJSessionStore>)) => void,
  get: () => DJSessionStore,
) {
  const devices = await audioEngine.getAudioOutputDevices().catch(() => []);
  const fallbackDevices = devices.length > 0 ? devices : [{ deviceId: 'default', label: 'System Default' }];
  const current = get().audio;
  const supportsSinkSelection = audioEngine.supportsSinkSelection();
  const nextMasterDeviceId =
    fallbackDevices.some((device) => device.deviceId === current.masterDeviceId) ? current.masterDeviceId : 'default';
  const nextCueDeviceId =
    fallbackDevices.some((device) => device.deviceId === current.cueDeviceId) ? current.cueDeviceId : 'default';

  set((state) => ({
    audio: {
      ...state.audio,
      devices: fallbackDevices,
      masterDeviceId: nextMasterDeviceId,
      cueDeviceId: nextCueDeviceId,
      sinkSelectionSupported: supportsSinkSelection,
    },
  }));
}

function logDebug(enabled: boolean, ...args: unknown[]) {
  if (enabled) {
    console.log(...args);
  }
}

function syncPadFeedback(state: Pick<DJSessionStore, 'deckA' | 'deckB' | 'internal'>, deckId: DeckId, deckState?: DeckState) {
  midiController.syncDeckPadFeedback(
    deckId,
    deckState ?? state[deckKey(deckId)],
    state.internal.padModeSelecting[deckId] || state.internal.padModePreview[deckId],
  );
}

function flushMidiDebugMessages(set: (partial: Partial<DJSessionStore> | ((state: DJSessionStore) => Partial<DJSessionStore>)) => void) {
  if (midiDebugQueue.length === 0) {
    midiDebugFlushTimer = null;
    return;
  }

  const batch = midiDebugQueue.splice(0, midiDebugQueue.length);
  const latest = batch[batch.length - 1] ?? null;
  set((state) => ({
    midi: {
      ...state.midi,
      lastMessage: latest,
      debugLog: [latest, ...batch.slice(0, -1).reverse(), ...state.midi.debugLog].slice(0, 50),
    },
  }));
  midiDebugFlushTimer = null;
}

function queueMidiDebugMessage(
  set: (partial: Partial<DJSessionStore> | ((state: DJSessionStore) => Partial<DJSessionStore>)) => void,
  message: MidiParsedMessage,
) {
  midiDebugQueue.push(message);
  if (midiDebugFlushTimer !== null) {
    return;
  }
  midiDebugFlushTimer = window.setTimeout(() => flushMidiDebugMessages(set), 16);
}

function clearMidiDebugQueue() {
  midiDebugQueue.length = 0;
  if (midiDebugFlushTimer !== null) {
    window.clearTimeout(midiDebugFlushTimer);
    midiDebugFlushTimer = null;
  }
}

function clearPadModeSelectionTimer(deckId: DeckId) {
  const timer = padModeSelectionTimers[deckId];
  if (timer !== undefined) {
    window.clearTimeout(timer);
    delete padModeSelectionTimers[deckId];
  }
}

function clearPadModePreviewTimer(deckId: DeckId) {
  const timer = padModePreviewTimers[deckId];
  if (timer !== undefined) {
    window.clearTimeout(timer);
    delete padModePreviewTimers[deckId];
  }
}

function runCoach(set: (partial: Partial<DJSessionStore> | ((state: DJSessionStore) => Partial<DJSessionStore>)) => void, get: () => DJSessionStore) {
  const state = get();
  const result = aiCoach.analyze(state.deckA, state.deckB, state.mixer, state.mode);
  const referenceDeckId = pickReferenceDeck(state);
  const incomingDeckId = referenceDeckId ? getOppositeDeck(referenceDeckId) : null;
  const referenceTrackId = referenceDeckId ? state.session.activeTrackIds[referenceDeckId] : null;
  const incomingTrackId = incomingDeckId ? state.session.activeTrackIds[incomingDeckId] : null;
  const referenceTrack = referenceTrackId
    ? state.libraryTracks.find((track) => track.id === referenceTrackId) ?? null
    : null;
  const incomingTrack = incomingTrackId
    ? state.libraryTracks.find((track) => track.id === incomingTrackId) ?? null
    : null;
  const transitionPlan = buildTransitionPlan({
    mode: state.mode,
    deckA: state.deckA,
    deckB: state.deckB,
    mixer: state.mixer,
    referenceTrack: referenceTrack ? toTransitionTrackSnapshot(referenceTrack, referenceDeckId === 'B' ? state.deckB : state.deckA) : null,
    incomingTrack: incomingTrack ? toTransitionTrackSnapshot(incomingTrack, incomingDeckId === 'A' ? state.deckA : state.deckB) : null,
  });
  const learningGuide = buildLearningGuide(state, transitionPlan);
  const learningGuideSignature = learningGuide
    ? [
        learningGuide.highlightElement ?? 'none',
        learningGuide.highlightInstruction,
        learningGuide.focus,
        learningGuide.detail,
        learningGuide.targetDeckId ?? 'none',
      ].join('::')
    : '';
  const autoActionCue = state.mode === 'assist' && result.actions.length > 0 ? buildAutomationCue(result.actions[0]) : null;
  const autoActionCueSignature = autoActionCue
    ? [
        autoActionCue.highlightElement ?? 'none',
        autoActionCue.highlightInstruction,
        autoActionCue.focus,
        autoActionCue.detail,
        autoActionCue.targetDeckId ?? 'none',
        autoActionCue.actionLabel,
      ].join('::')
    : '';
  const nextOverlayMessages = [...(transitionPlan?.overlays ?? []), ...result.overlays].slice(0, 4);
  const nextOverlaySignature = nextOverlayMessages.join(' | ');
  if (state.mode === 'assist') {
    result.actions.forEach((action) => {
      const v = typeof action.value === 'number' && Number.isFinite(action.value) ? action.value : null;
      if (v === null) return;
      if (action.type === 'tempo' && action.deck) {
        audioEngine.setDeckTempo(action.deck, Math.max(-10, Math.min(10, v)));
      }
      if (action.type === 'eqLow' && action.deck) {
        audioEngine.setDeckEQ(action.deck, 'lo', Math.max(0, Math.min(100, v)));
      }
      if (action.type === 'crossfader') {
        audioEngine.setCrossfader(Math.max(0, Math.min(100, v)));
      }
    });
  }

  set((current) => ({
    ai: {
      ...current.ai,
      overlays: current.ai.overlays.join(' | ') === nextOverlaySignature ? current.ai.overlays : nextOverlayMessages,
      energy: aiCoach.getEnergy(current.deckA, current.deckB, current.mixer),
      suggestion: aiCoach.generateTransitionSuggestion(current.deckA, current.deckB, current.mixer),
      transitionPlan,
      learningGuide,
      automationCue: state.mode === 'assist' ? autoActionCue : null,
    },
  }));

  if (learningGuideSignature !== lastLearningGuideSignature) {
    lastLearningGuideSignature = learningGuideSignature;
  }
  if (autoActionCueSignature !== lastAutomationCueSignature) {
    lastAutomationCueSignature = autoActionCueSignature;
  }

  refreshLibraryRecommendations(set, get);

  if (
    state.ai.llm.enabled ||
    state.ai.llm.providerMode === 'ollama' ||
    state.ai.llm.providerMode === 'openai'
  ) {
    void maybeRequestLLMTip(set, get);
  }

  maybeSyncGamificationMilestones(set, get);
  void maybeRunAssistAutomation(set, get);
}

function normalizeFiles(files: FileList | File[]) {
  return Array.from(files).filter(
    (file) => file.type.includes('audio') || /\.(mp3|wav|ogg|m4a|flac|aac)$/i.test(file.name),
  );
}

function makeTrackId(file: File) {
  return `${file.name}:${file.size}:${file.lastModified}`;
}

function deriveMetadata(fileName: string) {
  const sanitized = fileName.replace(/\.[a-z0-9]+$/i, '');
  const [artist, ...titleParts] = sanitized.split(' - ');
  return {
    artist: titleParts.length > 0 ? artist : 'Unknown Artist',
    title: titleParts.length > 0 ? titleParts.join(' - ') : sanitized,
  };
}

function getOppositeDeck(deckId: DeckId): DeckId {
  return deckId === 'A' ? 'B' : 'A';
}

function toTrackProfile(track: Pick<LibraryTrack, 'id' | 'title' | 'artist' | 'bpm' | 'key' | 'duration' | 'audioLabels'>): TrackProfile {
  return {
    id: track.id,
    title: track.title,
    artist: track.artist,
    bpm: track.bpm,
    key: track.key,
    duration: track.duration,
    audioLabels: track.audioLabels,
  };
}

function toTransitionTrackSnapshot(track: LibraryTrack, deck: DeckState): TransitionTrackSnapshot {
  return {
    id: track.id,
    title: track.title,
    artist: track.artist,
    bpm: track.bpm,
    key: track.key,
    duration: track.duration,
    beats: track.beats,
    loudness: track.loudness,
    analysisConfidence: track.analysisConfidence,
    waveformPeaks: deck.waveformPeaks,
    waveformBands: deck.waveformBands
      ? {
          low: deck.waveformBands.low,
          mid: deck.waveformBands.mid,
          high: deck.waveformBands.high,
        }
      : null,
    styleProfile: track.styleProfile,
    mixRecommendation: track.mixRecommendation,
  };
}

function decorateTrack(track: LibraryTrack): LibraryTrack {
  return {
    ...track,
    styleProfile: inferStyleProfile(toTrackProfile(track)),
  };
}

function upsertLibraryTrack(
  tracks: LibraryTrack[],
  incomingTrack: LibraryTrack,
  deckId: DeckId,
  analysis: {
    duration: number;
    bpm: number;
    key: string;
    analysisSource: 'essentia' | 'fallback';
    beats: number[];
    chroma: number[];
    mfcc: number[];
    loudness: number | null;
    confidence: number | null;
  },
) {
  const existingTrack = tracks.find((track) => track.id === incomingTrack.id);
  const nextTrack = decorateTrack({
    ...(existingTrack ?? incomingTrack),
    ...incomingTrack,
    duration: analysis.duration,
    bpm: analysis.bpm,
    key: analysis.key,
    analysisSource: analysis.analysisSource,
    beats: analysis.beats,
    chroma: analysis.chroma,
    mfcc: analysis.mfcc,
    loudness: analysis.loudness,
    analysisConfidence: analysis.confidence,
    analyzed: true,
    loadedTo: Array.from(new Set([...(existingTrack?.loadedTo ?? []), deckId])),
  });

  if (existingTrack) {
    return tracks.map((track) => (track.id === incomingTrack.id ? nextTrack : track));
  }

  return [...tracks, nextTrack];
}

function pickReferenceDeck(state: Pick<DJSessionStore, 'deckA' | 'deckB' | 'mixer' | 'session'>): DeckId | null {
  const hasA = Boolean(state.session.activeTrackIds.A);
  const hasB = Boolean(state.session.activeTrackIds.B);
  if (!hasA && !hasB) {
    return null;
  }
  if (hasA && !hasB) {
    return 'A';
  }
  if (!hasA && hasB) {
    return 'B';
  }
  if (state.deckA.playing && !state.deckB.playing) {
    return 'A';
  }
  if (state.deckB.playing && !state.deckA.playing) {
    return 'B';
  }
  if (state.mixer.masterDeck && state.session.activeTrackIds[state.mixer.masterDeck]) {
    return state.mixer.masterDeck;
  }
  if (state.mixer.crossfader <= 50) {
    return 'A';
  }
  return 'B';
}

function buildLibrarySummary(referenceTrack: LibraryTrack | null, recommendations: Array<{ track: LibraryTrack; recommendation: MixRecommendation }>) {
  if (!referenceTrack) {
    return {
      referenceDeckId: null,
      referenceTrackId: null,
      referenceTrackTitle: null,
      referenceStyleLabel: null,
      summary: null,
    };
  }

  const strongMatch = recommendations.find((entry) => entry.recommendation.status === 'green');
  const styleLabel = referenceTrack.styleProfile?.label ?? 'Open Format';
  return {
    referenceDeckId: null as DeckId | null,
    referenceTrackId: referenceTrack.id,
    referenceTrackTitle: referenceTrack.title,
    referenceStyleLabel: styleLabel,
    summary: strongMatch
      ? `Mixing out of ${referenceTrack.title}: ${strongMatch.track.title} is a strong ${strongMatch.recommendation.stylePairing.toLowerCase()} handoff.`
      : `Mixing out of ${referenceTrack.title}: no standout green matches yet, so use amber tracks as deliberate reset transitions.`,
  };
}

function refreshLibraryRecommendations(
  set: (partial: Partial<DJSessionStore> | ((state: DJSessionStore) => Partial<DJSessionStore>)) => void,
  get: () => DJSessionStore,
) {
  const state = get();
  const referenceDeckId = pickReferenceDeck(state);
  const referenceTrackId = referenceDeckId ? state.session.activeTrackIds[referenceDeckId] : null;
  const referenceTrack = referenceTrackId
    ? state.libraryTracks.find((track) => track.id === referenceTrackId) ?? null
    : null;
  const recommendedTracks: Array<{ track: LibraryTrack; recommendation: MixRecommendation }> = [];

  const libraryTracks = state.libraryTracks.map((track) => {
    const styleProfile = inferStyleProfile(toTrackProfile(track));
    if (!referenceTrack || track.id === referenceTrack.id) {
      return {
        ...track,
        styleProfile,
        mixRecommendation: null,
      };
    }

    const recommendation = evaluateMixCompatibility(toTrackProfile(referenceTrack), toTrackProfile(track));
    recommendedTracks.push({ track: { ...track, styleProfile }, recommendation });
    return {
      ...track,
      styleProfile,
      mixRecommendation: recommendation,
    };
  });

  const focus = buildLibrarySummary(referenceTrack, recommendedTracks.sort((left, right) => right.recommendation.score - left.recommendation.score));
  focus.referenceDeckId = referenceDeckId;

  let currentGuide = state.ai.currentGuide;
  if (referenceDeckId) {
    const incomingDeckId = getOppositeDeck(referenceDeckId);
    const incomingTrackId = state.session.activeTrackIds[incomingDeckId];
    const incomingTrack =
      incomingTrackId
        ? libraryTracks.find((track) => track.id === incomingTrackId) ?? null
        : null;
    if (referenceTrack && incomingTrack?.mixRecommendation) {
      currentGuide = {
        deckId: incomingDeckId,
        trackId: incomingTrack.id,
        title: incomingTrack.title,
        summary: incomingTrack.mixRecommendation.transitionSummary,
        steps: incomingTrack.mixRecommendation.transitionSteps,
        stylePairing: incomingTrack.mixRecommendation.stylePairing,
        source: 'rule',
      };
    } else {
      currentGuide = null;
    }
  } else {
    currentGuide = null;
  }

  set((current) => ({
    libraryTracks,
    ai: {
      ...current.ai,
      libraryFocus: focus,
      currentGuide,
    },
  }));
}

async function maybeNarrateLoadedTrack(
  set: (partial: Partial<DJSessionStore> | ((state: DJSessionStore) => Partial<DJSessionStore>)) => void,
  get: () => DJSessionStore,
  deckId: DeckId,
  trackId: string,
) {
  const state = get();
  const track = state.libraryTracks.find((entry) => entry.id === trackId);
  if (!track?.mixRecommendation) {
    return;
  }

  const narrationKey = `${deckId}:${trackId}:${track.mixRecommendation.score}:${state.mode}`;
  if (narrationKey === lastAssistNarrationKey) {
    return;
  }

  lastAssistNarrationKey = narrationKey;
  const defaultText =
    state.mode === 'assist'
      ? track.mixRecommendation.assistNarration.join(' ')
      : `${track.mixRecommendation.transitionSummary} ${track.mixRecommendation.learnTip}`;

  const source: AIProviderSource = 'rule';
  const text = defaultText;

  aiCoach.addExternalFeedback('info', text, 'track-selection', source);
  set((current) => ({
    ai: {
      ...current.ai,
      currentGuide: {
        deckId,
        trackId,
        title: track.title,
        summary: text,
        steps: track.mixRecommendation?.transitionSteps ?? [],
        stylePairing: track.mixRecommendation?.stylePairing ?? '',
        source,
      },
    },
  }));
  syncCoachSummary(set, get);
}

function getTopRecommendedTrack(state: DJSessionStore, excludeDeck?: DeckId) {
  const excludedTrackId = excludeDeck ? state.session.activeTrackIds[excludeDeck] : null;
  return state.libraryTracks
    .filter((track) => track.id !== excludedTrackId && track.mixRecommendation?.status === 'green')
    .sort((left, right) => (right.mixRecommendation?.score ?? 0) - (left.mixRecommendation?.score ?? 0))[0] ?? null;
}

function cloneDeckStateForCoach(deck: DeckState): DeckState {
  return {
    ...deck,
    eq: { ...deck.eq },
    filter: { ...deck.filter },
    loop: { ...deck.loop },
    hotCues: [...deck.hotCues],
    pads: deck.pads.map((pad) => ({ ...pad })),
    activePads: [...deck.activePads],
    sampler: deck.sampler.map((slot) => ({ ...slot })),
    fx: { ...deck.fx },
    waveformBands: deck.waveformBands
      ? {
          low: deck.waveformBands.low,
          mid: deck.waveformBands.mid,
          high: deck.waveformBands.high,
        }
      : null,
  };
}

function cloneMixerStateForCoach(mixer: MixerState): MixerState {
  return {
    ...mixer,
    levels: { ...mixer.levels },
  };
}

function buildCoachState(state: Pick<DJSessionStore, 'deckA' | 'deckB' | 'mixer'>) {
  return {
    deckA: cloneDeckStateForCoach(state.deckA),
    deckB: cloneDeckStateForCoach(state.deckB),
    mixer: cloneMixerStateForCoach(state.mixer),
  };
}

function effectiveBpm(deck: DeckState) {
  return (deck.manualBpm ?? deck.bpm) * deck.playbackRate;
}

function bpmDiff(deckA: DeckState, deckB: DeckState) {
  return Math.abs(effectiveBpm(deckA) - effectiveBpm(deckB));
}

function phaseDiff(deckA: DeckState, deckB: DeckState) {
  const delta = Math.abs(deckA.beatPhase - deckB.beatPhase);
  return Math.min(delta, 1 - delta);
}

function inBlendZone(crossfader: number) {
  return crossfader > 20 && crossfader < 80;
}

function centeredBlend(crossfader: number) {
  return crossfader > 42 && crossfader < 58;
}

function getSessionDurationMinutes(summary: SessionSummary) {
  const startedAt = summary.scoreTimeline[0]?.timestamp;
  if (!startedAt) {
    return undefined;
  }
  const lastTimelineTimestamp = summary.scoreTimeline.at(-1)?.timestamp ?? startedAt;
  const timelineDurationMinutes = Math.max(0, lastTimelineTimestamp - startedAt) / 60000;
  const recordingDurationMinutes = Math.max(0, summary.recordingMeta.durationMs) / 60000;
  return Number(Math.max(timelineDurationMinutes, recordingDurationMinutes).toFixed(1));
}

function buildGamificationStats(summary: SessionSummary, totalXP: number): SessionStats {
  return {
    successfulTransitions: summary.successfulTransitions,
    mistakeCounts: Object.fromEntries(summary.mistakeCounts.map((entry) => [entry.type, entry.count])),
    score: summary.scoreTimeline.at(-1)?.score ?? 60,
    totalXP,
    longestStreak: summary.bestStreak,
    sessionDurationMinutes: getSessionDurationMinutes(summary) ?? 0,
  };
}

function mapScoreEventToXPTypes(entry: ScoreTimelinePoint): Array<XPEvent['type']> {
  if (entry.delta <= 0) {
    return [];
  }

  switch (entry.eventType) {
    case 'crossfader_move':
      return ['clean_transition'];
    case 'phrase_match':
      return ['phrase_lock'];
    case 'tempo_adjust':
      return ['beat_match'];
    case 'eq_swap':
      return ['bass_swap', 'eq_swap'];
    case 'recovery':
      return ['recovery'];
    default:
      return [];
  }
}

function scaleXPEvent(event: XPEvent, onboarding: OnboardingData | null): XPEvent {
  return {
    ...event,
    xp: Math.max(1, Math.round(event.xp * getOnboardingXPMultiplier(onboarding))),
  };
}

function evolveGamificationState(current: GamificationState, summary: SessionSummary, onboarding: OnboardingData | null) {
  const next: GamificationState = {
    ...current,
    recentXPEvents: [...current.recentXPEvents],
    unlockedBadges: [...current.unlockedBadges],
    sessionBadges: [...current.sessionBadges],
  };
  const normalizedProcessedLength =
    summary.scoreTimeline.length < lastProcessedGamificationTimelineLength
      ? 0
      : lastProcessedGamificationTimelineLength;
  const newScoreEvents = summary.scoreTimeline.slice(normalizedProcessedLength);
  const awardedEvents: XPEvent[] = [];

  for (const entry of newScoreEvents) {
    for (const xpType of mapScoreEventToXPTypes(entry)) {
      const xpEvent = scaleXPEvent(getXPForEvent(xpType), onboarding);
      awardedEvents.push(xpEvent);
      next.totalXP += xpEvent.xp;
      next.sessionXP += xpEvent.xp;
    }
  }

  const sessionStatsBeforeBonuses = buildGamificationStats(summary, next.totalXP);
  if (!sessionCompleteAwarded && summary.scoreTimeline.length > 1 && sessionStatsBeforeBonuses.sessionDurationMinutes >= 1) {
    const xpEvent = scaleXPEvent(getXPForEvent('session_complete'), onboarding);
    awardedEvents.push(xpEvent);
    next.totalXP += xpEvent.xp;
    next.sessionXP += xpEvent.xp;
    sessionCompleteAwarded = true;
  }

  const sessionStats = buildGamificationStats(summary, next.totalXP);
  if (
    !noClashStreakAwarded &&
    sessionStats.successfulTransitions >= 3 &&
    (sessionStats.mistakeCounts['bass_clash'] ?? 0) === 0
  ) {
    const xpEvent = scaleXPEvent(getXPForEvent('no_clash_streak'), onboarding);
    awardedEvents.push(xpEvent);
    next.totalXP += xpEvent.xp;
    next.sessionXP += xpEvent.xp;
    noClashStreakAwarded = true;
  }

  if (awardedEvents.length > 0) {
    next.recentXPEvents = [...awardedEvents.reverse(), ...next.recentXPEvents].slice(0, 5);
  }

  const finalStats = buildGamificationStats(summary, next.totalXP);
  const newlyUnlockedBadges = BADGES.filter(
    (badge) => badge.condition(finalStats) && !next.unlockedBadges.includes(badge.id),
  ).map((badge) => badge.id);

  if (newlyUnlockedBadges.length > 0) {
    next.unlockedBadges = [...next.unlockedBadges, ...newlyUnlockedBadges];
    next.sessionBadges = [...next.sessionBadges, ...newlyUnlockedBadges];
  }

  const levelInfo = getLevelFromXP(next.totalXP);
  next.level = levelInfo.level;
  next.levelTitle = levelInfo.title;
  next.nextLevelXP = levelInfo.nextLevelXP;

  persistGamification(next.totalXP, next.unlockedBadges);
  lastProcessedGamificationTimelineLength = summary.scoreTimeline.length;
  return next;
}

function syncCoachSummary(
  set: (partial: Partial<DJSessionStore> | ((state: DJSessionStore) => Partial<DJSessionStore>)) => void,
  get: () => DJSessionStore,
) {
  const currentSummary = get().ai.reviewSummary;
  const summary = aiCoach.getSessionSummary();
  const shouldReplaceStoredSummary =
    summary.scoreTimeline.length > 1 ||
    summary.successfulTransitions > 0 ||
    summary.trackHistory.length > 0 ||
    summary.mistakeCounts.length > 0 ||
    summary.feedbackTimeline.length > 0 ||
    summary.recordingInsights.transcript.status !== 'idle' ||
    summary.recordingInsights.labels.length > 0;
  const reviewSummary = shouldReplaceStoredSummary
    ? summary
    : {
        ...currentSummary,
        aiSummary: summary.aiSummary,
      };
  const nextGamification = evolveGamificationState(get().gamification, reviewSummary, get().onboarding);

  set((state) => ({
    ai: {
      ...state.ai,
      reviewSummary,
    },
    gamification: nextGamification,
  }));
}

function maybeSyncGamificationMilestones(
  set: (partial: Partial<DJSessionStore> | ((state: DJSessionStore) => Partial<DJSessionStore>)) => void,
  get: () => DJSessionStore,
) {
  const state = get();
  const summary = state.ai.reviewSummary;
  const sessionDurationMinutes = getSessionDurationMinutes(summary) ?? 0;
  const shouldAwardSessionComplete = !sessionCompleteAwarded && summary.scoreTimeline.length > 1 && sessionDurationMinutes >= 1;
  const shouldAwardNoClashStreak =
    !noClashStreakAwarded &&
    summary.successfulTransitions >= 3 &&
    summary.mistakeCounts.every((mistake) => mistake.type !== 'bass_clash');

  if (!shouldAwardSessionComplete && !shouldAwardNoClashStreak) {
    return;
  }

  const nextGamification = evolveGamificationState(state.gamification, summary, state.onboarding);
  set({ gamification: nextGamification });
}

function topAudioGenre(track: Pick<LibraryTrack, 'audioLabels'> | null) {
  return track?.audioLabels[0]?.label;
}

function getWaveformBandValue(values: ArrayLike<number> | undefined, index: number) {
  if (!values || values.length === 0) {
    return 0;
  }
  const safeIndex = clamp(index, 0, values.length - 1);
  return values[safeIndex] ?? 0;
}

function getDeckEnergy(deck: DeckState) {
  const bands = deck.waveformBands;
  if (!bands || deck.duration <= 0) {
    return undefined;
  }

  const length = Math.max(bands.low.length, bands.mid.length, bands.high.length);
  if (length === 0) {
    return undefined;
  }

  const normalizedPosition = clamp(deck.currentTime / deck.duration, 0, 1);
  const centerIndex = clamp(Math.round(normalizedPosition * (length - 1)), 0, length - 1);
  let total = 0;
  let samples = 0;

  for (let offset = -2; offset <= 2; offset += 1) {
    const index = clamp(centerIndex + offset, 0, length - 1);
    const low = getWaveformBandValue(bands.low, index);
    const mid = getWaveformBandValue(bands.mid, index);
    const high = getWaveformBandValue(bands.high, index);
    total += low * 0.45 + mid * 0.35 + high * 0.2;
    samples += 1;
  }

  return Number(((total / Math.max(1, samples)) * 100).toFixed(1));
}

function getQueuedTrackContexts(state: DJSessionStore) {
  const loadedTrackIds = new Set(
    [state.session.activeTrackIds.A, state.session.activeTrackIds.B].filter((trackId): trackId is string => Boolean(trackId)),
  );

  return state.libraryTracks
    .filter((track) => !loadedTrackIds.has(track.id) && track.mixRecommendation)
    .sort((left, right) => (right.mixRecommendation?.score ?? 0) - (left.mixRecommendation?.score ?? 0))
    .slice(0, 2)
    .map((track) => ({
      trackName: track.title,
      bpm: track.bpm ?? undefined,
      key: track.key ?? undefined,
      genre: topAudioGenre(track),
      compatibilityScore: track.mixRecommendation?.score,
    }));
}

function getLastSuccessfulTransitionTimestamp(summary: SessionSummary) {
  return (
    [...summary.scoreTimeline]
      .reverse()
      .find((entry) => entry.eventType === 'crossfader_move' && entry.delta > 0)?.timestamp ?? undefined
  );
}

function getCrossfaderMovingDirection(crossfader: number): MixContext['crossfaderMovingDirection'] {
  const delta = crossfader - previousMixDecisionCrossfader;
  previousMixDecisionCrossfader = crossfader;
  if (Math.abs(delta) < 0.015) {
    return 'stable';
  }
  return delta > 0 ? 'toB' : 'toA';
}

function buildMixDecisionContext(state: DJSessionStore): MixContext | null {
  if (!(state.deckA.loaded && state.deckB.loaded)) {
    return null;
  }

  const trackA = state.session.activeTrackIds.A
    ? state.libraryTracks.find((track) => track.id === state.session.activeTrackIds.A) ?? null
    : null;
  const trackB = state.session.activeTrackIds.B
    ? state.libraryTracks.find((track) => track.id === state.session.activeTrackIds.B) ?? null
    : null;
  const normalizedCrossfader = Number((state.mixer.crossfader / 100).toFixed(3));
  const deckATimeRemaining = Math.max(0, state.deckA.duration - state.deckA.currentTime);
  const deckBTimeRemaining = Math.max(0, state.deckB.duration - state.deckB.currentTime);
  const summary = state.ai.reviewSummary;
  const nonNeutralControls: string[] = [];

  const deckAVolume = state.deckA.volume < 0.95 ? Number(state.deckA.volume.toFixed(3)) : 1;
  if (deckAVolume !== 1) {
    nonNeutralControls.push('deckA.volume');
  }
  const deckBVolume = state.deckB.volume < 0.95 ? Number(state.deckB.volume.toFixed(3)) : 1;
  if (deckBVolume !== 1) {
    nonNeutralControls.push('deckB.volume');
  }

  const deckAEqLow = Math.abs(state.deckA.eq.lo - 50) > 5 ? Number(state.deckA.eq.lo.toFixed(1)) : 50;
  if (deckAEqLow !== 50) {
    nonNeutralControls.push('deckA.eqLow');
  }
  const deckAEqMid = Math.abs(state.deckA.eq.mid - 50) > 5 ? Number(state.deckA.eq.mid.toFixed(1)) : 50;
  if (deckAEqMid !== 50) {
    nonNeutralControls.push('deckA.eqMid');
  }
  const deckAEqHigh = Math.abs(state.deckA.eq.hi - 50) > 5 ? Number(state.deckA.eq.hi.toFixed(1)) : 50;
  if (deckAEqHigh !== 50) {
    nonNeutralControls.push('deckA.eqHigh');
  }
  const deckBEqLow = Math.abs(state.deckB.eq.lo - 50) > 5 ? Number(state.deckB.eq.lo.toFixed(1)) : 50;
  if (deckBEqLow !== 50) {
    nonNeutralControls.push('deckB.eqLow');
  }
  const deckBEqMid = Math.abs(state.deckB.eq.mid - 50) > 5 ? Number(state.deckB.eq.mid.toFixed(1)) : 50;
  if (deckBEqMid !== 50) {
    nonNeutralControls.push('deckB.eqMid');
  }
  const deckBEqHigh = Math.abs(state.deckB.eq.hi - 50) > 5 ? Number(state.deckB.eq.hi.toFixed(1)) : 50;
  if (deckBEqHigh !== 50) {
    nonNeutralControls.push('deckB.eqHigh');
  }

  const deckAFilter = Math.abs(state.deckA.filter.knob / 100 - 0.5) > 0.05
    ? Number((state.deckA.filter.knob / 100).toFixed(3))
    : 0.5;
  if (deckAFilter !== 0.5) {
    nonNeutralControls.push('deckA.filter');
  }
  const deckBFilter = Math.abs(state.deckB.filter.knob / 100 - 0.5) > 0.05
    ? Number((state.deckB.filter.knob / 100).toFixed(3))
    : 0.5;
  if (deckBFilter !== 0.5) {
    nonNeutralControls.push('deckB.filter');
  }

  const deckATempoAdjustPercent = Math.abs(state.deckA.tempo) > 0.2 ? Number(state.deckA.tempo.toFixed(2)) : 0;
  if (deckATempoAdjustPercent !== 0) {
    nonNeutralControls.push('deckA.tempoAdjustPercent');
  }
  const deckBTempoAdjustPercent = Math.abs(state.deckB.tempo) > 0.2 ? Number(state.deckB.tempo.toFixed(2)) : 0;
  if (deckBTempoAdjustPercent !== 0) {
    nonNeutralControls.push('deckB.tempoAdjustPercent');
  }

  const crossfader = Math.abs(normalizedCrossfader - 0.5) > 0.05 ? normalizedCrossfader : 0.5;
  if (crossfader !== 0.5) {
    nonNeutralControls.push('crossfader');
  }

  return {
    deckA: {
      bpm: Number(effectiveBpm(state.deckA).toFixed(2)),
      key: state.deckA.key,
      volume: deckAVolume,
      eqLow: deckAEqLow,
      eqMid: deckAEqMid,
      eqHigh: deckAEqHigh,
      filter: deckAFilter,
      tempoAdjustPercent: deckATempoAdjustPercent,
      isPlaying: state.deckA.playing,
      currentTime: Number(state.deckA.currentTime.toFixed(2)),
      duration: Number(state.deckA.duration.toFixed(2)),
      trackName: trackA?.title ?? state.deckA.fileName,
      timeRemainingSeconds: Number(deckATimeRemaining.toFixed(2)),
      trackProgressPercent: state.deckA.duration > 0 ? Number(((state.deckA.currentTime / state.deckA.duration) * 100).toFixed(1)) : 0,
      genre: topAudioGenre(trackA),
      energy: getDeckEnergy(state.deckA),
      isNearEnd: deckATimeRemaining < 30,
      beatPhase: Number(state.deckA.beatPhase.toFixed(3)),
      loopActive: state.deckA.loop.active,
    },
    deckB: {
      bpm: Number(effectiveBpm(state.deckB).toFixed(2)),
      key: state.deckB.key,
      volume: deckBVolume,
      eqLow: deckBEqLow,
      eqMid: deckBEqMid,
      eqHigh: deckBEqHigh,
      filter: deckBFilter,
      tempoAdjustPercent: deckBTempoAdjustPercent,
      isPlaying: state.deckB.playing,
      currentTime: Number(state.deckB.currentTime.toFixed(2)),
      duration: Number(state.deckB.duration.toFixed(2)),
      trackName: trackB?.title ?? state.deckB.fileName,
      timeRemainingSeconds: Number(deckBTimeRemaining.toFixed(2)),
      trackProgressPercent: state.deckB.duration > 0 ? Number(((state.deckB.currentTime / state.deckB.duration) * 100).toFixed(1)) : 0,
      genre: topAudioGenre(trackB),
      energy: getDeckEnergy(state.deckB),
      isNearEnd: deckBTimeRemaining < 30,
      beatPhase: Number(state.deckB.beatPhase.toFixed(3)),
      loopActive: state.deckB.loop.active,
    },
    crossfader,
    bpmDiff: Number(bpmDiff(state.deckA, state.deckB).toFixed(2)),
    beatPhaseA: Number(state.deckA.beatPhase.toFixed(3)),
    beatPhaseB: Number(state.deckB.beatPhase.toFixed(3)),
    energyLevel: state.ai.energy,
    mistakeCount: state.ai.reviewSummary.mistakeCounts.reduce((total, item) => total + item.count, 0),
    recentMistakes: state.ai.reviewSummary.mistakeCounts.slice(0, 3).map((item) => item.type),
    nextQueuedTracks: getQueuedTrackContexts(state),
    sessionDurationMinutes: getSessionDurationMinutes(summary),
    transitionInProgress: normalizedCrossfader > 0.15 && normalizedCrossfader < 0.85 && state.deckA.playing && state.deckB.playing,
    crossfaderMovingDirection: getCrossfaderMovingDirection(normalizedCrossfader),
    lastSuccessfulTransition: getLastSuccessfulTransitionTimestamp(summary),
    audienceContext: state.audienceContext,
    nonNeutralControls,
    assistMode: state.mode === 'assist',
  };
}

function getDeckDisplayName(state: DJSessionStore, deckId: DeckId) {
  const activeTrackId = state.session.activeTrackIds[deckId];
  const track = activeTrackId
    ? state.libraryTracks.find((entry) => entry.id === activeTrackId) ?? null
    : null;
  const deck = state[deckKey(deckId)];
  return track?.title ?? deck.fileName ?? 'no track';
}

function buildChatSystemPrompt(state: DJSessionStore) {
  const recentMistakes = state.ai.reviewSummary.mistakeCounts.slice(0, 3).map((item) => item.type);

  return `You are an expert DJ mentor assistant inside a DJ application.
You have access to the current session state:
- Deck A: ${getDeckDisplayName(state, 'A')}, ${Number(effectiveBpm(state.deckA).toFixed(1))} BPM, Key: ${state.deckA.key || 'unknown'}
- Deck B: ${getDeckDisplayName(state, 'B')}, ${Number(effectiveBpm(state.deckB).toFixed(1))} BPM, Key: ${state.deckB.key || 'unknown'}
- Current score: ${state.ai.performance.score}
- Session XP: ${state.gamification.sessionXP}
- Recent mistakes: ${recentMistakes.join(', ') || 'none'}
- Audience: ${state.audienceContext ? JSON.stringify(state.audienceContext) : 'not set'}
- Provider mode: ${state.ai.llm.providerMode}

Answer the user's question as a knowledgeable, friendly DJ mentor.
Be concise (max 3 sentences unless a longer answer is genuinely needed).
If asked about what to do right now, reference the actual deck/mix state above.`;
}

function getReviewSessionDurationMinutes(summary: SessionSummary): number {
  const timelineDurationMs =
    summary.scoreTimeline.length > 1
      ? Math.max(0, summary.scoreTimeline.at(-1)!.timestamp - summary.scoreTimeline[0]!.timestamp)
      : 0;

  return Math.max(summary.recordingMeta.durationMs, timelineDurationMs) / 60000;
}

function hasMeaningfulSessionReviewData(summary: SessionSummary): boolean {
  return (
    summary.successfulTransitions > 0 ||
    summary.scoreTimeline.length > 2 ||
    getReviewSessionDurationMinutes(summary) > 0.5
  );
}

function buildSessionCoachData(summary: SessionSummary, gamification: DJSessionStore['gamification']): SessionReviewInput {
  const finalScore = summary.scoreTimeline.at(-1)?.score ?? 60;
  const durationMinutes = Math.max(
    1,
    Math.round(
      getReviewSessionDurationMinutes(summary),
    ),
  );
  const previousLevel = getLevelFromXP(Math.max(0, gamification.totalXP - gamification.sessionXP));
  const currentLevel = getLevelFromXP(gamification.totalXP);
  const averageBPMValues = summary.trackHistory
    .map((entry) => entry.bpm)
    .filter((bpm): bpm is number => typeof bpm === 'number' && Number.isFinite(bpm));
  const badgeNames = BADGES
    .filter((badge) => gamification.sessionBadges.includes(badge.id))
    .map((badge) => badge.name);

  return {
    score: finalScore,
    sessionDurationMinutes: durationMinutes,
    successfulTransitions: summary.successfulTransitions,
    mistakeCounts: Object.fromEntries(summary.mistakeCounts.map((entry) => [entry.type, entry.count])),
    topMistake: summary.mistakeCounts[0]?.description,
    totalXP: gamification.sessionXP,
    level: currentLevel.level,
    levelTitle: currentLevel.title,
    levelledUp: currentLevel.level > previousLevel.level,
    badges: badgeNames,
    trackHistory: summary.trackHistory.map((entry) => entry.fileName),
    averageBPM: averageBPMValues.length > 0
      ? Number((averageBPMValues.reduce((sum, bpm) => sum + bpm, 0) / averageBPMValues.length).toFixed(1))
      : undefined,
  };
}

function buildLearningGuide(
  state: DJSessionStore,
  transitionPlan: TransitionPlanState | null,
): LearningGuideState | null {
  const deckA = state.deckA;
  const deckB = state.deckB;
  const bothLoaded = deckA.loaded && deckB.loaded;
  const bothPlaying = deckA.playing && deckB.playing;
  const referenceDeckId = transitionPlan?.referenceDeckId ?? (state.mixer.crossfader <= 50 ? 'A' : 'B');
  const incomingDeckId = transitionPlan?.incomingDeckId ?? getOppositeDeck(referenceDeckId);
  const referenceDeck = referenceDeckId === 'A' ? deckA : deckB;
  const incomingDeck = incomingDeckId === 'A' ? deckA : deckB;
  const incomingDeckName = incomingDeckId === 'A' ? 'A' : 'B';
  const outgoingDeckName = referenceDeckId === 'A' ? 'A' : 'B';
  const bpmReference = referenceDeck.manualBpm ?? referenceDeck.bpm;
  const bpmIncoming = incomingDeck.manualBpm ?? incomingDeck.bpm;
  const bpmDiff = Math.abs((bpmReference * referenceDeck.playbackRate) - (bpmIncoming * incomingDeck.playbackRate));
  const wrappedPhaseDiff = Math.min(Math.abs(deckA.beatPhase - deckB.beatPhase), 1 - Math.abs(deckA.beatPhase - deckB.beatPhase));
  const inBlendZone = state.mixer.crossfader > 20 && state.mixer.crossfader < 80;
  const lowClash = inBlendZone && deckA.eq.lo > 58 && deckB.eq.lo > 58;
  const bpmDeltaPercent = bpmReference > 0 && bpmIncoming > 0 ? ((bpmReference / bpmIncoming) - 1) * 100 : 0;
  const targetCrossfader = incomingDeckId === 'B' ? clamp(state.mixer.crossfader + 12, 0, 100) : clamp(state.mixer.crossfader - 12, 0, 100);

  if (!bothLoaded) {
    return {
      highlightElement: 'track-library',
      highlightInstruction: 'Load a track',
      focus: 'Find a second track',
      coachTip: 'Pick another track so I can compare BPM, key, and energy before we build a blend.',
      detail: 'A second deck unlocks phrase matching, EQ matching, and song-aware transition coaching.',
      confidence: 96,
      targetDeckId: null,
    };
  }

  if (!bothPlaying) {
    return {
      highlightElement: `deck-${incomingDeckName.toLowerCase()}-play`,
      highlightInstruction: `Start Deck ${incomingDeckName}`,
      focus: `Bring in Deck ${incomingDeckName}`,
      coachTip: `This deck is ready. Start it on the next clean phrase so the mix has room to breathe.`,
      detail: `Press Play on Deck ${incomingDeckName} to hear its entry point and line it up against Deck ${outgoingDeckName}.`,
      confidence: 88,
      targetDeckId: incomingDeckName,
    };
  }

  if (bpmDiff > 0.8) {
    const percentLabel = bpmDeltaPercent >= 0 ? `+${bpmDeltaPercent.toFixed(1)}%` : `${bpmDeltaPercent.toFixed(1)}%`;
    return {
      highlightElement: `deck-${incomingDeckName.toLowerCase()}-sync`,
      highlightInstruction: 'Press sync now',
      focus: `Match tempo on Deck ${incomingDeckName}`,
      coachTip: `The tracks are ${bpmDiff.toFixed(1)} BPM apart, so tempo match first and keep the handoff calm.`,
      detail: `Sync will move Deck ${incomingDeckName} by about ${percentLabel} relative to the current phrase.`,
      confidence: 98,
      targetDeckId: incomingDeckName,
    };
  }

  if (wrappedPhaseDiff > 0.08) {
    const direction = bpmDeltaPercent >= 0 ? 'faster' : 'slower';
    return {
      highlightElement: `deck-${incomingDeckName.toLowerCase()}-tempo`,
      highlightInstruction: `Trim ${direction}`,
      focus: `Nudge tempo on Deck ${incomingDeckName}`,
      coachTip: 'The beats are close, but the phrase is still drifting. A tiny tempo trim will lock the overlap.',
      detail: `Move the tempo slider about ${Math.abs(bpmDeltaPercent).toFixed(1)}% ${direction} to tighten the beat phase.`,
      confidence: 90,
      targetDeckId: incomingDeckName,
    };
  }

  if (lowClash) {
    const currentLow = incomingDeck.eq.lo;
    const targetLow = 24;
    const delta = targetLow - currentLow;
    return {
      highlightElement: `deck-${incomingDeckName.toLowerCase()}-eq-low`,
      highlightInstruction: `Bass to ${targetLow}`,
      focus: `Cut bass on Deck ${incomingDeckName}`,
      coachTip: 'Both low bands are stacked too high in the blend. Clear the incoming bass before you move on.',
      detail: `Pull the low EQ from ${Math.round(currentLow)} down to about ${targetLow}, which is roughly ${Math.abs(Math.round(delta))} points.`,
      confidence: 95,
      targetDeckId: incomingDeckName,
    };
  }

  if (bothPlaying && Math.abs(state.mixer.crossfader - targetCrossfader) > 3) {
    const moveDirection = targetCrossfader > state.mixer.crossfader ? 'right' : 'left';
    return {
      highlightElement: 'crossfader',
      highlightInstruction: `Move ${moveDirection} slowly`,
      focus: 'Shape the blend',
      coachTip: 'The mix is ready for a smoother handoff. Use the crossfader to move the energy without a hard jump.',
      detail: `Set the crossfader around ${Math.round(targetCrossfader)} so the incoming deck takes the room gradually.`,
      confidence: 79,
      targetDeckId: null,
    };
  }

  if (transitionPlan?.recommendedActions.includes('noise_burst')) {
    const fxTarget = incomingDeckId === 'A' ? 'deck-a-fx-type' : 'deck-b-fx-type';
    const fxLabel = incomingDeck.fx.type === 'none' ? 'echo' : incomingDeck.fx.type;
    return {
      highlightElement: fxTarget,
      highlightInstruction: 'Pick a transition FX',
      focus: 'Add a musical effect',
      coachTip: 'A small, song-specific effect can help the handoff feel intentional without sounding forced.',
      detail: `Try ${fxLabel.toUpperCase()} or another subtle FX on Deck ${incomingDeckName} at a low wet level.`,
      confidence: 72,
      targetDeckId: incomingDeckName,
    };
  }

  return {
    highlightElement: 'track-library',
    highlightInstruction: 'Choose the next track',
    focus: 'Plan the next mix',
    coachTip: currentGuideTip(state) ?? 'The current blend is stable. Use this moment to choose the next song with the best compatibility.',
    detail:
      state.ai.currentGuide?.summary ??
      transitionPlan?.reason ??
      'The app can read the current blend, so the next useful step is finding a strong follow-up track.',
    confidence: 68,
    targetDeckId: null,
  };
}

function currentGuideTip(state: DJSessionStore) {
  return state.ai.currentGuide ? `${state.ai.currentGuide.stylePairing}: ${state.ai.currentGuide.summary}` : null;
}

function buildAutomationCue(
  action: AIAction | { type: 'tempo' | 'eqLow' | 'crossfader'; deck?: DeckId; value: number },
): AutomationCueState {
  const params = 'params' in action ? action.params ?? {} : {};
  const deckId = action.deck === 'A' || action.deck === 'B' ? action.deck : null;
  const deckLabel = deckId ? `Deck ${deckId}` : 'Mixer';
  switch (action.type) {
    case 'set_crossfader':
      return {
        highlightElement: 'crossfader',
        highlightInstruction: 'Move crossfader',
        focus: 'Shape the blend',
        detail: `${deckLabel} automation is moving the crossfader to keep the transition smooth.`,
        confidence: 0.92,
        targetDeckId: deckId,
        actionLabel: 'crossfader',
      };
    case 'set_volume':
      return {
        highlightElement: deckId === 'A' ? 'deck-a-volume' : 'deck-b-volume',
        highlightInstruction: 'Adjust volume',
        focus: `Level ${deckLabel}`,
        detail: `${deckLabel} automation is moving the channel fader to balance the incoming energy.`,
        confidence: 0.9,
        targetDeckId: deckId,
        actionLabel: 'volume',
      };
    case 'set_eq': {
      const band = String(params.band ?? '').toLowerCase();
      const bandLabel = band === 'low' ? 'bass' : band === 'mid' ? 'mid' : 'high end';
      const targetElement =
        deckId === 'A'
          ? band === 'low'
            ? 'deck-a-eq-low'
            : band === 'mid'
              ? 'deck-a-eq-mid'
              : 'deck-a-eq-high'
          : band === 'low'
            ? 'deck-b-eq-low'
            : band === 'mid'
              ? 'deck-b-eq-mid'
              : 'deck-b-eq-high';
      return {
        highlightElement: targetElement,
        highlightInstruction: `Move ${bandLabel}`,
        focus: `EQ on ${deckLabel}`,
        detail: `${deckLabel} automation is changing the ${bandLabel} to clean the blend.`,
        confidence: 0.94,
        targetDeckId: deckId,
        actionLabel: `${bandLabel} eq`,
      };
    }
    case 'set_tempo':
    case 'nudge_tempo':
    case 'sync_bpm':
      return {
        highlightElement: deckId === 'A' ? 'deck-a-tempo' : deckId === 'B' ? 'deck-b-tempo' : null,
        highlightInstruction: action.type === 'sync_bpm' ? 'Sync BPM' : 'Trim tempo',
        focus: `Tempo on ${deckLabel}`,
        detail: `${deckLabel} automation is tightening the timing so the phrase stays locked.`,
        confidence: 0.91,
        targetDeckId: deckId,
        actionLabel: action.type === 'sync_bpm' ? 'sync' : 'tempo',
      };
    case 'set_filter':
      return {
        highlightElement: deckId === 'A' ? 'deck-a-fx-type' : 'deck-b-fx-type',
        highlightInstruction: 'Move filter',
        focus: `Filter on ${deckLabel}`,
        detail: `${deckLabel} automation is shaping the transition with a filter sweep.`,
        confidence: 0.84,
        targetDeckId: deckId,
        actionLabel: 'filter',
      };
    case 'set_fx':
    case 'set_echo':
    case 'set_reverb':
      return {
        highlightElement: deckId === 'A' ? 'deck-a-fx-type' : 'deck-b-fx-type',
        highlightInstruction: 'Pick an FX',
        focus: `FX on ${deckLabel}`,
        detail: `${deckLabel} automation is adding a musical effect to emphasize the handoff.`,
        confidence: 0.82,
        targetDeckId: deckId,
        actionLabel: action.type === 'set_echo' ? 'echo' : action.type === 'set_reverb' ? 'reverb' : 'fx',
      };
    case 'set_loop':
      return {
        highlightElement: deckId === 'A' ? 'deck-a-play' : 'deck-b-play',
        highlightInstruction: 'Loop phrase',
        focus: `Loop on ${deckLabel}`,
        detail: `${deckLabel} automation is looping a section to keep the mix controlled.`,
        confidence: 0.8,
        targetDeckId: deckId,
        actionLabel: 'loop',
      };
    case 'play':
      return {
        highlightElement: deckId === 'A' ? 'deck-a-play' : 'deck-b-play',
        highlightInstruction: 'Start deck',
        focus: `Play ${deckLabel}`,
        detail: `${deckLabel} automation is starting the next track in time with the phrase.`,
        confidence: 0.88,
        targetDeckId: deckId,
        actionLabel: 'play',
      };
    case 'pause':
      return {
        highlightElement: deckId === 'A' ? 'deck-a-play' : 'deck-b-play',
        highlightInstruction: 'Pause deck',
        focus: `Pause ${deckLabel}`,
        detail: `${deckLabel} automation is stopping the outgoing deck cleanly.`,
        confidence: 0.88,
        targetDeckId: deckId,
        actionLabel: 'pause',
      };
    case 'cue':
      return {
        highlightElement: deckId === 'A' ? 'deck-a-cue' : 'deck-b-cue',
        highlightInstruction: 'Set cue',
        focus: `Cue ${deckLabel}`,
        detail: `${deckLabel} automation is moving the cue point for the next blend.`,
        confidence: 0.86,
        targetDeckId: deckId,
        actionLabel: 'cue',
      };
    case 'load_next_track':
      return {
        highlightElement: 'track-library',
        highlightInstruction: 'Load next track',
        focus: 'Prepare the next song',
        detail: 'The assistant is looking ahead to the next track so the transition stays on rails.',
        confidence: 0.78,
        targetDeckId: deckId,
        actionLabel: 'load next track',
      };
    default: {
      const actionTypeLabel = String(action.type).replace(/_/g, ' ');
      return {
        highlightElement: null,
        highlightInstruction: 'Automating',
        focus: 'Assistant control',
        detail: 'The assistant is adjusting the live mix.',
        confidence: 0.7,
        targetDeckId: deckId,
        actionLabel: actionTypeLabel,
      };
    }
  }
}

function markLLMState(
  set: (partial: Partial<DJSessionStore> | ((state: DJSessionStore) => Partial<DJSessionStore>)) => void,
  updater: (llm: DJSessionStore['ai']['llm']) => DJSessionStore['ai']['llm'],
) {
  set((state) => ({
    ai: {
      ...state.ai,
      llm: updater(state.ai.llm),
    },
  }));
}

async function maybeRequestLLMTip(
  set: (partial: Partial<DJSessionStore> | ((state: DJSessionStore) => Partial<DJSessionStore>)) => void,
  get: () => DJSessionStore,
) {
  const state = get();
  const hasModelProvider =
    state.ai.llm.providerMode === 'ollama' ||
    state.ai.llm.providerMode === 'openai';

  if ((!state.ai.llm.enabled && !hasModelProvider) || mixDecisionInFlight) {
    return;
  }

  const context = buildMixDecisionContext(state);
  if (!context) {
    if (state.ai.decision) {
      set((current) => ({
        ai: {
          ...current.ai,
          decision: null,
          pendingActions: [],
        },
      }));
    }
    return;
  }

  if (Date.now() - lastMixDecisionAt < 2000) {
    return;
  }

  mixDecisionInFlight = true;
  markLLMState(set, (llm) => ({
    ...llm,
    status: 'generating-tip',
  }));

  try {
    const result = await getMixDecision(context);
    const source = getProviderSource(getCurrentProviderMode());
    lastMixDecisionAt = Date.now();
    const assistActive = get().mode === 'assist';
    const executableActions = result.executableActions ?? [];
    const storedDecision =
      executableActions.length > 0 && !assistActive
        ? {
            ...result,
            requiresUserConfirmation: true,
            autoExecute: false,
          }
        : result;
    set((current) => ({
      ai: {
        ...current.ai,
        decision: storedDecision,
        pendingActions: executableActions,
        lastExecutedActions: [],
      },
    }));
    if (assistActive && executableActions.length > 0 && result.autoExecute && !result.requiresUserConfirmation) {
      void executeAIDecisionActions(executableActions, get, {
        delayBetweenMs: 300,
        onActionStart: (action) => {
          set((current) => ({
            ai: {
              ...current.ai,
              automationCue: buildAutomationCue(action),
            },
          }));
        },
      }).then((results) => {
        const failed = results.filter((entry) => !entry.success);
        if (failed.length > 0) {
          console.warn('[AI Executor] Some actions failed:', failed);
        }
        set((current) => ({
          ai: {
            ...current.ai,
            pendingActions: [],
            lastExecutedActions: results.slice(-10),
            automationCue: null,
          },
        }));
      });
    }
    markLLMState(set, (llm) => ({
      ...llm,
      status: 'idle',
      lastTipSource: source,
      lastTipAt: Date.now(),
      providerMode: getCurrentProviderMode(),
    }));
  } catch {
    markLLMState(set, (llm) => ({
      ...llm,
      status: 'error',
      lastTipSource: 'rule',
      lastTipAt: Date.now(),
      providerMode: 'rules',
    }));
  } finally {
    mixDecisionInFlight = false;
  }
}

async function maybeClassifyTrackAudio(
  set: (partial: Partial<DJSessionStore> | ((state: DJSessionStore) => Partial<DJSessionStore>)) => void,
  get: () => DJSessionStore,
  file: File,
  trackId: string,
) {
  if (!getAICompatibilityReport().huggingFaceTokenConfigured) {
    return;
  }

  set((state) => ({
    libraryTracks: state.libraryTracks.map((track) =>
      track.id === trackId
        ? {
            ...track,
            audioLabelsStatus: 'generating',
          }
        : track,
    ),
  }));

  try {
    const result = await classifyAudioWithHuggingFace(file);
    set((state) => ({
      libraryTracks: state.libraryTracks.map((track) =>
        track.id === trackId
          ? {
              ...track,
              audioLabels: result.labels,
              audioLabelsStatus: 'ready',
              styleProfile: inferStyleProfile(
                toTrackProfile({
                  ...track,
                  audioLabels: result.labels,
                }),
              ),
            }
          : track,
      ),
    }));
    refreshLibraryRecommendations(set, get);
  } catch {
    set((state) => ({
      libraryTracks: state.libraryTracks.map((track) =>
        track.id === trackId
          ? {
              ...track,
              audioLabelsStatus: 'error',
            }
          : track,
      ),
    }));
  }
}

async function maybeGenerateRecordingInsights(
  set: (partial: Partial<DJSessionStore> | ((state: DJSessionStore) => Partial<DJSessionStore>)) => void,
  get: () => DJSessionStore,
) {
  const state = get();
  const recordingBlob = state.session.recordingBlob;
  if (!recordingBlob || state.ai.recordingTranscriptStatus === 'generating') {
    return;
  }

  if (!getAICompatibilityReport().huggingFaceTokenConfigured) {
    aiCoach.setRecordingInsights({
      transcript: {
        text: 'Recording captured, but Hugging Face transcription is not configured yet.',
        source: 'rule',
        model: null,
        generatedAt: Date.now(),
        status: 'ready',
      },
      labels: [],
      classificationModel: null,
      classificationGeneratedAt: null,
    });
    syncCoachSummary(set, get);
    set((current) => ({
      ai: {
        ...current.ai,
        recordingTranscriptStatus: 'ready',
      },
    }));
    return;
  }

  set((current) => ({
    ai: {
      ...current.ai,
      recordingTranscriptStatus: 'generating',
    },
  }));

  try {
    const [transcript, classification] = await Promise.all([
      transcribeAudioWithHuggingFace(recordingBlob),
      classifyAudioWithHuggingFace(recordingBlob),
    ]);

    aiCoach.setRecordingInsights({
      transcript: {
        text: transcript.text,
        source: transcript.source,
        model: transcript.model,
        generatedAt: Date.now(),
        status: 'ready',
      },
      labels: classification.labels,
      classificationModel: classification.model,
      classificationGeneratedAt: Date.now(),
    });
    syncCoachSummary(set, get);
    set((current) => ({
      ai: {
        ...current.ai,
        recordingTranscriptStatus: 'ready',
      },
    }));
  } catch {
    aiCoach.setRecordingInsights({
      transcript: {
        text: 'Recording analysis could not be generated right now.',
        source: 'rule',
        model: null,
        generatedAt: Date.now(),
        status: 'error',
      },
      labels: [],
      classificationModel: null,
      classificationGeneratedAt: null,
    });
    syncCoachSummary(set, get);
    set((current) => ({
      ai: {
        ...current.ai,
        recordingTranscriptStatus: 'error',
      },
    }));
  }
}

async function maybeRunAssistAutomation(
  set: (partial: Partial<DJSessionStore> | ((state: DJSessionStore) => Partial<DJSessionStore>)) => void,
  get: () => DJSessionStore,
) {
  const state = get();
  if (state.mode !== 'assist' || !state.mixer.smartFader) {
    assistTransitionInFlight = false;
    if (assistTransitionTimer !== null) {
      window.clearTimeout(assistTransitionTimer);
      assistTransitionTimer = null;
    }
    return;
  }

  const referenceDeckId = pickReferenceDeck(state);
  if (!referenceDeckId) {
    return;
  }

  const incomingDeckId = getOppositeDeck(referenceDeckId);
  const referenceDeck = state[deckKey(referenceDeckId)];
  const incomingDeck = state[deckKey(incomingDeckId)];
  const incomingTrackId = state.session.activeTrackIds[incomingDeckId];

  if (!incomingTrackId) {
    const topTrack = getTopRecommendedTrack(state, referenceDeckId);
    if (!topTrack || assistLoadInFlight) {
      return;
    }

    const assistKey = `${referenceDeckId}:${state.session.activeTrackIds[referenceDeckId]}:${topTrack.id}`;
    if (assistKey === lastAssistLoadKey) {
      return;
    }

    assistLoadInFlight = true;
    lastAssistLoadKey = assistKey;
    aiCoach.addExternalFeedback(
      'info',
      `Assist is loading ${topTrack.title} to Deck ${incomingDeckId} because it has a ${topTrack.mixRecommendation?.score ?? 0}% compatibility score.`,
      'assist',
      'system',
    );

    try {
      await get().loadTrackToDeck(topTrack.id, incomingDeckId);
      const nextState = get();
      if (!nextState[deckKey(incomingDeckId)].keyLockEnabled) {
        nextState.toggleKeyLock(incomingDeckId);
      }
      nextState.sync(incomingDeckId);
      nextState.setDeckFXType(incomingDeckId, topTrack.mixRecommendation?.preferredFx ?? 'filter');
      nextState.setDeckFXWet(incomingDeckId, 0.28);
      nextState.setEQ(incomingDeckId, 'lo', 28);
    } finally {
      assistLoadInFlight = false;
    }
    return;
  }

  const incomingTrack = state.libraryTracks.find((track) => track.id === incomingTrackId);
  if (!incomingTrack?.mixRecommendation || !referenceDeck.loaded || !incomingDeck.loaded) {
    return;
  }
  const transitionPlan = state.ai.transitionPlan;
  const bpm = referenceDeck.manualBpm ?? referenceDeck.bpm;
  const msPerBar = (60000 / Math.max(60, bpm || 120)) * 4;
  const barsUntilBoundary = transitionPlan?.barsUntilBoundary ?? incomingTrack.mixRecommendation.transitionLengthBars ?? 8;
  const scheduledDelayMs = Math.max(0, Math.round(Math.max(0, barsUntilBoundary - 0.25) * msPerBar));
  const transitionKey = transitionPlan?.id ?? `${referenceDeckId}:${incomingDeckId}:${incomingTrack.id}`;

  if (incomingTrack.mixRecommendation.bpmDelta !== null && incomingTrack.mixRecommendation.bpmDelta > 0.6) {
    get().sync(incomingDeckId);
  }

  if (!incomingDeck.playing && referenceDeck.playing && referenceDeck.duration > 0) {
    const progress = referenceDeck.currentTime / referenceDeck.duration;
    if (progress >= 0.7) {
      const bringInKey = transitionPlan?.id ?? `${referenceDeckId}:${incomingDeckId}:${incomingTrack.id}`;
      if (bringInKey === lastAssistBringInKey) {
        return;
      }
      lastAssistBringInKey = bringInKey;
      aiCoach.addExternalFeedback(
        'info',
        `Assist is bringing Deck ${incomingDeckId} in now and following a ${incomingTrack.mixRecommendation.transitionLengthBars}-bar handoff.`,
        'assist',
        'system',
      );
      get().play(incomingDeckId);
    }
  }

  if (!referenceDeck.playing || !incomingDeck.playing || referenceDeck.duration <= 0 || assistTransitionInFlight) {
    return;
  }

  if (transitionPlan?.status === 'waiting') {
    if (transitionKey !== lastScheduledAssistTransitionKey) {
      lastScheduledAssistTransitionKey = transitionKey;
      aiCoach.addExternalFeedback(
        'info',
        `Assist is waiting ${barsUntilBoundary} bars so the takeover lands on a clean phrase boundary.`,
        'assist',
        'system',
      );
    }

    if (assistTransitionTimer === null) {
      assistTransitionTimer = window.setTimeout(() => {
        assistTransitionTimer = null;
        const latestState = get();
        const latestReferenceDeckId = pickReferenceDeck(latestState);
        if (!latestReferenceDeckId) {
          return;
        }

        const latestIncomingDeckId = getOppositeDeck(latestReferenceDeckId);
        const latestReferenceDeck = latestState[deckKey(latestReferenceDeckId)];
        const latestIncomingDeck = latestState[deckKey(latestIncomingDeckId)];
        const latestIncomingTrackId = latestState.session.activeTrackIds[latestIncomingDeckId];
        const latestPlan = latestState.ai.transitionPlan;
        const latestTransitionKey = latestPlan?.id ?? `${latestReferenceDeckId}:${latestIncomingDeckId}:${latestIncomingTrackId ?? ''}`;

        if (
          !latestPlan ||
          latestTransitionKey !== transitionKey ||
          latestState.mode !== 'assist' ||
          !latestState.mixer.smartFader ||
          !latestIncomingTrackId ||
          !latestReferenceDeck.playing ||
          !latestIncomingDeck.playing ||
          latestReferenceDeck.duration <= 0
        ) {
          return;
        }

        assistTransitionInFlight = true;
        lastAssistTransitionKey = latestTransitionKey;
        aiCoach.addExternalFeedback(
          'info',
          `Assist is executing the transition on the next phrase: ${latestPlan.assistNarration.join(' ')}`,
          'assist',
          'system',
        );
        if (latestPlan.noiseRecipe && latestPlan.id !== lastTransitionNoisePlanId) {
          lastTransitionNoisePlanId = latestPlan.id;
          audioEngine.playTransitionNoise(latestReferenceDeckId, latestPlan.noiseRecipe);
        }
        get().executeTransition(latestPlan);
        window.setTimeout(() => {
          assistTransitionInFlight = false;
        }, 3200);
      }, scheduledDelayMs);
    }
    return;
  }

  const progress = referenceDeck.currentTime / referenceDeck.duration;
  if (progress >= 0.84) {
    if (transitionKey === lastAssistTransitionKey) {
      return;
    }
    lastAssistTransitionKey = transitionKey;
    assistTransitionInFlight = true;
    aiCoach.addExternalFeedback(
      'info',
      `Assist is executing the transition: ${incomingTrack.mixRecommendation.assistNarration.join(' ')}`,
      'assist',
      'system',
    );
    if (transitionPlan?.noiseRecipe && transitionPlan.id !== lastTransitionNoisePlanId) {
      lastTransitionNoisePlanId = transitionPlan.id;
      audioEngine.playTransitionNoise(referenceDeckId, transitionPlan.noiseRecipe);
    }
    get().executeTransition(transitionPlan);
    window.setTimeout(() => {
      assistTransitionInFlight = false;
    }, 3200);
  }
}

function emitCoachEvents(
  previousState: ReturnType<typeof buildCoachState>,
  nextState: ReturnType<typeof buildCoachState>,
  changed: {
    crossfader?: boolean;
    tempoDeck?: DeckId;
    eqDeck?: DeckId;
  },
) {
  const context = {
    deckA: nextState.deckA,
    deckB: nextState.deckB,
    mixer: nextState.mixer,
    previousDeckA: previousState.deckA,
    previousDeckB: previousState.deckB,
    previousMixer: previousState.mixer,
  };

  if (changed.crossfader) {
    const startedFromA = previousState.mixer.crossfader <= 15 && nextState.mixer.crossfader > 15 && nextState.mixer.crossfader < 85;
    const startedFromB = previousState.mixer.crossfader >= 85 && nextState.mixer.crossfader < 85 && nextState.mixer.crossfader > 15;
    if (startedFromA || startedFromB) {
      aiCoach.recordEvent('transition_start', context);
    }
    aiCoach.recordEvent('crossfader_move', context);
  }

  if (changed.tempoDeck) {
    aiCoach.recordEvent('tempo_adjust', {
      ...context,
      deckId: changed.tempoDeck,
    });
  }

  if (changed.eqDeck) {
    const previousLow = changed.eqDeck === 'A' ? previousState.deckA.eq.lo : previousState.deckB.eq.lo;
    const nextLow = changed.eqDeck === 'A' ? nextState.deckA.eq.lo : nextState.deckB.eq.lo;
    if (Math.abs(nextLow - previousLow) >= 8) {
      aiCoach.recordEvent('eq_swap', {
        ...context,
        deckId: changed.eqDeck,
      });
    }
  }

  const previousBassClash = inBlendZone(previousState.mixer.crossfader) && previousState.deckA.eq.lo > 58 && previousState.deckB.eq.lo > 58;
  const nextBassClash = inBlendZone(nextState.mixer.crossfader) && nextState.deckA.eq.lo > 58 && nextState.deckB.eq.lo > 58;
  if ((changed.crossfader || changed.eqDeck) && nextBassClash) {
    aiCoach.recordEvent('bass_clash', context);
  }

  const phraseLocked = centeredBlend(nextState.mixer.crossfader) && bpmDiff(nextState.deckA, nextState.deckB) < 0.4;
  if (phraseLocked && (changed.crossfader || changed.eqDeck || changed.tempoDeck)) {
    aiCoach.recordEvent('phrase_match', context);
  }

  const recoveredFromBass = previousBassClash && !nextBassClash;
  const recoveredFromTempo = Boolean(changed.tempoDeck) && bpmDiff(previousState.deckA, previousState.deckB) > 0.8 && bpmDiff(nextState.deckA, nextState.deckB) <= 0.8;
  if (recoveredFromBass || recoveredFromTempo) {
    aiCoach.recordEvent('recovery', context);
  }
}

export const useDjSessionStore = create<DJSessionStore>((set, get) => ({
  ...buildInitialState(),

  async initialize(mode) {
    if (get().session.initialized) {
      if (get().mode !== mode) {
        get().setMode(mode);
      }
      return;
    }

    aiCoach.setMode(mode);

    const midiConnected = await midiController.init();

    if (!subscribed) {
      const deckListener = (deckId: DeckId, state: DeckState) => {
        set({ [deckKey(deckId)]: state } as Pick<DJSessionStore, 'deckA' | 'deckB'>);
        syncPadFeedback(get(), deckId, state);
        midiController.syncDeckButtonFeedback(deckId, state);
      };

      const mixerListener = (mixer: MixerState) => {
        set({ mixer });
        midiController.syncMixerFeedback(mixer);
      };

      const feedbackListener = (feedback: Feedback) => {
        set((state) => ({
          ai: {
            ...state.ai,
            feedbacks: [feedback, ...state.ai.feedbacks].slice(0, 12),
          },
        }));
      };

      const performanceListener = (performance: PerformanceData) => {
        set((state) => ({
          ai: {
            ...state.ai,
            performance,
          },
        }));
      };

      const rawMidiListener = (message: MidiParsedMessage) => {
        if (!get().midi.debug) {
          return;
        }
        const resolvedPad = resolveDdJFlx2PadInput(message);
        if (resolvedPad) {
          const deck = get()[deckKey(resolvedPad.deck)];
          logDebug(get().midi.debug, 'RAW MIDI:', message.data1);
          logDebug(get().midi.debug, 'PAD INDEX:', resolvedPad.padIndex);
          logDebug(get().midi.debug, 'PAD MODE:', deck.padMode);
        }
        queueMidiDebugMessage(set, message);
      };

      const connectionListener = (connected: boolean, deviceName: string) => {
        set((state) => ({
          midi: {
            ...state.midi,
            connected,
            deviceName,
            inputs: midiController.getConnectedInputs(),
            statusMessage: connected ? `Connected to ${deviceName || 'MIDI device'}` : 'Searching for MIDI devices...',
          },
        }));
        const nextState = get();
        syncPadFeedback(nextState, 'A');
        syncPadFeedback(nextState, 'B');
        midiController.syncDeckButtonFeedback('A', nextState.deckA);
        midiController.syncDeckButtonFeedback('B', nextState.deckB);
        midiController.syncMixerFeedback(nextState.mixer);
      };

      const mappedListener = (event: MidiMappedControl) => {
        const state = get();
        const control = event.control;

        if (control === 'mixer.crossfader') {
          audioEngine.setCrossfader(event.value * 100);
          return;
        }
        if (control === 'mixer.masterGain') {
          audioEngine.setMasterGain(event.value);
          return;
        }
        if (control === 'mixer.headphoneLevel') {
          state.setHeadphoneLevel(event.value);
          return;
        }
        if (control === 'mixer.cueMix') {
          state.setHeadphoneMix(event.value * 2 - 1);
          return;
        }
        if (control === 'mixer.cfx.A') {
          state.setCFX('A', event.value * 100);
          return;
        }
        if (control === 'mixer.cfx.B') {
          state.setCFX('B', event.value * 100);
          return;
        }
        if (control === 'mixer.smartFader' && event.value > 0) {
          state.toggleSmartFader();
          return;
        }
        if (control === 'mixer.headphoneCueMaster' && event.value > 0) {
          state.toggleHeadphoneCue('master');
          return;
        }
        if ((control === 'mixer.smartFaderShift' || control === 'mixer.smartCfxToggle') && event.value > 0) {
          state.resetCFX();
          return;
        }

        const deckId: DeckId = control.startsWith('deckA') ? 'A' : 'B';
        const shiftHeld = state.internal.shiftHeld[deckId];

        if (control.endsWith('.shift')) {
          set((current) => ({
            internal: {
              ...current.internal,
              shiftHeld: {
                ...current.internal.shiftHeld,
                [deckId]: event.value > 0,
              },
            },
          }));
          return;
        }
        if (control.endsWith('.play') && event.value > 0) {
          const deck = state[deckKey(deckId)];
          if (deck.playing) state.pause(deckId);
          else state.play(deckId);
          return;
        }
        if (control.endsWith('.playShift')) {
          if (event.value > 0) state.cuePress(deckId);
          else state.cueRelease(deckId);
          return;
        }
        if (control.endsWith('.cue')) {
          if (event.value > 0) state.cuePress(deckId);
          else state.cueRelease(deckId);
          return;
        }
        if (control.endsWith('.cueShift') && event.value > 0) {
          state.jumpToTrackStart(deckId);
          return;
        }
        if (control.endsWith('.sync') && event.value > 0) {
          state.sync(deckId);
          return;
        }
        if (control.endsWith('.padModeSelect') && event.value > 0) {
          if (state.internal.padModeSelecting[deckId]) {
            state.exitPadModeSelection(deckId);
          } else {
            state.enterPadModeSelection(deckId);
          }
          return;
        }
        if (control.endsWith('.masterDeck') && event.value > 0) {
          state.setMasterDeck(deckId);
          return;
        }
        if (control.endsWith('.tempo')) {
          audioEngine.setDeckTempo(deckId, event.value * 20 - 10);
          return;
        }
        if (control.endsWith('.volume')) {
          audioEngine.setDeckVolume(deckId, event.value);
          return;
        }
        if (control.endsWith('.eq.high')) {
          audioEngine.setDeckEQ(deckId, 'hi', event.value * 100);
          return;
        }
        if (control.endsWith('.eq.mid')) {
          audioEngine.setDeckEQ(deckId, 'mid', event.value * 100);
          return;
        }
        if (control.endsWith('.eq.low')) {
          audioEngine.setDeckEQ(deckId, 'lo', event.value * 100);
          return;
        }
        if (control.endsWith('.headphoneCue') && event.value > 0) {
          state.toggleHeadphoneCue(deckId);
          return;
        }
        if (control.endsWith('.jogTouch')) {
          audioEngine.touchJog(deckId, event.value > 0);
          return;
        }
        if (control.endsWith('.jogRing')) {
          const delta = normalizeJogMidiDelta(event.value);
          if (delta === 0) {
            return;
          }
          audioEngine.rotateJog(deckId, delta);
          const currentDeck = get()[deckKey(deckId)];
          if (shiftHeld) {
            audioEngine.scratch(deckId, getScratchDelta(delta), 'seek');
          } else if (currentDeck.playing) {
            audioEngine.nudge(deckId, getNudgeDelta(delta));
          } else {
            audioEngine.scratch(deckId, getScratchDelta(delta), 'seek');
          }
          return;
        }
        if (control.endsWith('.jogPlatter')) {
          const delta = normalizeJogMidiDelta(event.value);
          if (delta === 0) {
            return;
          }
          audioEngine.rotateJog(deckId, delta);
          const currentDeck = get()[deckKey(deckId)];
          if (shiftHeld) {
            audioEngine.scratch(deckId, getScratchDelta(delta), 'seek');
          } else if (currentDeck.jogTouched) {
            audioEngine.scratch(deckId, getScratchDelta(delta), 'scratch');
          } else if (currentDeck.playing) {
            audioEngine.nudge(deckId, getNudgeDelta(delta));
          } else {
            audioEngine.scratch(deckId, getScratchDelta(delta), 'seek');
          }
          return;
        }

        const bankMatch = control.match(/deck([AB])\.padBank\.(hotcue|padfx|beatloop|sampler)$/);
        if (bankMatch && event.value > 0) {
          state.setPadMode(deckId, bankMatch[2] as PadMode, 'midi');
          return;
        }

        const padMatch = control.match(/deck([AB])\.pad(\d+)(\.shift)?$/);
        if (padMatch) {
          const pad = Number(padMatch[2]);
          state.triggerPad(deckId, pad, shiftHeld || Boolean(padMatch[3]), event.value > 0, 'midi');
        }
      };

      audioEngine.onDeckUpdate(deckListener);
      audioEngine.onMixerUpdate(mixerListener);
      aiCoach.onFeedback(feedbackListener);
      aiCoach.onScoreUpdate(performanceListener);
      midiController.onRawMessage(rawMidiListener);
      midiController.onConnection(connectionListener);
      midiController.onMappedControl(mappedListener);
      navigator.mediaDevices?.addEventListener?.('devicechange', () => {
        void syncAudioOutputs(set, get);
      });

      subscribed = true;
    }

    set((state) => ({
      mode,
      session: { ...state.session, initialized: true },
      ai: {
        ...state.ai,
        llm: {
          ...state.ai.llm,
          enabled: true,
          allowHuggingFaceFallback: true,
        },
      },
      midi: {
        ...state.midi,
        connected: midiConnected,
        deviceName: midiController.deviceName,
        inputs: midiController.getConnectedInputs(),
      },
    }));
    await syncAudioOutputs(set, get);
    syncCoachSummary(set, get);
    const initializedState = get();
    syncPadFeedback(initializedState, 'A');
    syncPadFeedback(initializedState, 'B');
    midiController.syncDeckButtonFeedback('A', initializedState.deckA);
    midiController.syncDeckButtonFeedback('B', initializedState.deckB);
    midiController.syncMixerFeedback(initializedState.mixer);

    if (aiIntervalId === null) {
      aiIntervalId = window.setInterval(() => runCoach(set, get), 900);
    }
  },

  async activateAudio() {
    await audioEngine.init();
    await audioEngine.resume();
    await syncAudioOutputs(set, get);
  },

  setMode(mode) {
    aiCoach.setMode(mode);
    set((state) => ({
      mode,
      ai: {
        ...state.ai,
        learningGuide: mode === 'learning' ? state.ai.learningGuide : null,
        automationCue: null,
      },
    }));
    refreshLibraryRecommendations(set, get);
    syncCoachSummary(set, get);
  },

  setLibraryQuery(query) {
    set({ libraryQuery: query });
  },

  async addLibraryFiles(files) {
    const audioFiles = normalizeFiles(files);
    const existing = new Set(get().libraryTracks.map((track) => track.id));
    const newTracks: LibraryTrack[] = audioFiles
      .map((file): LibraryTrack => {
        const metadata = deriveMetadata(file.name);
        return {
          id: makeTrackId(file),
          source: 'local',
          file,
          name: file.name,
          title: metadata.title,
          artist: metadata.artist,
          size: file.size,
          artworkUrl: null,
          metadata: {},
          duration: null,
          bpm: null,
          key: null,
          analysisSource: null,
          beats: [],
          chroma: [],
          mfcc: [],
          loudness: null,
          analysisConfidence: null,
          audioLabels: [],
          audioLabelsStatus: 'idle',
          analyzed: false,
          loadedTo: [],
          styleProfile: null,
          mixRecommendation: null,
        };
      })
      .filter((track) => !existing.has(track.id));

    if (newTracks.length === 0) {
      return;
    }

    set((state) => ({
      libraryTracks: [...state.libraryTracks, ...newTracks].map(decorateTrack),
    }));

    await Promise.all(
      newTracks.map(async (track) => {
        const analysis = await audioEngine.inspectFile(track.file).catch(() => null);
        if (!analysis) {
          return;
        }
        set((state) => ({
          libraryTracks: state.libraryTracks.map((entry) =>
            entry.id === track.id
              ? {
                  ...entry,
                  duration: analysis.duration,
                  bpm: analysis.bpm,
                  key: analysis.key,
                  analysisSource: analysis.analysisSource,
                  beats: analysis.beats,
                  chroma: analysis.chroma,
                  mfcc: analysis.mfcc,
                  loudness: analysis.loudness,
                  analysisConfidence: analysis.confidence,
                  audioLabelsStatus: entry.audioLabelsStatus as LibraryTrack['audioLabelsStatus'],
                  analyzed: true,
                  styleProfile: inferStyleProfile(
                    toTrackProfile({
                      ...entry,
                      duration: analysis.duration,
                      bpm: analysis.bpm,
                      key: analysis.key,
                      audioLabels: entry.audioLabels,
                    }),
                  ),
                }
              : entry,
          ),
        }));
        refreshLibraryRecommendations(set, get);
      }),
    );
  },

  async loadTrackToDeck(trackId, deckId) {
    const track = get().libraryTracks.find((entry) => entry.id === trackId);
    if (!track) {
      return;
    }
    if (track.file) {
      await get().loadFile(deckId, track.file);
      return;
    }
  },

  async loadDraggedTrackToDeck(track, deckId) {
    if (track.source === 'local') {
      await get().loadTrackToDeck(track.trackId, deckId);
      return;
    }
    throw new Error('Only local audio files are supported in the track library.');
  },

  async loadFile(deckId, file) {
    set((state) => ({
      session: {
        ...state.session,
        loadingDeck: deckId,
      },
    }));

    try {
      const analysis = await audioEngine.loadFile(deckId, file);
      const trackId = makeTrackId(file);
      if (!get().libraryTracks.some((track) => track.id === trackId)) {
        await get().addLibraryFiles([file]);
      }
      const existingTrack = get().libraryTracks.find((track) => track.id === trackId);
      const incomingTrack: LibraryTrack = existingTrack ?? {
        id: trackId,
        source: 'local',
        file,
        name: file.name,
        title: deriveMetadata(file.name).title,
        artist: deriveMetadata(file.name).artist,
        size: file.size,
        artworkUrl: null,
        metadata: {},
        duration: analysis.duration,
        bpm: analysis.bpm,
        key: analysis.key,
        analysisSource: analysis.analysisSource,
        beats: analysis.beats,
        chroma: analysis.chroma,
        mfcc: analysis.mfcc,
        loudness: analysis.loudness,
        analysisConfidence: analysis.confidence,
        audioLabels: [],
        audioLabelsStatus: 'idle',
        analyzed: true,
        loadedTo: [deckId],
        styleProfile: null,
        mixRecommendation: null,
      };
      set((state) => ({
        libraryTracks: upsertLibraryTrack(state.libraryTracks, incomingTrack, deckId, analysis),
        session: {
          ...state.session,
          activeTrackIds: {
            ...state.session.activeTrackIds,
            [deckId]: trackId,
          },
        },
      }));
      aiCoach.registerTrackLoad({
        id: trackId,
        deckId,
        fileName: file.name,
        bpm: analysis.bpm,
        key: analysis.key,
        duration: analysis.duration,
      });
      refreshLibraryRecommendations(set, get);
      void maybeClassifyTrackAudio(set, get, file, trackId);
      void maybeNarrateLoadedTrack(set, get, deckId, trackId);
      syncCoachSummary(set, get);
    } finally {
      set((state) => ({
        session: {
          ...state.session,
          loadingDeck: null,
        },
      }));
    }
  },

  play(deckId) {
    audioEngine.play(deckId);
  },

  pause(deckId) {
    audioEngine.pause(deckId);
  },

  cueTap(deckId) {
    audioEngine.cueTap(deckId);
  },

  cuePress(deckId) {
    audioEngine.cuePress(deckId);
  },

  cueRelease(deckId) {
    audioEngine.cueRelease(deckId);
  },

  jumpToTrackStart(deckId) {
    audioEngine.jumpToTrackStart(deckId);
  },

  seekTo(deckId, time) {
    audioEngine.seekTo(deckId, time);
  },

  sync(deckId) {
    audioEngine.syncDeck(deckId);
  },

  setTempo(deckId, value) {
    const previousState = buildCoachState(get());
    audioEngine.setDeckTempo(deckId, value);
    const clampedTempo = clamp(value, -10, 10);
    const nextState = {
      ...previousState,
      [deckKey(deckId)]: {
        ...previousState[deckKey(deckId)],
        tempo: clampedTempo,
        playbackRate: 1 + clampedTempo / 100,
        syncEnabled: false,
      },
    };
    emitCoachEvents(previousState, nextState, { tempoDeck: deckId });
    syncCoachSummary(set, get);
  },

  setVolume(deckId, value) {
    audioEngine.setDeckVolume(deckId, value);
  },

  setEQ(deckId, band, value) {
    const previousState = buildCoachState(get());
    audioEngine.setDeckEQ(deckId, band, value);
    if (band === 'lo') {
      const nextState = {
        ...previousState,
        [deckKey(deckId)]: {
          ...previousState[deckKey(deckId)],
          eq: {
            ...previousState[deckKey(deckId)].eq,
            [band]: clamp(value, 0, 100),
          },
        },
      };
      emitCoachEvents(previousState, nextState, { eqDeck: deckId });
      syncCoachSummary(set, get);
    }
  },

  setCFX(deckId, value) {
    audioEngine.setDeckFilter(deckId, value);
  },

  setWaveformZoom(deckId, zoom) {
    audioEngine.setDeckWaveformZoom(deckId, zoom);
  },

  setWaveformOffset(deckId, offset) {
    audioEngine.setDeckWaveformOffset(deckId, offset);
  },

  toggleKeyLock(deckId) {
    audioEngine.setDeckKeyLock(deckId, !get()[deckKey(deckId)].keyLockEnabled);
  },

  toggleSlipMode(deckId) {
    audioEngine.setDeckSlipMode(deckId, !get()[deckKey(deckId)].slipMode);
  },

  toggleQuantize(deckId) {
    audioEngine.setDeckQuantize(deckId, !get()[deckKey(deckId)].quantizeEnabled);
  },

  setMasterDeck(deckId) {
    audioEngine.setMasterDeck(deckId);
  },

  setDeckFXType(deckId, type) {
    audioEngine.setDeckFXType(deckId, type);
  },

  setDeckFXWet(deckId, wet) {
    audioEngine.setDeckFXWet(deckId, wet);
  },

  setDeckFXBeatFraction(deckId, beatFraction) {
    audioEngine.setDeckFXBeatFraction(deckId, beatFraction);
  },

  activateDeckFX(deckId, hold = false) {
    audioEngine.activateDeckFX(deckId, hold);
  },

  deactivateDeckFX(deckId) {
    audioEngine.deactivateDeckFX(deckId);
  },

  resetCFX() {
    audioEngine.setDeckFilter('A', 50);
    audioEngine.setDeckFilter('B', 50);
  },

  updateCrossfader(value) {
    const previousState = buildCoachState(get());
    audioEngine.setCrossfader(value);
    const nextState = {
      ...previousState,
      mixer: {
        ...previousState.mixer,
        crossfader: clamp(value, 0, 100),
      },
    };
    emitCoachEvents(previousState, nextState, { crossfader: true });
    syncCoachSummary(set, get);
  },

  setMasterLevel(value) {
    audioEngine.setMasterGain(value);
  },

  toggleSmartFader() {
    const nextValue = !get().mixer.smartFader;
    audioEngine.setSmartFader(nextValue);
  },

  toggleHeadphoneCue(target) {
    const current = get();
    if (target === 'master') {
      const nextMaster = !current.mixer.cueMaster;
      audioEngine.setHeadphoneCueMaster(nextMaster);
      audioEngine.enableCueMonitor(nextMaster || current.deckA.cueEnabled || current.deckB.cueEnabled).catch(() => undefined);
      return;
    }
    audioEngine.toggleHeadphoneCue(target);
    const nextCueA = target === 'A' ? !current.deckA.cueEnabled : current.deckA.cueEnabled;
    const nextCueB = target === 'B' ? !current.deckB.cueEnabled : current.deckB.cueEnabled;
    audioEngine.enableCueMonitor(nextCueA || nextCueB || current.mixer.cueMaster).catch(() => undefined);
  },

  setHeadphoneLevel(value) {
    audioEngine.setHeadphoneLevel(value);
  },

  setHeadphoneMix(value) {
    audioEngine.setHeadphoneMix(value);
  },

  async refreshAudioOutputs() {
    await audioEngine.init();
    await audioEngine.resume();
    await syncAudioOutputs(set, get);
  },

  async setMasterOutputDevice(deviceId) {
    await audioEngine.init();
    await audioEngine.resume();
    const applied = await audioEngine.setMasterSink(deviceId);
    const nextDeviceId = applied ? deviceId : 'default';
    set((state) => ({
      audio: {
        ...state.audio,
        masterDeviceId: nextDeviceId,
      },
    }));
    if (!applied && deviceId !== 'default') {
      await audioEngine.setMasterSink('default').catch(() => undefined);
    }
  },

  async setCueOutputDevice(deviceId) {
    await audioEngine.init();
    await audioEngine.resume();
    const applied = await audioEngine.setHeadphoneSink(deviceId);
    const nextDeviceId = applied ? deviceId : 'default';
    set((state) => ({
      audio: {
        ...state.audio,
        cueDeviceId: nextDeviceId,
      },
    }));
    if (!applied && deviceId !== 'default') {
      await audioEngine.setHeadphoneSink('default').catch(() => undefined);
    }
  },

  setPadMode(deckId, mode, source = 'ui') {
    const action: SetPadModeAction = {
      type: 'SET_PAD_MODE',
      deckId,
      mode,
      source,
    };
    logDebug(get().midi.debug, 'MODE CHANGE:', action.deckId, action.mode);
    audioEngine.setPadMode(action.deckId, action.mode);
    clearPadModePreviewTimer(deckId);
    clearPadModeSelectionTimer(deckId);
    set((state) => ({
      internal: {
        ...state.internal,
        padModeSelecting: { ...state.internal.padModeSelecting, [deckId]: false },
        padModePreview: { ...state.internal.padModePreview, [deckId]: true },
      },
    }));
    syncPadFeedback(get(), deckId);
    if (action.source === 'ui' || action.source === 'midi') {
      padModePreviewTimers[deckId] = window.setTimeout(() => {
        set((state) => ({
          internal: {
            ...state.internal,
            padModePreview: { ...state.internal.padModePreview, [deckId]: false },
          },
        }));
        syncPadFeedback(get(), deckId);
      }, 900);
    }
  },

  enterPadModeSelection(deckId, timeoutMs = 4000) {
    clearPadModePreviewTimer(deckId);
    clearPadModeSelectionTimer(deckId);
    set((state) => ({
      internal: {
        ...state.internal,
        padModeSelecting: { ...state.internal.padModeSelecting, [deckId]: true },
        padModePreview: { ...state.internal.padModePreview, [deckId]: false },
      },
    }));
    syncPadFeedback(get(), deckId);
    if (timeoutMs > 0) {
      padModeSelectionTimers[deckId] = window.setTimeout(() => {
        get().exitPadModeSelection(deckId);
      }, timeoutMs);
    }
  },

  exitPadModeSelection(deckId) {
    clearPadModeSelectionTimer(deckId);
    set((state) => ({
      internal: {
        ...state.internal,
        padModeSelecting: { ...state.internal.padModeSelecting, [deckId]: false },
      },
    }));
    syncPadFeedback(get(), deckId);
  },

  triggerPad(deckId, pad, shifted, pressed = true, source = 'ui') {
    const action: PadPressAction = {
      type: 'PAD_PRESS',
      deckId,
      padIndex: pad - 1,
      pressed,
      velocity: pressed ? 1 : 0,
      shifted,
      source,
    };
    const state = get();
    const deck = state[deckKey(deckId)];
    const padNumber = action.padIndex + 1;
    logDebug(state.midi.debug, 'PAD:', action.deckId, deck.padMode, action.padIndex);
    audioEngine.setPadPressed(deckId, padNumber, action.pressed);

    if (!action.pressed) {
      if (deck.padMode === 'padfx') {
        audioEngine.releasePadFx(deckId);
      }
      return;
    }

    if (state.internal.padModeSelecting[deckId]) {
      const selectedMode = getPadSelectionMode(padNumber);
      if (selectedMode) {
        logDebug(state.midi.debug, 'ACTION FIRED');
        state.setPadMode(deckId, selectedMode, action.source);
      } else {
        state.exitPadModeSelection(deckId);
      }
      return;
    }

    const currentDeck = get()[deckKey(deckId)];
    if (!currentDeck.loaded) {
      return;
    }
    logDebug(state.midi.debug, 'PAD MODE:', currentDeck.padMode);

    if (currentDeck.padMode === 'hotcue') {
      logDebug(state.midi.debug, 'ACTION FIRED');
      if (action.shifted) {
        audioEngine.clearHotCue(deckId, action.padIndex);
      } else if (currentDeck.hotCues[action.padIndex] === null) {
        audioEngine.setHotCue(deckId, action.padIndex);
        audioEngine.pulsePad(deckId, padNumber);
      } else {
        audioEngine.jumpHotCue(deckId, action.padIndex);
        audioEngine.pulsePad(deckId, padNumber);
      }
      return;
    }

    if (currentDeck.padMode === 'beatloop') {
      logDebug(state.midi.debug, 'ACTION FIRED');
      const beats = PAD_LOOP_BEATS[action.padIndex];
      if (!beats) {
        return;
      }
      const activeLoop = currentDeck.loop.active && Math.abs(currentDeck.loop.beats - beats) < 0.0001;
      if (action.shifted || activeLoop) {
        audioEngine.clearLoop(deckId);
        return;
      }

      const bpm = (currentDeck.manualBpm ?? currentDeck.bpm) * currentDeck.playbackRate || 120;
      const seconds = (60 / bpm) * beats;
      const start = currentDeck.currentTime;
      audioEngine.setLoop(deckId, start, Math.min(currentDeck.duration, start + seconds), beats);
      return;
    }

    if (currentDeck.padMode === 'padfx') {
      logDebug(state.midi.debug, 'ACTION FIRED');
      if (!PAD_FX_SLOTS[action.padIndex]) {
        return;
      }
      audioEngine.engagePadFx(deckId, padNumber);
      return;
    }

    logDebug(state.midi.debug, 'ACTION FIRED');
    const bpm = (currentDeck.manualBpm ?? currentDeck.bpm) * currentDeck.playbackRate || 120;
    const duration = Math.max(0.25, Math.min(2, (60 / bpm) * 2));
    if (action.shifted) {
      audioEngine.loadSamplerSlotFromDeck(deckId, action.padIndex, currentDeck.currentTime, duration);
      audioEngine.pulsePad(deckId, padNumber);
      return;
    }
    if (!audioEngine.playSamplerSlot(deckId, action.padIndex)) {
      audioEngine.loadSamplerSlotFromDeck(deckId, action.padIndex, currentDeck.currentTime, duration);
      audioEngine.playSamplerSlot(deckId, action.padIndex);
    }
    audioEngine.pulsePad(deckId, padNumber);
  },

  nudge(deckId, direction) {
    audioEngine.nudge(deckId, direction);
  },

  scratch(deckId, delta, mode = 'scratch') {
    audioEngine.scratch(deckId, delta, mode);
  },

  rotateJog(deckId, delta) {
    audioEngine.rotateJog(deckId, delta);
  },

  touchJog(deckId, touched) {
    audioEngine.touchJog(deckId, touched);
  },

  async toggleRecording() {
    await audioEngine.init();
    await audioEngine.resume();
    const current = get();
    if (mediaRecorder && mediaRecorder.state === 'recording') {
      mediaRecorder.stop();
      return;
    }

    const stream = audioEngine.getRecordingStream();
    if (!stream) {
      return;
    }

    const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
      ? 'audio/webm;codecs=opus'
      : undefined;
    mediaRecorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
    recordingChunks = [];
    aiCoach.setRecordingInsights({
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
    });
    syncCoachSummary(set, get);
    set((state) => ({
      session: {
        ...state.session,
        recordingBlob: null,
      },
    }));

    mediaRecorder.ondataavailable = (event) => {
      if (event.data.size > 0) {
        recordingChunks.push(event.data);
      }
    };

    mediaRecorder.onstop = () => {
      const blob = new Blob(recordingChunks, { type: mediaRecorder?.mimeType || 'audio/webm' });
      if (recordingUrl) {
        URL.revokeObjectURL(recordingUrl);
      }
      recordingUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = recordingUrl;
      link.download = `dj-mentor-mix-${new Date().toISOString().replace(/[:.]/g, '-')}.webm`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      aiCoach.updateRecording(false, link.download);
      set((state) => ({
        session: {
          ...state.session,
          recordingBlob: blob,
        },
      }));
      syncCoachSummary(set, get);
      set((state) => ({
        session: {
          ...state.session,
          isRecording: false,
        },
      }));
      void maybeGenerateRecordingInsights(set, get);
    };

    mediaRecorder.start();
    aiCoach.updateRecording(true);
    syncCoachSummary(set, get);
    set({
      session: {
        ...current.session,
        isRecording: true,
      },
    });
  },

  executeTransition(plan = null) {
    const start = get().mixer.crossfader;
    const target = start <= 50 ? 100 : 0;
    const referenceDeckId = plan?.referenceDeckId ?? (start <= 50 ? 'A' : 'B');
    const incomingDeckId = plan?.incomingDeckId ?? (referenceDeckId === 'A' ? 'B' : 'A');
    const outgoingDeckId = referenceDeckId;
    const totalSteps = plan?.noiseRecipe?.family === 'wash' ? 30 : plan?.noiseRecipe?.family === 'stutter' ? 18 : 24;
    const intervalMs = plan?.noiseRecipe?.family === 'wash' ? 100 : plan?.noiseRecipe?.family === 'stutter' ? 85 : 110;
    const easeOut = (t: number) => 1 - Math.pow(1 - t, 2.2);
    if (plan?.noiseRecipe) {
      const fxType = plan.noiseRecipe.family === 'wash'
        ? 'reverb'
        : plan.noiseRecipe.family === 'stutter'
          ? 'stutter'
          : plan.noiseRecipe.family === 'riser'
            ? 'sweep'
            : 'echo';
      audioEngine.setDeckFXType(incomingDeckId, fxType);
      audioEngine.setDeckFXWet(incomingDeckId, clamp(plan.noiseRecipe.gain * 2.8, 0.16, 0.72));
      audioEngine.setDeckFXType(outgoingDeckId, plan.lowClash ? 'echo' : 'filter');
      audioEngine.setDeckFXWet(outgoingDeckId, clamp(plan.noiseRecipe.gain * 1.9, 0.12, 0.48));
    }

    let progress = 0;
    const interval = window.setInterval(() => {
      progress += 1;
      const eased = easeOut(Math.min(1, progress / totalSteps));
      const nextCrossfader = start + (target - start) * eased;
      const outgoingVolume = clamp(1 - eased * 0.68, 0.18, 1);
      const incomingVolume = clamp(0.18 + eased * 0.82, 0.18, 1);
      const outgoingLow = clamp(62 - eased * 34, 18, 72);
      const incomingLow = clamp(24 + Math.max(0, eased - 0.45) * 54, 18, 70);
      const outgoingHigh = clamp(48 + Math.max(0, 0.5 - eased) * 18, 34, 68);
      const incomingHigh = clamp(38 + eased * 16, 28, 70);

      audioEngine.setCrossfader(nextCrossfader);
      audioEngine.setDeckVolume(outgoingDeckId, outgoingVolume);
      audioEngine.setDeckVolume(incomingDeckId, incomingVolume);
      audioEngine.setDeckEQ(outgoingDeckId, 'lo', outgoingLow);
      audioEngine.setDeckEQ(incomingDeckId, 'lo', incomingLow);
      audioEngine.setDeckEQ(outgoingDeckId, 'hi', outgoingHigh);
      audioEngine.setDeckEQ(incomingDeckId, 'hi', incomingHigh);
      audioEngine.setDeckEQ(outgoingDeckId, 'mid', clamp(54 - eased * 8, 38, 58));
      audioEngine.setDeckEQ(incomingDeckId, 'mid', clamp(46 + eased * 8, 42, 60));

      if (progress >= totalSteps) {
        window.clearInterval(interval);
        audioEngine.setDeckVolume(outgoingDeckId, clamp(outgoingVolume * 0.92, 0.15, 1));
        audioEngine.setDeckVolume(incomingDeckId, clamp(incomingVolume, 0.2, 1));
      }
    }, intervalMs);
  },

  toggleMidiDebug() {
    const nextDebug = !get().midi.debug;
    midiController.setDebug(nextDebug);
    if (!nextDebug) {
      clearMidiDebugQueue();
    }
    set((state) => ({
      midi: {
        ...state.midi,
        debug: nextDebug,
        debugLog: nextDebug ? state.midi.debugLog : [],
        lastMessage: nextDebug ? state.midi.lastMessage : null,
        statusMessage: state.midi.statusMessage,
      },
    }));
  },

  async refreshMidiDevices() {
    const connected = await midiController.refresh();
    set((state) => ({
      midi: {
        ...state.midi,
        connected,
        deviceName: midiController.deviceName,
        inputs: midiController.getConnectedInputs(),
        statusMessage: connected ? `Connected to ${midiController.deviceName || 'MIDI device'}` : 'Searching for MIDI devices...',
      },
    }));
    return connected;
  },

  async initializeAIProvider() {
    const state = get();
    let resolvedMode: AIProviderMode = 'rules';
    try {
      resolvedMode = await initProvider({
        openaiKey: state.ai.llm.allowHuggingFaceFallback ? state.ai.llm.openaiKey : undefined,
        ollamaModel: state.ai.llm.ollamaModel,
      });
    } catch {
      resolvedMode = 'rules';
    }

    set((current) => ({
      ai: {
        ...current.ai,
        llm: {
          ...current.ai.llm,
          providerMode: resolvedMode,
        },
      },
    }));

    return resolvedMode;
  },

  setLLMEnabled(enabled) {
    set((state) => ({
      ai: {
        ...state.ai,
        decision: enabled ? state.ai.decision : null,
        pendingActions: enabled ? state.ai.pendingActions : [],
        lastExecutedActions: enabled ? state.ai.lastExecutedActions : [],
        llm: {
          ...state.ai.llm,
          enabled,
          status: state.ai.llm.status,
        },
      },
    }));
  },

  setAllowHuggingFaceFallback(enabled) {
    set((state) => ({
      ai: {
        ...state.ai,
        llm: {
          ...state.ai.llm,
          allowHuggingFaceFallback: enabled,
        },
      },
    }));
    void get().initializeAIProvider();
  },

  async setOpenAIKey(key) {
    set((state) => ({
      ai: {
        ...state.ai,
        llm: {
          ...state.ai.llm,
          openaiKey: key,
        },
      },
    }));

    if (key.trim().length === 0 || key.trim().startsWith('sk-')) {
      await get().initializeAIProvider();
    }
  },

  async setOllamaModel(model) {
    set((state) => ({
      ai: {
        ...state.ai,
        llm: {
          ...state.ai.llm,
          ollamaModel: model.trim() || 'mistral',
        },
      },
    }));
    await get().initializeAIProvider();
  },

  executeAIPendingActions() {
    const actions = get().ai.pendingActions;
    if (!actions.length) {
      return;
    }
    void executeAIDecisionActions(actions, get, {
      delayBetweenMs: 200,
      onActionStart: (action) => {
        set((current) => ({
          ai: {
            ...current.ai,
            automationCue: buildAutomationCue(action),
          },
        }));
      },
    }).then((results) => {
      set((current) => ({
        ai: {
          ...current.ai,
          pendingActions: [],
          lastExecutedActions: results.slice(-10),
          automationCue: null,
        },
      }));
    });
  },

  clearAIPendingActions() {
    set((state) => ({
      ai: {
        ...state.ai,
        pendingActions: [],
      },
    }));
  },

  setOnboarding(data) {
    const normalized = data ? normalizeOnboardingData(data) : null;
    persistOnboarding(normalized);
    set({
      onboarding: normalized,
    });
  },

  updateLessonProgress(lessonId, updater) {
    const state = get();
    const currentProgress =
      state.lessonProgress.find((entry) => entry.lessonId === lessonId) ??
      syncLessonProgress(LESSON_LIBRARY, []).find((entry) => entry.lessonId === lessonId);

    if (!currentProgress) {
      return;
    }

    const updatedEntry = updater({ ...currentProgress, lessonId });
    const mergedProgress = syncLessonProgress(
      LESSON_LIBRARY,
      state.lessonProgress.map((entry) => (entry.lessonId === lessonId ? { ...updatedEntry, lessonId } : entry)),
    );
    const persistedEntry = mergedProgress.find((entry) => entry.lessonId === lessonId) ?? currentProgress;
    const xpDelta = Math.max(0, persistedEntry.xpEarned - currentProgress.xpEarned);

    let nextGamification = state.gamification;
    if (xpDelta > 0) {
      const levelInfo = getLevelFromXP(state.gamification.totalXP + xpDelta);
      const lessonXPEvent: XPEvent = {
        id: `lesson:${lessonId}:${Date.now()}`,
        type: 'session_complete',
        xp: xpDelta,
        label: 'Lesson Progress',
        emoji: '🎓',
        earnedAt: Date.now(),
      };
      nextGamification = {
        ...state.gamification,
        totalXP: state.gamification.totalXP + xpDelta,
        sessionXP: state.gamification.sessionXP + xpDelta,
        level: levelInfo.level,
        levelTitle: levelInfo.title,
        nextLevelXP: levelInfo.nextLevelXP,
        recentXPEvents: [lessonXPEvent, ...state.gamification.recentXPEvents].slice(0, 5),
      };
      persistGamification(nextGamification.totalXP, nextGamification.unlockedBadges);
    }

    persistLessonProgress(mergedProgress);
    set({
      lessonProgress: mergedProgress,
      gamification: nextGamification,
    });
  },

  startLessonSession(lessonId, taskId, criteria) {
    get().resetSession();
    set((state) => ({
      mode: 'learning',
      lessonMode: {
        active: true,
        lessonId,
        taskId,
        criteria,
        startedAt: Date.now(),
      },
      ai: {
        ...state.ai,
        decision: null,
        pendingActions: [],
        lastExecutedActions: [],
      },
    }));
  },

  endLessonSession() {
    set((state) => ({
      lessonMode: {
        ...state.lessonMode,
        active: false,
        lessonId: null,
        taskId: null,
        criteria: null,
        startedAt: null,
      },
    }));
  },

  setAudienceContext(context) {
    const normalized = context ? normalizeAudienceContext(context) : null;
    persistAudienceContext(normalized);
    set({
      audienceContext: normalized,
    });
  },

  toggleChat() {
    set((state) => {
      const nextOpen = !state.chat.isOpen;
      return {
        chat: {
          ...state.chat,
          isOpen: nextOpen,
          hasUnread: nextOpen ? false : state.chat.hasUnread,
        },
      };
    });
  },

  async sendChatMessage(message) {
    const trimmed = message.trim();
    if (!trimmed) {
      return;
    }

    const state = get();
    if (state.chat.isSending) {
      return;
    }

    const userMessage = {
      id: `user-${Date.now()}`,
      role: 'user' as const,
      content: trimmed,
      timestamp: Date.now(),
    };
    const history = state.chat.messages.map(({ role, content, timestamp }) => ({ role, content, timestamp }));
    const systemPrompt = buildChatSystemPrompt(state);

    set((current) => ({
      chat: {
        ...current.chat,
        isSending: true,
        hasUnread: false,
        messages: [...current.chat.messages, userMessage],
      },
    }));

    try {
      const response = await getChatResponse(trimmed, systemPrompt, history);
      const assistantMessage = {
        id: `assistant-${Date.now()}`,
        role: 'assistant' as const,
        content: response,
        timestamp: Date.now(),
      };

      set((current) => ({
        chat: {
          ...current.chat,
          isSending: false,
          hasUnread: current.chat.isOpen ? false : true,
          messages: [...current.chat.messages, assistantMessage],
        },
      }));
    } catch {
      const assistantMessage = {
        id: `assistant-${Date.now()}`,
        role: 'assistant' as const,
        content: 'Taking too long, try again',
        timestamp: Date.now(),
      };
      set((current) => ({
        chat: {
          ...current.chat,
          isSending: false,
          hasUnread: current.chat.isOpen ? false : true,
          messages: [...current.chat.messages, assistantMessage],
        },
      }));
    }
  },

  async generateReviewSummary() {
    if (llmSummaryInFlight) {
      return;
    }

    const current = get();
    if (!hasMeaningfulSessionReviewData(current.ai.reviewSummary)) {
      return;
    }
    const sessionData = buildSessionCoachData(current.ai.reviewSummary, current.gamification);
    if (!current.ai.llm.enabled) {
      const fallback = getRuleCoachMessage(sessionData);
      aiCoach.setAISummary(JSON.stringify(fallback), 'rule');
      syncCoachSummary(set, get);
      markLLMState(set, (llm) => ({
        ...llm,
        status: 'idle',
        lastTipSource: 'rule',
        lastTipAt: Date.now(),
      }));
      return;
    }

    llmSummaryInFlight = true;
    markLLMState(set, (llm) => ({
      ...llm,
      status: 'generating-summary',
    }));

    try {
      const nextState = get();
      const result = await getCoachMessage(buildSessionCoachData(nextState.ai.reviewSummary, nextState.gamification));
      const source = getProviderSource(getCurrentProviderMode());
      aiCoach.setAISummary(JSON.stringify(result), source);
      syncCoachSummary(set, get);
      markLLMState(set, (llm) => ({
        ...llm,
        status: 'idle',
        lastTipSource: source,
        lastTipAt: Date.now(),
        providerMode: getCurrentProviderMode(),
      }));
    } catch {
      const fallback = getRuleCoachMessage(buildSessionCoachData(get().ai.reviewSummary, get().gamification));
      aiCoach.setAISummary(JSON.stringify(fallback), 'rule');
      syncCoachSummary(set, get);
      markLLMState(set, (llm) => ({
        ...llm,
        status: 'error',
        lastTipSource: 'rule',
        lastTipAt: Date.now(),
      }));
    } finally {
      llmSummaryInFlight = false;
    }
  },

  async generateRecordingInsights() {
    await maybeGenerateRecordingInsights(set, get);
  },

  resetSession() {
    const current = get();
    aiCoach.resetSession(current.mode);
    llmSummaryInFlight = false;
    mixDecisionInFlight = false;
    assistLoadInFlight = false;
    assistTransitionInFlight = false;
    if (assistTransitionTimer !== null) {
      window.clearTimeout(assistTransitionTimer);
      assistTransitionTimer = null;
    }
    lastAssistLoadKey = '';
    lastAssistNarrationKey = '';
    lastAssistBringInKey = '';
    lastMixDecisionAt = 0;
    previousMixDecisionCrossfader = 0.5;
    lastScheduledAssistTransitionKey = '';
    lastLearningGuideSignature = '';
    lastAutomationCueSignature = '';
    lastProcessedGamificationTimelineLength = 1;
    sessionCompleteAwarded = false;
    noClashStreakAwarded = false;
    const nextState = buildInitialState();
    nextState.mode = current.mode;
    nextState.ai.llm = {
      ...current.ai.llm,
      status: 'idle',
    };
    nextState.ai.decision = null;
    set(nextState);
  },
}));
