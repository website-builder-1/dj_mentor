export type LessonCategory =
  | 'beatmatching'
  | 'transitions'
  | 'eq'
  | 'mixing'
  | 'music_theory'
  | 'performance';

export type LessonDifficulty = 'beginner' | 'intermediate' | 'advanced';

export interface OnboardingData {
  experienceLevel: 'beginner' | 'some' | 'intermediate' | 'advanced';
  musicKnowledge: 'none' | 'little' | 'comfortable' | 'strong';
  goals: string[];
  completedAt: number;
}

export interface TaskCriteria {
  minScore?: number;
  minTransitions?: number;
  maxBpmDiff?: number;
  noBassClash?: boolean;
  minDurationSeconds?: number;
}

export interface LessonTask {
  id: string;
  type: 'read' | 'watch_demo' | 'practice' | 'challenge';
  title: string;
  instruction: string;
  hint?: string;
  completionCriteria?: TaskCriteria;
}

export interface Lesson {
  id: string;
  title: string;
  category: LessonCategory;
  difficulty: LessonDifficulty;
  description: string;
  objectives: string[];
  estimatedMinutes: number;
  xpReward: number;
  prerequisites: string[];
  tasks: LessonTask[];
}

export interface LessonProgress {
  lessonId: string;
  status: 'locked' | 'available' | 'in_progress' | 'completed';
  completedTasks: string[];
  attempts: number;
  bestScore?: number;
  completedAt?: number;
  xpEarned: number;
}

export interface LessonSessionResult {
  score: number;
  successfulTransitions: number;
  mistakeCounts: Record<string, number>;
  sessionDurationSeconds: number;
  finalBpmDiff?: number;
}

export interface LessonTaskResult {
  lessonId: string;
  taskId: string;
  passed: boolean;
  result: LessonSessionResult;
  completedTaskIds: string[];
  criteriaChecklist: Array<{ label: string; complete: boolean }>;
  xpAwarded: number;
}

const GOAL_CATEGORY_MAP: Record<string, LessonCategory> = {
  'Beatmatching and tempo control': 'beatmatching',
  'Smooth transitions and mixing': 'transitions',
  'EQ and sound shaping': 'eq',
  'Reading the crowd': 'performance',
  'Building energy in a set': 'mixing',
  'Music theory for DJs': 'music_theory',
  'Performance and creativity': 'performance',
};

export const LESSON_CATEGORY_META: Record<LessonCategory, { label: string; icon: string }> = {
  beatmatching: { label: 'Beatmatching', icon: '🥁' },
  transitions: { label: 'Transitions', icon: '🎚️' },
  eq: { label: 'EQ', icon: '🎛️' },
  mixing: { label: 'Mixing', icon: '🎧' },
  music_theory: { label: 'Music Theory', icon: '🎼' },
  performance: { label: 'Performance', icon: '🔥' },
};

const LESSONS: Lesson[] = [
  {
    id: 'intro-bpm',
    title: 'What is BPM?',
    category: 'beatmatching',
    difficulty: 'beginner',
    description: 'Understand tempo, match two tracks, and hear why BPM matters in a live mix.',
    objectives: ['Identify BPM of a track', 'Use the sync button', 'Match two tracks by ear'],
    estimatedMinutes: 10,
    xpReward: 100,
    prerequisites: [],
    tasks: [
      {
        id: 'read-bpm',
        type: 'read',
        title: 'Understanding BPM',
        instruction: 'Learn what BPM means and why matching tempo matters before you blend two records.',
      },
      {
        id: 'practice-sync',
        type: 'practice',
        title: 'Use Sync',
        instruction: 'Load two tracks and use Beat Sync so the BPM gap stays tight while both decks play.',
        completionCriteria: { maxBpmDiff: 2, minDurationSeconds: 30 },
      },
      {
        id: 'challenge-ear',
        type: 'challenge',
        title: 'Match by Ear',
        instruction: 'Match BPM manually with the tempo controls and hold the blend steady without using Sync.',
        hint: 'Use small tempo moves and listen for drift before touching the crossfader.',
        completionCriteria: { maxBpmDiff: 3, minDurationSeconds: 20 },
      },
    ],
  },
  {
    id: 'intro-crossfader',
    title: 'The Crossfader',
    category: 'transitions',
    difficulty: 'beginner',
    description: 'Learn how the crossfader changes focus between decks and how to move it smoothly.',
    objectives: ['Understand deck balance', 'Move the crossfader smoothly', 'Time a simple handoff'],
    estimatedMinutes: 8,
    xpReward: 100,
    prerequisites: [],
    tasks: [
      {
        id: 'read-balance',
        type: 'read',
        title: 'Deck Balance',
        instruction: 'Understand what the crossfader does and how small moves change what the crowd hears.',
      },
      {
        id: 'watch-demo-fade',
        type: 'watch_demo',
        title: 'See a Simple Fade',
        instruction: 'Walk through a smooth left-to-right fade that keeps both tracks under control.',
      },
      {
        id: 'practice-fade',
        type: 'practice',
        title: 'Slow Crossfade',
        instruction: 'Perform a slow transition where both decks play and the crossfader move feels controlled.',
        completionCriteria: { minTransitions: 1, minDurationSeconds: 20 },
      },
    ],
  },
  {
    id: 'intro-eq',
    title: 'EQ Basics',
    category: 'eq',
    difficulty: 'beginner',
    description: 'Understand lows, mids, and highs so your transitions feel cleaner and less muddy.',
    objectives: ['Recognize the low, mid, and high bands', 'Avoid frequency pileups', 'Use EQ to create space'],
    estimatedMinutes: 12,
    xpReward: 100,
    prerequisites: [],
    tasks: [
      {
        id: 'read-eq',
        type: 'read',
        title: 'Know Your EQ',
        instruction: 'Learn what each EQ band controls and when to cut or boost it in a mix.',
      },
      {
        id: 'watch-demo-eq',
        type: 'watch_demo',
        title: 'EQ Swap Demo',
        instruction: 'Show how to swap bass between two records while protecting the groove.',
      },
      {
        id: 'practice-eq',
        type: 'practice',
        title: 'Clean Bass Swap',
        instruction: 'Blend two tracks without a bass clash by managing the low EQ on both decks.',
        completionCriteria: { noBassClash: true, minDurationSeconds: 30 },
      },
    ],
  },
  {
    id: 'first-transition',
    title: 'Your First Transition',
    category: 'transitions',
    difficulty: 'beginner',
    description: 'Put tempo, crossfader, and timing together to land your first clean handoff.',
    objectives: ['Prepare two tracks', 'Blend in time', 'Finish with one clean transition'],
    estimatedMinutes: 15,
    xpReward: 100,
    prerequisites: ['intro-bpm', 'intro-crossfader'],
    tasks: [
      {
        id: 'read-flow',
        type: 'read',
        title: 'Transition Flow',
        instruction: 'Learn the order of operations for a beginner transition: prep, align, blend, release.',
      },
      {
        id: 'practice-transition',
        type: 'practice',
        title: 'Land a Transition',
        instruction: 'Execute one clean beginner transition with matched tempo and a calm crossfader move.',
        completionCriteria: { minScore: 65, minTransitions: 1, maxBpmDiff: 3, minDurationSeconds: 30 },
      },
      {
        id: 'challenge-transition',
        type: 'challenge',
        title: 'Repeat It Cleanly',
        instruction: 'Repeat the transition with less hesitation and tighter timing.',
        hint: 'Start the blend earlier in the phrase and stay patient with the crossfader.',
        completionCriteria: { minScore: 70, minTransitions: 1, maxBpmDiff: 2.5, noBassClash: true, minDurationSeconds: 30 },
      },
    ],
  },
  {
    id: 'intro-cue',
    title: 'Using Cue Points',
    category: 'mixing',
    difficulty: 'beginner',
    description: 'Use cueing to prepare the next track so you are not reacting at the last second.',
    objectives: ['Understand cueing', 'Preview track starts', 'Prepare your next entry point'],
    estimatedMinutes: 10,
    xpReward: 100,
    prerequisites: [],
    tasks: [
      {
        id: 'read-cue',
        type: 'read',
        title: 'Cue Point Basics',
        instruction: 'Learn how cue points help you prepare entries before the audience hears them.',
      },
      {
        id: 'watch-demo-cue',
        type: 'watch_demo',
        title: 'Prepare the Next Track',
        instruction: 'Demonstrate how to cue the next track and keep the current deck stable.',
      },
      {
        id: 'practice-cue',
        type: 'practice',
        title: 'Preview and Enter',
        instruction: 'Load a second track, prepare it, and hold a stable mix long enough to make the cue useful.',
        completionCriteria: { minDurationSeconds: 25, maxBpmDiff: 3 },
      },
    ],
  },
  {
    id: 'phrase-mixing',
    title: 'Phrase-Aware Mixing',
    category: 'transitions',
    difficulty: 'intermediate',
    description: 'Time transitions to musical phrases so changes feel intentional instead of abrupt.',
    objectives: ['Recognize phrase blocks', 'Wait for phrase boundaries', 'Blend with structure'],
    estimatedMinutes: 16,
    xpReward: 200,
    prerequisites: ['first-transition'],
    tasks: [
      {
        id: 'read-phrase',
        type: 'read',
        title: 'Why Phrases Matter',
        instruction: 'Learn how 8, 16, and 32 bar phrases shape when a transition feels natural.',
      },
      {
        id: 'watch-demo-phrase',
        type: 'watch_demo',
        title: 'Phrase Landing Demo',
        instruction: 'Walk through waiting for the next phrase before opening the blend.',
      },
      {
        id: 'challenge-phrase',
        type: 'challenge',
        title: 'Phrase-Locked Blend',
        instruction: 'Complete a transition that feels phrase-aware and controlled.',
        hint: 'Count bars before you move the crossfader.',
        completionCriteria: { minScore: 72, minTransitions: 1, maxBpmDiff: 2, minDurationSeconds: 40 },
      },
    ],
  },
  {
    id: 'eq-transitions',
    title: 'EQ-Based Transitions',
    category: 'eq',
    difficulty: 'intermediate',
    description: 'Use EQ movement as the core of your blend instead of relying on the crossfader alone.',
    objectives: ['Swap lows cleanly', 'Keep vocals clear', 'Blend with more control'],
    estimatedMinutes: 18,
    xpReward: 200,
    prerequisites: ['intro-eq', 'first-transition'],
    tasks: [
      {
        id: 'read-eq-transition',
        type: 'read',
        title: 'Build the EQ Transition',
        instruction: 'Learn how an EQ-led transition keeps the mix musical while both decks are audible.',
      },
      {
        id: 'practice-eq-transition',
        type: 'practice',
        title: 'Bass Trade',
        instruction: 'Transition between two tracks using EQ as the main tool for space and balance.',
        completionCriteria: { minScore: 75, minTransitions: 1, noBassClash: true, minDurationSeconds: 40 },
      },
      {
        id: 'challenge-eq-transition',
        type: 'challenge',
        title: 'Long Blend Control',
        instruction: 'Hold a long EQ blend without collapsing the groove or overcutting the mids.',
        hint: 'Do not rush the bass swap if the phrase is not ready.',
        completionCriteria: { minScore: 80, minTransitions: 1, noBassClash: true, minDurationSeconds: 50 },
      },
    ],
  },
  {
    id: 'energy-management',
    title: 'Energy Management',
    category: 'mixing',
    difficulty: 'intermediate',
    description: 'Shape the room by deciding when to lift, hold, or release energy across a transition.',
    objectives: ['Recognize energy changes', 'Avoid killing momentum', 'Build with intent'],
    estimatedMinutes: 18,
    xpReward: 200,
    prerequisites: ['first-transition'],
    tasks: [
      {
        id: 'read-energy',
        type: 'read',
        title: 'Read the Energy Arc',
        instruction: 'Learn how track choices and transition timing change the feeling of a set.',
      },
      {
        id: 'watch-demo-energy',
        type: 'watch_demo',
        title: 'Build Into a Drop',
        instruction: 'Describe a transition that lifts the room without sounding rushed.',
      },
      {
        id: 'challenge-energy',
        type: 'challenge',
        title: 'Lift the Set',
        instruction: 'Complete a transition that raises energy while keeping the mix stable.',
        hint: 'Choose the incoming track carefully and keep the low end clean.',
        completionCriteria: { minScore: 78, minTransitions: 1, minDurationSeconds: 45, noBassClash: true },
      },
    ],
  },
  {
    id: 'key-mixing',
    title: 'Harmonic Mixing Basics',
    category: 'music_theory',
    difficulty: 'intermediate',
    description: 'Use musical key as a guide so your blends feel smoother and less tense.',
    objectives: ['Understand compatible keys', 'Spot risky combinations', 'Use key as a mixing tool'],
    estimatedMinutes: 16,
    xpReward: 200,
    prerequisites: ['intro-bpm', 'intro-cue'],
    tasks: [
      {
        id: 'read-key',
        type: 'read',
        title: 'Mixing in Key',
        instruction: 'Learn what harmonic compatibility means and how it affects transitions.',
      },
      {
        id: 'watch-demo-key',
        type: 'watch_demo',
        title: 'Choosing the Next Track',
        instruction: 'Show how to choose a harmonically sensible next track from a small library.',
      },
      {
        id: 'practice-key',
        type: 'practice',
        title: 'Harmonic Hand-Off',
        instruction: 'Perform a transition that keeps tempo close and avoids a jarring key clash.',
        completionCriteria: { minScore: 76, minTransitions: 1, maxBpmDiff: 3, minDurationSeconds: 35 },
      },
    ],
  },
  {
    id: 'loop-techniques',
    title: 'Loop Techniques',
    category: 'performance',
    difficulty: 'intermediate',
    description: 'Use loops to buy time, extend phrases, and make transitions cleaner.',
    objectives: ['Understand why loops help', 'Control timing pressure', 'Use loops musically'],
    estimatedMinutes: 20,
    xpReward: 200,
    prerequisites: ['intro-cue'],
    tasks: [
      {
        id: 'read-loop',
        type: 'read',
        title: 'Why DJs Loop',
        instruction: 'Learn how loops create control during transitions and set building.',
      },
      {
        id: 'watch-demo-loop',
        type: 'watch_demo',
        title: 'Extending the Phrase',
        instruction: 'Walk through using a loop to buy time before a transition.',
      },
      {
        id: 'challenge-loop',
        type: 'challenge',
        title: 'Loop Into the Blend',
        instruction: 'Use a loop or extended intro to hold a clean transition window.',
        hint: 'Keep the outgoing groove stable while you prepare the next move.',
        completionCriteria: { minScore: 78, minTransitions: 1, minDurationSeconds: 45 },
      },
    ],
  },
  {
    id: 'advanced-transitions',
    title: 'Advanced Transitions',
    category: 'transitions',
    difficulty: 'advanced',
    description: 'Layer phrase timing, EQ control, and confidence into a more professional transition.',
    objectives: ['Prepare complex blends', 'Stay calm under pressure', 'Execute with intent'],
    estimatedMinutes: 25,
    xpReward: 350,
    prerequisites: ['phrase-mixing', 'eq-transitions'],
    tasks: [
      {
        id: 'read-advanced-transition',
        type: 'read',
        title: 'Designing the Transition',
        instruction: 'Learn how advanced DJs build transitions from structure, tone, and timing instead of one control.',
      },
      {
        id: 'practice-advanced-transition',
        type: 'practice',
        title: 'Full-Stack Blend',
        instruction: 'Land a confident transition that uses phrase timing, tempo control, and EQ together.',
        completionCriteria: { minScore: 82, minTransitions: 1, maxBpmDiff: 2, noBassClash: true, minDurationSeconds: 50 },
      },
      {
        id: 'challenge-advanced-transition',
        type: 'challenge',
        title: 'Zero Panic Transition',
        instruction: 'Repeat the blend without rushing any control moves.',
        hint: 'Stay patient and make only the move that actually helps the mix.',
        completionCriteria: { minScore: 85, minTransitions: 1, maxBpmDiff: 1.5, noBassClash: true, minDurationSeconds: 60 },
      },
    ],
  },
  {
    id: 'crowd-reading',
    title: 'Reading the Crowd',
    category: 'performance',
    difficulty: 'advanced',
    description: 'Make better live choices by reacting to energy, room context, and timing.',
    objectives: ['Use audience context', 'Choose the right move for the room', 'Control energy without guessing'],
    estimatedMinutes: 22,
    xpReward: 350,
    prerequisites: ['energy-management'],
    tasks: [
      {
        id: 'read-crowd',
        type: 'read',
        title: 'Reading the Room',
        instruction: 'Learn what signals to watch for when deciding whether to lift, hold, or reset energy.',
      },
      {
        id: 'watch-demo-crowd',
        type: 'watch_demo',
        title: 'Change of Plan',
        instruction: 'Demonstrate how to adjust a planned transition when the room needs something different.',
      },
      {
        id: 'challenge-crowd',
        type: 'challenge',
        title: 'Choose the Right Move',
        instruction: 'Run a session where the transition choice suits the crowd energy instead of forcing the mix.',
        hint: 'Use the audience context and pick the transition the room can actually absorb.',
        completionCriteria: { minScore: 82, minTransitions: 1, minDurationSeconds: 50 },
      },
    ],
  },
  {
    id: 'set-building',
    title: 'Set Building',
    category: 'mixing',
    difficulty: 'advanced',
    description: 'Think beyond one transition and shape a sequence of tracks into a coherent set.',
    objectives: ['Plan multiple steps ahead', 'Control pace', 'Sequence tracks with purpose'],
    estimatedMinutes: 28,
    xpReward: 350,
    prerequisites: ['energy-management', 'key-mixing'],
    tasks: [
      {
        id: 'read-set-building',
        type: 'read',
        title: 'Structure the Set',
        instruction: 'Learn how to plan three-track energy flow instead of thinking only one mix ahead.',
      },
      {
        id: 'watch-demo-set',
        type: 'watch_demo',
        title: 'Three-Track Arc',
        instruction: 'Describe a practical three-track sequence that builds momentum step by step.',
      },
      {
        id: 'challenge-set',
        type: 'challenge',
        title: 'Mini Set Arc',
        instruction: 'Complete a short session that feels like part of a real set, not isolated transitions.',
        hint: 'Track choice matters as much as technique here.',
        completionCriteria: { minScore: 84, minTransitions: 2, minDurationSeconds: 75, noBassClash: true },
      },
    ],
  },
  {
    id: 'creative-fx',
    title: 'Creative FX Performance',
    category: 'performance',
    difficulty: 'advanced',
    description: 'Use FX with restraint so they support transitions instead of distracting from them.',
    objectives: ['Choose the right moment for FX', 'Keep FX musical', 'Avoid overusing effects'],
    estimatedMinutes: 20,
    xpReward: 350,
    prerequisites: ['loop-techniques'],
    tasks: [
      {
        id: 'read-fx',
        type: 'read',
        title: 'FX With Intent',
        instruction: 'Learn when an effect helps a transition and when it only hides weak timing.',
      },
      {
        id: 'watch-demo-fx',
        type: 'watch_demo',
        title: 'FX Accent Walkthrough',
        instruction: 'Show a controlled transition that uses one effect as an accent, not a crutch.',
      },
      {
        id: 'challenge-fx',
        type: 'challenge',
        title: 'Tasteful FX Transition',
        instruction: 'Execute a transition where the effect supports the phrase and never overwhelms the groove.',
        hint: 'Keep the wet amount under control and let timing do the heavy lifting.',
        completionCriteria: { minScore: 82, minTransitions: 1, minDurationSeconds: 45, noBassClash: true },
      },
    ],
  },
  {
    id: 'master-mix',
    title: 'Master Mix',
    category: 'mixing',
    difficulty: 'advanced',
    description: 'Bring everything together in one polished lesson that tests timing, tone, and control.',
    objectives: ['Sustain quality over multiple minutes', 'Blend with confidence', 'Finish with intention'],
    estimatedMinutes: 30,
    xpReward: 350,
    prerequisites: ['advanced-transitions', 'set-building', 'crowd-reading', 'creative-fx'],
    tasks: [
      {
        id: 'read-master',
        type: 'read',
        title: 'What Great Mixing Feels Like',
        instruction: 'Summarize the mindset and priorities behind a polished, professional-feeling DJ mix.',
      },
      {
        id: 'practice-master',
        type: 'practice',
        title: 'Run the Full Test',
        instruction: 'Play a longer practice session that shows control, timing, and clean energy management.',
        completionCriteria: { minScore: 88, minTransitions: 2, minDurationSeconds: 90, noBassClash: true, maxBpmDiff: 2 },
      },
      {
        id: 'challenge-master',
        type: 'challenge',
        title: 'Headliner Finish',
        instruction: 'Finish the lesson with your cleanest full-session blend yet.',
        hint: 'This is about calm decision-making more than flashy moves.',
        completionCriteria: { minScore: 90, minTransitions: 3, minDurationSeconds: 120, noBassClash: true, maxBpmDiff: 1.5 },
      },
    ],
  },
];

export const LESSON_LIBRARY = LESSONS;

export function getLessons(): Lesson[] {
  return LESSONS;
}

export function getLessonById(lessonId: string): Lesson | null {
  return LESSONS.find((lesson) => lesson.id === lessonId) ?? null;
}

export function getTaskXPReward(lesson: Lesson, taskId: string): number {
  const taskIndex = lesson.tasks.findIndex((task) => task.id === taskId);
  if (taskIndex < 0) {
    return 0;
  }
  const baseReward = Math.floor(lesson.xpReward / lesson.tasks.length);
  const remainder = lesson.xpReward - baseReward * lesson.tasks.length;
  return baseReward + (taskIndex === lesson.tasks.length - 1 ? remainder : 0);
}

export function getOnboardingXPMultiplier(onboarding: OnboardingData | null): number {
  switch (onboarding?.experienceLevel) {
    case 'intermediate':
      return 0.8;
    case 'advanced':
      return 0.6;
    case 'beginner':
    case 'some':
    default:
      return 1;
  }
}

export function getAvailableLessons(allLessons: Lesson[], completedIds: string[]): Lesson[] {
  const completedSet = new Set(completedIds);
  return allLessons.filter((lesson) => lesson.prerequisites.every((prerequisite) => completedSet.has(prerequisite)));
}

export function checkTaskCompletion(criteria: TaskCriteria | null | undefined, sessionResult: LessonSessionResult): boolean {
  if (!criteria) {
    return false;
  }
  if (criteria.minScore !== undefined && sessionResult.score < criteria.minScore) {
    return false;
  }
  if (criteria.minTransitions !== undefined && sessionResult.successfulTransitions < criteria.minTransitions) {
    return false;
  }
  if (
    criteria.maxBpmDiff !== undefined &&
    typeof sessionResult.finalBpmDiff === 'number' &&
    sessionResult.finalBpmDiff > criteria.maxBpmDiff
  ) {
    return false;
  }
  if (criteria.maxBpmDiff !== undefined && typeof sessionResult.finalBpmDiff !== 'number') {
    return false;
  }
  if (criteria.noBassClash && (sessionResult.mistakeCounts.bass_clash ?? 0) > 0) {
    return false;
  }
  if (
    criteria.minDurationSeconds !== undefined &&
    sessionResult.sessionDurationSeconds < criteria.minDurationSeconds
  ) {
    return false;
  }
  return true;
}

export function syncLessonProgress(allLessons: Lesson[], progress: LessonProgress[]): LessonProgress[] {
  const byId = new Map(progress.map((entry) => [entry.lessonId, entry]));
  const completedIds = progress
    .filter((entry) => entry.status === 'completed')
    .map((entry) => entry.lessonId);
  const completedSet = new Set(completedIds);

  return allLessons.map((lesson) => {
    const existing = byId.get(lesson.id);
    const completedTasks = existing?.completedTasks.filter((taskId) => lesson.tasks.some((task) => task.id === taskId)) ?? [];
    const isCompleted = completedTasks.length >= lesson.tasks.length;
    const prerequisitesMet = lesson.prerequisites.every((prerequisite) => completedSet.has(prerequisite));
    let status: LessonProgress['status'] = 'locked';

    if (isCompleted) {
      status = 'completed';
    } else if (prerequisitesMet && (completedTasks.length > 0 || (existing?.attempts ?? 0) > 0)) {
      status = 'in_progress';
    } else if (prerequisitesMet) {
      status = 'available';
    }

    return {
      lessonId: lesson.id,
      status,
      completedTasks,
      attempts: existing?.attempts ?? 0,
      bestScore: existing?.bestScore,
      completedAt: isCompleted ? existing?.completedAt ?? Date.now() : existing?.completedAt,
      xpEarned: existing?.xpEarned ?? 0,
    };
  });
}

function getTargetDifficulty(onboarding: OnboardingData | null): LessonDifficulty {
  if (!onboarding) {
    return 'beginner';
  }
  if (onboarding.experienceLevel === 'advanced') {
    return 'advanced';
  }
  if (onboarding.experienceLevel === 'intermediate') {
    return 'intermediate';
  }
  return 'beginner';
}

export function getRecommendedLesson(
  lessons: Lesson[],
  progress: LessonProgress[],
  onboarding: OnboardingData | null,
): Lesson | null {
  const completedIds = progress.filter((entry) => entry.status === 'completed').map((entry) => entry.lessonId);
  const progressById = new Map(progress.map((entry) => [entry.lessonId, entry]));
  const available = getAvailableLessons(lessons, completedIds)
    .filter((lesson) => progressById.get(lesson.id)?.status !== 'completed');

  if (available.length === 0) {
    return null;
  }

  const goalCategories = new Set((onboarding?.goals ?? []).map((goal) => GOAL_CATEGORY_MAP[goal]).filter(Boolean));
  const targetDifficulty = getTargetDifficulty(onboarding);
  const difficultyPriority: LessonDifficulty[] =
    targetDifficulty === 'advanced'
      ? ['advanced', 'intermediate', 'beginner']
      : targetDifficulty === 'intermediate'
        ? ['intermediate', 'beginner', 'advanced']
        : ['beginner', 'intermediate', 'advanced'];

  for (const difficulty of difficultyPriority) {
    const scoped = available.filter((lesson) => lesson.difficulty === difficulty);
    const goalMatch = scoped.find((lesson) => goalCategories.has(lesson.category));
    if (goalMatch) {
      return goalMatch;
    }
    if (scoped.length > 0) {
      return scoped[0];
    }
  }

  return available[0];
}

export function formatTaskCriteria(criteria: TaskCriteria | undefined): string[] {
  if (!criteria) {
    return [];
  }

  const parts: string[] = [];
  if (criteria.minScore !== undefined) {
    parts.push(`Reach at least ${criteria.minScore} score`);
  }
  if (criteria.minTransitions !== undefined) {
    parts.push(`Complete ${criteria.minTransitions} clean transition${criteria.minTransitions === 1 ? '' : 's'}`);
  }
  if (criteria.maxBpmDiff !== undefined) {
    parts.push(`Keep BPM gap within ${criteria.maxBpmDiff}`);
  }
  if (criteria.noBassClash) {
    parts.push('Avoid bass clashes');
  }
  if (criteria.minDurationSeconds !== undefined) {
    parts.push(`Mix for ${criteria.minDurationSeconds} seconds`);
  }
  return parts;
}

export function getTaskCriteriaChecklist(criteria: TaskCriteria | undefined, result: LessonSessionResult) {
  if (!criteria) {
    return [];
  }

  return formatTaskCriteria(criteria).map((label, index) => {
    const complete =
      (index === 0 && criteria.minScore !== undefined && result.score >= criteria.minScore) ||
      (criteria.minTransitions !== undefined && label.includes('transition') && result.successfulTransitions >= criteria.minTransitions) ||
      (criteria.maxBpmDiff !== undefined && label.includes('BPM') && typeof result.finalBpmDiff === 'number' && result.finalBpmDiff <= criteria.maxBpmDiff) ||
      (criteria.noBassClash && label === 'Avoid bass clashes' && (result.mistakeCounts.bass_clash ?? 0) === 0) ||
      (criteria.minDurationSeconds !== undefined && label.includes('Mix for') && result.sessionDurationSeconds >= criteria.minDurationSeconds);

    return { label, complete };
  });
}

export function buildLessonTaskFallbackText(lesson: Lesson, task: LessonTask, onboarding: OnboardingData | null): string {
  const experience = onboarding?.experienceLevel ?? 'beginner';
  return `${lesson.title} focuses on ${lesson.objectives.join(', ').toLowerCase()}. For this task, ${task.instruction.toLowerCase()} Start simple, listen for balance, and repeat the move until it feels controlled at your ${experience} level.`;
}

export function buildLessonCompletionFallback(lesson: Lesson): string {
  return `You completed ${lesson.title}. Next time, repeat the core move slowly and make the transition feel even more intentional.`;
}

export function buildLessonRecommendationFallback(lesson: Lesson | null): string {
  if (!lesson) {
    return 'Finish your onboarding assessment and complete a lesson to get a personalized recommendation.';
  }
  return `${lesson.title} is the right next step because it builds the next technique you need without skipping the fundamentals.`;
}
