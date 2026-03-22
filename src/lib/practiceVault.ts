import type { SessionSummary } from '@/lib/aiCoach';

const PRACTICE_VAULT_STORAGE_KEY = 'dj-practice-vault';

export interface PracticeVaultMoment {
  label: string;
  detail: string;
  emphasis: string;
  score: number;
  timestamp: string;
}

export interface PracticeVaultNarrative {
  headline: string;
  strengths: string;
  improvement: string;
  nextChallenge: string;
  mentorQuote: string;
}

export interface PracticeVaultEntry {
  id: string;
  createdAt: number;
  updatedAt: number;
  sourceSignature: string;
  title: string;
  mode: 'learning' | 'assist';
  score: number;
  level: number;
  levelTitle: string;
  sessionXP: number;
  totalXP: number;
  durationMinutes: number;
  successfulTransitions: number;
  bestStreak: number;
  trackHistory: string[];
  tags: string[];
  narrative: PracticeVaultNarrative;
  summary: string;
  showreelMoments: PracticeVaultMoment[];
  recordingFileName: string | null;
  shareText: string;
}

export interface PracticeVaultSource {
  reviewSummary: SessionSummary;
  gamification: {
    totalXP: number;
    sessionXP: number;
    level: number;
    levelTitle: string;
    sessionBadges?: string[];
  };
  mode: 'learning' | 'assist';
  recordingFileName?: string | null;
}

function safeParseNarrative(text: string | null): PracticeVaultNarrative | null {
  if (!text) {
    return null;
  }

  try {
    const parsed = JSON.parse(text) as Partial<PracticeVaultNarrative>;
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

function summarizeDuration(reviewSummary: SessionSummary) {
  const timelineDurationMs =
    reviewSummary.scoreTimeline.length > 1
      ? Math.max(0, reviewSummary.scoreTimeline.at(-1)!.timestamp - reviewSummary.scoreTimeline[0]!.timestamp)
      : 0;
  return Math.max(reviewSummary.recordingMeta.durationMs, timelineDurationMs) / 60000;
}

function buildNarrative(reviewSummary: SessionSummary): PracticeVaultNarrative {
  const parsed = safeParseNarrative(reviewSummary.aiSummary.text);
  if (parsed) {
    return parsed;
  }

  const topMistake = reviewSummary.mistakeCounts[0]?.description ?? 'No major mistakes logged';
  return {
    headline: 'Practice session recap',
    strengths: `You landed ${reviewSummary.successfulTransitions} clean transition${reviewSummary.successfulTransitions === 1 ? '' : 's'} and held a ${reviewSummary.bestStreak}-action streak.`,
    improvement: topMistake,
    nextChallenge: 'Run the same set again and tighten the phrase timing by one bar.',
    mentorQuote: 'The cleanest mixes feel calm because the timing is doing the heavy lifting.',
  };
}

function buildTags(source: PracticeVaultSource, narrative: PracticeVaultNarrative) {
  const tags = new Set<string>();

  tags.add(source.mode === 'assist' ? 'assist mode' : 'learn mode');
  if (source.reviewSummary.successfulTransitions > 0) {
    tags.add('clean transitions');
  }
  if (source.reviewSummary.bestStreak >= 3) {
    tags.add('streak control');
  }
  if (source.reviewSummary.mistakeCounts.length === 0) {
    tags.add('clean session');
  }
  if (narrative.headline.length > 0) {
    tags.add('showreel ready');
  }
  if (source.recordingFileName) {
    tags.add('recorded mix');
  }

  return Array.from(tags).slice(0, 6);
}

function buildMoments(reviewSummary: SessionSummary): PracticeVaultMoment[] {
  const sortedTimeline = [...reviewSummary.scoreTimeline].sort((left, right) => right.score - left.score);
  const bestMoment = sortedTimeline[0] ?? reviewSummary.scoreTimeline[0] ?? null;
  const bestTransition = reviewSummary.feedbackTimeline.find((feedback) => feedback.type === 'success') ?? null;
  const topMistake = reviewSummary.mistakeCounts[0] ?? null;
  const recoveryScore = reviewSummary.scoreTimeline.find((entry) => entry.eventType === 'recovery') ?? null;

  const moments: PracticeVaultMoment[] = [];

  if (bestMoment) {
    moments.push({
      label: 'Peak score',
      detail: `Your strongest stretch hit ${bestMoment.score} points during ${bestMoment.note}.`,
      emphasis: 'highlight',
      score: bestMoment.score,
      timestamp: new Date(bestMoment.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    });
  }

  if (bestTransition) {
    moments.push({
      label: 'Clean transition',
      detail: bestTransition.text,
      emphasis: 'momentum',
      score: Math.max(75, bestMoment?.score ?? 75),
      timestamp: new Date(bestTransition.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    });
  }

  moments.push({
    label: topMistake ? 'Growth note' : 'Consistency note',
    detail: topMistake
      ? `Focus area: ${topMistake.description}`
      : 'You kept the session clean with no major logged mistakes.',
    emphasis: topMistake ? 'focus' : 'stable',
    score: recoveryScore?.score ?? reviewSummary.scoreTimeline.at(-1)?.score ?? 60,
    timestamp: recoveryScore
      ? new Date(recoveryScore.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      : 'now',
  });

  return moments.slice(0, 3);
}

function buildShareText(entry: PracticeVaultEntry) {
  return [
    `DJ Mentor showreel: ${entry.title}`,
    `Score ${entry.score} | Level ${entry.level} ${entry.levelTitle} | ${entry.successfulTransitions} clean transition${entry.successfulTransitions === 1 ? '' : 's'}`,
    `Focus tags: ${entry.tags.join(', ')}`,
    `Next challenge: ${entry.narrative.nextChallenge}`,
  ].join('\n');
}

export function buildPracticeVaultEntry(source: PracticeVaultSource): PracticeVaultEntry {
  const reviewSummary = source.reviewSummary;
  const narrative = buildNarrative(reviewSummary);
  const score = reviewSummary.scoreTimeline.at(-1)?.score ?? 60;
  const durationMinutes = Math.max(1, Math.round(summarizeDuration(reviewSummary)));
  const title = narrative.headline;
  const sourceSignature = [
    source.mode,
    score,
    reviewSummary.successfulTransitions,
    reviewSummary.bestStreak,
    reviewSummary.scoreTimeline[0]?.timestamp ?? 0,
    reviewSummary.scoreTimeline.at(-1)?.timestamp ?? 0,
    reviewSummary.trackHistory.map((track) => track.fileName).join('|'),
  ].join(':');

  const entry: PracticeVaultEntry = {
    id: `vault:${sourceSignature}`,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    sourceSignature,
    title,
    mode: source.mode,
    score,
    level: source.gamification.level,
    levelTitle: source.gamification.levelTitle,
    sessionXP: source.gamification.sessionXP,
    totalXP: source.gamification.totalXP,
    durationMinutes,
    successfulTransitions: reviewSummary.successfulTransitions,
    bestStreak: reviewSummary.bestStreak,
    trackHistory: reviewSummary.trackHistory.map((track) => track.fileName),
    tags: buildTags(source, narrative),
    narrative,
    summary: `A ${source.mode} mode session with ${reviewSummary.successfulTransitions} clean transition${reviewSummary.successfulTransitions === 1 ? '' : 's'} and a ${reviewSummary.bestStreak}-action streak.`,
    showreelMoments: buildMoments(reviewSummary),
    recordingFileName: source.recordingFileName ?? reviewSummary.recordingMeta.fileName ?? null,
    shareText: '',
  };

  entry.shareText = buildShareText(entry);
  return entry;
}

export function loadPracticeVaultEntries(): PracticeVaultEntry[] {
  if (typeof window === 'undefined') {
    return [];
  }

  try {
    const raw = window.localStorage.getItem(PRACTICE_VAULT_STORAGE_KEY);
    if (!raw) {
      return [];
    }

    const parsed = JSON.parse(raw) as PracticeVaultEntry[];
    if (!Array.isArray(parsed)) {
      return [];
    }

    return parsed
      .filter((entry): entry is PracticeVaultEntry => typeof entry?.id === 'string' && typeof entry?.sourceSignature === 'string')
      .sort((left, right) => right.createdAt - left.createdAt);
  } catch {
    return [];
  }
}

function persistPracticeVaultEntries(entries: PracticeVaultEntry[]) {
  if (typeof window === 'undefined') {
    return;
  }

  try {
    window.localStorage.setItem(PRACTICE_VAULT_STORAGE_KEY, JSON.stringify(entries.slice(0, 48)));
  } catch {
    // Ignore storage failures; the vault still works for the current session.
  }
}

export function savePracticeVaultEntry(entry: PracticeVaultEntry) {
  const entries = loadPracticeVaultEntries();
  const existingIndex = entries.findIndex((item) => item.sourceSignature === entry.sourceSignature);
  const nextEntry = {
    ...entry,
    createdAt: existingIndex >= 0 ? entries[existingIndex]!.createdAt : entry.createdAt,
    updatedAt: Date.now(),
  };

  const nextEntries =
    existingIndex >= 0
      ? [nextEntry, ...entries.filter((_, index) => index !== existingIndex)]
      : [nextEntry, ...entries];

  persistPracticeVaultEntries(nextEntries);
  return nextEntry;
}

export function removePracticeVaultEntry(entryId: string) {
  const nextEntries = loadPracticeVaultEntries().filter((entry) => entry.id !== entryId);
  persistPracticeVaultEntries(nextEntries);
  return nextEntries;
}

export function clearPracticeVaultEntries() {
  if (typeof window === 'undefined') {
    return;
  }

  try {
    window.localStorage.removeItem(PRACTICE_VAULT_STORAGE_KEY);
  } catch {
    // Ignore storage failures and keep the current runtime state.
  }
}

export function downloadPracticeVaultEntry(entry: PracticeVaultEntry) {
  const blob = new Blob([JSON.stringify(entry, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${entry.title.replace(/[^a-z0-9]+/gi, '-').replace(/^-+|-+$/g, '') || 'dj-mentor-showreel'}.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

export function getPracticeVaultStorageKey() {
  return PRACTICE_VAULT_STORAGE_KEY;
}
