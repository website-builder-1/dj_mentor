import { describe, expect, it } from 'vitest';

import {
  buildLessonCompletionFallback,
  buildLessonRecommendationFallback,
  buildLessonTaskFallbackText,
  checkTaskCompletion,
  formatTaskCriteria,
  getAvailableLessons,
  getLessonById,
  getLessons,
  getOnboardingXPMultiplier,
  getRecommendedLesson,
  getTaskCriteriaChecklist,
  getTaskXPReward,
  syncLessonProgress,
} from '@/lib/lessonSystem';
import type { Lesson, LessonProgress, LessonSessionResult, OnboardingData, TaskCriteria } from '@/lib/lessonSystem';

function makeResult(overrides: Partial<LessonSessionResult> = {}): LessonSessionResult {
  return {
    score: 80,
    successfulTransitions: 2,
    mistakeCounts: {},
    sessionDurationSeconds: 60,
    finalBpmDiff: 1.5,
    ...overrides,
  };
}

function makeOnboarding(overrides: Partial<OnboardingData> = {}): OnboardingData {
  return {
    experienceLevel: 'beginner',
    musicKnowledge: 'none',
    goals: [],
    completedAt: Date.now(),
    ...overrides,
  };
}

describe('lessonSystem', () => {
  const allLessons = getLessons();

  describe('getLessons / getLessonById', () => {
    it('returns all lessons', () => {
      expect(allLessons.length).toBeGreaterThan(0);
    });

    it('finds a lesson by id', () => {
      const lesson = getLessonById('intro-bpm');
      expect(lesson).not.toBeNull();
      expect(lesson?.title).toBe('What is BPM?');
    });

    it('returns null for unknown id', () => {
      expect(getLessonById('does-not-exist')).toBeNull();
    });
  });

  describe('getTaskXPReward', () => {
    it('distributes XP evenly across tasks', () => {
      const lesson = getLessonById('intro-bpm')!;
      const total = lesson.tasks.reduce((sum, t) => sum + getTaskXPReward(lesson, t.id), 0);
      expect(total).toBe(lesson.xpReward);
    });

    it('returns 0 for unknown task id', () => {
      const lesson = getLessonById('intro-bpm')!;
      expect(getTaskXPReward(lesson, 'no-such-task')).toBe(0);
    });
  });

  describe('getOnboardingXPMultiplier', () => {
    it('returns 1 for beginners', () => {
      expect(getOnboardingXPMultiplier(makeOnboarding({ experienceLevel: 'beginner' }))).toBe(1);
    });

    it('returns 1 for some experience', () => {
      expect(getOnboardingXPMultiplier(makeOnboarding({ experienceLevel: 'some' }))).toBe(1);
    });

    it('returns 0.8 for intermediate', () => {
      expect(getOnboardingXPMultiplier(makeOnboarding({ experienceLevel: 'intermediate' }))).toBe(0.8);
    });

    it('returns 0.6 for advanced', () => {
      expect(getOnboardingXPMultiplier(makeOnboarding({ experienceLevel: 'advanced' }))).toBe(0.6);
    });

    it('returns 1 for null onboarding', () => {
      expect(getOnboardingXPMultiplier(null)).toBe(1);
    });
  });

  describe('getAvailableLessons', () => {
    it('includes lessons with no prerequisites', () => {
      const available = getAvailableLessons(allLessons, []);
      const ids = available.map((l) => l.id);
      expect(ids).toContain('intro-bpm');
      expect(ids).toContain('intro-crossfader');
      expect(ids).toContain('intro-eq');
    });

    it('unlocks lessons after completing prerequisites', () => {
      const available = getAvailableLessons(allLessons, ['intro-bpm', 'intro-crossfader']);
      const ids = available.map((l) => l.id);
      expect(ids).toContain('first-transition');
    });

    it('keeps prerequisite-gated lessons locked with no progress', () => {
      const available = getAvailableLessons(allLessons, []);
      const ids = available.map((l) => l.id);
      expect(ids).not.toContain('first-transition');
    });
  });

  describe('checkTaskCompletion', () => {
    it('returns false for null criteria', () => {
      expect(checkTaskCompletion(null, makeResult())).toBe(false);
    });

    it('passes when all criteria are met', () => {
      const criteria: TaskCriteria = { minScore: 70, minTransitions: 1, minDurationSeconds: 30 };
      expect(checkTaskCompletion(criteria, makeResult())).toBe(true);
    });

    it('fails when score is too low', () => {
      const criteria: TaskCriteria = { minScore: 90 };
      expect(checkTaskCompletion(criteria, makeResult({ score: 80 }))).toBe(false);
    });

    it('fails when transitions are insufficient', () => {
      const criteria: TaskCriteria = { minTransitions: 5 };
      expect(checkTaskCompletion(criteria, makeResult({ successfulTransitions: 2 }))).toBe(false);
    });

    it('fails when BPM diff exceeds max', () => {
      const criteria: TaskCriteria = { maxBpmDiff: 1 };
      expect(checkTaskCompletion(criteria, makeResult({ finalBpmDiff: 2 }))).toBe(false);
    });

    it('fails when maxBpmDiff is set but finalBpmDiff is missing', () => {
      const criteria: TaskCriteria = { maxBpmDiff: 3 };
      expect(checkTaskCompletion(criteria, makeResult({ finalBpmDiff: undefined }))).toBe(false);
    });

    it('fails when noBassClash is required but bass clash occurred', () => {
      const criteria: TaskCriteria = { noBassClash: true };
      expect(checkTaskCompletion(criteria, makeResult({ mistakeCounts: { bass_clash: 1 } }))).toBe(false);
    });

    it('passes noBassClash with zero clashes', () => {
      const criteria: TaskCriteria = { noBassClash: true };
      expect(checkTaskCompletion(criteria, makeResult({ mistakeCounts: {} }))).toBe(true);
    });

    it('fails when duration is too short', () => {
      const criteria: TaskCriteria = { minDurationSeconds: 120 };
      expect(checkTaskCompletion(criteria, makeResult({ sessionDurationSeconds: 60 }))).toBe(false);
    });
  });

  describe('syncLessonProgress', () => {
    it('marks lessons as available when prerequisites are met', () => {
      const progress: LessonProgress[] = [];
      const result = syncLessonProgress(allLessons, progress);
      const introBpm = result.find((p) => p.lessonId === 'intro-bpm');
      expect(introBpm?.status).toBe('available');
    });

    it('marks lessons as locked when prerequisites are not met', () => {
      const progress: LessonProgress[] = [];
      const result = syncLessonProgress(allLessons, progress);
      const firstTransition = result.find((p) => p.lessonId === 'first-transition');
      expect(firstTransition?.status).toBe('locked');
    });

    it('marks lessons as completed when all tasks are done', () => {
      const introBpm = getLessonById('intro-bpm')!;
      const progress: LessonProgress[] = [{
        lessonId: 'intro-bpm',
        status: 'in_progress',
        completedTasks: introBpm.tasks.map((t) => t.id),
        attempts: 1,
        xpEarned: 100,
      }];
      const result = syncLessonProgress(allLessons, progress);
      const entry = result.find((p) => p.lessonId === 'intro-bpm');
      expect(entry?.status).toBe('completed');
    });

    it('marks lessons as in_progress when some tasks are done', () => {
      const progress: LessonProgress[] = [{
        lessonId: 'intro-bpm',
        status: 'available',
        completedTasks: ['read-bpm'],
        attempts: 1,
        xpEarned: 0,
      }];
      const result = syncLessonProgress(allLessons, progress);
      const entry = result.find((p) => p.lessonId === 'intro-bpm');
      expect(entry?.status).toBe('in_progress');
    });
  });

  describe('getRecommendedLesson', () => {
    it('returns a beginner lesson with no progress', () => {
      const result = getRecommendedLesson(allLessons, [], null);
      expect(result).not.toBeNull();
      expect(result?.difficulty).toBe('beginner');
    });

    it('returns null when all lessons are completed', () => {
      const allCompleted: LessonProgress[] = allLessons.map((l) => ({
        lessonId: l.id,
        status: 'completed' as const,
        completedTasks: l.tasks.map((t) => t.id),
        attempts: 1,
        xpEarned: l.xpReward,
      }));
      const result = getRecommendedLesson(allLessons, allCompleted, null);
      expect(result).toBeNull();
    });

    it('favours goal-matching category when onboarding specifies goals', () => {
      const onboarding = makeOnboarding({ goals: ['EQ and sound shaping'] });
      const result = getRecommendedLesson(allLessons, [], onboarding);
      expect(result?.category).toBe('eq');
    });
  });

  describe('formatTaskCriteria', () => {
    it('returns empty array for undefined criteria', () => {
      expect(formatTaskCriteria(undefined)).toEqual([]);
    });

    it('formats all criteria types', () => {
      const criteria: TaskCriteria = {
        minScore: 70,
        minTransitions: 2,
        maxBpmDiff: 3,
        noBassClash: true,
        minDurationSeconds: 30,
      };
      const parts = formatTaskCriteria(criteria);
      expect(parts).toHaveLength(5);
      expect(parts[0]).toContain('70');
      expect(parts[1]).toContain('2');
      expect(parts[2]).toContain('3');
      expect(parts[3]).toContain('bass');
      expect(parts[4]).toContain('30');
    });
  });

  describe('getTaskCriteriaChecklist', () => {
    it('returns checklist with completion status', () => {
      const criteria: TaskCriteria = { minScore: 70, noBassClash: true };
      const checklist = getTaskCriteriaChecklist(criteria, makeResult({ score: 80 }));
      expect(checklist.length).toBeGreaterThan(0);
      expect(checklist[0].complete).toBe(true);
    });
  });

  describe('fallback text builders', () => {
    it('buildLessonTaskFallbackText includes lesson and task info', () => {
      const lesson = getLessonById('intro-bpm')!;
      const text = buildLessonTaskFallbackText(lesson, lesson.tasks[0], null);
      expect(text).toContain(lesson.title);
    });

    it('buildLessonCompletionFallback includes lesson title', () => {
      const lesson = getLessonById('intro-bpm')!;
      expect(buildLessonCompletionFallback(lesson)).toContain(lesson.title);
    });

    it('buildLessonRecommendationFallback handles null', () => {
      expect(buildLessonRecommendationFallback(null)).toContain('onboarding');
    });

    it('buildLessonRecommendationFallback includes lesson title', () => {
      const lesson = getLessonById('intro-bpm')!;
      expect(buildLessonRecommendationFallback(lesson)).toContain(lesson.title);
    });
  });
});
