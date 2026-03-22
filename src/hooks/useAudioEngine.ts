import { useEffect } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { toast } from 'sonner';

import { DeckId, PadMode } from '@/lib/audioEngine';
import { getAICompatibilityReport } from '@/lib/huggingFaceAudioService';
import { useDjSessionStore } from '@/store/useDjSessionStore';

export function useAudioEngine(mode: 'learning' | 'assist') {
  const aiCompatibility = getAICompatibilityReport();
  const store = useDjSessionStore(useShallow((state) => ({
    deckA: state.deckA,
    deckB: state.deckB,
    mixer: state.mixer,
    samplerA: state.deckA.sampler,
    samplerB: state.deckB.sampler,
    audio: state.audio,
    ai: state.ai,
    session: state.session,
    midi: state.midi,
    libraryTracks: state.libraryTracks,
    libraryQuery: state.libraryQuery,
    reviewSummary: state.ai.reviewSummary,
    gamification: state.gamification,
    onboarding: state.onboarding,
    lessonProgress: state.lessonProgress,
    lessonMode: state.lessonMode,
    audienceContext: state.audienceContext,
    chat: state.chat,
    libraryFocus: state.ai.libraryFocus,
    currentGuide: state.ai.currentGuide,
    transitionPlan: state.ai.transitionPlan,
    activateAudio: state.activateAudio,
    play: state.play,
    pause: state.pause,
    cueTap: state.cueTap,
    cuePress: state.cuePress,
    cueRelease: state.cueRelease,
    seekTo: state.seekTo,
    setTempo: state.setTempo,
    setEQ: state.setEQ,
    nudge: state.nudge,
    scratch: state.scratch,
    setVolume: state.setVolume,
    setMasterLevel: state.setMasterLevel,
    sync: state.sync,
    triggerPad: state.triggerPad,
    updateCrossfader: state.updateCrossfader,
    toggleSmartFader: state.toggleSmartFader,
    toggleHeadphoneCue: state.toggleHeadphoneCue,
    setCFX: state.setCFX,
    setWaveformZoom: state.setWaveformZoom,
    setWaveformOffset: state.setWaveformOffset,
    toggleKeyLock: state.toggleKeyLock,
    toggleSlipMode: state.toggleSlipMode,
    toggleQuantize: state.toggleQuantize,
    setMasterDeck: state.setMasterDeck,
    setDeckFXType: state.setDeckFXType,
    setDeckFXWet: state.setDeckFXWet,
    setDeckFXBeatFraction: state.setDeckFXBeatFraction,
    activateDeckFX: state.activateDeckFX,
    deactivateDeckFX: state.deactivateDeckFX,
    resetCFX: state.resetCFX,
    setPadMode: state.setPadMode,
    loadFile: state.loadFile,
    toggleRecording: state.toggleRecording,
    setLibraryQuery: state.setLibraryQuery,
    addLibraryFiles: state.addLibraryFiles,
    loadTrackToDeck: state.loadTrackToDeck,
    loadDraggedTrackToDeck: state.loadDraggedTrackToDeck,
    executeTransition: state.executeTransition,
    toggleMidiDebug: state.toggleMidiDebug,
    refreshMidiDevices: state.refreshMidiDevices,
    setLLMEnabled: state.setLLMEnabled,
    setAllowHuggingFaceFallback: state.setAllowHuggingFaceFallback,
    initializeAIProvider: state.initializeAIProvider,
    setOpenAIKey: state.setOpenAIKey,
    setOllamaModel: state.setOllamaModel,
    executeAIPendingActions: state.executeAIPendingActions,
    clearAIPendingActions: state.clearAIPendingActions,
    setOnboarding: state.setOnboarding,
    updateLessonProgress: state.updateLessonProgress,
    startLessonSession: state.startLessonSession,
    endLessonSession: state.endLessonSession,
    setAudienceContext: state.setAudienceContext,
    toggleChat: state.toggleChat,
    sendChatMessage: state.sendChatMessage,
    generateReviewSummary: state.generateReviewSummary,
    generateRecordingInsights: state.generateRecordingInsights,
    resetSession: state.resetSession,
    setHeadphoneLevel: state.setHeadphoneLevel,
    setHeadphoneMix: state.setHeadphoneMix,
    refreshAudioOutputs: state.refreshAudioOutputs,
    setMasterOutputDevice: state.setMasterOutputDevice,
    setCueOutputDevice: state.setCueOutputDevice,
  })));
  const initialize = useDjSessionStore((state) => state.initialize);
  const initializeAIProvider = store.initializeAIProvider;
  const activateAudio = store.activateAudio;

  useEffect(() => {
    initialize(mode);
  }, [initialize, mode]);

  useEffect(() => {
    let cancelled = false;

    void initializeAIProvider()
      .then((resolvedMode) => {
        if (!cancelled && resolvedMode === 'ollama') {
          toast.success('Local AI ready');
        }
      })
      .catch(() => {
        // Provider init is best-effort and must never block the session UI.
      });

    return () => {
      cancelled = true;
    };
  }, [initializeAIProvider]);

  useEffect(() => {
    const unlockAudio = () => {
      void activateAudio();
    };

    window.addEventListener('pointerdown', unlockAudio, { passive: true });
    window.addEventListener('keydown', unlockAudio, { passive: true });
    window.addEventListener('touchstart', unlockAudio, { passive: true });

    return () => {
      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
      window.removeEventListener('touchstart', unlockAudio);
    };
  }, [activateAudio]);

  return {
    deckA: store.deckA,
    deckB: store.deckB,
    mixer: store.mixer,
    crossfader: store.mixer.crossfader,
    smartFader: store.mixer.smartFader,
    cfxA: store.mixer.cfxA,
    cfxB: store.mixer.cfxB,
    padModeA: store.deckA.padMode,
    padModeB: store.deckB.padMode,
    activePadsA: store.deckA.activePads,
    activePadsB: store.deckB.activePads,
    samplerLoadedA: store.samplerA.map((slot) => slot.loaded),
    samplerLoadedB: store.samplerB.map((slot) => slot.loaded),
    jogAngleA: store.deckA.jogAngle,
    jogAngleB: store.deckB.jogAngle,
    headphoneCueA: store.deckA.cueEnabled,
    headphoneCueB: store.deckB.cueEnabled,
    headphoneCueMaster: store.mixer.cueMaster,
    audioDevices: store.audio.devices,
    masterOutputDeviceId: store.audio.masterDeviceId,
    cueOutputDeviceId: store.audio.cueDeviceId,
    sinkSelectionSupported: store.audio.sinkSelectionSupported,
    levels: store.mixer.levels,
    feedbacks: store.ai.feedbacks,
    performance: store.ai.performance,
    loading: store.session.loadingDeck,
    isRecording: store.session.isRecording,
    midiConnected: store.midi.connected,
    midiDeviceName: store.midi.deviceName,
    midiStatusMessage: store.midi.statusMessage,
    play: store.play,
    pause: store.pause,
    cue: store.cueTap,
    cuePress: store.cuePress,
    cueRelease: store.cueRelease,
    seekTo: store.seekTo,
    setTempo: store.setTempo,
    setEQ: store.setEQ,
    nudge: store.nudge,
    scratch: store.scratch,
    setVolume: store.setVolume,
    setMasterLevel: store.setMasterLevel,
    sync: store.sync,
    triggerPad: store.triggerPad,
    updateCrossfader: store.updateCrossfader,
    getTransitionSuggestion: () => store.ai.suggestion,
    toggleSmartFader: store.toggleSmartFader,
    toggleHeadphoneCue: store.toggleHeadphoneCue,
    setCFX: store.setCFX,
    setWaveformZoom: store.setWaveformZoom,
    setWaveformOffset: store.setWaveformOffset,
    toggleKeyLock: store.toggleKeyLock,
    toggleSlipMode: store.toggleSlipMode,
    toggleQuantize: store.toggleQuantize,
    setMasterDeck: store.setMasterDeck,
    setDeckFXType: store.setDeckFXType,
    setDeckFXWet: store.setDeckFXWet,
    setDeckFXBeatFraction: store.setDeckFXBeatFraction,
    activateDeckFX: store.activateDeckFX,
    deactivateDeckFX: store.deactivateDeckFX,
    resetCFX: store.resetCFX,
    changePadMode: (deckId: DeckId, padMode: PadMode) => store.setPadMode(deckId, padMode),
    loadFile: store.loadFile,
    toggleRecording: store.toggleRecording,
    energy: store.ai.energy,
    feedbackLog: store.ai.feedbacks,
    reviewSummary: store.reviewSummary,
    gamification: store.gamification,
    onboarding: store.onboarding,
    lessonProgress: store.lessonProgress,
    lessonMode: store.lessonMode,
    audienceContext: store.audienceContext,
    chat: store.chat,
    libraryFocus: store.libraryFocus,
    currentGuide: store.currentGuide,
    transitionPlan: store.transitionPlan,
    libraryTracks: store.libraryTracks,
    libraryQuery: store.libraryQuery,
    setLibraryQuery: store.setLibraryQuery,
    addLibraryFiles: store.addLibraryFiles,
    loadTrackToDeck: store.loadTrackToDeck,
    loadDraggedTrackToDeck: store.loadDraggedTrackToDeck,
    executeTransition: store.executeTransition,
    toggleMidiDebug: store.toggleMidiDebug,
    refreshMidiDevices: store.refreshMidiDevices,
    resetSession: store.resetSession,
    midiDebug: store.midi.debug,
    midiDebugLog: store.midi.debugLog,
    setHeadphoneLevel: store.setHeadphoneLevel,
    setHeadphoneMix: store.setHeadphoneMix,
    refreshAudioOutputs: store.refreshAudioOutputs,
    setMasterOutputDevice: store.setMasterOutputDevice,
    setCueOutputDevice: store.setCueOutputDevice,
    headphoneLevel: store.mixer.headphoneLevel,
    headphoneMix: store.mixer.headphoneMix,
    overlays: store.ai.overlays,
    decision: store.ai.decision,
    pendingActions: store.ai.pendingActions,
    lastExecutedActions: store.ai.lastExecutedActions,
    aiCompatibility,
  };
}
