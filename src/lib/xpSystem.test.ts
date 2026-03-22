import { describe, expect, it } from 'vitest';

import {
  BADGES,
  getLevelFromXP,
  getLevelProgress,
  getXPForEvent,
  LEVELS,
  XP_VALUES,
} from '@/lib/xpSystem';
import type { SessionStats } from '@/lib/xpSystem';

describe('xpSystem', () => {
  describe('getLevelFromXP', () => {
    it('returns Beginner at 0 XP', () => {
      const result = getLevelFromXP(0);
      expect(result).toEqual({ level: 1, title: 'Beginner', nextLevelXP: 300 });
    });

    it('advances to Bedroom DJ at 300 XP', () => {
      const result = getLevelFromXP(300);
      expect(result.level).toBe(2);
      expect(result.title).toBe('Bedroom DJ');
    });

    it('reaches Legendary at 5000 XP', () => {
      const result = getLevelFromXP(5000);
      expect(result.level).toBe(LEVELS.length);
      expect(result.title).toBe('Legendary');
    });

    it('treats negative XP as 0', () => {
      const result = getLevelFromXP(-100);
      expect(result.level).toBe(1);
      expect(result.title).toBe('Beginner');
    });

    it('stays at correct level between thresholds', () => {
      const result = getLevelFromXP(1000);
      expect(result.level).toBe(3);
      expect(result.title).toBe('Club Ready');
      expect(result.nextLevelXP).toBe(1500);
    });
  });

  describe('getLevelProgress', () => {
    it('returns 0 progress at start of a level', () => {
      const result = getLevelProgress(300);
      expect(result.progress).toBe(0);
      expect(result.currentLevelXP).toBe(300);
      expect(result.nextLevelXP).toBe(800);
    });

    it('returns fractional progress mid-level', () => {
      const result = getLevelProgress(550);
      expect(result.progress).toBe(0.5);
    });

    it('returns progress 1 at max level', () => {
      const result = getLevelProgress(9999);
      expect(result.progress).toBe(1);
    });

    it('clamps progress between 0 and 1', () => {
      const result = getLevelProgress(0);
      expect(result.progress).toBeGreaterThanOrEqual(0);
      expect(result.progress).toBeLessThanOrEqual(1);
    });
  });

  describe('getXPForEvent', () => {
    it('returns correct XP value for clean_transition', () => {
      const event = getXPForEvent('clean_transition');
      expect(event.xp).toBe(XP_VALUES.clean_transition);
      expect(event.type).toBe('clean_transition');
    });

    it('generates a unique id for each event', () => {
      const a = getXPForEvent('beat_match');
      const b = getXPForEvent('beat_match');
      expect(a.id).not.toBe(b.id);
    });

    it('converts type to title-case label', () => {
      const event = getXPForEvent('session_complete');
      expect(event.label).toBe('Session Complete');
    });

    it('includes an emoji', () => {
      const event = getXPForEvent('recovery');
      expect(event.emoji).toBeTruthy();
    });

    it('includes earnedAt timestamp', () => {
      const before = Date.now();
      const event = getXPForEvent('phrase_lock');
      expect(event.earnedAt).toBeGreaterThanOrEqual(before);
    });
  });

  describe('BADGES', () => {
    function makeStats(overrides: Partial<SessionStats> = {}): SessionStats {
      return {
        successfulTransitions: 0,
        mistakeCounts: {},
        score: 0,
        totalXP: 0,
        longestStreak: 0,
        sessionDurationMinutes: 0,
        ...overrides,
      };
    }

    it('unlocks first_mix after 1 minute session', () => {
      const badge = BADGES.find((b) => b.id === 'first_mix');
      expect(badge?.condition(makeStats({ sessionDurationMinutes: 1 }))).toBe(true);
      expect(badge?.condition(makeStats({ sessionDurationMinutes: 0.5 }))).toBe(false);
    });

    it('unlocks smooth_operator at 3 streak', () => {
      const badge = BADGES.find((b) => b.id === 'smooth_operator');
      expect(badge?.condition(makeStats({ longestStreak: 3 }))).toBe(true);
      expect(badge?.condition(makeStats({ longestStreak: 2 }))).toBe(false);
    });

    it('unlocks bass_master with zero bass clashes and 2+ min session', () => {
      const badge = BADGES.find((b) => b.id === 'bass_master');
      expect(badge?.condition(makeStats({ mistakeCounts: {}, sessionDurationMinutes: 3 }))).toBe(true);
      expect(badge?.condition(makeStats({ mistakeCounts: { bass_clash: 1 }, sessionDurationMinutes: 3 }))).toBe(false);
      expect(badge?.condition(makeStats({ mistakeCounts: {}, sessionDurationMinutes: 1 }))).toBe(false);
    });

    it('unlocks century at score >= 100', () => {
      const badge = BADGES.find((b) => b.id === 'century_score');
      expect(badge?.condition(makeStats({ score: 100 }))).toBe(true);
      expect(badge?.condition(makeStats({ score: 99 }))).toBe(false);
    });

    it('unlocks marathon at 10 minutes', () => {
      const badge = BADGES.find((b) => b.id === 'marathon');
      expect(badge?.condition(makeStats({ sessionDurationMinutes: 10 }))).toBe(true);
      expect(badge?.condition(makeStats({ sessionDurationMinutes: 9 }))).toBe(false);
    });
  });
});
