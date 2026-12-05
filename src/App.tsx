import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { LetheSettings, NoteRecord, PaperTheme } from './types/note';
import { createNote, getAllNotes, incrementViewCount } from './lib/db';
import { getEffectiveNow, pickFlashbackCandidate } from './lib/entropy';
import { loadSettings, saveSettings } from './lib/settings';
import { applyPaperTheme, resolveEffectiveTheme, systemPrefersDark } from './lib/theme';
import {
  evaporateFromFlashback,
  forceCollapseToStage3,
  runWeatheringPass,
} from './lib/weatheringQueue';
import { WritingCanvas } from './components/WritingCanvas';
import { NoteStream } from './components/NoteStream';
import { NoteReaderModal } from './components/NoteReaderModal';
import { FlashbackNotice } from './components/FlashbackNotice';
import { SettingsDrawer } from './components/SettingsDrawer';

type ViewMode = 'write' | 'stream';

const DRAFT_SESSION_KEY = 'lethe-notes-draft-v1';

function loadSessionDraft(): string {
  if (typeof sessionStorage === 'undefined') {
    return '';
  }
  try {
    return sessionStorage.getItem(DRAFT_SESSION_KEY) ?? '';
  } catch {
    return '';
  }
}

export default function App() {
  const [view, setView] = useState<ViewMode>('write');
  const [draft, setDraft] = useState<string>(() => loadSessionDraft());
  const [notes, setNotes] = useState<NoteRecord[]>([]);
  const [settings, setSettings] = useState<LetheSettings>(() => loadSettings());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [activeNoteId, setActiveNoteId] = useState<string | null>(null);
  const [flashbackNote, setFlashbackNote] = useState<NoteRecord | null>(null);
  const [activeWeatheringIds, setActiveWeatheringIds] = useState<Set<string>>(() => new Set());
  const [byokFallbackNotice, setByokFallbackNotice] = useState(false);
  const [clockNow, setClockNow] = useState<number>(() => Date.now());
  const [prefersDark, setPrefersDark] = useState<boolean>(() => systemPrefersDark());

  const notesRef = useRef<NoteRecord[]>([]);
  notesRef.current = notes;
  const flashbackCheckedRef = useRef(false);

  // Track OS dark-mode changes live for autoNightMode
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return undefined;
    }
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = (e: MediaQueryListEvent) => {
      setPrefersDark(e.matches);
    };
    setPrefersDark(mq.matches);
    mq.addEventListener('change', handleChange);
    return () => mq.removeEventListener('change', handleChange);
  }, []);

  const effectiveTheme = useMemo(
    () => resolveEffectiveTheme(settings.theme, settings.autoNightMode, prefersDark),
    [settings.theme, settings.autoNightMode, prefersDark],
  );

  // Keep DOM theme + mobile status bar synchronized with effectiveTheme
  useEffect(() => {
    applyPaperTheme(effectiveTheme);
  }, [effectiveTheme]);

  const handleDraftChange = useCallback((value: string) => {
    setDraft(value);
    try {
      if (value) {
        sessionStorage.setItem(DRAFT_SESSION_KEY, value);
      } else {
        sessionStorage.removeItem(DRAFT_SESSION_KEY);
      }
    } catch {
      // Ignore sessionStorage restrictions
    }
  }, []);

  const upsertNoteInState = useCallback((updated: NoteRecord) => {
    setNotes((prev) => {
      const exists = prev.some((n) => n.id === updated.id);
      const next = exists
        ? prev.map((n) => (n.id === updated.id ? updated : n))
        : [updated, ...prev];
      return next.slice().sort((a, b) => b.createdAt - a.createdAt);
    });
  }, []);

  const handleWeatheringActiveChange = useCallback((id: string, active: boolean) => {
    setActiveWeatheringIds((prev) => {
      const next = new Set(prev);
      if (active) {
        next.add(id);
      } else {
        next.delete(id);
      }
      return next;
    });
  }, []);

  const handleByokFallback = useCallback(() => {
    setByokFallbackNotice(true);
  }, []);

  const triggerWeathering = useCallback(
    async (targetNotes: NoteRecord[], currentSettings: LetheSettings) => {
      await runWeatheringPass(targetNotes, currentSettings, {
        onNoteUpdated: upsertNoteInState,
        onActiveChange: handleWeatheringActiveChange,
        onByokFallback: handleByokFallback,
      });
    },
    [upsertNoteInState, handleWeatheringActiveChange, handleByokFallback],
  );

  // Initial load: hydrate IndexedDB, run lazy weathering pass, and roll flashback once
  useEffect(() => {
    let cancelled = false;

    async function bootstrap() {
      const loaded = await getAllNotes();
      if (cancelled) {
        return;
      }
      setNotes(loaded);

      if (!flashbackCheckedRef.current) {
        flashbackCheckedRef.current = true;
        const candidate = pickFlashbackCandidate(loaded, false);
        if (candidate) {
          setFlashbackNote(candidate);
        }
      }

      await triggerWeathering(loaded, settings);
    }

    void bootstrap();
    return () => {
      cancelled = true;
    };
    // Run once on initial page open per lazy-loading spec
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Gentle periodic clock tick so Stage 1 opacity dims organically over time
  useEffect(() => {
    const timer = setInterval(() => {
      setClockNow(Date.now());
    }, 5 * 60_000);
    return () => clearInterval(timer);
  }, []);

  const effectiveNow = useMemo(
    () => getEffectiveNow(settings, clockNow),
    [settings, clockNow],
  );

  const activeNote = useMemo(
    () => (activeNoteId ? notes.find((n) => n.id === activeNoteId) ?? null : null),
    [activeNoteId, notes],
  );

  async function handleCommitNote(content: string) {
    const createdAt = getEffectiveNow(settings, Date.now());
    const created = await createNote(content, createdAt);
    upsertNoteInState(created);
  }

  async function handleOpenNote(note: NoteRecord) {
    if (note.stage >= 4) {
      return;
    }
    const updated = await incrementViewCount(note.id);
    if (updated) {
      upsertNoteInState(updated);
      setActiveNoteId(updated.id);
    } else {
      setActiveNoteId(note.id);
    }
  }

  const handleForceCollapse = useCallback(
    async (note: NoteRecord): Promise<NoteRecord> => {
      const usedStage3Fragments = new Set(
        notesRef.current
          .filter((n) => n.stage === 3 && n.content.trim())
          .map((n) => n.content.trim()),
      );
      const collapsed = await forceCollapseToStage3(
        note,
        settings,
        { usedStage3Fragments },
        handleByokFallback,
      );
      upsertNoteInState(collapsed);
      return collapsed;
    },
    [settings, upsertNoteInState, handleByokFallback],
  );

  const handleDismissFlashback = useCallback(
    async (note: NoteRecord) => {
      setFlashbackNote(null);
      const evaporated = await evaporateFromFlashback(note, settings);
      upsertNoteInState(evaporated);
      if (activeNoteId === note.id) {
        setActiveNoteId(null);
      }
    },
    [settings, upsertNoteInState, activeNoteId],
  );

  const handleThemeChange = useCallback((theme: PaperTheme) => {
    setSettings((prev) => {
      const next: LetheSettings = { ...prev, theme, autoNightMode: false };
      saveSettings(next);
      return next;
    });
  }, []);

  const handleAutoNightModeChange = useCallback((enabled: boolean) => {
    setSettings((prev) => {
      const next: LetheSettings = {
        ...prev,
        autoNightMode: enabled,
        // If user enables auto night mode while currently pinned to ink, restore xuan as daytime paper
        theme: enabled && prev.theme === 'ink' ? 'xuan' : prev.theme,
      };
      saveSettings(next);
      return next;
    });
  }, []);

  function handleSaveSettings(next: LetheSettings) {
    setByokFallbackNotice(false);
    setSettings(next);
    saveSettings(next);
    setClockNow(Date.now());
    void triggerWeathering(notesRef.current, next);
  }

  return (
    <div className="relative min-h-dvh overflow-x-hidden bg-[var(--paper)] text-[var(--ink)] transition-colors duration-300">
      <div className="xuan-paper-ambient" aria-hidden="true" />

      {/* Minimalist floating header aligned strictly to the main max-w-2xl editorial axis */}
      <header className="relative z-20 mx-auto flex h-20 w-full max-w-2xl items-center justify-between border-b border-[var(--paper-edge)] px-6 sm:px-10">
        <span className="select-none text-sm tracking-[0.34em] text-[var(--ink-secondary)]">忘川</span>

        <nav aria-label="主导航" className="flex items-center gap-2 text-xs tracking-[0.22em] sm:gap-4">
          <button
            type="button"
            onClick={() => setView('write')}
            aria-current={view === 'write' ? 'page' : undefined}
            className={[
              'relative inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center px-2 transition-colors',
              view === 'write'
                ? 'text-[var(--ink)]'
                : 'text-[var(--ink-secondary)] hover:text-[var(--ink)]',
            ].join(' ')}
          >
            <span>落笔</span>
            {view === 'write' && (
              <span
                aria-hidden="true"
                className="absolute bottom-2.5 left-2.5 right-2.5 h-[1.5px] bg-[var(--seal)]"
              />
            )}
          </button>

          <button
            type="button"
            onClick={() => setView('stream')}
            aria-current={view === 'stream' ? 'page' : undefined}
            className={[
              'relative inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center px-2 transition-colors',
              view === 'stream'
                ? 'text-[var(--ink)]'
                : 'text-[var(--ink-secondary)] hover:text-[var(--ink)]',
            ].join(' ')}
          >
            <span>过往</span>
            {view === 'stream' && (
              <span
                aria-hidden="true"
                className="absolute bottom-2.5 left-2.5 right-2.5 h-[1.5px] bg-[var(--seal)]"
              />
            )}
          </button>

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center px-2 text-[var(--ink-secondary)] transition-colors hover:text-[var(--ink)]"
          >
            设置
          </button>
        </nav>
      </header>

      {/* Non-blocking notice when a configured BYOK model fails and local poetic fallback steps in */}
      {byokFallbackNotice && (
        <div
          role="status"
          aria-live="polite"
          className="relative z-20 mx-auto mt-4 flex w-full max-w-2xl flex-wrap items-center justify-between gap-2 px-6 text-xs text-[var(--ink-secondary)] sm:px-10"
        >
          <span>所配模型暂未连通，已以本地诗意算法代墨。</span>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="cursor-pointer text-[var(--seal)] underline underline-offset-4 hover:text-[var(--seal-hover)]"
            >
              检查设置
            </button>
            <button
              type="button"
              onClick={() => setByokFallbackNotice(false)}
              className="cursor-pointer text-[var(--ink-secondary)] hover:text-[var(--ink)]"
            >
              知晓
            </button>
          </div>
        </div>
      )}

      {view === 'write' ? (
        <WritingCanvas
          draft={draft}
          onDraftChange={handleDraftChange}
          onCommitNote={handleCommitNote}
        />
      ) : (
        <NoteStream
          notes={notes}
          effectiveNow={effectiveNow}
          debugMode={false}
          debugStartedAt={null}
          activeWeatheringIds={activeWeatheringIds}
          modalOpen={Boolean(activeNote && activeNote.stage < 4)}
          onOpenNote={(note) => void handleOpenNote(note)}
          onForceCollapse={handleForceCollapse}
          onReturnToWrite={() => setView('write')}
        />
      )}

      {activeNote && activeNote.stage < 4 && (
        <NoteReaderModal
          note={activeNote}
          effectiveNow={effectiveNow}
          debugMode={false}
          debugStartedAt={null}
          onForceCollapse={handleForceCollapse}
          onClose={() => setActiveNoteId(null)}
        />
      )}

      {flashbackNote && flashbackNote.stage === 3 && (
        <FlashbackNotice
          note={flashbackNote}
          onDismissAndEvaporate={handleDismissFlashback}
        />
      )}

      <SettingsDrawer
        open={settingsOpen}
        settings={settings}
        effectiveTheme={effectiveTheme}
        onThemeChange={handleThemeChange}
        onAutoNightModeChange={handleAutoNightModeChange}
        onSave={handleSaveSettings}
        onClose={() => setSettingsOpen(false)}
      />
    </div>
  );
}
