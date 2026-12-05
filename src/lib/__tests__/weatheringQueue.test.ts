import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { createNote, getAllNotes, getNoteById, resetDbConnection } from '../db';
import { DAY_MS } from '../entropy';
import {
  evaporateFromFlashback,
  forceCollapseToStage3,
  runWeatheringPass,
} from '../weatheringQueue';
import type { LetheSettings } from '../../types/note';

const BASE_SETTINGS: LetheSettings = {
  theme: 'xuan',
  autoNightMode: false,
  apiProtocol: 'openai',
  apiBaseUrl: '',
  apiKey: '',
  model: '',
  debugMode: false,
  debugTimeOffsetMs: 0,
  debugStartedAt: null,
};

describe('weatheringQueue + IndexedDB irreversible persistence', () => {
  beforeEach(async () => {
    await resetDbConnection();
    await new Promise<void>((resolve, reject) => {
      const req = indexedDB.deleteDatabase('lethe-notes-db');
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  });

  it('lazily advances notes through Stages 2, 3, and 4 and overwrites original text permanently', async () => {
    const now = 1_800_000_000_000;
    const secretStage2 = '2026年5月1日向王总汇报 99800 元项目 KPI';
    const secretStage3 = '下周一上午十点提交核心战略文档';
    const secretStage4 = '三十天前写下的极度焦虑待办清单';

    const n1 = await createNote('刚落笔的新鲜文字', now - 1 * DAY_MS);
    const n2 = await createNote(secretStage2, now - 4 * DAY_MS);
    const n3 = await createNote(secretStage3, now - 10 * DAY_MS);
    const n4 = await createNote(secretStage4, now - 35 * DAY_MS);

    const all = await getAllNotes();
    await runWeatheringPass(all, BASE_SETTINGS, {}, { now: () => now });

    const stored1 = await getNoteById(n1.id);
    const stored2 = await getNoteById(n2.id);
    const stored3 = await getNoteById(n3.id);
    const stored4 = await getNoteById(n4.id);

    expect(stored1?.stage).toBe(1);
    expect(stored1?.content).toBe('刚落笔的新鲜文字');

    expect(stored2?.stage).toBe(2);
    expect(stored2?.content).not.toContain('99800');
    expect(stored2?.content).not.toContain('KPI');

    expect(stored3?.stage).toBe(3);
    expect(Array.from(stored3?.content ?? '').length).toBeLessThanOrEqual(20);
    expect(stored3?.content).not.toBe(secretStage3);

    expect(stored4?.stage).toBe(4);
    expect(stored4?.content).toBe('');
  });

  it('uses configured LLM first and triggers onByokFallback when LLM fails', async () => {
    const now = 1_800_000_000_000;
    const llmSettings: LetheSettings = {
      ...BASE_SETTINGS,
      apiBaseUrl: 'https://api.example.com/v1',
      apiKey: 'sk-test',
      model: 'test-model',
    };

    const okNote = await createNote('明天要交周报，心情沉重', now - 4 * DAY_MS);
    await runWeatheringPass(
      [okNote],
      llmSettings,
      {},
      {
        now: () => now,
        rewriteLlm: async () => '案头微暗，心绪有些低沉。',
      },
    );
    expect((await getNoteById(okNote.id))?.content).toBe('案头微暗，心绪有些低沉。');

    let fallbackNotified = false;
    const failNote = await createNote('明天上午10点提交KPI清单', now - 8 * DAY_MS);
    await runWeatheringPass(
      [failNote],
      llmSettings,
      {
        onByokFallback: () => {
          fallbackNotified = true;
        },
      },
      {
        now: () => now,
        rewriteLlm: async () => {
          throw new Error('CORS blocked');
        },
      },
    );
    const storedFail = await getNoteById(failNote.id);
    expect(fallbackNotified).toBe(true);
    expect(storedFail?.stage).toBe(3);
    expect(Array.from(storedFail?.content ?? '').length).toBeLessThanOrEqual(20);
  });

  it('supports anti-obsession immediate collapse to Stage 3 and flashback evaporation to Stage 4', async () => {
    const note = await createNote('执念极深的一段重要笔记内容');
    const collapsed = await forceCollapseToStage3(note, BASE_SETTINGS);

    expect(collapsed.stage).toBe(3);
    expect(collapsed.vaporizedBy).toBe('obsession');
    expect(Array.from(collapsed.content).length).toBeLessThanOrEqual(20);

    const evaporated = await evaporateFromFlashback(collapsed, BASE_SETTINGS);
    expect(evaporated.stage).toBe(4);
    expect(evaporated.vaporizedBy).toBe('flashback');
    expect(evaporated.content).toBe('');

    const persisted = await getNoteById(note.id);
    expect(persisted?.stage).toBe(4);
    expect(persisted?.content).toBe('');
  });
});
