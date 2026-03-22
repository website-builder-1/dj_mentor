import { useEffect, useMemo, useState } from 'react';
import type { CSSProperties } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  CheckCircle,
  Copy,
  Disc3,
  Headphones,
  Mic,
  Save,
  Sparkles,
  Target,
  Trophy,
  TrendingUp,
  Vault,
} from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { SessionReviewInput, SessionReviewNarrative, getRuleCoachMessage } from '@/lib/aiProviderService';
import { buildPracticeVaultEntry, loadPracticeVaultEntries, savePracticeVaultEntry } from '@/lib/practiceVault';
import { LessonTaskResult } from '@/lib/lessonSystem';
import { BADGES, getLevelFromXP } from '@/lib/xpSystem';
import { useDjSessionStore } from '@/store/useDjSessionStore';

function parseNarrative(text: string | null): SessionReviewNarrative | null {
  if (!text) {
    return null;
  }

  try {
    const parsed = JSON.parse(text) as Partial<SessionReviewNarrative>;
    if (
      typeof parsed.headline === 'string' &&
      typeof parsed.strengths === 'string' &&
      typeof parsed.improvement === 'string' &&
      typeof parsed.nextChallenge === 'string' &&
      typeof parsed.mentorQuote === 'string'
    ) {
      return {
        headline: parsed.headline,
        strengths: parsed.strengths,
        improvement: parsed.improvement,
        nextChallenge: parsed.nextChallenge,
        mentorQuote: parsed.mentorQuote,
      };
    }
  } catch {
    return null;
  }

  return null;
}

function buildReviewInput(
  reviewSummary: ReturnType<typeof useDjSessionStore.getState>['ai']['reviewSummary'],
  gamification: ReturnType<typeof useDjSessionStore.getState>['gamification'],
): SessionReviewInput {
  const finalScore = reviewSummary.scoreTimeline.at(-1)?.score ?? 60;
  const timelineDurationMs =
    reviewSummary.scoreTimeline.length > 1
      ? Math.max(0, reviewSummary.scoreTimeline.at(-1)!.timestamp - reviewSummary.scoreTimeline[0]!.timestamp)
      : 0;
  const sessionDurationMinutes = Math.max(
    1,
    Math.round(Math.max(reviewSummary.recordingMeta.durationMs, timelineDurationMs) / 60000),
  );
  const previousLevel = getLevelFromXP(Math.max(0, gamification.totalXP - gamification.sessionXP));
  const currentLevel = getLevelFromXP(gamification.totalXP);
  const badgeNames = BADGES
    .filter((badge) => gamification.sessionBadges.includes(badge.id))
    .map((badge) => badge.name);
  const averageBPMValues = reviewSummary.trackHistory
    .map((entry) => entry.bpm)
    .filter((bpm): bpm is number => typeof bpm === 'number' && Number.isFinite(bpm));

  return {
    score: finalScore,
    sessionDurationMinutes,
    successfulTransitions: reviewSummary.successfulTransitions,
    mistakeCounts: Object.fromEntries(reviewSummary.mistakeCounts.map((entry) => [entry.type, entry.count])),
    topMistake: reviewSummary.mistakeCounts[0]?.description,
    totalXP: gamification.sessionXP,
    level: currentLevel.level,
    levelTitle: currentLevel.title,
    levelledUp: currentLevel.level > previousLevel.level,
    badges: badgeNames,
    trackHistory: reviewSummary.trackHistory.map((entry) => entry.fileName),
    averageBPM:
      averageBPMValues.length > 0
        ? Number((averageBPMValues.reduce((sum, bpm) => sum + bpm, 0) / averageBPMValues.length).toFixed(1))
        : undefined,
  };
}

function getSessionDurationMinutes(
  reviewSummary: ReturnType<typeof useDjSessionStore.getState>['ai']['reviewSummary'],
): number {
  const timelineDurationMs =
    reviewSummary.scoreTimeline.length > 1
      ? Math.max(0, reviewSummary.scoreTimeline.at(-1)!.timestamp - reviewSummary.scoreTimeline[0]!.timestamp)
      : 0;

  return Math.max(reviewSummary.recordingMeta.durationMs, timelineDurationMs) / 60000;
}

const SessionReview = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const reviewSummary = useDjSessionStore((state) => state.ai.reviewSummary);
  const gamification = useDjSessionStore((state) => state.gamification);
  const llmEnabled = useDjSessionStore((state) => state.ai.llm.enabled);
  const llmStatus = useDjSessionStore((state) => state.ai.llm.status);
  const generateReviewSummary = useDjSessionStore((state) => state.generateReviewSummary);
  const recordingTranscriptStatus = useDjSessionStore((state) => state.ai.recordingTranscriptStatus);
  const generateRecordingInsights = useDjSessionStore((state) => state.generateRecordingInsights);
  const resetSession = useDjSessionStore((state) => state.resetSession);

  const [displayedScore, setDisplayedScore] = useState(0);
  const [showTimedFallback, setShowTimedFallback] = useState(false);
  const [vaultRevision, setVaultRevision] = useState(0);

  const scoreHistory = reviewSummary.scoreTimeline.map((entry) => entry.score);
  const historySlice = scoreHistory.slice(-30);
  const maxScore = Math.max(...historySlice, 100);
  const finalScore = reviewSummary.scoreTimeline.at(-1)?.score ?? 60;
  const totalMistakes = reviewSummary.mistakeCounts.reduce((sum, entry) => sum + entry.count, 0);
  const recordingSeconds = reviewSummary.recordingMeta.durationMs > 0
    ? Math.round(reviewSummary.recordingMeta.durationMs / 1000)
    : 0;
  const sessionBadges = BADGES.filter((badge) => gamification.sessionBadges.includes(badge.id));
  const currentLevel = getLevelFromXP(gamification.totalXP);
  const previousLevel = getLevelFromXP(Math.max(0, gamification.totalXP - gamification.sessionXP));
  const leveledUpThisSession = currentLevel.level > previousLevel.level;
  const sessionDurationMinutes = getSessionDurationMinutes(reviewSummary);
  const currentShowreel = useMemo(
    () =>
      buildPracticeVaultEntry({
        reviewSummary,
        gamification,
        mode: reviewSummary.modeUsed,
        recordingFileName: reviewSummary.recordingMeta.fileName,
      }),
    [gamification, reviewSummary],
  );
  const hasSessionData =
    reviewSummary.successfulTransitions > 0 ||
    reviewSummary.scoreTimeline.length > 2 ||
    sessionDurationMinutes > 0.5;
  const reviewInput = useMemo(() => buildReviewInput(reviewSummary, gamification), [reviewSummary, gamification]);
  const fallbackNarrative = useMemo(() => getRuleCoachMessage(reviewInput), [reviewInput]);
  const aiNarrative = useMemo(() => parseNarrative(reviewSummary.aiSummary.text), [reviewSummary.aiSummary.text]);
  const displayedNarrative = aiNarrative ?? (!llmEnabled || showTimedFallback || llmStatus === 'error' ? fallbackNarrative : null);
  const showNarrativeLoading = !displayedNarrative && llmStatus === 'generating-summary';
  const lessonResult = ((location.state as { lessonResult?: LessonTaskResult; returnToLesson?: string } | null)?.lessonResult) ?? null;
  const returnToLesson = ((location.state as { lessonResult?: LessonTaskResult; returnToLesson?: string } | null)?.returnToLesson) ?? null;
  const narrativeSourceLabel = aiNarrative
    ? reviewSummary.aiSummary.source === 'llm-local'
      ? 'Ollama'
      : reviewSummary.aiSummary.source === 'llm-openai'
        ? 'OpenAI'
        : reviewSummary.aiSummary.source === 'llm-hf'
          ? 'LLM (HF)'
      : 'Rules'
    : 'Rules';

  const savedShowreels = useMemo(() => loadPracticeVaultEntries(), [vaultRevision]);
  const currentShowreelSaved = savedShowreels.some((entry) => entry.sourceSignature === currentShowreel.sourceSignature);

  const handleSaveShowreel = () => {
    savePracticeVaultEntry(currentShowreel);
    setVaultRevision((current) => current + 1);
    toast.success('Saved this session to the Practice Vault.');
  };

  const handleCopyShowreel = async () => {
    try {
      await navigator.clipboard.writeText(currentShowreel.shareText);
      toast.success('Showreel summary copied.');
    } catch {
      toast.error('Clipboard copy failed.');
    }
  };

  useEffect(() => {
    setDisplayedScore(0);
    const startedAt = performance.now();
    let frameId = 0;
    const durationMs = 900;

    const tick = (timestamp: number) => {
      const progress = Math.min(1, (timestamp - startedAt) / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplayedScore(Math.round(finalScore * eased));
      if (progress < 1) {
        frameId = window.requestAnimationFrame(tick);
      }
    };

    frameId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(frameId);
    };
  }, [finalScore]);

  useEffect(() => {
    if (!hasSessionData) {
      return;
    }
    setShowTimedFallback(false);
    void generateReviewSummary();

    const timeoutId = window.setTimeout(() => {
      setShowTimedFallback(true);
    }, 8000);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [generateReviewSummary, hasSessionData]);

  const startNewSession = () => {
    resetSession();
    navigate('/session');
  };

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top,#1b1d24_0%,#111318_45%,#0b0d11_100%)]">
      <header className="flex h-14 items-center justify-between border-b border-border/50 bg-card/90 px-6 backdrop-blur-sm">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => navigate('/session')}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <Headphones className="h-4 w-4 text-primary" />
          <span className="font-semibold text-foreground">Session Review</span>
        </div>
        <Button variant="hero" size="sm" onClick={startNewSession}>
          New Session
        </Button>
      </header>

      <div className="scale-aware-content mx-auto flex flex-col gap-8 px-6 py-8" style={{ '--scale-content-width': '82rem' } as CSSProperties}>
        {lessonResult && (
          <section className={`rounded-2xl border px-6 py-5 shadow-[0_20px_44px_rgba(0,0,0,0.24)] ${
            lessonResult.passed
              ? 'border-emerald-400/25 bg-emerald-400/8'
              : 'border-amber-400/20 bg-amber-400/8'
          }`}>
            <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
              <div>
                <div className="text-[10px] font-mono uppercase tracking-[0.24em] text-white/48">Lesson Review</div>
                <h2 className="mt-2 text-2xl font-semibold tracking-[-0.03em] text-white">
                  {lessonResult.passed ? 'Lesson criteria passed' : 'Lesson criteria missed'}
                </h2>
                <p className="mt-2 text-sm text-white/70">
                  Score {lessonResult.result.score} / Transitions {lessonResult.result.successfulTransitions} / Duration {lessonResult.result.sessionDurationSeconds}s
                </p>
              </div>
              {returnToLesson && (
                <Button variant="hero" size="sm" onClick={() => navigate(returnToLesson, { state: { lessonResult } })}>
                  Return to Lesson
                </Button>
              )}
            </div>
            <div className="mt-4 grid gap-2 md:grid-cols-2">
              {lessonResult.criteriaChecklist.map((item) => (
                <div
                  key={item.label}
                  className={`rounded-xl border px-4 py-3 text-sm ${
                    item.complete
                      ? 'border-emerald-400/25 bg-black/15 text-emerald-100'
                      : 'border-white/10 bg-black/15 text-white/68'
                  }`}
                >
                  {item.complete ? '✅' : '⏳'} {item.label}
                </div>
              ))}
            </div>
            {lessonResult.xpAwarded > 0 && (
              <div className="mt-4 text-sm font-medium text-amber-200">+{lessonResult.xpAwarded} XP earned from this task</div>
            )}
          </section>
        )}

        {!hasSessionData && (
          <section className="rounded-2xl border border-white/8 bg-card/95 px-8 py-14 text-center shadow-[0_20px_44px_rgba(0,0,0,0.24)]">
            <div className="mx-auto max-w-md">
              <div className="text-[10px] font-mono uppercase tracking-[0.24em] text-muted-foreground">Session Review</div>
              <h2 className="mt-3 text-3xl font-semibold tracking-[-0.03em] text-foreground">Complete a session to see your review</h2>
              <p className="mt-3 text-sm text-muted-foreground">
                Mix a few tracks, land some transitions, then come back here for your score, narrative, badges, and progression.
              </p>
              <div className="mt-6 flex items-center justify-center gap-3">
                <Button variant="hero" size="sm" onClick={() => navigate('/session')}>
                  Start Session
                </Button>
              </div>
            </div>
          </section>
        )}

        {hasSessionData && (
          <>
        <section className="grid gap-4 lg:grid-cols-[1.25fr_0.75fr_0.75fr]">
          <div className="rounded-2xl border border-amber-400/20 bg-[linear-gradient(135deg,rgba(36,24,10,0.95),rgba(18,20,25,0.95))] p-6 shadow-[0_24px_50px_rgba(0,0,0,0.32)]">
            <div className="text-[10px] font-mono uppercase tracking-[0.24em] text-white/45">Final Score</div>
            <div className="mt-4 flex items-end gap-4">
              <div className={`font-mono text-6xl font-bold tabular-nums ${
                finalScore >= 80 ? 'text-neon-green' : finalScore >= 50 ? 'text-neon-amber' : 'text-neon-red'
              }`}>
                {displayedScore}
              </div>
              <div className="mb-2 rounded-full border border-white/10 bg-black/25 px-3 py-1 text-sm font-medium text-amber-200">
                Level {gamification.level} — {gamification.levelTitle}
              </div>
            </div>
            <div className="mt-6 flex flex-wrap items-center gap-3 text-sm">
              <div className="rounded-full border border-amber-400/20 bg-amber-400/10 px-3 py-1.5 font-mono text-amber-100">
                +{gamification.sessionXP} XP
              </div>
              {leveledUpThisSession && (
                <div className="rounded-full border border-emerald-400/20 bg-emerald-400/10 px-3 py-1.5 font-mono text-emerald-200">
                  Level Up: {currentLevel.title}
                </div>
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-border/30 bg-card/95 p-6">
            <div className="text-[10px] font-mono uppercase tracking-[0.24em] text-muted-foreground">Transitions</div>
            <div className="mt-4 font-mono text-5xl font-bold text-neon-green">{reviewSummary.successfulTransitions}</div>
            <div className="mt-2 text-sm text-muted-foreground">Clean handoffs landed this session.</div>
          </div>

          <div className="rounded-2xl border border-border/30 bg-card/95 p-6">
            <div className="text-[10px] font-mono uppercase tracking-[0.24em] text-muted-foreground">Best Streak</div>
            <div className="mt-4 font-mono text-5xl font-bold text-neon-amber">{reviewSummary.bestStreak}</div>
            <div className="mt-2 text-sm text-muted-foreground">Longest run of positive scored actions.</div>
          </div>
        </section>

        {hasSessionData && (
          <section className="rounded-2xl border border-cyan-400/20 bg-[linear-gradient(180deg,rgba(10,18,24,0.98),rgba(10,12,16,0.98))] p-6 shadow-[0_24px_54px_rgba(0,0,0,0.3)]">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
              <div>
                <div className="flex items-center gap-2 text-[10px] font-mono uppercase tracking-[0.24em] text-cyan-300/70">
                  <Vault className="h-4 w-4" />
                  Practice Vault
                </div>
                <h2 className="mt-3 text-3xl font-semibold tracking-[-0.03em] text-white">
                  Turn this session into a showreel
                </h2>
                <p className="mt-3 max-w-3xl text-sm leading-7 text-white/68">
                  Save the session recap, the best moments, and the next challenge so you can come back to your own progress later.
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <Button variant="hero" size="sm" onClick={handleSaveShowreel}>
                  <Save className="mr-2 h-4 w-4" />
                  {currentShowreelSaved ? 'Update Vault Entry' : 'Save to Vault'}
                </Button>
                <Button variant="deck" size="sm" onClick={handleCopyShowreel}>
                  <Copy className="mr-2 h-4 w-4" />
                  Copy Summary
                </Button>
                <Button variant="outline" size="sm" onClick={() => navigate('/vault')}>
                  Open Vault
                </Button>
              </div>
            </div>
            <div className="mt-6 grid gap-4 xl:grid-cols-3">
              {currentShowreel.showreelMoments.map((moment) => (
                <div key={`${moment.label}-${moment.timestamp}`} className="rounded-xl border border-white/10 bg-white/[0.04] p-4">
                  <div className="flex items-center justify-between gap-2 text-[10px] font-mono uppercase tracking-[0.22em] text-white/45">
                    <span>{moment.label}</span>
                    <span>{moment.timestamp}</span>
                  </div>
                  <p className="mt-3 text-sm leading-6 text-white/76">{moment.detail}</p>
                  <div className="mt-4 flex items-center justify-between text-[10px] font-mono uppercase tracking-[0.18em] text-white/45">
                    <span>{moment.emphasis}</span>
                    <span>{moment.score}</span>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        <section className="rounded-2xl border border-amber-400/20 bg-card/95 p-6 shadow-[0_20px_44px_rgba(0,0,0,0.24)]">
          <div className="mb-5 flex items-center gap-2">
            <Award className="h-4 w-4 text-amber-300" />
            <h2 className="text-sm font-medium text-foreground">Achievements</h2>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {BADGES.map((badge) => {
              const unlocked = gamification.unlockedBadges.includes(badge.id);
              const earnedThisSession = gamification.sessionBadges.includes(badge.id);

              return (
                <div
                  key={badge.id}
                  className={`rounded-xl border px-4 py-4 transition-colors ${
                    unlocked
                      ? earnedThisSession
                        ? 'border-amber-400/30 bg-amber-400/10'
                        : 'border-white/10 bg-black/15'
                      : 'border-white/6 bg-black/10 opacity-55'
                  }`}
                >
                  <div className={`text-3xl ${unlocked ? '' : 'grayscale'}`}>{badge.emoji}</div>
                  <div className="mt-3 flex items-center justify-between gap-3">
                    <div className="text-sm font-semibold text-foreground">{badge.name}</div>
                    {earnedThisSession && (
                      <span className="rounded-full border border-amber-400/20 bg-amber-400/10 px-2 py-0.5 text-[10px] font-mono uppercase tracking-[0.16em] text-amber-200">
                        New
                      </span>
                    )}
                  </div>
                  <div className="mt-1 text-xs text-muted-foreground">{badge.description}</div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="rounded-2xl border border-primary/20 bg-[linear-gradient(180deg,rgba(17,20,26,0.98),rgba(12,15,20,0.98))] p-6 shadow-[0_24px_54px_rgba(0,0,0,0.3)]">
          <div className="mb-5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-primary" />
              <h2 className="text-sm font-medium text-primary">Mentor Narrative</h2>
              <span className="rounded-full border border-white/10 bg-black/20 px-2.5 py-1 text-[10px] font-mono uppercase tracking-[0.18em] text-white/55">
                {narrativeSourceLabel}
              </span>
            </div>
            <Button
              variant="deck"
              size="sm"
              className="h-7 text-[10px] font-mono"
              onClick={() => void generateReviewSummary()}
              disabled={llmStatus === 'generating-summary'}
            >
              {llmStatus === 'generating-summary' ? 'Generating...' : 'Refresh Narrative'}
            </Button>
          </div>

          {displayedNarrative ? (
            <div className="animate-fade-up">
              <h3 className="text-3xl font-semibold tracking-[-0.03em] text-white">{displayedNarrative.headline}</h3>
              <div className="mt-6 grid gap-4 xl:grid-cols-3">
                <div className="rounded-xl border border-white/8 bg-black/20 p-4">
                  <div className="flex items-center gap-2 text-sm font-medium text-emerald-300">
                    <CheckCircle className="h-4 w-4" />
                    Strengths
                  </div>
                  <p className="mt-3 text-sm leading-6 text-white/78">{displayedNarrative.strengths}</p>
                </div>
                <div className="rounded-xl border border-white/8 bg-black/20 p-4">
                  <div className="flex items-center gap-2 text-sm font-medium text-amber-200">
                    <Target className="h-4 w-4" />
                    To Improve
                  </div>
                  <p className="mt-3 text-sm leading-6 text-white/78">{displayedNarrative.improvement}</p>
                </div>
                <div className="rounded-xl border border-white/8 bg-black/20 p-4">
                  <div className="flex items-center gap-2 text-sm font-medium text-sky-300">
                    <Trophy className="h-4 w-4" />
                    Next Challenge
                  </div>
                  <p className="mt-3 text-sm leading-6 text-white/78">{displayedNarrative.nextChallenge}</p>
                </div>
              </div>
              <p className="mt-5 border-t border-white/8 pt-4 text-sm italic text-white/56">
                “{displayedNarrative.mentorQuote}”
              </p>
            </div>
          ) : showNarrativeLoading ? (
            <div className="grid gap-4 xl:grid-cols-3">
              {[0, 1, 2].map((index) => (
                <div key={index} className="rounded-xl border border-white/8 bg-black/20 p-4">
                  <div className="h-4 w-24 rounded bg-white/10 animate-pulse" />
                  <div className="mt-4 space-y-2">
                    <div className="h-3 rounded bg-white/10 animate-pulse" />
                    <div className="h-3 rounded bg-white/10 animate-pulse" />
                    <div className="h-3 w-5/6 rounded bg-white/10 animate-pulse" />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-xl border border-white/8 bg-black/20 p-4 text-sm text-white/72">
              Narrative unavailable right now. The rules-based review will appear here on the next refresh.
            </div>
          )}
        </section>

        <section className="grid gap-8 xl:grid-cols-[1.2fr_0.8fr]">
          <div className="rounded-2xl border border-border/30 bg-card/95 p-6">
            <h3 className="mb-4 flex items-center gap-2 text-sm font-medium text-foreground">
              <TrendingUp className="h-4 w-4 text-primary" />
              Score Timeline
            </h3>
            <div className="flex h-32 items-end gap-0.5">
              {historySlice.map((score, index) => (
                <div
                  key={`${score}-${index}`}
                  className={`flex-1 rounded-t transition-all ${
                    score >= 80 ? 'bg-primary/60' : score >= 50 ? 'bg-accent/60' : 'bg-destructive/60'
                  }`}
                  style={{ height: `${(score / maxScore) * 100}%` }}
                />
              ))}
            </div>
            <div className="mt-2 flex justify-between">
              <span className="text-[9px] font-mono text-muted-foreground">Start</span>
              <span className="text-[9px] font-mono text-muted-foreground">End</span>
            </div>
          </div>

          <div className="rounded-2xl border border-border/30 bg-card/95 p-6">
            <h3 className="mb-4 flex items-center gap-2 text-sm font-medium text-foreground">
              <Mic className="h-4 w-4 text-primary" />
              Session Meta
            </h3>
            <div className="space-y-3 text-xs font-mono text-muted-foreground">
              <p>Mode: <span className="text-foreground">{reviewSummary.modeUsed}</span></p>
              <p>Current streak at finish: <span className="text-foreground">{reviewSummary.currentStreak}</span></p>
              <p>Tracks loaded: <span className="text-foreground">{reviewSummary.trackHistory.length}</span></p>
              <p>Mistakes logged: <span className="text-foreground">{totalMistakes}</span></p>
              <p>
                Recording:
                <span className="text-foreground">
                  {' '}
                  {reviewSummary.recordingMeta.fileName
                    ? `${recordingSeconds}s captured`
                    : reviewSummary.recordingMeta.active
                      ? 'still recording'
                      : 'not captured'}
                </span>
              </p>
            </div>
          </div>
        </section>

        <section className="grid gap-8 xl:grid-cols-[0.95fr_1.05fr]">
          <div className="rounded-2xl border border-border/30 bg-card/95 p-6">
            <h3 className="mb-4 flex items-center gap-2 text-sm font-medium text-foreground">
              <AlertTriangle className="h-4 w-4 text-accent" />
              Mistake Breakdown
            </h3>
            {reviewSummary.mistakeCounts.length > 0 ? (
              <div className="space-y-3">
                {reviewSummary.mistakeCounts.map((mistake) => (
                  <div key={mistake.type} className="flex items-center justify-between border-b border-border/20 py-2 last:border-0">
                    <div>
                      <p className="text-xs font-medium text-foreground">{mistake.description}</p>
                      <p className="text-[10px] font-mono text-muted-foreground">
                        Occurred {mistake.count} time{mistake.count > 1 ? 's' : ''}
                      </p>
                    </div>
                    <span className="text-xs font-mono text-neon-red">{mistake.count}x</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">No major issues were logged this session.</p>
            )}
          </div>

          <div className="rounded-2xl border border-border/30 bg-card/95 p-6">
            <h3 className="mb-4 flex items-center gap-2 text-sm font-medium text-foreground">
              <Disc3 className="h-4 w-4 text-primary" />
              Track History
            </h3>
            {reviewSummary.trackHistory.length > 0 ? (
              <div className="space-y-2">
                {reviewSummary.trackHistory.slice().reverse().map((track) => (
                  <div key={`${track.id}-${track.deckId}-${track.loadedAt}`} className="flex items-center justify-between gap-4 text-xs font-mono">
                    <div className="min-w-0">
                      <p className="truncate text-foreground">{track.fileName}</p>
                      <p className="text-muted-foreground">
                        Deck {track.deckId}
                        {track.bpm ? `  |  ${track.bpm.toFixed(0)} BPM` : ''}
                        {track.key ? `  |  ${track.key}` : ''}
                      </p>
                    </div>
                    <span className="shrink-0 text-muted-foreground">
                      {new Date(track.loadedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">No tracks were captured in this review.</p>
            )}
          </div>
        </section>

        <section className="rounded-2xl border border-border/30 bg-card/95 p-6">
          <h3 className="mb-4 flex items-center gap-2 text-sm font-medium text-foreground">
            <CheckCircle className="h-4 w-4 text-primary" />
            Session Timeline
          </h3>
          <div className="max-h-64 space-y-2 overflow-auto">
            {reviewSummary.feedbackTimeline.length === 0 ? (
              <p className="text-xs font-mono text-muted-foreground">No feedback recorded. Start a session first.</p>
            ) : (
              reviewSummary.feedbackTimeline.slice().reverse().map((feedback) => {
                const color = feedback.type === 'success'
                  ? 'text-neon-green'
                  : feedback.type === 'error'
                    ? 'text-neon-red'
                    : feedback.type === 'warning'
                      ? 'text-neon-amber'
                      : 'text-muted-foreground';
                const dot = feedback.type === 'success'
                  ? 'bg-primary'
                  : feedback.type === 'error'
                    ? 'bg-destructive'
                    : feedback.type === 'warning'
                      ? 'bg-accent'
                      : 'bg-muted-foreground';

                return (
                  <div key={feedback.id} className="flex items-center gap-3 text-xs font-mono">
                    <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${dot}`} />
                    <span className={color}>{feedback.text}</span>
                  </div>
                );
              })
            )}
          </div>
        </section>

        <section className="rounded-2xl border border-border/30 bg-card/95 p-6">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h3 className="text-sm font-medium text-foreground">Recording Transcript</h3>
            <Button
              variant="deck"
              size="sm"
              className="h-7 text-[10px] font-mono"
              onClick={() => void generateRecordingInsights()}
              disabled={recordingTranscriptStatus === 'generating'}
            >
              {recordingTranscriptStatus === 'generating' ? 'Transcribing...' : 'Generate Transcript'}
            </Button>
          </div>
          <div className="space-y-2 text-xs font-mono text-muted-foreground">
            <p>
              Status:{' '}
              <span className="text-foreground">
                {recordingTranscriptStatus === 'ready'
                  ? 'Ready'
                  : recordingTranscriptStatus === 'generating'
                    ? 'Generating'
                    : recordingTranscriptStatus === 'error'
                      ? 'Error'
                      : 'Idle'}
              </span>
            </p>
            <p className="text-foreground">
              {reviewSummary.recordingInsights.transcript.text ?? 'No transcript yet. Stop a recording to generate one.'}
            </p>
            <p>
              Source:{' '}
              <span className="text-foreground">
                {reviewSummary.recordingInsights.transcript.source === 'huggingface-asr'
                  ? `HF ASR (${reviewSummary.recordingInsights.transcript.model || 'model'})`
                  : reviewSummary.recordingInsights.transcript.source === 'rule'
                    ? 'Rule-based'
                    : 'Unavailable'}
              </span>
            </p>
            {reviewSummary.recordingInsights.labels.length > 0 && (
              <div>
                <p className="mb-1 text-foreground">Audio labels:</p>
                <div className="flex flex-wrap gap-2">
                  {reviewSummary.recordingInsights.labels.slice(0, 5).map((label) => (
                    <span key={label.label} className="rounded-full border border-border/40 bg-secondary px-2 py-1 text-[10px] text-foreground">
                      {label.label} {(label.score * 100).toFixed(0)}%
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>
          </>
        )}
      </div>
    </div>
  );
};

export default SessionReview;
