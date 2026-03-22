import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, BookOpen, CheckCircle2, Lightbulb, Sparkles, Trophy } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import {
  LESSON_CATEGORY_META,
  LESSON_LIBRARY,
  LessonTaskResult,
  buildLessonCompletionFallback,
  buildLessonRecommendationFallback,
  buildLessonTaskFallbackText,
  formatTaskCriteria,
  getLessonById,
  getOnboardingXPMultiplier,
  getRecommendedLesson,
  getTaskXPReward,
} from '@/lib/lessonSystem';
import { getChatResponse } from '@/lib/aiProviderService';
import { useDjSessionStore } from '@/store/useDjSessionStore';

const RULES_FALLBACK_PREFIX = "I'm currently in rules mode.";
const LESSON_AI_TIMEOUT_MS = 8000;

interface LessonLocationState {
  lessonResult?: LessonTaskResult;
}

const LessonDetail = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { lessonId = '' } = useParams();
  const lesson = useMemo(() => getLessonById(lessonId), [lessonId]);
  const onboarding = useDjSessionStore((state) => state.onboarding);
  const lessonProgress = useDjSessionStore((state) => state.lessonProgress);
  const startLessonSession = useDjSessionStore((state) => state.startLessonSession);
  const updateLessonProgress = useDjSessionStore((state) => state.updateLessonProgress);
  const initializeAIProvider = useDjSessionStore((state) => state.initializeAIProvider);
  const [showHint, setShowHint] = useState(false);
  const [taskContent, setTaskContent] = useState('');
  const [loadingTaskContent, setLoadingTaskContent] = useState(false);
  const [completionMessage, setCompletionMessage] = useState('');
  const [loadingCompletionMessage, setLoadingCompletionMessage] = useState(false);

  const progress = useMemo(
    () => lessonProgress.find((entry) => entry.lessonId === lessonId) ?? null,
    [lessonId, lessonProgress],
  );
  const completedTasks = progress?.completedTasks ?? [];
  const currentTask = lesson?.tasks.find((task) => !completedTasks.includes(task.id)) ?? null;
  const currentTaskIndex = currentTask ? lesson?.tasks.findIndex((task) => task.id === currentTask.id) ?? 0 : (lesson?.tasks.length ?? 0) - 1;
  const taskNumber = Math.max(1, currentTaskIndex + 1);
  const allLessonsRecommended = useMemo(
    () => getRecommendedLesson(LESSON_LIBRARY, lessonProgress, onboarding),
    [lessonProgress, onboarding],
  );
  const lessonResult = (location.state as LessonLocationState | null)?.lessonResult;

  useEffect(() => {
    void initializeAIProvider().catch(() => {
      // Lesson copy falls back to templates if AI is unavailable.
    });
  }, [initializeAIProvider]);

  useEffect(() => {
    if (!lesson || !currentTask || (currentTask.type !== 'read' && currentTask.type !== 'watch_demo')) {
      setTaskContent('');
      return;
    }

    let cancelled = false;
    let timedOut = false;
    const fallback = buildLessonTaskFallbackText(lesson, currentTask, onboarding);
    const systemPrompt =
      currentTask.type === 'read'
        ? `You are a DJ mentor teaching "${lesson.title}".`
        : `You are a DJ mentor demonstrating "${lesson.title}" step by step.`;
    const userPrompt =
      currentTask.type === 'read'
        ? `Write a clear, practical explanation for this task: "${currentTask.instruction}"
The student is a ${onboarding?.experienceLevel ?? 'beginner'} with ${onboarding?.musicKnowledge ?? 'little'} music knowledge.
Keep it under 150 words. Be direct and practical, not generic.
Focus on: ${currentTask.instruction}`
        : `Give a step-by-step walkthrough for demonstrating: ${currentTask.instruction}
Make it concrete with specific actions like "move the crossfader to position X".`;

    setLoadingTaskContent(true);
    const timeoutId = window.setTimeout(() => {
      if (!cancelled) {
        timedOut = true;
        setTaskContent(fallback);
        setLoadingTaskContent(false);
      }
    }, LESSON_AI_TIMEOUT_MS);

    void getChatResponse(userPrompt, systemPrompt, [])
      .then((response) => {
        if (cancelled || timedOut) {
          return;
        }
        if (!response || response.startsWith(RULES_FALLBACK_PREFIX) || response === 'Taking too long, try again') {
          setTaskContent(fallback);
          return;
        }
        setTaskContent(response);
      })
      .catch(() => {
        if (!cancelled && !timedOut) {
          setTaskContent(fallback);
        }
      })
      .finally(() => {
        if (!cancelled && !timedOut) {
          window.clearTimeout(timeoutId);
          setLoadingTaskContent(false);
        }
      });

    return () => {
      cancelled = true;
      window.clearTimeout(timeoutId);
    };
  }, [currentTask, lesson, onboarding]);

  useEffect(() => {
    if (!lesson || progress?.status !== 'completed') {
      setCompletionMessage('');
      return;
    }

    let cancelled = false;
    let timedOut = false;
    const fallback = buildLessonCompletionFallback(lesson);
    const prompt = `The student just completed the lesson '${lesson.title}'.
Give them one encouraging sentence and one specific tip for their next practice.`;

    setLoadingCompletionMessage(true);
    const timeoutId = window.setTimeout(() => {
      if (!cancelled) {
        timedOut = true;
        setCompletionMessage(fallback);
        setLoadingCompletionMessage(false);
      }
    }, LESSON_AI_TIMEOUT_MS);

    void getChatResponse(prompt, 'You are a DJ mentor writing a concise completion note.', [])
      .then((response) => {
        if (cancelled || timedOut) {
          return;
        }
        setCompletionMessage(
          !response || response.startsWith(RULES_FALLBACK_PREFIX) || response === 'Taking too long, try again'
            ? fallback
            : response,
        );
      })
      .catch(() => {
        if (!cancelled && !timedOut) {
          setCompletionMessage(fallback);
        }
      })
      .finally(() => {
        if (!cancelled && !timedOut) {
          window.clearTimeout(timeoutId);
          setLoadingCompletionMessage(false);
        }
      });

    return () => {
      cancelled = true;
      window.clearTimeout(timeoutId);
    };
  }, [lesson, progress?.status]);

  if (!lesson || !progress) {
    return (
      <div className="min-h-screen bg-[#0b0d11] px-6 py-12 text-foreground">
        <div className="mx-auto max-w-3xl rounded-2xl border border-white/8 bg-card/95 px-8 py-14 text-center">
          <h1 className="text-3xl font-semibold text-white">Lesson not found</h1>
          <p className="mt-3 text-sm text-white/62">The lesson you&apos;re looking for does not exist or has not been initialized yet.</p>
          <Button variant="hero" className="mt-6" onClick={() => navigate('/learn')}>
            Back to Learn
          </Button>
        </div>
      </div>
    );
  }

  if (progress.status === 'locked') {
    const prerequisiteTitles = lesson.prerequisites
      .map((prerequisiteId) => LESSON_LIBRARY.find((candidate) => candidate.id === prerequisiteId)?.title)
      .filter((title): title is string => Boolean(title));

    return (
      <div className="min-h-screen bg-[#0b0d11] px-6 py-12 text-foreground">
        <div className="mx-auto max-w-3xl rounded-2xl border border-white/8 bg-card/95 px-8 py-14 text-center">
          <h1 className="text-3xl font-semibold text-white">{lesson.title} is locked</h1>
          <p className="mt-3 text-sm text-white/62">
            Complete these lessons first: {prerequisiteTitles.join(', ')}
          </p>
          <Button variant="hero" className="mt-6" onClick={() => navigate('/learn')}>
            Back to Learn
          </Button>
        </div>
      </div>
    );
  }

  const meta = LESSON_CATEGORY_META[lesson.category];
  const rewardMultiplier = getOnboardingXPMultiplier(onboarding);
  const recommendedNext = allLessonsRecommended?.id === lesson.id
    ? LESSON_LIBRARY.find((candidate) => candidate.id !== lesson.id && candidate.difficulty === lesson.difficulty && candidate.prerequisites.every((prerequisite) => lessonProgress.find((entry) => entry.lessonId === prerequisite)?.status === 'completed'))
    : allLessonsRecommended;

  const handleTaskComplete = () => {
    if (!currentTask) {
      return;
    }
    const xpAward = Math.max(1, Math.round(getTaskXPReward(lesson, currentTask.id) * rewardMultiplier));
    const nextCompletedTasks = Array.from(new Set([...completedTasks, currentTask.id]));
    const completedAt = nextCompletedTasks.length === lesson.tasks.length ? Date.now() : progress.completedAt;

    updateLessonProgress(lesson.id, (current) => ({
      ...current,
      completedTasks: nextCompletedTasks,
      xpEarned: current.xpEarned + xpAward,
      completedAt,
    }));

    toast.success(`🎓 +${xpAward} XP — ${currentTask.title}`);
  };

  const startPracticeSession = () => {
    if (!currentTask?.completionCriteria) {
      return;
    }
    startLessonSession(lesson.id, currentTask.id, currentTask.completionCriteria);
    navigate('/session');
  };

  const isCompleted = progress.status === 'completed';
  const criteriaLines = formatTaskCriteria(currentTask?.completionCriteria);

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top,#171a21_0%,#101319_46%,#090b0f_100%)] text-foreground">
      <div className="mx-auto max-w-6xl px-6 py-8">
        <div className="flex items-center justify-between">
          <Button variant="ghost" size="sm" className="gap-2 text-white/70" asChild>
            <Link to="/learn">
              <ArrowLeft className="h-4 w-4" />
              Back to Learn
            </Link>
          </Button>
          <div className="rounded-full border border-amber-400/25 bg-amber-400/10 px-3 py-1 text-[11px] font-mono uppercase tracking-[0.2em] text-amber-100">
            +{lesson.xpReward} XP
          </div>
        </div>

        <section className="mt-6 rounded-[2rem] border border-white/10 bg-[linear-gradient(145deg,rgba(20,24,32,0.96),rgba(12,14,18,0.96))] px-8 py-8 shadow-[0_24px_60px_rgba(0,0,0,0.28)]">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <div className="text-[11px] font-mono uppercase tracking-[0.24em] text-cyan-300/75">
                {meta.icon} {meta.label} / {lesson.difficulty}
              </div>
              <h1 className="mt-3 text-4xl font-semibold tracking-[-0.04em] text-white">{lesson.title}</h1>
              <p className="mt-3 max-w-2xl text-base text-white/64">{lesson.description}</p>
            </div>
            <div className="rounded-2xl border border-white/8 bg-black/20 px-4 py-3 text-right text-sm">
              <div className="text-[10px] font-mono uppercase tracking-[0.2em] text-white/45">Progress</div>
              <div className="mt-2 text-lg font-semibold text-white">
                {isCompleted ? `Task ${lesson.tasks.length} of ${lesson.tasks.length}` : `Task ${taskNumber} of ${lesson.tasks.length}`}
              </div>
            </div>
          </div>
        </section>

        {lessonResult && lessonResult.lessonId === lesson.id && (
          <section className={`mt-6 rounded-2xl border px-6 py-5 ${lessonResult.passed ? 'border-emerald-400/25 bg-emerald-400/8' : 'border-amber-400/20 bg-amber-400/8'}`}>
            <div className="text-sm font-semibold text-white">
              {lessonResult.passed ? 'Lesson practice passed' : 'Lesson practice needs another attempt'}
            </div>
            <div className="mt-2 text-sm text-white/68">
              {lessonResult.passed
                ? `You met the criteria for ${lesson.tasks.find((task) => task.id === lessonResult.taskId)?.title ?? 'this task'}.`
                : 'You were close, but one or more criteria were missed. Review the checklist below and try again.'}
            </div>
          </section>
        )}

        {!isCompleted && currentTask && (
          <section className="mt-6 grid gap-6 lg:grid-cols-[1.25fr_0.75fr]">
            <div className="rounded-2xl border border-white/10 bg-[#10141b]/95 p-6">
              <div className="flex items-center gap-2 text-cyan-200">
                <BookOpen className="h-4 w-4" />
                <div className="text-sm font-semibold text-white">{currentTask.title}</div>
              </div>
              <p className="mt-3 text-sm text-white/64">{currentTask.instruction}</p>

              {(currentTask.type === 'read' || currentTask.type === 'watch_demo') && (
                <div className="mt-5 rounded-2xl border border-white/8 bg-black/20 p-5">
                  <div className="text-[10px] font-mono uppercase tracking-[0.2em] text-white/45">
                    {currentTask.type === 'read' ? 'Lesson Brief' : 'Demo Walkthrough'}
                  </div>
                  <div className="mt-3 whitespace-pre-line text-sm leading-7 text-white/78">
                    {loadingTaskContent ? 'Generating lesson content...' : taskContent}
                  </div>
                  <div className="mt-5">
                    <Button variant="hero" size="sm" onClick={handleTaskComplete}>
                      Got it
                    </Button>
                  </div>
                </div>
              )}

              {(currentTask.type === 'practice' || currentTask.type === 'challenge') && (
                <div className="mt-5 rounded-2xl border border-white/8 bg-black/20 p-5">
                  <div className="text-[10px] font-mono uppercase tracking-[0.2em] text-white/45">
                    {currentTask.type === 'challenge' ? 'Challenge' : 'Practice'}
                  </div>
                  <ul className="mt-3 space-y-2 text-sm text-white/74">
                    {criteriaLines.map((line) => (
                      <li key={line}>• {line}</li>
                    ))}
                  </ul>
                  <div className="mt-5 flex flex-wrap items-center gap-3">
                    <Button variant="hero" size="sm" onClick={startPracticeSession}>
                      Start Practice Session
                    </Button>
                    {currentTask.type === 'challenge' && currentTask.hint && (
                      <Button variant="hero-outline" size="sm" onClick={() => setShowHint((current) => !current)}>
                        <Lightbulb className="h-4 w-4" />
                        {showHint ? 'Hide Hint' : 'Show Hint'}
                      </Button>
                    )}
                  </div>
                  {showHint && currentTask.hint && (
                    <div className="mt-4 rounded-xl border border-amber-400/20 bg-amber-400/8 px-4 py-3 text-sm text-amber-100">
                      {currentTask.hint}
                    </div>
                  )}
                </div>
              )}
            </div>

            <aside className="space-y-5">
              <section className="rounded-2xl border border-white/8 bg-[#0f1319]/95 p-5">
                <div className="text-[10px] font-mono uppercase tracking-[0.2em] text-white/45">Objectives</div>
                <ul className="mt-3 space-y-2 text-sm text-white/68">
                  {lesson.objectives.map((objective) => (
                    <li key={objective} className="flex items-start gap-2">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 text-emerald-300" />
                      <span>{objective}</span>
                    </li>
                  ))}
                </ul>
              </section>

              <section className="rounded-2xl border border-white/8 bg-[#0f1319]/95 p-5">
                <div className="text-[10px] font-mono uppercase tracking-[0.2em] text-white/45">Lesson Progress</div>
                <div className="mt-3 text-sm text-white/70">
                  {completedTasks.length} of {lesson.tasks.length} tasks complete
                </div>
                <div className="mt-4 space-y-2">
                  {lesson.tasks.map((task) => (
                    <div key={task.id} className={`rounded-xl border px-3 py-2 text-sm ${completedTasks.includes(task.id) ? 'border-emerald-400/25 bg-emerald-400/10 text-emerald-100' : 'border-white/8 bg-white/[0.03] text-white/62'}`}>
                      {task.title}
                    </div>
                  ))}
                </div>
              </section>
            </aside>
          </section>
        )}

        {isCompleted && (
          <section className="mt-6 rounded-[2rem] border border-emerald-400/20 bg-[linear-gradient(145deg,rgba(17,36,28,0.95),rgba(11,18,15,0.95))] px-8 py-10 text-center shadow-[0_24px_60px_rgba(0,0,0,0.28)]">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full border border-emerald-400/30 bg-emerald-400/12">
              <CheckCircle2 className="h-8 w-8 text-emerald-300" />
            </div>
            <h2 className="mt-5 text-4xl font-semibold tracking-[-0.04em] text-white">Lesson Complete!</h2>
            <div className="mt-3 text-lg text-amber-200">+{progress.xpEarned} XP earned</div>
            <div className="mt-6 rounded-2xl border border-white/8 bg-black/20 p-5 text-left">
              <div className="flex items-center gap-2 text-white">
                <Sparkles className="h-4 w-4 text-amber-200" />
                <div className="text-sm font-semibold">Mentor Note</div>
              </div>
              <p className="mt-3 text-sm leading-7 text-white/76">
                {loadingCompletionMessage ? 'Generating your completion note...' : completionMessage || buildLessonCompletionFallback(lesson)}
              </p>
            </div>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <Button
                variant="hero"
                onClick={() => navigate(recommendedNext ? `/learn/${recommendedNext.id}` : '/learn')}
              >
                Next Lesson
              </Button>
              <Button variant="hero-outline" onClick={() => navigate('/learn')}>
                Back to Learn
              </Button>
            </div>
          </section>
        )}

        {!isCompleted && (
          <section className="mt-6 rounded-2xl border border-white/8 bg-[#0f1319]/95 px-6 py-5">
            <div className="flex items-center gap-2 text-amber-200">
              <Trophy className="h-4 w-4" />
              <div className="text-sm font-semibold text-white">What comes after this?</div>
            </div>
            <p className="mt-3 text-sm text-white/66">
              {buildLessonRecommendationFallback(recommendedNext ?? null)}
            </p>
          </section>
        )}
      </div>
    </div>
  );
};

export default LessonDetail;
