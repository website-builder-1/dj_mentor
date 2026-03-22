import { beforeEach, describe, expect, it, vi } from 'vitest';

const inspectFile = vi.fn();
const loadFile = vi.fn();
const loadArrayBuffer = vi.fn();
const getCoachMessageMock = vi.fn();
const getRuleCoachMessageMock = vi.fn(() => ({ type: 'tip', message: 'Rule summary' }));
const getMixDecisionMock = vi.fn();
const initProviderMock = vi.fn(async () => 'rules');
const getCurrentProviderModeMock = vi.fn(() => 'rules');
const classifyAudioMock = vi.fn();
const transcribeAudioMock = vi.fn();
const getAICompatibilityReportMock = vi.fn(() => ({
  huggingFaceTokenConfigured: false,
  huggingFaceProxyConfigured: false,
  ollamaConfigured: true,
  textModel: 'mistralai/Mistral-7B-Instruct-v0.3',
  audioAsrModel: 'openai/whisper-large-v3-turbo',
  audioClassificationModel: 'MIT/ast-finetuned-audioset-10-10-0.4593',
}));
const buildTransitionPlanMock = vi.hoisted(() => vi.fn(() => null));

vi.mock('@/lib/audioEngine', () => {
  const createDefaultDeckState = () => ({
    loaded: false,
    playing: false,
    currentTime: 0,
    duration: 0,
    bpm: 120,
    manualBpm: null,
    key: '-',
    tempo: 0,
    playbackRate: 1,
    cuePoint: 0,
    volume: 0.85,
    eq: { hi: 50, mid: 50, lo: 50, gain: 100 },
    filter: { type: 'off', frequency: 1200, resonance: 0.707, knob: 50 },
    loop: { active: false, start: 0, end: 0, beats: 0 },
    waveformPeaks: null,
    waveformBands: null,
    audioBuffer: null,
    fileName: '',
    hotCues: Array.from({ length: 8 }, () => null),
    padMode: 'hotcue',
    pads: Array.from({ length: 8 }, (_, index) => ({ index, active: false, filled: false, label: `${index + 1}`, ledState: 'off', value: null })),
    activePads: [],
    jogAngle: 0,
    jogTouched: false,
    cueEnabled: false,
    beatPhase: 0,
    waveformPosition: 0,
    waveformZoom: 1,
    waveformOffset: 0,
    keyLockEnabled: false,
    slipMode: false,
    quantizeEnabled: true,
    syncEnabled: false,
    masterDeck: false,
    fx: { active: false, type: 'none', wet: 0.35, beatFraction: 0.5, filterType: 'off', hold: false },
    sampler: Array.from({ length: 8 }, (_, index) => ({
      loaded: false,
      playing: false,
      playbackMode: 'one-shot',
      start: 0,
      duration: 0.5,
      volume: 0.8,
      rate: 1,
      name: `Slot ${index + 1}`,
    })),
  });

  const createDefaultMixerState = () => ({
    crossfader: 50,
    masterGain: 0.9,
    headphoneLevel: 0.75,
    headphoneMix: 0,
    smartFader: false,
    cueMaster: false,
    masterDeck: 'A',
    cfxA: 50,
    cfxB: 50,
    curve: 50,
    levels: { levelA: 0, levelB: 0, master: 0, cue: 0, peakA: 0, peakB: 0, masterPeak: 0, cuePeak: 0 },
  });

  return {
    createDefaultDeckState,
    createDefaultMixerState,
    audioEngine: {
      inspectFile,
      loadFile,
      loadArrayBuffer,
      onDeckUpdate: vi.fn(),
      onMixerUpdate: vi.fn(),
      init: vi.fn().mockResolvedValue(undefined),
      resume: vi.fn().mockResolvedValue(undefined),
      play: vi.fn(),
      pause: vi.fn(),
      cueTap: vi.fn(),
      cuePress: vi.fn(),
      cueRelease: vi.fn(),
      jumpToTrackStart: vi.fn(),
      seekTo: vi.fn(),
      syncDeck: vi.fn(),
      setDeckTempo: vi.fn(),
      setDeckVolume: vi.fn(),
      setDeckEQ: vi.fn(),
      setDeckFilter: vi.fn(),
      setDeckWaveformZoom: vi.fn(),
      setDeckWaveformOffset: vi.fn(),
      setDeckKeyLock: vi.fn(),
      setDeckSlipMode: vi.fn(),
      setDeckQuantize: vi.fn(),
      setMasterDeck: vi.fn(),
      setDeckFXType: vi.fn(),
      setDeckFXWet: vi.fn(),
      setDeckFXBeatFraction: vi.fn(),
      activateDeckFX: vi.fn(),
      deactivateDeckFX: vi.fn(),
      setCrossfader: vi.fn(),
      setMasterGain: vi.fn(),
      setSmartFader: vi.fn(),
      setHeadphoneCueMaster: vi.fn(),
      enableCueMonitor: vi.fn().mockResolvedValue(undefined),
      toggleHeadphoneCue: vi.fn(),
      setHeadphoneLevel: vi.fn(),
      setHeadphoneMix: vi.fn(),
      setPadMode: vi.fn(),
      setPadPressed: vi.fn(),
      releasePadFx: vi.fn(),
      clearHotCue: vi.fn(),
      setHotCue: vi.fn(),
      jumpHotCue: vi.fn(),
      clearLoop: vi.fn(),
      setLoop: vi.fn(),
      engagePadFx: vi.fn(),
      playTransitionNoise: vi.fn(),
      loadSamplerSlotFromDeck: vi.fn(),
      playSamplerSlot: vi.fn(),
      pulsePad: vi.fn(),
      nudge: vi.fn(),
      scratch: vi.fn(),
      rotateJog: vi.fn(),
      touchJog: vi.fn(),
      getRecordingStream: vi.fn().mockReturnValue(null),
    },
  };
});

vi.mock('@/lib/aiTransitionEngine', () => ({
  buildTransitionPlan: buildTransitionPlanMock,
}));

const coachSummary = {
  scoreTimeline: [{ timestamp: 1, score: 60, delta: 0, eventType: 'session_start', note: 'Session ready' }],
  mistakeCounts: [],
  successfulTransitions: 0,
  trackHistory: [],
  modeUsed: 'learning' as const,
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

const meaningfulReviewSummary = {
  scoreTimeline: [
    { timestamp: 1, score: 60, delta: 0, eventType: 'session_start' as const, note: 'Session ready' },
    { timestamp: 2, score: 63, delta: 3, eventType: 'phrase_match' as const, note: 'Phrase timing locked in.' },
    { timestamp: 3, score: 66, delta: 3, eventType: 'crossfader_move' as const, note: 'Transition landed cleanly.' },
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
      deckId: 'A' as const,
      fileName: 'Artist - Intro Tool.mp3',
      loadedAt: 1,
      bpm: 124,
      key: 'Am',
      duration: 180,
    },
  ],
  modeUsed: 'assist' as const,
  currentStreak: 1,
  bestStreak: 2,
  recordingMeta: {
    active: false,
    startedAt: 1,
    stoppedAt: 2,
    durationMs: 180000,
    fileName: 'dj-mentor-mix.webm',
  },
  recordingInsights: {
    transcript: {
      text: null,
      source: null,
      model: null,
      generatedAt: null,
      status: 'idle' as const,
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

const registerTrackLoad = vi.fn();
const addExternalFeedback = vi.fn();
const setAISummary = vi.fn();
const setRecordingInsightsMock = vi.fn((insights) => {
  coachSummary.recordingInsights = {
    transcript: {
      ...coachSummary.recordingInsights.transcript,
      ...(insights.transcript ?? {}),
    },
    labels: insights.labels ?? coachSummary.recordingInsights.labels,
    classificationModel: insights.classificationModel ?? coachSummary.recordingInsights.classificationModel,
    classificationGeneratedAt:
      insights.classificationGeneratedAt ?? coachSummary.recordingInsights.classificationGeneratedAt,
  };
});

vi.mock('@/lib/aiCoach', () => ({
  aiCoach: {
    getPerformanceData: vi.fn(() => ({ score: 60, trend: 'stable', history: [60], streak: 0, bestStreak: 0 })),
    getSessionSummary: vi.fn(() => coachSummary),
    analyze: vi.fn(() => ({ actions: [], overlays: [] })),
    getEnergy: vi.fn(() => 0),
    generateTransitionSuggestion: vi.fn(() => null),
    onFeedback: vi.fn(),
    onScoreUpdate: vi.fn(),
    setMode: vi.fn(),
    registerTrackLoad,
    addExternalFeedback,
    setAISummary,
    setRecordingInsights: setRecordingInsightsMock,
    updateRecording: vi.fn(),
    recordEvent: vi.fn(),
    resetSession: vi.fn(),
  },
}));

vi.mock('@/lib/ddjFlx2Mapping', () => ({
  resolveDdJFlx2PadInput: vi.fn(() => null),
}));

vi.mock('@/lib/huggingFaceAudioService', () => ({
  getAICompatibilityReport: getAICompatibilityReportMock,
  classifyAudioWithHuggingFace: classifyAudioMock,
  transcribeAudioWithHuggingFace: transcribeAudioMock,
}));

vi.mock('@/lib/aiProviderService', () => ({
  getCoachMessage: getCoachMessageMock,
  getRuleCoachMessage: getRuleCoachMessageMock,
  getMixDecision: getMixDecisionMock,
  initProvider: initProviderMock,
  getCurrentProviderMode: getCurrentProviderModeMock,
  getProviderSource: vi.fn((mode: string) => (mode === 'ollama' ? 'llm-local' : mode === 'openai' ? 'llm-openai' : 'rule')),
  setOpenAIKey: vi.fn(),
  setOllamaModel: vi.fn(),
}));

vi.mock('@/lib/midiController', () => ({
  midiController: {
    init: vi.fn().mockResolvedValue(false),
    deviceName: '',
    getConnectedInputs: vi.fn(() => []),
    syncDeckPadFeedback: vi.fn(),
    syncDeckButtonFeedback: vi.fn(),
    syncMixerFeedback: vi.fn(),
    onRawMessage: vi.fn(),
    onConnection: vi.fn(),
    onMappedControl: vi.fn(),
    refresh: vi.fn().mockResolvedValue(false),
    setDebug: vi.fn(),
  },
}));

describe('useDjSessionStore', () => {
  beforeEach(async () => {
    coachSummary.trackHistory = [];
    coachSummary.feedbackTimeline = [];
    coachSummary.mistakeCounts = [];
    coachSummary.successfulTransitions = 0;
    coachSummary.recordingInsights = {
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
    };
    coachSummary.aiSummary = {
      text: null,
      source: null,
      generatedAt: null,
    };
    inspectFile.mockReset();
    loadFile.mockReset();
    loadArrayBuffer.mockReset();
    registerTrackLoad.mockReset();
    addExternalFeedback.mockReset();
    setAISummary.mockReset();
    setRecordingInsightsMock.mockClear();
    getCoachMessageMock.mockReset();
    getCoachMessageMock.mockResolvedValue({ type: 'tip', message: 'LLM summary' });
    getRuleCoachMessageMock.mockClear();
    getMixDecisionMock.mockReset();
    initProviderMock.mockClear();
    getCurrentProviderModeMock.mockReset();
    getCurrentProviderModeMock.mockReturnValue('rules');
    classifyAudioMock.mockReset();
    transcribeAudioMock.mockReset();
    getAICompatibilityReportMock.mockReset();
    buildTransitionPlanMock.mockReset();
    buildTransitionPlanMock.mockReturnValue(null);
    getAICompatibilityReportMock.mockReturnValue({
      huggingFaceTokenConfigured: false,
      huggingFaceProxyConfigured: false,
      ollamaConfigured: true,
      textModel: 'mistralai/Mistral-7B-Instruct-v0.3',
      audioAsrModel: 'openai/whisper-large-v3-turbo',
      audioClassificationModel: 'MIT/ast-finetuned-audioset-10-10-0.4593',
    });
    vi.resetModules();
  });

  it('adds a track to the library and records deck load history', async () => {
    inspectFile.mockResolvedValue({
      duration: 187,
      bpm: 124,
      key: 'Am',
      analysisSource: 'fallback',
      beats: [],
      chroma: [],
      mfcc: [],
      loudness: null,
      confidence: null,
    });
    loadFile.mockResolvedValue({
      duration: 187,
      bpm: 124,
      key: 'Am',
      analysisSource: 'fallback',
      beats: [],
      chroma: [],
      mfcc: [],
      loudness: null,
      confidence: null,
    });

    const { useDjSessionStore } = await import('@/store/useDjSessionStore');
    useDjSessionStore.getState().resetSession();

    const file = new File(['demo'], 'Artist - Peak Time.mp3', {
      type: 'audio/mp3',
      lastModified: 1700000000000,
    });

    await useDjSessionStore.getState().addLibraryFiles([file]);
    const trackId = `${file.name}:${file.size}:${file.lastModified}`;

    expect(useDjSessionStore.getState().libraryTracks).toEqual([
      expect.objectContaining({
        id: trackId,
        analyzed: true,
        bpm: 124,
        key: 'Am',
        analysisSource: 'fallback',
      }),
    ]);

    await useDjSessionStore.getState().loadTrackToDeck(trackId, 'A');

    expect(loadFile).toHaveBeenCalledWith('A', file);
    expect(registerTrackLoad).toHaveBeenCalledWith(
      expect.objectContaining({
        id: trackId,
        deckId: 'A',
        fileName: file.name,
        bpm: 124,
      }),
    );
    expect(useDjSessionStore.getState().libraryTracks[0]?.loadedTo).toEqual(['A']);
  });

  it('routes jog wheel movement through seek mode when shift is held and scratch mode when touched', async () => {
    const { useDjSessionStore } = await import('@/store/useDjSessionStore');
    const { midiController } = await import('@/lib/midiController');
    const { audioEngine } = await import('@/lib/audioEngine');

    vi.mocked(audioEngine.scratch).mockClear();
    vi.mocked(audioEngine.nudge).mockClear();
    vi.mocked(audioEngine.rotateJog).mockClear();
    vi.mocked(midiController.onMappedControl).mockClear();
    (audioEngine as unknown as { getAudioOutputDevices: ReturnType<typeof vi.fn> }).getAudioOutputDevices = vi.fn().mockResolvedValue([]);
    (audioEngine as unknown as { supportsSinkSelection: ReturnType<typeof vi.fn> }).supportsSinkSelection = vi.fn(() => false);

    useDjSessionStore.getState().resetSession();
    await useDjSessionStore.getState().initialize('learning');

    const mappedListener = vi.mocked(midiController.onMappedControl).mock.calls[0]?.[0];
    expect(mappedListener).toEqual(expect.any(Function));

    useDjSessionStore.setState((state) => ({
      internal: {
        ...state.internal,
        shiftHeld: { ...state.internal.shiftHeld, A: true },
      },
    }));

    mappedListener?.({
      control: 'deckA.jogRing',
      value: 2,
      binding: {
        control: 'deckA.jogRing',
      } as never,
      message: {
        inputId: 'input-a',
        inputName: 'Mock Deck',
        raw: [0xb0, 0x21, 0x02],
        status: 0xb0,
        data1: 0x21,
        data2: 0x02,
        channel: 0,
        type: 'cc',
        timestamp: 1,
      },
    });

    expect(vi.mocked(audioEngine.rotateJog)).toHaveBeenCalledWith('A', expect.any(Number));
    expect(vi.mocked(audioEngine.scratch)).toHaveBeenCalledWith('A', expect.any(Number), 'seek');
    expect(vi.mocked(audioEngine.nudge)).not.toHaveBeenCalled();

    vi.mocked(audioEngine.scratch).mockClear();
    vi.mocked(audioEngine.nudge).mockClear();
    vi.mocked(audioEngine.rotateJog).mockClear();

    useDjSessionStore.setState((state) => ({
      deckA: { ...state.deckA, jogTouched: true, playing: true },
      internal: {
        ...state.internal,
        shiftHeld: { ...state.internal.shiftHeld, A: false },
      },
    }));

    mappedListener?.({
      control: 'deckA.jogPlatter',
      value: 3,
      binding: {
        control: 'deckA.jogPlatter',
      } as never,
      message: {
        inputId: 'input-a',
        inputName: 'Mock Deck',
        raw: [0xb0, 0x22, 0x03],
        status: 0xb0,
        data1: 0x22,
        data2: 0x03,
        channel: 0,
        type: 'cc',
        timestamp: 2,
      },
    });

    expect(vi.mocked(audioEngine.rotateJog)).toHaveBeenCalledWith('A', expect.any(Number));
    expect(vi.mocked(audioEngine.scratch)).toHaveBeenCalledWith('A', expect.any(Number), 'scratch');
    expect(vi.mocked(audioEngine.nudge)).not.toHaveBeenCalled();
  });

  it('keeps learning mode advisory-only while assist mode applies coach actions', async () => {
    vi.useFakeTimers();
    try {
      const { useDjSessionStore } = await import('@/store/useDjSessionStore');
      const { aiCoach } = await import('@/lib/aiCoach');
      const { audioEngine } = await import('@/lib/audioEngine');

      vi.mocked(audioEngine.setCrossfader).mockClear();
      vi.mocked(audioEngine.setDeckTempo).mockClear();
      vi.mocked(audioEngine.setDeckEQ).mockClear();
      vi.mocked(aiCoach.analyze).mockReturnValue({
        actions: [
          { type: 'crossfader', value: 82 },
          { type: 'tempo', deck: 'A', value: 4 },
          { type: 'eqLow', deck: 'B', value: 26 },
        ],
        overlays: ['Hold 4 bars'],
      } as never);

      useDjSessionStore.getState().resetSession();
      await useDjSessionStore.getState().initialize('learning');
      useDjSessionStore.setState((state) => ({
        deckA: { ...state.deckA, loaded: true, playing: true },
        deckB: { ...state.deckB, loaded: true, playing: true },
        mixer: { ...state.mixer, crossfader: 50 },
      }));

      await vi.advanceTimersByTimeAsync(950);
      expect(vi.mocked(audioEngine.setCrossfader)).not.toHaveBeenCalled();
      expect(vi.mocked(audioEngine.setDeckTempo)).not.toHaveBeenCalled();
      expect(vi.mocked(audioEngine.setDeckEQ)).not.toHaveBeenCalled();

      vi.mocked(audioEngine.setCrossfader).mockClear();
      vi.mocked(audioEngine.setDeckTempo).mockClear();
      vi.mocked(audioEngine.setDeckEQ).mockClear();

      useDjSessionStore.getState().resetSession();
      await useDjSessionStore.getState().initialize('assist');
      useDjSessionStore.setState((state) => ({
        deckA: { ...state.deckA, loaded: true, playing: true },
        deckB: { ...state.deckB, loaded: true, playing: true },
        mixer: { ...state.mixer, crossfader: 50 },
      }));

      await vi.advanceTimersByTimeAsync(950);
      expect(vi.mocked(audioEngine.setCrossfader)).toHaveBeenCalledWith(82);
      expect(vi.mocked(audioEngine.setDeckTempo)).toHaveBeenCalledWith('A', 4);
      expect(vi.mocked(audioEngine.setDeckEQ)).toHaveBeenCalledWith('B', 'lo', 26);
    } finally {
      vi.useRealTimers();
    }
  });

  it('builds a learning guide that keeps the next control highlighted in learn mode', async () => {
    vi.useFakeTimers();
    try {
      const { useDjSessionStore } = await import('@/store/useDjSessionStore');
      const { aiCoach } = await import('@/lib/aiCoach');

      vi.mocked(aiCoach.analyze).mockReturnValue({ actions: [], overlays: [] } as never);

      useDjSessionStore.getState().resetSession();
      await useDjSessionStore.getState().initialize('learning');
      useDjSessionStore.setState((state) => ({
        deckA: { ...state.deckA, loaded: true, playing: true, bpm: 120, beatPhase: 0.12 },
        deckB: { ...state.deckB, loaded: true, playing: true, bpm: 126, beatPhase: 0.42 },
        mixer: { ...state.mixer, crossfader: 50 },
      }));

      await vi.advanceTimersByTimeAsync(950);

      const guide = useDjSessionStore.getState().ai.learningGuide;
      expect(guide).toEqual(
        expect.objectContaining({
          highlightElement: 'deck-b-sync',
          focus: 'Match tempo on Deck B',
          targetDeckId: 'B',
        }),
      );
      expect(guide?.detail).toContain('Sync will move Deck B');
    } finally {
      vi.useRealTimers();
    }
  });

  it('schedules assist transitions on the next phrase boundary before taking over', async () => {
    vi.useFakeTimers();
    try {
      const { useDjSessionStore } = await import('@/store/useDjSessionStore');
      const { aiCoach } = await import('@/lib/aiCoach');
      const { audioEngine } = await import('@/lib/audioEngine');

      vi.mocked(aiCoach.analyze).mockReturnValue({ actions: [], overlays: [] } as never);
      buildTransitionPlanMock.mockReturnValue({
        id: 'transition:A:B:1:92',
        mode: 'assist',
        status: 'waiting',
        confidence: 92,
        referenceDeckId: 'A',
        incomingDeckId: 'B',
        referenceTrackId: 'track-a',
        incomingTrackId: 'track-b',
        referenceTrackTitle: 'Deck A',
        incomingTrackTitle: 'Deck B',
        reason: 'Phrase alignment is close enough to start on the next bar.',
        overlays: ['Wait 1 bars'],
        waitBars: 1,
        phraseBoundaryBars: 16,
        barsUntilBoundary: 1,
        energyGap: 6,
        bpmDiff: 0.2,
        lowClash: false,
        recommendedActions: ['fade', 'noise_burst'],
        noiseRecipe: {
          seed: 1234,
          family: 'spark',
          durationMs: 800,
          bursts: 2,
          burstSpacingMs: 180,
          gain: 0.22,
          sweepStartHz: 260,
          sweepEndHz: 4100,
          bandpassHz: 900,
          color: 'white',
        },
        assistNarration: ['Wait for the phrase boundary, then blend with a bright accent.'],
      });

      vi.mocked(audioEngine.setCrossfader).mockClear();
      vi.mocked(audioEngine.playTransitionNoise).mockClear();
      vi.mocked(audioEngine.setDeckVolume).mockClear();
      vi.mocked(audioEngine.setDeckEQ).mockClear();
      vi.mocked(audioEngine.setDeckFXType).mockClear();
      vi.mocked(audioEngine.setDeckFXWet).mockClear();

      useDjSessionStore.getState().resetSession();
      await useDjSessionStore.getState().initialize('assist');
      useDjSessionStore.setState((state) => ({
        deckA: { ...state.deckA, loaded: true, playing: true, currentTime: 120, duration: 240, bpm: 120 },
        deckB: { ...state.deckB, loaded: true, playing: true, currentTime: 12, duration: 240, bpm: 122 },
        mixer: { ...state.mixer, smartFader: true, crossfader: 45 },
        session: {
          ...state.session,
          activeTrackIds: {
            A: 'track-a',
            B: 'track-b',
          },
        },
        libraryTracks: [
          {
            id: 'track-a',
            title: 'Deck A',
            artist: 'Artist A',
            bpm: 120,
            key: 'Am',
            duration: 240,
            waveformPeaks: null,
            waveformBands: null,
            analysisSource: 'fallback',
            loadedTo: ['A'],
            audioLabels: [],
            audioLabelsStatus: 'idle',
            mixRecommendation: null,
            styleProfile: null,
            energy: null,
            analyzed: true,
          },
          {
            id: 'track-b',
            title: 'Deck B',
            artist: 'Artist B',
            bpm: 122,
            key: 'Bm',
            duration: 240,
            waveformPeaks: null,
            waveformBands: null,
            analysisSource: 'fallback',
            loadedTo: ['B'],
            audioLabels: [],
            audioLabelsStatus: 'idle',
            mixRecommendation: {
              score: 92,
              bpmDelta: 0.2,
              transitionLengthBars: 8,
              preferredFx: 'reverb',
              assistNarration: ['Phrase lock is ready.'],
            },
            styleProfile: null,
            energy: null,
            analyzed: true,
          },
        ],
      } as never));

      await vi.advanceTimersByTimeAsync(950);
      expect(vi.mocked(audioEngine.setCrossfader)).not.toHaveBeenCalled();
      expect(vi.mocked(audioEngine.playTransitionNoise)).not.toHaveBeenCalled();

      await vi.advanceTimersByTimeAsync(1700);
      expect(vi.mocked(audioEngine.playTransitionNoise)).toHaveBeenCalledWith(
        'A',
        expect.objectContaining({ family: 'spark' }),
      );
      expect(vi.mocked(audioEngine.setCrossfader)).toHaveBeenCalled();
      expect(vi.mocked(audioEngine.setDeckFXType)).toHaveBeenCalled();
      expect(vi.mocked(audioEngine.setDeckFXWet)).toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('classifies loaded tracks and stores audio labels in the library', async () => {
    getAICompatibilityReportMock.mockReturnValue({
      huggingFaceTokenConfigured: true,
      huggingFaceProxyConfigured: false,
      ollamaConfigured: true,
      textModel: 'mistralai/Mistral-7B-Instruct-v0.3',
      audioAsrModel: 'openai/whisper-large-v3-turbo',
      audioClassificationModel: 'MIT/ast-finetuned-audioset-10-10-0.4593',
    });
    classifyAudioMock.mockResolvedValue({
      labels: [
        { label: 'Electronic music', score: 0.92 },
        { label: 'Speech', score: 0.11 },
      ],
      source: 'huggingface-audio-classification',
      model: 'MIT/ast-finetuned-audioset-10-10-0.4593',
    });
    inspectFile.mockResolvedValue({
      duration: 187,
      bpm: 124,
      key: 'Am',
      analysisSource: 'fallback',
      beats: [],
      chroma: [],
      mfcc: [],
      loudness: null,
      confidence: null,
    });
    loadFile.mockResolvedValue({
      duration: 187,
      bpm: 124,
      key: 'Am',
      analysisSource: 'fallback',
      beats: [],
      chroma: [],
      mfcc: [],
      loudness: null,
      confidence: null,
    });

    const { useDjSessionStore } = await import('@/store/useDjSessionStore');
    const file = new File(['demo'], 'Artist - Peak Time.mp3', {
      type: 'audio/mp3',
      lastModified: 1700000000000,
    });
    await useDjSessionStore.getState().loadFile('A', file);

    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(classifyAudioMock).toHaveBeenCalled();
    expect(useDjSessionStore.getState().libraryTracks[0]).toEqual(
      expect.objectContaining({
        audioLabelsStatus: 'ready',
        audioLabels: expect.arrayContaining([expect.objectContaining({ label: 'Electronic music' })]),
      }),
    );
  });

  it('generates a recording transcript and classification summary for review', async () => {
    getAICompatibilityReportMock.mockReturnValue({
      huggingFaceTokenConfigured: true,
      huggingFaceProxyConfigured: false,
      ollamaConfigured: true,
      textModel: 'mistralai/Mistral-7B-Instruct-v0.3',
      audioAsrModel: 'openai/whisper-large-v3-turbo',
      audioClassificationModel: 'MIT/ast-finetuned-audioset-10-10-0.4593',
    });
    transcribeAudioMock.mockResolvedValue({
      text: 'The blend locked in cleanly after the break.',
      source: 'huggingface-asr',
      model: 'openai/whisper-large-v3-turbo',
    });
    classifyAudioMock.mockResolvedValue({
      labels: [{ label: 'Electronic music', score: 0.88 }],
      source: 'huggingface-audio-classification',
      model: 'MIT/ast-finetuned-audioset-10-10-0.4593',
    });

    const { useDjSessionStore } = await import('@/store/useDjSessionStore');
    useDjSessionStore.getState().resetSession();
    useDjSessionStore.setState((state) => ({
      session: {
        ...state.session,
        recordingBlob: new Blob(['mix'], { type: 'audio/webm' }),
      },
    }));

    await useDjSessionStore.getState().generateRecordingInsights();

    expect(transcribeAudioMock).toHaveBeenCalled();
    expect(classifyAudioMock).toHaveBeenCalled();
    expect(useDjSessionStore.getState().ai.recordingTranscriptStatus).toBe('ready');
    expect(useDjSessionStore.getState().ai.reviewSummary.recordingInsights.transcript.text).toBe(
      'The blend locked in cleanly after the break.',
    );
    expect(useDjSessionStore.getState().ai.reviewSummary.recordingInsights.labels).toEqual([
      expect.objectContaining({ label: 'Electronic music', score: 0.88 }),
    ]);
  });

  it('generates a review summary with the configured LLM path', async () => {
    getCoachMessageMock.mockResolvedValue({
      type: 'tip',
      message: 'Tempo control improved after the midpoint and your best transition came from a cleaner low swap.',
    });
    getCurrentProviderModeMock.mockReturnValue('ollama');

    const { useDjSessionStore } = await import('@/store/useDjSessionStore');
    useDjSessionStore.getState().resetSession();
    useDjSessionStore.setState((state) => ({
      ai: {
        ...state.ai,
        reviewSummary: meaningfulReviewSummary,
      },
    }));
    useDjSessionStore.getState().setLLMEnabled(true);

    await useDjSessionStore.getState().generateReviewSummary();

    expect(getCoachMessageMock).toHaveBeenCalled();
    expect(setAISummary).toHaveBeenCalledWith(
      JSON.stringify({
        type: 'tip',
        message: 'Tempo control improved after the midpoint and your best transition came from a cleaner low swap.',
      }),
      'llm-local',
    );
  });

  it('uses the rule fallback summary when LLM tips are disabled', async () => {
    const { useDjSessionStore } = await import('@/store/useDjSessionStore');
    useDjSessionStore.getState().resetSession();
    useDjSessionStore.setState((state) => ({
      ai: {
        ...state.ai,
        reviewSummary: meaningfulReviewSummary,
      },
    }));

    await useDjSessionStore.getState().generateReviewSummary();

    expect(getCoachMessageMock).not.toHaveBeenCalled();
    expect(getRuleCoachMessageMock).toHaveBeenCalled();
    expect(setAISummary).toHaveBeenCalledWith(JSON.stringify({ type: 'tip', message: 'Rule summary' }), 'rule');
  });

  it('allows LLM coaching to be disabled again after being enabled', async () => {
    const { useDjSessionStore } = await import('@/store/useDjSessionStore');
    useDjSessionStore.getState().resetSession();

    useDjSessionStore.getState().setLLMEnabled(true);
    expect(useDjSessionStore.getState().ai.llm.enabled).toBe(true);

    useDjSessionStore.getState().setLLMEnabled(false);
    expect(useDjSessionStore.getState().ai.llm.enabled).toBe(false);
  });

  it('allows the Hugging Face fallback flag to be toggled off', async () => {
    const { useDjSessionStore } = await import('@/store/useDjSessionStore');
    useDjSessionStore.getState().resetSession();

    useDjSessionStore.getState().setAllowHuggingFaceFallback(false);
    expect(useDjSessionStore.getState().ai.llm.allowHuggingFaceFallback).toBe(false);

    useDjSessionStore.getState().setAllowHuggingFaceFallback(true);
    expect(useDjSessionStore.getState().ai.llm.allowHuggingFaceFallback).toBe(true);
  });
});
