import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { NoteRecord } from '../types/note';
import { computeNoteInkOpacity, OBSESSION_VIEW_LIMIT } from '../lib/entropy';
import { useDialogFocus } from '../lib/useDialogFocus';

interface NoteReaderModalProps {
  note: NoteRecord;
  effectiveNow: number;
  debugMode: boolean;
  debugStartedAt: number | null;
  onForceCollapse: (note: NoteRecord) => Promise<NoteRecord>;
  onClose: () => void;
}

interface ParticleSpec {
  id: number;
  left: number;
  top: number;
  size: number;
  dx: number;
  dy: number;
  dur: number;
  delay: number;
}

type CollapsePhase = 'idle' | 'dissolving' | 'condensing' | 'collapsed';

function buildParticles(seed: number): ParticleSpec[] {
  const particles: ParticleSpec[] = [];
  for (let i = 0; i < 24; i += 1) {
    const n = Math.sin(seed * 997 + i * 73.13) * 10000;
    const r1 = n - Math.floor(n);
    const n2 = Math.cos(seed * 613 + i * 41.7) * 10000;
    const r2 = n2 - Math.floor(n2);
    particles.push({
      id: i,
      left: 8 + r1 * 84,
      top: 18 + r2 * 64,
      size: 2 + (i % 3),
      dx: (r1 - 0.35) * 70,
      dy: -35 - r2 * 65,
      dur: 1150 + Math.round(r1 * 550),
      delay: Math.round(r2 * 260),
    });
  }
  return particles;
}

export function NoteReaderModal({
  note,
  effectiveNow,
  debugMode,
  debugStartedAt,
  onForceCollapse,
  onClose,
}: NoteReaderModalProps) {
  const [phase, setPhase] = useState<CollapsePhase>('idle');
  const [dissolvingSnapshot, setDissolvingSnapshot] = useState<string | null>(null);
  const [collapsedText, setCollapsedText] = useState<string | null>(null);
  const [whisper, setWhisper] = useState<string | null>(() =>
    note.viewCount === OBSESSION_VIEW_LIMIT && note.stage < 3 ? '屡屡回望，墨意将散' : null,
  );
  const triggeredRef = useRef(false);
  const mountedRef = useRef(true);
  const dialogRef = useRef<HTMLDivElement | null>(null);

  useDialogFocus(dialogRef, true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const particles = useMemo(() => buildParticles(note.seed), [note.seed]);

  const triggerObsessionPenalty = useCallback(
    async (reasonMessage: string) => {
      if (triggeredRef.current) {
        return;
      }

      if (note.stage >= 3) {
        setWhisper('残影难留，莫再强求');
        return;
      }

      triggeredRef.current = true;
      // Freeze the pre-collapse original text so the 1.5s dissolve animation dissolves the original
      // text rather than prematurely swapping to the collapsed Stage 3 fragment
      setDissolvingSnapshot(note.content);
      setWhisper(reasonMessage);
      setPhase('dissolving');

      let resolved = false;
      const collapsePromise = onForceCollapse(note).then((updated) => {
        resolved = true;
        return updated;
      });

      await new Promise((resolve) => setTimeout(resolve, 1500));
      if (!mountedRef.current) {
        return;
      }

      // If a slow BYOK LLM is still running after dissolution finishes, show calm condensing state
      // instead of locking on a blank card
      if (!resolved) {
        setPhase('condensing');
      }

      const updated = await collapsePromise;
      if (!mountedRef.current) {
        return;
      }

      setCollapsedText(updated.content);
      setPhase('collapsed');
    },
    [note, onForceCollapse],
  );

  // Trigger anti-obsession automatically if viewCount exceeds threshold (> 3)
  useEffect(() => {
    if (note.viewCount > OBSESSION_VIEW_LIMIT && note.stage < 3) {
      const timer = setTimeout(() => {
        void triggerObsessionPenalty('反复回望，执念已深，字句随之散去');
      }, 280);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [note.viewCount, note.stage, triggerObsessionPenalty]);

  // Document-level capture listener guarantees Android/iOS WebView native Copy menu always triggers penalty
  useEffect(() => {
    function handleDocumentCopyOrCut(e: ClipboardEvent) {
      e.preventDefault();
      e.clipboardData?.setData('text/plain', '');
      window.getSelection()?.removeAllRanges();
      void triggerObsessionPenalty('执念过重，试图留存之字已散');
    }

    document.addEventListener('copy', handleDocumentCopyOrCut, true);
    document.addEventListener('cut', handleDocumentCopyOrCut, true);
    return () => {
      document.removeEventListener('copy', handleDocumentCopyOrCut, true);
      document.removeEventListener('cut', handleDocumentCopyOrCut, true);
    };
  }, [triggerObsessionPenalty]);

  // Escape always closes freely (any in-flight collapse completes in background)
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  function handleCopyOrCut(e: React.ClipboardEvent<HTMLDivElement>) {
    e.preventDefault();
    e.clipboardData?.setData('text/plain', '');
    window.getSelection()?.removeAllRanges();
    void triggerObsessionPenalty('执念过重，试图留存之字已散');
  }

  const rawOpacity = computeNoteInkOpacity(note, effectiveNow, debugMode, debugStartedAt);
  // Keep actively opened notes legible (even Stage 3 stays >= 0.78 inside reader)
  const displayOpacity = note.stage === 3 ? Math.max(rawOpacity, 0.78) : Math.max(rawOpacity, 0.76);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="阅读残卷"
      className="fixed inset-0 z-30 flex items-center justify-center bg-[#f6f2e9]/92 px-4 py-6 sm:px-6"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="relative flex max-h-[82dvh] w-full max-w-[calc(100vw-2rem)] min-w-0 flex-col border border-[#2b2926]/12 bg-[#faf7f0] px-6 py-8 outline-none sm:max-w-xl sm:px-12 sm:py-12"
        onClick={(e) => e.stopPropagation()}
        onCopy={handleCopyOrCut}
        onCut={handleCopyOrCut}
      >
        {/* Ink dust particle layer during dissolution */}
        {phase === 'dissolving' && (
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
            {particles.map((p) => (
              <span
                key={p.id}
                className="animate-particle-drift absolute rounded-full bg-[#2b2926]/45"
                style={{
                  left: `${p.left}%`,
                  top: `${p.top}%`,
                  width: `${p.size}px`,
                  height: `${p.size}px`,
                  ['--dx' as string]: `${p.dx}px`,
                  ['--dy' as string]: `${p.dy}px`,
                  ['--dur' as string]: `${p.dur}ms`,
                  ['--delay' as string]: `${p.delay}ms`,
                }}
              />
            ))}
          </div>
        )}

        {/* Fixed top bar — never scrolled out of view */}
        <div className="mb-5 flex shrink-0 items-center justify-between gap-4 border-b border-[#2b2926]/[0.07] pb-3">
          <span
            role="status"
            aria-live="polite"
            className="text-xs tracking-[0.18em] text-[#94342b]"
          >
            {whisper ?? ''}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="-mr-2 inline-flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center px-2 text-xs tracking-[0.22em] text-[#575148] transition-colors hover:text-[#2b2926]"
          >
            合卷
          </button>
        </div>

        {/* Scrollable body — long notes & unspaced strings stay readable without horizontal overflow */}
        <div className="min-h-[9rem] min-w-0 flex-1 overflow-x-hidden overflow-y-auto py-3 pr-1">
          {phase === 'collapsed' && collapsedText !== null ? (
            <p className="animate-ink-emerge break-words [overflow-wrap:anywhere] py-8 text-center text-[1.14rem] leading-[2.3] tracking-[0.24em] text-[#2b2926]">
              {collapsedText}
            </p>
          ) : phase === 'condensing' ? (
            <p
              role="status"
              aria-live="polite"
              className="animate-ink-breathe py-12 text-center text-sm tracking-[0.24em] text-[#6b6459]"
            >
              残意凝结中……
            </p>
          ) : (
            <p
              style={{ opacity: phase === 'dissolving' ? undefined : displayOpacity }}
              className={[
                'whitespace-pre-wrap break-words [overflow-wrap:anywhere] text-[#2b2926]',
                note.stage === 3 && phase !== 'dissolving'
                  ? 'py-8 text-center text-[1.14rem] leading-[2.3] tracking-[0.24em]'
                  : 'text-[1.06rem] leading-[2.15] tracking-[0.04em]',
                phase === 'dissolving' ? 'animate-ink-dissolve select-none' : '',
              ].join(' ')}
            >
              {phase === 'dissolving' ? (dissolvingSnapshot ?? note.content) : note.content}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
