import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import type { NoteRecord } from '../types/note';
import { computeNoteInkOpacity, formatApproximateAge } from '../lib/entropy';

interface NoteStreamProps {
  notes: NoteRecord[];
  effectiveNow: number;
  debugMode: boolean;
  debugStartedAt: number | null;
  activeWeatheringIds: ReadonlySet<string>;
  modalOpen: boolean;
  onOpenNote: (note: NoteRecord) => void;
  onForceCollapse: (note: NoteRecord) => Promise<NoteRecord>;
  onReturnToWrite: () => void;
}

function EvaporatedMark({ seed }: { seed: number }) {
  // Subtle organic blank-space geometric trace derived deterministically from note.seed
  const widthPct = 34 + Math.round(seed * 34);
  const offsetPct = Math.round(((seed * 17) % 1) * 18);
  const curveY = 8 + Math.round(seed * 6);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none select-none py-8"
      style={{ paddingLeft: `${offsetPct}%` }}
    >
      <div className="flex flex-col gap-3" style={{ width: `${widthPct}%`, minWidth: '160px' }}>
        <svg
          viewBox="0 0 180 18"
          className="h-3.5 w-full overflow-visible text-[#575148]/22"
          fill="none"
        >
          <path
            d={`M 0 ${curveY} Q 54 ${18 - curveY} 112 ${curveY - 1} T 180 ${curveY + 1}`}
            stroke="currentColor"
            strokeWidth="1.2"
            strokeLinecap="round"
            strokeDasharray="2 7"
          />
        </svg>
        <div className="h-1.5 w-3/5 rounded-xs bg-[#575148]/[0.07]" />
      </div>
    </div>
  );
}

function getExcerpt(content: string, maxChars = 96): string {
  const normalized = content.replace(/\s+/g, ' ').trim();
  const chars = Array.from(normalized);
  if (chars.length <= maxChars) {
    return normalized;
  }
  return `${chars.slice(0, maxChars).join('')}……`;
}

function findNoteIdFromNode(node: Node | null): string | null {
  let current: Node | null = node;
  while (current) {
    if (current instanceof HTMLElement) {
      const id = current.getAttribute('data-note-id');
      if (id) {
        return id;
      }
    }
    current = current.parentNode;
  }
  return null;
}

export function NoteStream({
  notes,
  effectiveNow,
  debugMode,
  debugStartedAt,
  activeWeatheringIds,
  modalOpen,
  onOpenNote,
  onForceCollapse,
  onReturnToWrite,
}: NoteStreamProps) {
  // Per-note inline dissolution state when user attempts to copy directly from the stream
  const [dissolvingSnapshots, setDissolvingSnapshots] = useState<Record<string, string>>({});
  const [emergingIds, setEmergingIds] = useState<Record<string, boolean>>({});
  const [whispers, setWhispers] = useState<Record<string, string>>({});

  const notesRef = useRef(notes);
  notesRef.current = notes;
  const inFlightRef = useRef<Set<string>>(new Set());
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const triggerListCopyPenalty = useCallback(
    async (note: NoteRecord) => {
      if (note.stage >= 4 || inFlightRef.current.has(note.id)) {
        return;
      }

      if (note.stage >= 3) {
        setWhispers((prev) => ({ ...prev, [note.id]: '残影难留，莫再强求' }));
        setTimeout(() => {
          if (!mountedRef.current) return;
          setWhispers((prev) => {
            const next = { ...prev };
            delete next[note.id];
            return next;
          });
        }, 2600);
        return;
      }

      inFlightRef.current.add(note.id);
      const snapshot = getExcerpt(note.content);
      setDissolvingSnapshots((prev) => ({ ...prev, [note.id]: snapshot }));
      setWhispers((prev) => ({ ...prev, [note.id]: '执念过重，试图留存之字已散' }));

      try {
        await Promise.all([
          onForceCollapse(note),
          new Promise((resolve) => setTimeout(resolve, 1500)),
        ]);

        if (!mountedRef.current) return;

        setDissolvingSnapshots((prev) => {
          const next = { ...prev };
          delete next[note.id];
          return next;
        });
        setEmergingIds((prev) => ({ ...prev, [note.id]: true }));

        setTimeout(() => {
          if (!mountedRef.current) return;
          setEmergingIds((prev) => {
            const next = { ...prev };
            delete next[note.id];
            return next;
          });
          setWhispers((prev) => {
            const next = { ...prev };
            delete next[note.id];
            return next;
          });
        }, 2400);
      } finally {
        inFlightRef.current.delete(note.id);
      }
    },
    [onForceCollapse],
  );

  // Document-level capture so native mobile WebView Copy menu on list text is 100% intercepted
  useEffect(() => {
    if (modalOpen) {
      return undefined;
    }

    function handleStreamCopyOrCut(e: ClipboardEvent) {
      const sel = window.getSelection();
      const targetIds = new Set<string>();

      const fromEvent = findNoteIdFromNode(e.target instanceof Node ? e.target : null);
      if (fromEvent) targetIds.add(fromEvent);

      if (sel && sel.rangeCount > 0) {
        const range = sel.getRangeAt(0);
        const fromStart = findNoteIdFromNode(range.startContainer);
        const fromEnd = findNoteIdFromNode(range.endContainer);
        if (fromStart) targetIds.add(fromStart);
        if (fromEnd) targetIds.add(fromEnd);

        // If selection spans multiple articles, catch every intersected note
        document.querySelectorAll<HTMLElement>('article[data-note-id]').forEach((el) => {
          try {
            if (range.intersectsNode(el)) {
              const id = el.getAttribute('data-note-id');
              if (id) targetIds.add(id);
            }
          } catch {
            // Ignore detached range errors
          }
        });
      }

      if (targetIds.size === 0) {
        return;
      }

      e.preventDefault();
      e.clipboardData?.setData('text/plain', '');
      sel?.removeAllRanges();

      for (const id of targetIds) {
        const matched = notesRef.current.find((n) => n.id === id);
        if (matched && matched.stage < 4) {
          void triggerListCopyPenalty(matched);
        }
      }
    }

    document.addEventListener('copy', handleStreamCopyOrCut, true);
    document.addEventListener('cut', handleStreamCopyOrCut, true);
    return () => {
      document.removeEventListener('copy', handleStreamCopyOrCut, true);
      document.removeEventListener('cut', handleStreamCopyOrCut, true);
    };
  }, [modalOpen, triggerListCopyPenalty]);

  if (notes.length === 0) {
    return (
      <main className="relative z-10 flex min-h-[calc(100dvh-5rem)] flex-col items-center justify-center px-6">
        <p className="text-base tracking-[0.2em] text-[#575148]">纸上无痕，水中无影</p>
        <button
          type="button"
          onClick={onReturnToWrite}
          className="mt-6 inline-flex min-h-11 cursor-pointer items-center border-b border-[#575148]/35 px-2 text-xs tracking-[0.25em] text-[#575148] transition-colors hover:border-[#2b2926] hover:text-[#2b2926]"
        >
          回到案前
        </button>
      </main>
    );
  }

  return (
    <main className="relative z-10 mx-auto w-full max-w-2xl px-6 pb-28 pt-8 sm:px-10">
      <div className="divide-y divide-[#2b2926]/[0.09]">
        {notes.map((note) => {
          const isWeathering = activeWeatheringIds.has(note.id);
          const isDissolving = Boolean(dissolvingSnapshots[note.id]);
          const isEmerging = Boolean(emergingIds[note.id]);
          const whisper = whispers[note.id];

          if (note.stage === 4) {
            return (
              <div key={note.id} className="select-none" data-stage="4">
                <EvaporatedMark seed={note.seed} />
              </div>
            );
          }

          const opacity = computeNoteInkOpacity(note, effectiveNow, debugMode, debugStartedAt);
          const ageLabel = formatApproximateAge(note.createdAt, effectiveNow, debugMode, debugStartedAt);

          const statusLabel = isWeathering
            ? '风化中'
            : note.stage === 3
              ? '残句'
              : note.stage === 2
                ? '已去执'
                : null;

          const inkStyle = isDissolving
            ? undefined
            : ({ '--ink-opacity': String(opacity) } as CSSProperties);

          return (
            <article
              key={note.id}
              data-note-id={note.id}
              data-stage={note.stage}
              className="min-w-0 py-6"
              onCopy={(e) => {
                e.preventDefault();
                e.clipboardData?.setData('text/plain', '');
                window.getSelection()?.removeAllRanges();
                void triggerListCopyPenalty(note);
              }}
              onCut={(e) => {
                e.preventDefault();
                e.clipboardData?.setData('text/plain', '');
                window.getSelection()?.removeAllRanges();
                void triggerListCopyPenalty(note);
              }}
            >
              <button
                type="button"
                disabled={isDissolving}
                onClick={() => onOpenNote(note)}
                className="group block w-full min-w-0 cursor-pointer overflow-hidden rounded-xs py-1.5 text-left transition-colors hover:bg-[#eee8da]/40 disabled:cursor-default"
              >
                <div className="mb-2.5 flex items-center justify-between gap-3 text-xs tracking-[0.16em] text-[#6b6459]">
                  <span className={whisper ? 'text-[#94342b]' : undefined} role={whisper ? 'status' : undefined} aria-live={whisper ? 'polite' : undefined}>
                    {whisper ?? ageLabel}
                  </span>
                  {statusLabel && !isDissolving && (
                    <span
                      className={
                        isWeathering
                          ? 'animate-ink-breathe text-[#94342b]'
                          : 'text-[#6b6459]'
                      }
                    >
                      {statusLabel}
                    </span>
                  )}
                </div>

                <p
                  style={inkStyle}
                  className={[
                    'break-words [overflow-wrap:anywhere] transition-opacity duration-300',
                    isDissolving
                      ? 'animate-ink-dissolve select-none text-[1.03rem] leading-[2] tracking-[0.04em] text-[#2b2926]'
                      : isEmerging
                        ? 'animate-ink-emerge py-3 text-center text-[1.1rem] leading-[2.25] tracking-[0.24em] text-[#2b2926]'
                        : [
                            'opacity-[var(--ink-opacity)] group-hover:opacity-100',
                            note.stage === 3
                              ? 'py-3 text-center text-[1.1rem] leading-[2.25] tracking-[0.24em] text-[#2b2926]'
                              : note.stage === 2
                                ? 'text-[1.03rem] leading-[2.15] tracking-[0.06em] text-[#46423b]'
                                : 'text-[1.03rem] leading-[2] tracking-[0.04em] text-[#2b2926]',
                            isWeathering ? 'animate-ink-breathe' : '',
                          ].join(' '),
                  ].join(' ')}
                >
                  {isDissolving
                    ? dissolvingSnapshots[note.id]
                    : note.stage === 3
                      ? note.content
                      : getExcerpt(note.content)}
                </p>
              </button>
            </article>
          );
        })}
      </div>
    </main>
  );
}
