import { describe, expect, it } from 'vitest';
import {
  computeStage1Opacity,
  computeTargetStage,
  DAY_MS,
  getEffectiveNow,
  MINUTE_MS,
  pickFlashbackCandidate,
} from '../entropy';
import type { NoteRecord } from '../../types/note';

describe('entropy calculations', () => {
  it('computes stages in normal mode (days)', () => {
    const createdAt = 1_700_000_000_000;
    expect(computeTargetStage(createdAt, createdAt, false)).toBe(1);
    expect(computeTargetStage(createdAt, createdAt + 2.9 * DAY_MS, false)).toBe(1);
    expect(computeTargetStage(createdAt, createdAt + 3 * DAY_MS, false)).toBe(2);
    expect(computeTargetStage(createdAt, createdAt + 6.9 * DAY_MS, false)).toBe(2);
    expect(computeTargetStage(createdAt, createdAt + 7 * DAY_MS, false)).toBe(3);
    expect(computeTargetStage(createdAt, createdAt + 29.9 * DAY_MS, false)).toBe(3);
    expect(computeTargetStage(createdAt, createdAt + 30 * DAY_MS, false)).toBe(4);
  });

  it('maps days to minutes when debugMode is enabled', () => {
    const createdAt = 1_700_000_000_000;
    expect(computeTargetStage(createdAt, createdAt + 2 * MINUTE_MS, true)).toBe(1);
    expect(computeTargetStage(createdAt, createdAt + 3 * MINUTE_MS, true)).toBe(2);
    expect(computeTargetStage(createdAt, createdAt + 7 * MINUTE_MS, true)).toBe(3);
    expect(computeTargetStage(createdAt, createdAt + 30 * MINUTE_MS, true)).toBe(4);
  });

  it('protects pre-existing real notes from instant evaporation when toggling Debug Mode on', () => {
    const debugStartedAt = 1_700_000_000_000;
    // Real note written 2 hours before enabling Debug Mode
    const twoHoursEarlier = debugStartedAt - 120 * MINUTE_MS;

    // Immediately upon enabling Debug Mode (0 offset), note stays Stage 1 instead of Stage 4
    expect(computeTargetStage(twoHoursEarlier, debugStartedAt, true, debugStartedAt)).toBe(1);

    // After explicitly fast-forwarding +3m in Debug Mode, it advances to Stage 2
    expect(
      computeTargetStage(twoHoursEarlier, debugStartedAt + 3 * MINUTE_MS, true, debugStartedAt),
    ).toBe(2);
  });

  it('applies debugTimeOffsetMs only in debugMode', () => {
    const now = 1_000_000;
    expect(getEffectiveNow({ debugMode: false, debugTimeOffsetMs: 5 * MINUTE_MS }, now)).toBe(now);
    expect(getEffectiveNow({ debugMode: true, debugTimeOffsetMs: 5 * MINUTE_MS }, now)).toBe(
      now + 5 * MINUTE_MS,
    );
  });

  it('linearly dims Stage 1 opacity from 0.96 down to 0.72', () => {
    const createdAt = 1_000_000;
    const startOpacity = computeStage1Opacity(createdAt, createdAt, false);
    const midOpacity = computeStage1Opacity(createdAt, createdAt + 1.5 * DAY_MS, false);
    const endOpacity = computeStage1Opacity(createdAt, createdAt + 3 * DAY_MS, false);

    expect(startOpacity).toBe(0.96);
    expect(midOpacity).toBeCloseTo(0.84, 2);
    expect(endOpacity).toBe(0.72);
  });

  it('picks a flashback candidate only from Stage 3 notes', () => {
    const notes: NoteRecord[] = [
      { id: '1', content: '原文', createdAt: 1, stage: 1, viewCount: 0, seed: 0.1 },
      { id: '2', content: '淡句', createdAt: 2, stage: 2, viewCount: 0, seed: 0.2 },
      { id: '3', content: '旧雨落空阶，未问归期', createdAt: 3, stage: 3, viewCount: 0, seed: 0.3 },
      { id: '4', content: '', createdAt: 4, stage: 4, viewCount: 0, seed: 0.4 },
    ];

    expect(pickFlashbackCandidate(notes, false, () => 0.9)).toBeNull();
    expect(pickFlashbackCandidate(notes, false, () => 0.05)?.id).toBe('3');
    expect(pickFlashbackCandidate(notes, true, () => 0.99)?.id).toBe('3');
  });
});
