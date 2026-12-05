import { useEffect, useMemo, useRef, useState } from 'react';

interface WritingCanvasProps {
  draft: string;
  onDraftChange: (value: string) => void;
  onCommitNote: (content: string) => Promise<void>;
}

function isMacPlatform(): boolean {
  if (typeof navigator === 'undefined') {
    return false;
  }
  return /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent);
}

export function WritingCanvas({ draft, onDraftChange, onCommitNote }: WritingCanvasProps) {
  const [sinking, setSinking] = useState(false);
  const [commitEcho, setCommitEcho] = useState<string | null>(null);
  const [commitError, setCommitError] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const echoTimerRef = useRef<number | null>(null);

  const shortcutLabel = useMemo(() => (isMacPlatform() ? '⌘ + Enter' : 'Ctrl + Enter'), []);

  useEffect(() => {
    textareaRef.current?.focus();
    return () => {
      if (echoTimerRef.current !== null) {
        window.clearTimeout(echoTimerRef.current);
      }
    };
  }, []);

  // Auto-grow textarea smoothly so long notes scroll naturally as one paper sheet
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) {
      return;
    }
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [draft]);

  const hasContent = draft.trim().length > 0;

  async function handleSink() {
    const trimmed = draft.trim();
    if (!trimmed || sinking) {
      return;
    }

    setCommitError(null);
    setSinking(true);
    try {
      await Promise.all([
        onCommitNote(trimmed),
        new Promise((resolve) => setTimeout(resolve, 640)),
      ]);
      onDraftChange('');
      setCommitEcho('已沉入过往');
      if (echoTimerRef.current !== null) {
        window.clearTimeout(echoTimerRef.current);
      }
      echoTimerRef.current = window.setTimeout(() => {
        setCommitEcho(null);
      }, 2200);
    } catch {
      setCommitError('本地存储暂不可用（请确认浏览器未禁用 IndexedDB），文字已为你保留。');
    } finally {
      setSinking(false);
      requestAnimationFrame(() => {
        textareaRef.current?.focus();
      });
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      void handleSink();
    }
  }

  return (
    <main className="relative z-10 mx-auto flex min-h-[calc(100dvh-5rem)] w-full max-w-2xl flex-col justify-between px-6 pb-10 pt-8 sm:px-10 sm:pt-14">
      <div className="relative flex flex-1 flex-col">
        <textarea
          ref={textareaRef}
          value={draft}
          onChange={(e) => {
            onDraftChange(e.target.value);
            if (commitError) setCommitError(null);
            if (commitEcho) setCommitEcho(null);
          }}
          onKeyDown={handleKeyDown}
          disabled={sinking}
          placeholder="落笔即忘……"
          aria-label="忘川宣纸输入框"
          spellCheck={false}
          className={[
            'xuan-textarea min-h-[34dvh] w-full resize-none overflow-hidden border-0 bg-transparent text-[1.12rem] leading-[2.15] tracking-[0.04em] text-[var(--ink)] outline-none placeholder:text-[var(--ink-muted)] sm:min-h-[46vh] sm:text-[1.22rem]',
            sinking ? 'animate-paper-sink' : 'transition-opacity duration-300',
          ].join(' ')}
        />

        {commitError && (
          <p
            role="alert"
            className="mt-4 border border-[var(--status-err-border)] bg-[var(--status-err-bg)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--status-err-text)]"
          >
            {commitError}
          </p>
        )}
      </div>

      {/* Sticky mobile-friendly action & quiet covenant footer — always transparent over paper */}
      <div
        className={[
          'sticky bottom-4 mt-8 flex min-h-12 items-center justify-between gap-4 bg-transparent py-1 sm:static',
          hasContent ? 'pointer-events-none' : '',
        ].join(' ')}
      >
        <div className="min-w-0 flex-1">
          {commitEcho ? (
            <p
              role="status"
              aria-live="polite"
              className="text-xs tracking-[0.22em] text-[var(--ink-secondary)] transition-opacity duration-500"
            >
              {commitEcho}
            </p>
          ) : !hasContent ? (
            <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs leading-relaxed tracking-[0.1em] text-[var(--ink-muted)]">
              <span>三日去执，七日成诗，三十日归空</span>
              <span aria-hidden="true">·</span>
              <span>莫复制、莫屡顾</span>
              <span aria-hidden="true">·</span>
              <span>仅存本机，无须密钥亦可起笔</span>
            </p>
          ) : (
            <span className="sr-only" role="status" aria-live="polite" />
          )}
        </div>

        {hasContent && (
          <button
            type="button"
            onClick={() => void handleSink()}
            disabled={sinking}
            className={[
              'pointer-events-auto group inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-3 bg-transparent px-1 text-sm tracking-[0.22em] transition-opacity duration-300',
              sinking ? 'pointer-events-none opacity-0' : 'opacity-100',
            ].join(' ')}
          >
            <span className="font-mono-meta hidden text-[11px] tracking-normal text-[var(--ink-muted)] sm:inline">
              {shortcutLabel}
            </span>
            <span className="inline-flex h-8 items-center border border-[var(--seal)] bg-[var(--paper-badge)] px-3 text-xs tracking-[0.28em] text-[var(--seal)] transition-colors duration-200 group-hover:bg-[var(--seal)] group-hover:text-[var(--seal-on)] active:scale-[0.98]">
              沉入
            </span>
          </button>
        )}
      </div>
    </main>
  );
}
