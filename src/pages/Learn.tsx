import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, BookOpen, CheckCircle2, Lock, Sparkles } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  LESSON_CATEGORY_META,
  LESSON_LIBRARY,
  Lesson,
  buildLessonRecommendationFallback,
  getRecommendedLesson,
} from '@/lib/lessonSystem';
import { getChatResponse } from '@/lib/aiProviderService';
import { useDjSessionStore } from '@/store/useDjSessionStore';

const RECOMMENDATION_CACHE_KEY = 'dj-learn-recommendation';
const RULES_FALLBACK_PREFIX = "I'm currently in rules mode.";

function getDifficultySections() {
  return [
    { id: 'beginner', label: 'Beginner' },
    { id: 'intermediate', label: 'Intermediate' },
    { id: 'advanced', label: 'Advanced' },
  ] as const;
}

function getStatusTone(status: 'locked' | 'available' | 'in_progress' | 'completed') {
  switch (status) {
    case 'completed':
      return 'border-emerald-400/30 bg-emerald-400/8';
    case 'in_progress':
      return 'border-sky-400/30 bg-sky-400/8';
    case 'available':
      return 'border-white/10 bg-white/[0.04] hover:border-white/20';
    case 'locked':
    default:
      return 'border-white/6 bg-white/[0.02] opacity-70';
  }
}

const Learn = () => {
  const navigate = useNavigate();
  const gamification = useDjSessionStore((state) => state.gamification);
  const onboarding = useDjSessionStore((state) => state.onboarding);
  const lessonProgress = useDjSessionStore((state) => state.lessonProgress);
  const initializeAIProvider = useDjSessionStore((state) => state.initializeAIProvider);
  const [recommendation, setRecommendation] = useState('');
  const [loadingRecommendation, setLoadingRecommendation] = useState(false);

  const progressById = useMemo(
    () => new Map(lessonProgress.map((entry) => [entry.lessonId, entry])),
    [lessonProgress],
  );
  const recommendedLesson = useMemo(
    () => getRecommendedLesson(LESSON_LIBRARY, lessonProgress, onboarding),
    [lessonProgress, onboarding],
  );
  const completedCount = lessonProgress.filter((entry) => entry.status === 'completed').length;

  useEffect(() => {
    void initializeAIProvider().catch(() => {
      // Lessons can still run in rules mode.
    });
  }, [initializeAIProvider]);

  useEffect(() => {
    const signature = JSON.stringify({
      onboarding,
      lessonProgress: lessonProgress.map((entry) => ({
        lessonId: entry.lessonId,
        status: entry.status,
        completedTasks: entry.completedTasks,
      })),
    });
    const cachedFallback = buildLessonRecommendationFallback(recommendedLesson);

    try {
      const raw = window.localStorage.getItem(RECOMMENDATION_CACHE_KEY);
      if (raw) {
        const cached = JSON.parse(raw) as { signature?: string; text?: string };
        if (cached.signature === signature && typeof cached.text === 'string' && cached.text.trim().length > 0) {
          setRecommendation(cached.text);
          return;
        }
      }
    } catch {
      // Ignore cache failures and regenerate below.
    }

    let cancelled = false;
    setLoadingRecommendation(true);

    const prompt = `Based on this user's DJ progress: ${JSON.stringify({
      onboarding,
      lessonProgress: lessonProgress.map((entry) => ({
        lessonId: entry.lessonId,
        status: entry.status,
        completedTasks: entry.completedTasks.length,
      })),
      recommendedLesson: recommendedLesson?.title ?? null,
    })}. In one sentence, what should they focus on next?`;

    void getChatResponse(prompt, 'You are a DJ mentor making one concise next-step recommendation.', [])
      .then((response) => {
        if (cancelled) {
          return;
        }
        const nextText =
          !response || response.startsWith(RULES_FALLBACK_PREFIX) || response === 'Taking too long, try again'
            ? cachedFallback
            : response;
        setRecommendation(nextText);
        try {
          window.localStorage.setItem(RECOMMENDATION_CACHE_KEY, JSON.stringify({ signature, text: nextText }));
        } catch {
          // Ignore cache failures.
        }
      })
      .catch(() => {
        if (!cancelled) {
          setRecommendation(cachedFallback);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingRecommendation(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [lessonProgress, onboarding, recommendedLesson]);

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top,#171a21_0%,#101319_46%,#090b0f_100%)] text-foreground">
      <div className="mx-auto max-w-7xl px-6 py-8">
        <header className="rounded-[2rem] border border-white/10 bg-[linear-gradient(145deg,rgba(20,24,32,0.96),rgba(12,14,18,0.96))] px-8 py-8 shadow-[0_24px_60px_rgba(0,0,0,0.28)]">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <div className="text-[11px] font-mono uppercase tracking-[0.24em] text-emerald-300/75">DJ Mentor</div>
              <h1 className="mt-3 text-4xl font-semibold tracking-[-0.04em] text-white">Learn</h1>
              <p className="mt-3 max-w-2xl text-base text-white/64">
                Structured lessons for beatmatching, transitions, EQ control, set building, and performance craft.
              </p>
            </div>
            <div className="grid gap-3 rounded-2xl border border-white/8 bg-black/20 p-4 text-sm text-white/70 sm:grid-cols-3">
              <div>
                <div className="text-[10px] font-mono uppercase tracking-[0.2em] text-white/45">Level</div>
                <div className="mt-1 text-lg font-semibold text-white">Lv.{gamification.level} {gamification.levelTitle}</div>
              </div>
              <div>
                <div className="text-[10px] font-mono uppercase tracking-[0.2em] text-white/45">XP</div>
                <div className="mt-1 text-lg font-semibold text-amber-200">{gamification.totalXP}</div>
              </div>
              <div>
                <div className="text-[10px] font-mono uppercase tracking-[0.2em] text-white/45">Progress</div>
                <div className="mt-1 text-lg font-semibold text-white">{completedCount} of 15 lessons complete</div>
              </div>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Button variant="hero-outline" onClick={() => navigate('/session')}>
              Back to Session
            </Button>
            <Button
              variant="hero"
              onClick={() => {
                if (recommendedLesson) {
                  navigate(`/learn/${recommendedLesson.id}`);
                }
              }}
              disabled={!recommendedLesson}
            >
              Continue
              <ArrowRight className="h-4 w-4" />
            </Button>
          </div>
        </header>

        {!onboarding && (
          <section className="mt-6 rounded-2xl border border-amber-400/20 bg-amber-400/8 px-6 py-5">
            <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
              <div>
                <div className="text-[10px] font-mono uppercase tracking-[0.22em] text-amber-200/75">Assessment</div>
                <div className="mt-2 text-lg font-semibold text-white">Complete your skill assessment to get personalized lessons</div>
              </div>
              <Button variant="hero" size="sm" onClick={() => navigate('/onboarding')}>
                Start Assessment
              </Button>
            </div>
          </section>
        )}

        <section className="mt-6 rounded-2xl border border-white/10 bg-[linear-gradient(145deg,rgba(16,18,24,0.96),rgba(11,13,18,0.96))] px-6 py-5">
          <div className="flex items-center gap-2 text-amber-200">
            <Sparkles className="h-4 w-4" />
            <div className="text-sm font-semibold text-white">Mentor Recommendation</div>
          </div>
          <p className="mt-3 text-sm text-white/72">
            {loadingRecommendation ? 'Updating your next lesson recommendation...' : `🤖 Your mentor recommends: ${recommendation || buildLessonRecommendationFallback(recommendedLesson)}`}
          </p>
        </section>

        <div className="mt-8 grid gap-6 xl:grid-cols-3">
          {getDifficultySections().map((section) => (
            <section key={section.id} className="rounded-[1.75rem] border border-white/8 bg-[#11151c]/95 p-5">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-semibold text-white">{section.label}</h2>
                <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-white/40">
                  {LESSON_LIBRARY.filter((lesson) => lesson.difficulty === section.id).length} lessons
                </span>
              </div>
              <div className="mt-4 space-y-4">
                {LESSON_LIBRARY.filter((lesson) => lesson.difficulty === section.id).map((lesson) => {
                  const progress = progressById.get(lesson.id);
                  const status = progress?.status ?? 'locked';
                  const meta = LESSON_CATEGORY_META[lesson.category];
                  const prerequisiteTitles = lesson.prerequisites
                    .map((prerequisiteId) => LESSON_LIBRARY.find((candidate) => candidate.id === prerequisiteId)?.title)
                    .filter((title): title is string => Boolean(title));
                  return (
                    <article
                      key={lesson.id}
                      className={`rounded-2xl border p-4 transition-all ${getStatusTone(status)}`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="text-[10px] font-mono uppercase tracking-[0.2em] text-white/42">
                            {meta.icon} {meta.label}
                          </div>
                          <h3 className="mt-2 text-lg font-semibold text-white">{lesson.title}</h3>
                          <p className="mt-2 text-sm text-white/62">{lesson.description}</p>
                        </div>
                        <div className="shrink-0 text-right">
                          <div className="text-sm font-semibold text-amber-200">+{lesson.xpReward} XP</div>
                          <div className="mt-1 text-[10px] font-mono uppercase tracking-[0.2em] text-white/42">{lesson.estimatedMinutes} min</div>
                        </div>
                      </div>

                      <div className="mt-4 flex items-center justify-between text-xs">
                        <div className="text-white/55">
                          {status === 'completed'
                            ? 'Completed'
                            : status === 'in_progress'
                              ? 'In Progress'
                              : status === 'available'
                                ? 'Available'
                                : 'Locked'}
                        </div>
                        {status === 'completed' && <CheckCircle2 className="h-4 w-4 text-emerald-300" />}
                        {status === 'locked' && <Lock className="h-4 w-4 text-white/40" />}
                      </div>

                      {status === 'locked' && prerequisiteTitles.length > 0 && (
                        <div className="mt-3 text-xs text-white/45">Requires: {prerequisiteTitles.join(', ')}</div>
                      )}

                      <div className="mt-4">
                        {status === 'locked' ? (
                          <Button variant="deck" size="sm" className="w-full justify-center" disabled>
                            Locked
                          </Button>
                        ) : (
                          <Button variant="deck" size="sm" className="w-full justify-center" asChild>
                            <Link to={`/learn/${lesson.id}`}>{status === 'completed' ? 'Review Lesson' : 'Open Lesson'}</Link>
                          </Button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
};

export default Learn;
