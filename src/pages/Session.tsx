import { useCallback, useEffect, useMemo, useState } from "react";
import { Music2 } from "lucide-react";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";
import { DeckPanel } from "@/components/session/DeckPanel";
import { MixerPanel } from "@/components/session/MixerPanel";
import { WaveformDisplay } from "@/components/session/WaveformDisplay";
import { AIHud } from "@/components/session/AIHud";
import { SessionHeader } from "@/components/session/SessionHeader";
import { AudienceContextModal } from "@/components/session/AudienceContextModal";
import { EnergyMeter } from "@/components/session/EnergyMeter";
import { AutoTransition } from "@/components/session/AutoTransition";
import { AIChatPanel } from "@/components/session/AIChatPanel";
import { FeedbackNotification } from "@/components/session/FeedbackNotification";
import { GamificationHud } from "@/components/session/GamificationHud";
import { TrackLibrary } from "@/components/session/TrackLibrary";
import { MidiDebugPanel } from "@/components/session/MidiDebugPanel";
import { XPToast } from "@/components/session/XPToast";
import { useAudioEngine } from "@/hooks/useAudioEngine";
import { useAIHighlight } from "@/hooks/useAIHighlight";
import type { Feedback, SessionSummary } from "@/lib/aiCoach";
import { DeckDragTrackData } from "@/lib/deckDragData";
import { getLevelFromXP, getXPForEvent } from "@/lib/xpSystem";
import { LessonTaskResult, checkTaskCompletion, getLessonById, getOnboardingXPMultiplier, getTaskCriteriaChecklist, getTaskXPReward } from "@/lib/lessonSystem";
import { useDjSessionStore } from "@/store/useDjSessionStore";

const Session = () => {
  const navigate = useNavigate();
  const [mode, setMode] = useState<"learning" | "assist">("learning");
  const [libraryCollapsed, setLibraryCollapsed] = useState(false);
  const [audienceModalOpen, setAudienceModalOpen] = useState(false);
  const engine = useAudioEngine(mode);
  const { activeHighlight } = useAIHighlight();
  const llmStatus = useDjSessionStore((state) => state.ai.llm.status);
  const llmEnabled = useDjSessionStore((state) => state.ai.llm.enabled);
  const allowHuggingFaceFallback = useDjSessionStore((state) => state.ai.llm.allowHuggingFaceFallback);
  const aiProviderMode = useDjSessionStore((state) => state.ai.llm.providerMode);
  const openaiKey = useDjSessionStore((state) => state.ai.llm.openaiKey);
  const ollamaModel = useDjSessionStore((state) => state.ai.llm.ollamaModel);
  const setLLMEnabled = useDjSessionStore((state) => state.setLLMEnabled);
  const setAllowHuggingFaceFallback = useDjSessionStore((state) => state.setAllowHuggingFaceFallback);
  const initializeAIProvider = useDjSessionStore((state) => state.initializeAIProvider);
  const setOpenAIKey = useDjSessionStore((state) => state.setOpenAIKey);
  const setOllamaModel = useDjSessionStore((state) => state.setOllamaModel);
  const updateLessonProgress = useDjSessionStore((state) => state.updateLessonProgress);
  const endLessonSession = useDjSessionStore((state) => state.endLessonSession);
  const toggleChat = useDjSessionStore((state) => state.toggleChat);
  const executeAIPendingActions = useDjSessionStore((state) => state.executeAIPendingActions);
  const clearAIPendingActions = useDjSessionStore((state) => state.clearAIPendingActions);
  const sendChatMessage = useDjSessionStore((state) => state.sendChatMessage);
  const learningGuide = useDjSessionStore((state) => state.ai.learningGuide);
  const automationCue = useDjSessionStore((state) => state.ai.automationCue);

  const activeLesson = useMemo(
    () => (engine.lessonMode.lessonId ? getLessonById(engine.lessonMode.lessonId) : null),
    [engine.lessonMode.lessonId],
  );
  const activeLessonTask = useMemo(
    () => activeLesson?.tasks.find((task) => task.id === engine.lessonMode.taskId) ?? null,
    [activeLesson, engine.lessonMode.taskId],
  );
  const currentLessonProgress = useMemo(
    () => (engine.lessonMode.lessonId ? engine.lessonProgress.find((entry) => entry.lessonId === engine.lessonMode.lessonId) ?? null : null),
    [engine.lessonMode.lessonId, engine.lessonProgress],
  );

  const buildLessonSessionResult = useCallback(() => {
    const summary = engine.reviewSummary;
    const effectiveBpmA = (engine.deckA.manualBpm ?? engine.deckA.bpm) * engine.deckA.playbackRate;
    const effectiveBpmB = (engine.deckB.manualBpm ?? engine.deckB.bpm) * engine.deckB.playbackRate;
    const timelineDurationMs =
      summary.scoreTimeline.length > 1
        ? Math.max(0, summary.scoreTimeline.at(-1)!.timestamp - summary.scoreTimeline[0]!.timestamp)
        : 0;
    const lessonDurationMs = engine.lessonMode.startedAt ? Math.max(0, Date.now() - engine.lessonMode.startedAt) : 0;
    return {
      score: summary.scoreTimeline.at(-1)?.score ?? engine.performance.score,
      successfulTransitions: summary.successfulTransitions,
      mistakeCounts: Object.fromEntries(summary.mistakeCounts.map((entry) => [entry.type, entry.count])),
      sessionDurationSeconds: Math.round(Math.max(summary.recordingMeta.durationMs, timelineDurationMs, lessonDurationMs) / 1000),
      finalBpmDiff: Number(Math.abs(effectiveBpmA - effectiveBpmB).toFixed(2)),
    };
  }, [engine.deckA.bpm, engine.deckA.manualBpm, engine.deckA.playbackRate, engine.deckB.bpm, engine.deckB.manualBpm, engine.deckB.playbackRate, engine.lessonMode.startedAt, engine.performance.score, engine.reviewSummary]);

  const lessonChecklist = useMemo(() => {
    if (!engine.lessonMode.active || !engine.lessonMode.criteria) {
      return [];
    }
    return getTaskCriteriaChecklist(engine.lessonMode.criteria, buildLessonSessionResult());
  }, [buildLessonSessionResult, engine.lessonMode.active, engine.lessonMode.criteria]);

  const handleEndSession = useCallback(() => {
    if (engine.lessonMode.active && activeLesson && activeLessonTask && engine.lessonMode.criteria) {
      const result = buildLessonSessionResult();
      const passed = checkTaskCompletion(engine.lessonMode.criteria, result);
      const alreadyCompleted = currentLessonProgress?.completedTasks.includes(activeLessonTask.id) ?? false;
      const xpAwarded =
        passed && !alreadyCompleted
          ? Math.max(1, Math.round(getTaskXPReward(activeLesson, activeLessonTask.id) * getOnboardingXPMultiplier(engine.onboarding)))
          : 0;
      const nextCompletedTaskIds = passed
        ? Array.from(new Set([...(currentLessonProgress?.completedTasks ?? []), activeLessonTask.id]))
        : currentLessonProgress?.completedTasks ?? [];

      updateLessonProgress(activeLesson.id, (current) => ({
        ...current,
        attempts: current.attempts + 1,
        bestScore: Math.max(current.bestScore ?? 0, result.score),
        completedTasks: nextCompletedTaskIds,
        xpEarned: current.xpEarned + xpAwarded,
        completedAt: nextCompletedTaskIds.length === activeLesson.tasks.length ? Date.now() : current.completedAt,
      }));

      const lessonResult: LessonTaskResult = {
        lessonId: activeLesson.id,
        taskId: activeLessonTask.id,
        passed,
        result,
        completedTaskIds: nextCompletedTaskIds,
        criteriaChecklist: getTaskCriteriaChecklist(engine.lessonMode.criteria, result),
        xpAwarded,
      };

      endLessonSession();
      navigate('/review', {
        state: {
          lessonResult,
          returnToLesson: `/learn/${activeLesson.id}`,
        },
      });
      return;
    }

    navigate('/review');
  }, [activeLesson, activeLessonTask, buildLessonSessionResult, currentLessonProgress?.completedTasks, endLessonSession, navigate, updateLessonProgress, engine.lessonMode.criteria, engine.lessonMode.active, engine.onboarding]);

  const handleDraggedTrackLoad = useCallback(
    async (track: DeckDragTrackData, deck: 'A' | 'B') => {
      try {
        await engine.loadDraggedTrackToDeck(track, deck);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : 'Unable to load the selected track.');
      }
    },
    [engine],
  );

  useEffect(() => {
    if (!import.meta.env.DEV) {
      return;
    }

    const handleDemoShortcut = (event: KeyboardEvent) => {
      const isShortcut = (event.metaKey || event.ctrlKey) && event.shiftKey && event.key.toLowerCase() === 'd';
      if (!isShortcut) {
        return;
      }

      event.preventDefault();
      const now = Date.now();
      const demoXPEvents = [
        getXPForEvent('clean_transition'),
        getXPForEvent('phrase_lock'),
        getXPForEvent('eq_swap'),
      ];
      const totalXP = 980;
      const sessionXP = demoXPEvents.reduce((sum, entry) => sum + entry.xp, 0) + 340;
      const levelInfo = getLevelFromXP(totalXP);
      const demoFeedbackTimeline: Feedback[] = [
        {
          id: 'demo-feedback-3',
          type: 'success',
          text: 'Transition landed cleanly on the new deck.',
          timestamp: now - 60_000,
          category: 'transition',
          source: 'rule',
        },
        {
          id: 'demo-feedback-2',
          type: 'success',
          text: 'Phrase timing locked in at the center of the blend.',
          timestamp: now - 120_000,
          category: 'phase',
          source: 'rule',
        },
        {
          id: 'demo-feedback-1',
          type: 'warning',
          text: 'Started the blend before tempo and phrase were aligned.',
          timestamp: now - 180_000,
          category: 'transition',
          source: 'rule',
        },
      ];
      const demoSummary: SessionSummary = {
        scoreTimeline: [
          { timestamp: now - 12 * 60_000, score: 60, delta: 0, eventType: 'session_start', note: 'Session ready' },
          { timestamp: now - 8 * 60_000, score: 68, delta: 3, eventType: 'phrase_match', note: 'Phrase timing locked in at the center of the blend.' },
          { timestamp: now - 6 * 60_000, score: 74, delta: 2, eventType: 'eq_swap', note: 'Bass swap was timed cleanly.' },
          { timestamp: now - 4 * 60_000, score: 79, delta: 3, eventType: 'crossfader_move', note: 'Transition landed cleanly on the new deck.' },
          { timestamp: now - 3 * 60_000, score: 82, delta: 2, eventType: 'recovery', note: 'Recovery move stabilized the blend.' },
          { timestamp: now - 90_000, score: 85, delta: 3, eventType: 'crossfader_move', note: 'Transition landed cleanly on the new deck.' },
        ],
        mistakeCounts: [
          {
            type: 'transition_start',
            description: 'Started transitions before the decks were aligned.',
            count: 1,
          },
        ],
        successfulTransitions: 3,
        trackHistory: [
          {
            id: 'demo-track-1',
            deckId: 'A',
            fileName: 'Intro Tool.mp3',
            loadedAt: now - 12 * 60_000,
            bpm: 124,
            key: 'Am',
            duration: 198,
          },
          {
            id: 'demo-track-2',
            deckId: 'B',
            fileName: 'Peak Hour Lift.mp3',
            loadedAt: now - 8 * 60_000,
            bpm: 126,
            key: 'Am',
            duration: 244,
          },
          {
            id: 'demo-track-3',
            deckId: 'A',
            fileName: 'Closing Roller.mp3',
            loadedAt: now - 3 * 60_000,
            bpm: 125,
            key: 'Bm',
            duration: 228,
          },
        ],
        modeUsed: mode,
        currentStreak: 3,
        bestStreak: 4,
        recordingMeta: {
          active: false,
          startedAt: now - 12 * 60_000,
          stoppedAt: now - 2 * 60_000,
          durationMs: 10 * 60_000,
          fileName: 'demo-mix.webm',
        },
        recordingInsights: {
          transcript: {
            text: 'Great control after the second phrase lock.',
            source: 'rule',
            model: null,
            generatedAt: now - 30_000,
            status: 'ready',
          },
          labels: [
            { label: 'Electronic music', score: 0.93 },
            { label: 'House', score: 0.81 },
          ],
          classificationModel: null,
          classificationGeneratedAt: now - 30_000,
        },
        feedbackTimeline: demoFeedbackTimeline,
        aiSummary: {
          text: JSON.stringify({
            headline: 'Strong session with confident phrase control.',
            strengths: 'You settled into the blend with patience and let the transitions breathe. The handoffs felt cleaner once the phrase timing locked.',
            improvement: 'Your main fix is still the transition start. Wait for the phrase before opening the blend.',
            nextChallenge: 'Try three 16-bar transitions with no rushed crossfader entries.',
            mentorQuote: 'The cleanest DJs sound like they had more time than everyone else.',
          }),
          source: 'rule',
          generatedAt: now - 20_000,
        },
      };

      // Development-only hackathon demo shortcut: seeds a polished session state without needing a full live mix.
      useDjSessionStore.setState((state) => ({
        ...state,
        ai: {
          ...state.ai,
          feedbacks: demoFeedbackTimeline,
          performance: {
            score: 85,
            trend: 'improving',
            history: [60, 68, 74, 79, 82, 85],
            streak: 3,
            bestStreak: 4,
          },
          reviewSummary: demoSummary,
          decision: {
            action: 'hold',
            confidence: 0.84,
            reason: 'Blend is stable',
            urgency: 'advisory',
            coachTip: 'Ride this blend for another phrase before you touch the crossfader again.',
            targetDeck: null,
            highlightElement: null,
            highlightInstruction: null,
          },
        },
        gamification: {
          ...state.gamification,
          totalXP,
          sessionXP,
          level: levelInfo.level,
          levelTitle: levelInfo.title,
          nextLevelXP: levelInfo.nextLevelXP,
          recentXPEvents: demoXPEvents,
          unlockedBadges: ['first_mix', 'smooth_operator', 'bass_master'],
          sessionBadges: ['first_mix', 'smooth_operator'],
        },
      }));

      toast.success('Demo mode loaded');
    };

    window.addEventListener('keydown', handleDemoShortcut);
    return () => {
      window.removeEventListener('keydown', handleDemoShortcut);
    };
  }, [mode]);

  return (
    <div className="session-shell overflow-hidden bg-[#111318] text-foreground">
      <SessionHeader
        smartFader={engine.smartFader}
        onSmartFaderToggle={engine.toggleSmartFader}
        mode={mode}
        onModeChange={setMode}
        mixScore={engine.performance.score}
        performance={engine.performance}
        midiConnected={engine.midiConnected}
        midiStatusMessage={engine.midiStatusMessage}
        midiDebug={engine.midiDebug}
        onMidiDebugToggle={engine.toggleMidiDebug}
        onMidiRefresh={engine.refreshMidiDevices}
        isRecording={engine.isRecording}
        onRecordingToggle={engine.toggleRecording}
        llmEnabled={llmEnabled}
        allowHuggingFaceFallback={allowHuggingFaceFallback}
        llmStatus={llmStatus}
        aiCompatibility={engine.aiCompatibility}
        aiProviderMode={aiProviderMode}
        openaiKey={openaiKey}
        ollamaModel={ollamaModel}
        onLLMEnabledChange={setLLMEnabled}
        onAllowHuggingFaceFallbackChange={setAllowHuggingFaceFallback}
        onOpenAIKeyChange={(key) => void setOpenAIKey(key)}
        onOllamaModelChange={(model) => void setOllamaModel(model)}
        onAIProviderRefresh={initializeAIProvider}
        audienceContextSet={Boolean(engine.audienceContext)}
        onAudienceOpen={() => setAudienceModalOpen(true)}
        chatOpen={engine.chat.isOpen}
        chatHasUnread={engine.chat.hasUnread}
        onChatToggle={toggleChat}
        onEndSession={handleEndSession}
      />

      {engine.lessonMode.active && activeLessonTask && (
        <div className="border-b border-amber-400/15 bg-amber-400/8 px-4 py-3">
          <div className="mx-auto flex max-w-[1800px] flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <div className="text-[10px] font-mono uppercase tracking-[0.24em] text-amber-200/75">
                🎓 Lesson: {activeLesson?.title}
              </div>
              <div className="mt-1 text-sm font-medium text-white">{activeLessonTask.instruction}</div>
            </div>
            <div className="flex flex-wrap gap-2">
              {lessonChecklist.map((item) => (
                <div
                  key={item.label}
                  className={`rounded-full border px-3 py-1.5 text-[11px] font-mono ${
                    item.complete
                      ? 'border-emerald-400/30 bg-emerald-400/10 text-emerald-100'
                      : 'border-white/10 bg-white/[0.04] text-white/62'
                  }`}
                >
                  {item.complete ? '✅' : '⏳'} {item.label}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <div
        className="session-workspace mx-auto grid"
        style={{
          gridTemplateRows: libraryCollapsed
            ? 'clamp(150px,18vh,210px) minmax(0,1fr) 0px'
            : 'clamp(150px,18vh,210px) minmax(0,1fr) clamp(260px,27vh,340px)',
        }}
      >
        <div className="session-waveforms grid min-h-0 grid-cols-2">
          <div className="overflow-hidden rounded-md border border-white/6">
            <WaveformDisplay
              deck="A"
              waveformPeaks={engine.deckA.waveformPeaks}
              waveformBands={engine.deckA.waveformBands}
              currentTime={engine.deckA.currentTime}
              duration={engine.deckA.duration}
              playing={engine.deckA.playing}
              bpm={engine.deckA.bpm}
              trackName={engine.deckA.fileName}
              color="cyan"
              hotCues={engine.deckA.hotCues}
              loop={engine.deckA.loop}
              waveformZoom={engine.deckA.waveformZoom}
              waveformOffset={engine.deckA.waveformOffset}
              onZoomChange={(zoom) => engine.setWaveformZoom('A', zoom)}
              onOffsetChange={(offset) => engine.setWaveformOffset('A', offset)}
              onSeek={(time) => engine.seekTo('A', time)}
            />
          </div>
          <div className="overflow-hidden rounded-md border border-white/6">
            <WaveformDisplay
              deck="B"
              waveformPeaks={engine.deckB.waveformPeaks}
              waveformBands={engine.deckB.waveformBands}
              currentTime={engine.deckB.currentTime}
              duration={engine.deckB.duration}
              playing={engine.deckB.playing}
              bpm={engine.deckB.bpm}
              trackName={engine.deckB.fileName}
              color="purple"
              hotCues={engine.deckB.hotCues}
              loop={engine.deckB.loop}
              waveformZoom={engine.deckB.waveformZoom}
              waveformOffset={engine.deckB.waveformOffset}
              onZoomChange={(zoom) => engine.setWaveformZoom('B', zoom)}
              onOffsetChange={(offset) => engine.setWaveformOffset('B', offset)}
              onSeek={(time) => engine.seekTo('B', time)}
            />
          </div>
        </div>

        <div className="session-performance-grid grid min-h-0">
          <DeckPanel
            deck="A"
            state={engine.deckA}
            onPlay={() => engine.play('A')}
            onPause={() => engine.pause('A')}
            onCue={() => engine.cue('A')}
            onCuePress={() => engine.cuePress('A')}
            onCueRelease={() => engine.cueRelease('A')}
            onSync={() => engine.sync('A')}
            onSetMaster={() => engine.setMasterDeck('A')}
            onToggleKeyLock={() => engine.toggleKeyLock('A')}
            onToggleSlip={() => engine.toggleSlipMode('A')}
            onToggleQuantize={() => engine.toggleQuantize('A')}
            onTempoChange={(value) => engine.setTempo('A', value)}
            onNudge={(direction) => engine.nudge('A', direction)}
            onScratch={(delta, mode) => engine.scratch('A', delta, mode)}
            onLoadFile={(file) => engine.loadFile('A', file)}
            onLoadDraggedTrack={(track) => handleDraggedTrackLoad(track, 'A')}
            onPadTrigger={(pad, shifted, pressed) => engine.triggerPad('A', pad, shifted, pressed)}
            onSeekTo={(time) => engine.seekTo('A', time)}
            onFXTypeChange={(type) => engine.setDeckFXType('A', type)}
            onFXWetChange={(wet) => engine.setDeckFXWet('A', wet)}
            onFXBeatChange={(beat) => engine.setDeckFXBeatFraction('A', beat)}
            onFXActivate={() => engine.activateDeckFX('A')}
            onFXDeactivate={() => engine.deactivateDeckFX('A')}
            padMode={engine.padModeA}
            onPadModeChange={(mode) => engine.changePadMode('A', mode)}
            activePads={engine.activePadsA}
            samplerLoaded={engine.samplerLoadedA}
            jogAngle={engine.jogAngleA}
            loading={engine.loading === 'A'}
          />
          <MixerPanel
            crossfader={engine.crossfader}
            onCrossfaderChange={engine.updateCrossfader}
            volumeA={engine.deckA.volume * 100}
            volumeB={engine.deckB.volume * 100}
            onVolumeChange={(deck, value) => engine.setVolume(deck, value / 100)}
            levelA={engine.levels.levelA}
            levelB={engine.levels.levelB}
            peakA={engine.levels.peakA}
            peakB={engine.levels.peakB}
            masterOutputLevel={engine.mixer.levels.master}
            masterPeakLevel={engine.mixer.levels.masterPeak}
            masterLevel={engine.mixer.masterGain * 100}
            headphoneLevel={engine.headphoneLevel * 100}
            headphoneMix={engine.headphoneMix * 100}
            onMasterLevelChange={(value) => engine.setMasterLevel(value / 100)}
            onHeadphoneLevelChange={(value) => engine.setHeadphoneLevel(value / 100)}
            onHeadphoneMixChange={(value) => engine.setHeadphoneMix(value / 100)}
            eqA={engine.deckA.eq}
            eqB={engine.deckB.eq}
            onEQChange={engine.setEQ}
            cfxA={engine.cfxA}
            cfxB={engine.cfxB}
            onCFXChange={engine.setCFX}
            headphoneCueA={engine.headphoneCueA}
            headphoneCueB={engine.headphoneCueB}
            headphoneCueMaster={engine.headphoneCueMaster}
            onHeadphoneCue={engine.toggleHeadphoneCue}
            audioDevices={engine.audioDevices}
            masterOutputDeviceId={engine.masterOutputDeviceId}
            cueOutputDeviceId={engine.cueOutputDeviceId}
            sinkSelectionSupported={engine.sinkSelectionSupported}
            onMasterOutputDeviceChange={(deviceId) => void engine.setMasterOutputDevice(deviceId)}
            onCueOutputDeviceChange={(deviceId) => void engine.setCueOutputDevice(deviceId)}
            onRefreshAudioOutputs={() => void engine.refreshAudioOutputs()}
            smartFader={engine.smartFader}
            onSmartFaderToggle={engine.toggleSmartFader}
            onResetCFX={engine.resetCFX}
          />
          <DeckPanel
            deck="B"
            state={engine.deckB}
            onPlay={() => engine.play('B')}
            onPause={() => engine.pause('B')}
            onCue={() => engine.cue('B')}
            onCuePress={() => engine.cuePress('B')}
            onCueRelease={() => engine.cueRelease('B')}
            onSync={() => engine.sync('B')}
            onSetMaster={() => engine.setMasterDeck('B')}
            onToggleKeyLock={() => engine.toggleKeyLock('B')}
            onToggleSlip={() => engine.toggleSlipMode('B')}
            onToggleQuantize={() => engine.toggleQuantize('B')}
            onTempoChange={(value) => engine.setTempo('B', value)}
            onNudge={(direction) => engine.nudge('B', direction)}
            onScratch={(delta, mode) => engine.scratch('B', delta, mode)}
            onLoadFile={(file) => engine.loadFile('B', file)}
            onLoadDraggedTrack={(track) => handleDraggedTrackLoad(track, 'B')}
            onPadTrigger={(pad, shifted, pressed) => engine.triggerPad('B', pad, shifted, pressed)}
            onSeekTo={(time) => engine.seekTo('B', time)}
            onFXTypeChange={(type) => engine.setDeckFXType('B', type)}
            onFXWetChange={(wet) => engine.setDeckFXWet('B', wet)}
            onFXBeatChange={(beat) => engine.setDeckFXBeatFraction('B', beat)}
            onFXActivate={() => engine.activateDeckFX('B')}
            onFXDeactivate={() => engine.deactivateDeckFX('B')}
            padMode={engine.padModeB}
            onPadModeChange={(mode) => engine.changePadMode('B', mode)}
            activePads={engine.activePadsB}
            samplerLoaded={engine.samplerLoadedB}
            jogAngle={engine.jogAngleB}
            loading={engine.loading === 'B'}
          />
        </div>

        {!libraryCollapsed && (
          <div className="session-library-row grid min-h-0 grid-rows-[auto_minmax(0,1fr)]">
            <EnergyMeter
              energy={engine.energy}
              score={engine.performance.score}
              onToggleLibrary={() => setLibraryCollapsed(true)}
            />
            <TrackLibrary
              docked
              tracks={engine.libraryTracks.filter((track) => track.source === 'local')}
              query={engine.libraryQuery}
              onQueryChange={engine.setLibraryQuery}
              onAddFiles={engine.addLibraryFiles}
              onLoadTrack={engine.loadTrackToDeck}
              focusSummary={engine.libraryFocus.summary}
              focusStyleLabel={engine.libraryFocus.referenceStyleLabel}
              referenceTrackTitle={engine.libraryFocus.referenceTrackTitle}
              currentGuide={engine.currentGuide}
              onToggleDock={() => setLibraryCollapsed(true)}
            />
          </div>
        )}
      </div>
      {libraryCollapsed && (
        <button
          type="button"
          onClick={() => setLibraryCollapsed(false)}
          className="library-reopen fixed bottom-3 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-full border border-border/40 bg-card/95 px-3 py-2 text-[10px] font-mono uppercase tracking-widest text-muted-foreground shadow-[0_8px_24px_rgba(0,0,0,0.28)] backdrop-blur-sm transition-colors hover:text-foreground"
        >
          <Music2 className="h-4 w-4" />
          Track Library
        </button>
      )}
      {activeHighlight && (
        <div className="pointer-events-none fixed left-1/2 top-14 z-40 -translate-x-1/2">
          <div className="rounded-full border border-amber-400/50 bg-amber-400/18 px-4 py-2 text-[11px] font-mono font-semibold uppercase tracking-[0.18em] text-amber-100 shadow-[0_10px_28px_rgba(0,0,0,0.32)] backdrop-blur-sm">
            🤖 AI: {activeHighlight.message}
          </div>
        </div>
      )}
      <AIHud
        active
        mode={mode}
        feedbacks={engine.feedbacks}
        overlays={engine.overlays}
        transitionPlan={engine.transitionPlan}
        currentGuide={engine.currentGuide}
        learningGuide={learningGuide}
        automationCue={automationCue}
        decision={engine.decision}
        pendingActions={engine.pendingActions}
        lastExecutedActions={engine.lastExecutedActions}
        onExecutePendingActions={executeAIPendingActions}
        onClearPendingActions={clearAIPendingActions}
      />
      <MidiDebugPanel enabled={engine.midiDebug} log={engine.midiDebugLog} />
      <FeedbackNotification feedbacks={engine.feedbacks} />
      <XPToast events={engine.gamification.recentXPEvents} />
      <GamificationHud
        gamification={engine.gamification}
        streak={engine.performance.streak}
      />
      <AudienceContextModal
        open={audienceModalOpen}
        onOpenChange={setAudienceModalOpen}
      />
      <AIChatPanel
        isOpen={engine.chat.isOpen}
        isSending={engine.chat.isSending}
        hasUnread={engine.chat.hasUnread}
        messages={engine.chat.messages}
        onToggle={toggleChat}
        onSend={sendChatMessage}
      />

      {engine.smartFader && engine.deckA.loaded && engine.deckB.loaded && (
        <AutoTransition
          suggestion={engine.getTransitionSuggestion()}
          onExecute={engine.executeTransition}
        />
      )}
    </div>
  );
};

export default Session;
