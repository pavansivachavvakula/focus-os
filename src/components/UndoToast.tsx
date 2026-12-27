import { useEffect, useRef, useState, type JSX } from 'react';
import { RotateCcw, X } from 'lucide-react';
import { gsap, prefersReducedMotion } from '../lib/gsapSetup';
import { useMagneticRef } from '../lib/interactions';

const UNDO_DURATION_MS = 5000;

export function UndoToast(props: {
  entry: { id: number; label: string } | null;
  onUndo: () => void;
  onDismiss: () => void;
}): JSX.Element | null {
  const { entry, onUndo, onDismiss } = props;
  const [paused, setPaused] = useState(false);
  const toastRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef<HTMLSpanElement>(null);
  const undoBtnRef = useMagneticRef<HTMLButtonElement>({ strength: 0.24, maxPx: 5 });
  const tweenRef = useRef<gsap.core.Tween | null>(null);
  const remainingRef = useRef<number>(UNDO_DURATION_MS);
  const startedAtRef = useRef<number>(0);

  useEffect(() => {
    if (!entry) return;
    setPaused(false);
    remainingRef.current = UNDO_DURATION_MS;

    const onKeyDown = (e: KeyboardEvent): void => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        const target = e.target;
        if (
          target instanceof HTMLElement &&
          (target.isContentEditable || target.closest('input, textarea, select'))
        ) {
          return;
        }
        e.preventDefault();
        onUndo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [entry?.id, onUndo]);

  useEffect(() => {
    if (!entry) return;
    const bar = progressRef.current;

    if (paused) {
      if (tweenRef.current) {
        tweenRef.current.pause();
        const elapsed = Date.now() - startedAtRef.current;
        remainingRef.current = Math.max(0, remainingRef.current - elapsed);
      }
      return;
    }

    if (remainingRef.current <= 0) {
      onDismiss();
      return;
    }

    startedAtRef.current = Date.now();
    if (bar && !prefersReducedMotion()) {
      const startScale = remainingRef.current / UNDO_DURATION_MS;
      tweenRef.current?.kill();
      tweenRef.current = gsap.fromTo(
        bar,
        { scaleX: startScale },
        {
          scaleX: 0,
          duration: remainingRef.current / 1000,
          ease: 'none',
          onComplete: onDismiss,
        },
      );
      return () => {
        tweenRef.current?.kill();
      };
    }

    const timer = window.setTimeout(onDismiss, remainingRef.current);
    return () => window.clearTimeout(timer);
  }, [entry?.id, paused, onDismiss]);

  if (!entry) return null;

  const handleDismissAnimated = (): void => {
    const el = toastRef.current;
    if (!el || prefersReducedMotion()) {
      onDismiss();
      return;
    }
    gsap.to(el, {
      y: 14,
      scale: 0.95,
      autoAlpha: 0,
      duration: 0.16,
      ease: 'power2.out',
      overwrite: 'auto',
      onComplete: onDismiss,
    });
  };

  const handleUndoAnimated = (): void => {
    const el = toastRef.current;
    if (!el || prefersReducedMotion()) {
      onUndo();
      return;
    }
    gsap.to(el, {
      y: -6,
      scale: 0.96,
      autoAlpha: 0,
      duration: 0.16,
      ease: 'power2.out',
      overwrite: 'auto',
      onComplete: onUndo,
    });
  };

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+16px)] z-[60] flex justify-center px-3">
      <div
        key={entry.id}
        ref={toastRef}
        role="status"
        aria-live="polite"
        onPointerEnter={() => setPaused(true)}
        onPointerLeave={() => setPaused(false)}
        onFocus={() => setPaused(true)}
        onBlur={() => setPaused(false)}
        className="pointer-events-auto undo-toast-enter popover-surface relative max-w-full overflow-hidden rounded-full border border-[var(--border-hover)] pl-4 pr-2 py-1.5 flex items-center gap-2.5 shadow-[0_14px_36px_rgba(0,0,0,0.48)]"
      >
        <span className="text-[12.5px] font-medium text-[var(--text-primary)] whitespace-nowrap truncate max-w-[200px]">
          {entry.label}
        </span>

        <button
          ref={undoBtnRef}
          type="button"
          onClick={handleUndoAnimated}
          className="emil-press touch-hit-h h-7 px-3 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] text-[12px] font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
        >
          <RotateCcw size={12.5} strokeWidth={2.2} aria-hidden="true" />
          <span>Undo</span>
        </button>

        <button
          type="button"
          onClick={handleDismissAnimated}
          aria-label="Dismiss notification"
          className="emil-press touch-hit w-7 h-7 rounded-full inline-flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] shrink-0 cursor-pointer"
        >
          <X size={13.5} strokeWidth={2} aria-hidden="true" />
        </button>

        <span
          ref={progressRef}
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 left-0 right-0 h-[2px] origin-left bg-[var(--accent)]/80"
        />
      </div>
    </div>
  );
}
