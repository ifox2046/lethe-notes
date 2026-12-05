import type { EntropyStage, LetheSettings, NoteRecord } from '../types/note';

export const DAY_MS = 24 * 60 * 60 * 1000;
export const MINUTE_MS = 60 * 1000;

export const STAGE_THRESHOLDS = {
  STAGE_2: 3,  // 3 days (or 3 minutes in Debug Mode)
  STAGE_3: 7,  // 7 days (or 7 minutes in Debug Mode)
  STAGE_4: 30, // 30 days (or 30 minutes in Debug Mode)
} as const;

export const OBSESSION_VIEW_LIMIT = 3;
export const FLASHBACK_PROBABILITY = 0.15;

export function getUnitMs(debugMode: boolean): number {
  return debugMode ? MINUTE_MS : DAY_MS;
}

export function getEffectiveNow(
  settings: Pick<LetheSettings, 'debugMode' | 'debugTimeOffsetMs'>,
  realNow = Date.now(),
): number {
  if (!settings.debugMode) {
    return realNow;
  }
  return realNow + Math.max(0, settings.debugTimeOffsetMs);
}

/**
 * Computes note age in entropy units (days in normal mode; minutes in debug mode).
 *
 * When `debugStartedAt` is provided in debug mode, elapsed time *before* enabling
 * Debug Mode is still measured in real days, while time *after* enabling Debug Mode
 * (plus any explicit fast-forward offset) runs at 1 unit = 1 minute.
 * This prevents toggling Debug Mode from instantaneously vaporizing pre-existing real notes.
 */
export function getNoteAgeUnits(
  createdAt: number,
  effectiveNow: number,
  debugMode: boolean,
  debugStartedAt: number | null = null,
): number {
  if (!debugMode) {
    return Math.max(0, effectiveNow - createdAt) / DAY_MS;
  }

  if (debugStartedAt !== null && createdAt < debugStartedAt) {
    const realPartMs = Math.max(0, Math.min(effectiveNow, debugStartedAt) - createdAt);
    const debugPartMs = Math.max(0, effectiveNow - debugStartedAt);
    return realPartMs / DAY_MS + debugPartMs / MINUTE_MS;
  }

  return Math.max(0, effectiveNow - createdAt) / MINUTE_MS;
}

export function computeTargetStage(
  createdAt: number,
  effectiveNow: number,
  debugMode: boolean,
  debugStartedAt: number | null = null,
): EntropyStage {
  const age = getNoteAgeUnits(createdAt, effectiveNow, debugMode, debugStartedAt);

  if (age >= STAGE_THRESHOLDS.STAGE_4) {
    return 4;
  }
  if (age >= STAGE_THRESHOLDS.STAGE_3) {
    return 3;
  }
  if (age >= STAGE_THRESHOLDS.STAGE_2) {
    return 2;
  }
  return 1;
}

/**
 * Stage 1 gently fades ink opacity from 0.96 down to 0.72 over the first 3 units,
 * preserving legible contrast while conveying early fading.
 */
export function computeStage1Opacity(
  createdAt: number,
  effectiveNow: number,
  debugMode: boolean,
  debugStartedAt: number | null = null,
): number {
  const age = getNoteAgeUnits(createdAt, effectiveNow, debugMode, debugStartedAt);
  const progress = Math.min(1, Math.max(0, age / STAGE_THRESHOLDS.STAGE_2));
  const opacity = 0.96 - progress * 0.24;
  return Number(Math.max(0.72, Math.min(0.96, opacity)).toFixed(3));
}

export function computeNoteInkOpacity(
  note: NoteRecord,
  effectiveNow: number,
  debugMode: boolean,
  debugStartedAt: number | null = null,
): number {
  switch (note.stage) {
    case 1:
      return computeStage1Opacity(note.createdAt, effectiveNow, debugMode, debugStartedAt);
    case 2:
      return 0.76;
    case 3:
      return 0.68;
    case 4:
      return 0.2;
  }
}

/**
 * Strictly conveys fuzzy elapsed time (never duplicates right-side entropy status labels).
 */
export function formatApproximateAge(
  createdAt: number,
  effectiveNow: number,
  debugMode: boolean,
  debugStartedAt: number | null = null,
): string {
  const age = getNoteAgeUnits(createdAt, effectiveNow, debugMode, debugStartedAt);
  if (debugMode) {
    if (age < 1) return '方才';
    if (age < 3) return '片刻前';
    if (age < 7) return '数刻前';
    if (age < 30) return '稍早前';
    return '久远';
  }
  if (age < 1) return '今日';
  if (age < 3) return '近两日';
  if (age < 7) return '数日前';
  if (age < 30) return '七日外';
  return '逾月';
}

export function pickFlashbackCandidate(
  notes: NoteRecord[],
  force = false,
  randomFn: () => number = Math.random,
): NoteRecord | null {
  const stage3Notes = notes.filter((note) => note.stage === 3 && note.content.trim().length > 0);
  if (stage3Notes.length === 0) {
    return null;
  }
  if (!force && randomFn() >= FLASHBACK_PROBABILITY) {
    return null;
  }
  const index = Math.floor(randomFn() * stage3Notes.length) % stage3Notes.length;
  return stage3Notes[index] ?? null;
}
