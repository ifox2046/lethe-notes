import { useState } from 'react';
import type { NoteRecord } from '../types/note';

interface FlashbackNoticeProps {
  note: NoteRecord;
  elevated?: boolean;
  onDismissAndEvaporate: (note: NoteRecord) => Promise<void>;
}

export function FlashbackNotice({
  note,
  elevated = false,
  onDismissAndEvaporate,
}: FlashbackNoticeProps) {
  const [fading, setFading] = useState(false);

  async function handleDismiss() {
    if (fading) {
      return;
    }
    setFading(true);
    await new Promise((resolve) => setTimeout(resolve, 620));
    await onDismissAndEvaporate(note);
  }

  return (
    <aside
      aria-label="余烬闪回残句"
      onCopy={(e) => {
        e.preventDefault();
        e.clipboardData?.setData('text/plain', '');
        window.getSelection()?.removeAllRanges();
      }}
      onCut={(e) => {
        e.preventDefault();
        e.clipboardData?.setData('text/plain', '');
        window.getSelection()?.removeAllRanges();
      }}
      className={[
        'fixed inset-x-4 z-20 border border-[var(--paper-edge)] bg-[var(--paper-surface)] px-5 py-4 sm:inset-x-auto sm:left-8 sm:max-w-xs',
        elevated ? 'bottom-28 sm:bottom-16' : 'bottom-6 sm:bottom-8',
        fading ? 'animate-slip-fade-out' : 'animate-slip-enter',
      ].join(' ')}
    >
      <p className="break-words [overflow-wrap:anywhere] text-[0.95rem] leading-[1.95] tracking-[0.16em] text-[var(--ink)]">
        {note.content}
      </p>

      <div className="mt-3 flex items-center justify-between gap-3 border-t border-[var(--paper-edge)] pt-2.5">
        <p className="text-xs leading-snug tracking-[0.06em] text-[var(--ink-muted)]">
          拂去后将彻底归空
        </p>
        <button
          type="button"
          onClick={() => void handleDismiss()}
          disabled={fading}
          className="-mr-2 inline-flex min-h-11 shrink-0 cursor-pointer items-center px-2 text-xs tracking-[0.18em] text-[var(--seal)] transition-colors hover:text-[var(--seal-hover)]"
        >
          拂去归空
        </button>
      </div>
    </aside>
  );
}
