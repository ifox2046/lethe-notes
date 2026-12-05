import type { EntropyStage, LetheSettings, NoteRecord, VaporizeReason } from '../types/note';
import { putNote } from './db';
import { computeTargetStage, getEffectiveNow } from './entropy';
import { degradeToStage2Local, degradeToStage3Local } from './fallback';
import { isLlmConfigured, rewriteWithLlm } from './llm';

export interface WeatheringCallbacks {
  onNoteUpdated?: (note: NoteRecord) => void;
  onActiveChange?: (id: string, active: boolean) => void;
  onByokFallback?: () => void;
}

export interface WeatheringDeps {
  persistNote?: (note: NoteRecord) => Promise<NoteRecord>;
  rewriteLlm?: typeof rewriteWithLlm;
  now?: () => number;
  usedStage3Fragments?: Set<string>;
}

async function generateWeatheredText(
  content: string,
  targetStage: 2 | 3,
  seed: number,
  settings: LetheSettings,
  rewriteFn: typeof rewriteWithLlm,
  usedStage3Fragments?: Set<string>,
  onByokFallback?: () => void,
): Promise<string> {
  if (isLlmConfigured(settings)) {
    try {
      return await rewriteFn(content, targetStage, settings);
    } catch {
      onByokFallback?.();
    }
  }

  if (targetStage === 2) {
    return degradeToStage2Local(content);
  }

  const fragment = degradeToStage3Local(content, seed, usedStage3Fragments);
  usedStage3Fragments?.add(fragment);
  return fragment;
}

/**
 * Irreversibly advances a single note to targetStage and overwrites it in storage.
 */
export async function advanceNoteToStage(
  note: NoteRecord,
  targetStage: EntropyStage,
  settings: LetheSettings,
  reason: VaporizeReason = 'time',
  deps: WeatheringDeps = {},
  onByokFallback?: () => void,
): Promise<NoteRecord> {
  if (targetStage <= note.stage) {
    return note;
  }

  const persist = deps.persistNote ?? putNote;
  const rewriteFn = deps.rewriteLlm ?? rewriteWithLlm;
  const effectiveNow = getEffectiveNow(settings, deps.now ? deps.now() : Date.now());

  if (targetStage === 4) {
    const evaporated: NoteRecord = {
      ...note,
      content: '',
      stage: 4,
      lastWeatheredAt: effectiveNow,
      vaporizedBy: reason,
    };
    return persist(evaporated);
  }

  const nextContent = await generateWeatheredText(
    note.content,
    targetStage as 2 | 3,
    note.seed,
    settings,
    rewriteFn,
    deps.usedStage3Fragments,
    onByokFallback,
  );

  const updated: NoteRecord = {
    ...note,
    content: nextContent,
    stage: targetStage,
    lastWeatheredAt: effectiveNow,
    vaporizedBy: reason === 'obsession' ? 'obsession' : note.vaporizedBy,
  };

  return persist(updated);
}

/**
 * Lazy weathering pass triggered on app open.
 * Runs with bounded concurrency to avoid flooding BYOK endpoints.
 */
export async function runWeatheringPass(
  notes: NoteRecord[],
  settings: LetheSettings,
  callbacks: WeatheringCallbacks = {},
  deps: WeatheringDeps = {},
  concurrency = 2,
): Promise<NoteRecord[]> {
  const realNow = deps.now ? deps.now() : Date.now();
  const effectiveNow = getEffectiveNow(settings, realNow);

  const usedStage3Fragments =
    deps.usedStage3Fragments ??
    new Set(notes.filter((n) => n.stage === 3 && n.content.trim()).map((n) => n.content.trim()));

  const sharedDeps: WeatheringDeps = {
    ...deps,
    usedStage3Fragments,
  };

  const queue: Array<{ note: NoteRecord; targetStage: EntropyStage }> = [];
  for (const note of notes) {
    if (note.stage >= 4) {
      continue;
    }
    const targetStage = computeTargetStage(
      note.createdAt,
      effectiveNow,
      settings.debugMode,
      settings.debugStartedAt,
    );
    if (targetStage > note.stage) {
      queue.push({ note, targetStage });
    }
  }

  if (queue.length === 0) {
    return [];
  }

  const results: NoteRecord[] = [];
  let cursor = 0;

  async function worker(): Promise<void> {
    while (cursor < queue.length) {
      const currentIndex = cursor;
      cursor += 1;
      const item = queue[currentIndex];
      if (!item) {
        return;
      }

      callbacks.onActiveChange?.(item.note.id, true);
      try {
        const updated = await advanceNoteToStage(
          item.note,
          item.targetStage,
          settings,
          'time',
          sharedDeps,
          callbacks.onByokFallback,
        );
        results.push(updated);
        callbacks.onNoteUpdated?.(updated);
      } finally {
        callbacks.onActiveChange?.(item.note.id, false);
      }
    }
  }

  const workerCount = Math.min(Math.max(1, concurrency), queue.length);
  await Promise.all(Array.from({ length: workerCount }, () => worker()));

  return results;
}

/**
 * Anti-obsession penalty: immediately collapses a Stage 1 or 2 note into Stage 3.
 */
export async function forceCollapseToStage3(
  note: NoteRecord,
  settings: LetheSettings,
  deps: WeatheringDeps = {},
  onByokFallback?: () => void,
): Promise<NoteRecord> {
  if (note.stage >= 3) {
    return note;
  }
  return advanceNoteToStage(note, 3, settings, 'obsession', deps, onByokFallback);
}

/**
 * Flashback dismissal: irreversibly evaporates a Stage 3 fragment into Stage 4.
 */
export async function evaporateFromFlashback(
  note: NoteRecord,
  settings: LetheSettings,
  deps: WeatheringDeps = {},
): Promise<NoteRecord> {
  if (note.stage >= 4) {
    return note;
  }
  return advanceNoteToStage(note, 4, settings, 'flashback', deps);
}
