export interface XPEvent {
  type:
    | 'clean_transition'
    | 'phrase_lock'
    | 'bass_swap'
    | 'recovery'
    | 'beat_match'
    | 'eq_swap'
    | 'session_complete'
    | 'no_clash_streak';
  xp: number;
  label: string;
  emoji: string;
  id?: string;
  earnedAt?: number;
}

export interface SessionStats {
  successfulTransitions: number;
  mistakeCounts: Record<string, number>;
  score: number;
  totalXP: number;
  longestStreak: number;
  sessionDurationMinutes: number;
}

export interface Badge {
  id: string;
  name: string;
  description: string;
  emoji: string;
  condition: (stats: SessionStats) => boolean;
  unlocked?: boolean;
}

export const XP_VALUES: Record<XPEvent['type'], number> = {
  clean_transition: 150,
  phrase_lock: 100,
  bass_swap: 75,
  recovery: 120,
  beat_match: 50,
  eq_swap: 60,
  session_complete: 200,
  no_clash_streak: 180,
};

export const LEVELS = [
  { threshold: 0, title: 'Beginner' },
  { threshold: 300, title: 'Bedroom DJ' },
  { threshold: 800, title: 'Club Ready' },
  { threshold: 1500, title: 'Festival Floor' },
  { threshold: 3000, title: 'Headliner' },
  { threshold: 5000, title: 'Legendary' },
] as const;

export const BADGES: Badge[] = [
  {
    id: 'first_mix',
    name: 'First Mix',
    emoji: '🎧',
    description: 'Complete your first session',
    condition: (s) => s.sessionDurationMinutes >= 1,
  },
  {
    id: 'smooth_operator',
    name: 'Smooth Operator',
    emoji: '🎚️',
    description: '3 clean transitions in a row',
    condition: (s) => s.longestStreak >= 3,
  },
  {
    id: 'bass_master',
    name: 'Bass Master',
    emoji: '🔊',
    description: 'Zero bass clashes in a session',
    condition: (s) => (s.mistakeCounts['bass_clash'] ?? 0) === 0 && s.sessionDurationMinutes >= 2,
  },
  {
    id: 'phrase_perfect',
    name: 'Phrase Perfect',
    emoji: '🎯',
    description: '5 phrase-locked transitions',
    condition: (s) => s.successfulTransitions >= 5,
  },
  {
    id: 'century_score',
    name: 'Century',
    emoji: '💯',
    description: 'Score 100 in a session',
    condition: (s) => s.score >= 100,
  },
  {
    id: 'marathon',
    name: 'Marathon',
    emoji: '⏱️',
    description: 'Mix for 10 minutes straight',
    condition: (s) => s.sessionDurationMinutes >= 10,
  },
];

function getEmojiForType(type: XPEvent['type']) {
  switch (type) {
    case 'clean_transition':
      return '🎛️';
    case 'phrase_lock':
      return '🎯';
    case 'bass_swap':
      return '🔊';
    case 'recovery':
      return '🛟';
    case 'beat_match':
      return '🥁';
    case 'eq_swap':
      return '🎚️';
    case 'session_complete':
      return '🏁';
    case 'no_clash_streak':
      return '⚡';
  }
}

function toLabel(type: XPEvent['type']) {
  return type
    .split('_')
    .map((segment) => segment.charAt(0).toUpperCase() + segment.slice(1))
    .join(' ');
}

export function getLevelFromXP(xp: number): { level: number; title: string; nextLevelXP: number } {
  const normalizedXP = Math.max(0, xp);
  let currentIndex = 0;

  for (let index = 0; index < LEVELS.length; index += 1) {
    if (normalizedXP >= LEVELS[index].threshold) {
      currentIndex = index;
    } else {
      break;
    }
  }

  const current = LEVELS[currentIndex];
  const next = LEVELS[currentIndex + 1];

  return {
    level: currentIndex + 1,
    title: current.title,
    nextLevelXP: next?.threshold ?? current.threshold,
  };
}

export function getLevelProgress(xp: number) {
  const normalizedXP = Math.max(0, xp);
  let currentIndex = 0;

  for (let index = 0; index < LEVELS.length; index += 1) {
    if (normalizedXP >= LEVELS[index].threshold) {
      currentIndex = index;
    } else {
      break;
    }
  }

  const current = LEVELS[currentIndex];
  const next = LEVELS[currentIndex + 1];
  if (!next) {
    return {
      currentLevelXP: current.threshold,
      nextLevelXP: current.threshold,
      progress: 1,
    };
  }

  const span = Math.max(1, next.threshold - current.threshold);
  return {
    currentLevelXP: current.threshold,
    nextLevelXP: next.threshold,
    progress: Math.max(0, Math.min(1, (normalizedXP - current.threshold) / span)),
  };
}

export function getXPForEvent(type: XPEvent['type']): XPEvent {
  const earnedAt = Date.now();
  return {
    type,
    xp: XP_VALUES[type],
    label: toLabel(type),
    emoji: getEmojiForType(type),
    id: `${type}:${earnedAt}:${Math.random().toString(36).slice(2, 8)}`,
    earnedAt,
  };
}
