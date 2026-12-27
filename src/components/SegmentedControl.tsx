import { useEffect, useLayoutEffect, useRef, type JSX } from 'react';
import { gsap, isFinePointer, prefersReducedMotion } from '../lib/gsapSetup';
import { AnimatedNumber } from './AnimatedNumber';

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
  count?: number;
}

export function SegmentedControl<T extends string>(props: {
  options: ReadonlyArray<SegmentOption<T>>;
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  compact?: boolean;
  tight?: boolean;
  fullWidth?: boolean;
  tone?: 'default' | 'on-blue';
}): JSX.Element {
  const {
    options,
    value,
    onChange,
    ariaLabel,
    compact = false,
    tight = false,
    fullWidth = false,
    tone = 'default',
  } = props;
  const containerRef = useRef<HTMLDivElement>(null);
  const guideRef = useRef<HTMLSpanElement>(null);
  const activePillRef = useRef<HTMLSpanElement>(null);
  const buttonRefs = useRef<Map<T, HTMLButtonElement>>(new Map());
  const isFirstRenderRef = useRef(true);

  const handleGuideEnter = (btn: HTMLButtonElement): void => {
    const guide = guideRef.current;
    if (!guide || prefersReducedMotion() || !isFinePointer()) return;
    gsap.to(guide, {
      x: btn.offsetLeft,
      width: btn.offsetWidth,
      opacity: 1,
      duration: 0.2,
      ease: 'power3.out',
      overwrite: 'auto',
    });
  };

  const handleGuideLeave = (): void => {
    const guide = guideRef.current;
    if (!guide) return;
    gsap.to(guide, {
      opacity: 0,
      duration: 0.16,
      ease: 'power2.out',
      overwrite: 'auto',
    });
  };

  const handleSelect = (nextValue: T): void => {
    if (nextValue === value) return;
    if (guideRef.current) {
      gsap.to(guideRef.current, { opacity: 0, duration: 0.12, overwrite: 'auto' });
    }
    onChange(nextValue);
  };

  useLayoutEffect(() => {
    const pill = activePillRef.current;
    const activeBtn = buttonRefs.current.get(value);
    if (!pill || !activeBtn) return;

    const target = {
      x: activeBtn.offsetLeft,
      width: activeBtn.offsetWidth,
      opacity: 1,
    };

    if (isFirstRenderRef.current || prefersReducedMotion()) {
      isFirstRenderRef.current = false;
      gsap.set(pill, target);
      return;
    }

    gsap.to(pill, {
      ...target,
      duration: 0.24,
      ease: 'power3.out',
      force3D: true,
      overwrite: 'auto',
    });
  }, [value, options.length]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || typeof ResizeObserver === 'undefined') return;
    const sync = (): void => {
      const pill = activePillRef.current;
      const activeBtn = buttonRefs.current.get(value);
      if (!pill || !activeBtn) return;
      gsap.set(pill, { x: activeBtn.offsetLeft, width: activeBtn.offsetWidth });
    };
    const observer = new ResizeObserver(sync);
    observer.observe(container);
    return () => observer.disconnect();
  }, [value]);

  const onBlue = tone === 'on-blue';

  return (
    <div
      ref={containerRef}
      role="group"
      aria-label={ariaLabel}
      onPointerLeave={handleGuideLeave}
      className={`relative inline-flex items-center p-0.5 rounded-full border ${
        onBlue
          ? 'bg-white/12 border-white/25 w-full'
          : `bg-[var(--segment-track)] border-[var(--border-hairline)] ${fullWidth ? 'w-full' : ''}`
      }`}
    >
      <span
        ref={guideRef}
        data-segment-guide=""
        aria-hidden="true"
        className={`pointer-events-none absolute top-0.5 bottom-0.5 left-0 rounded-full opacity-0 ${
          onBlue ? 'bg-white/14' : 'bg-[var(--bg-elevated)]/85'
        }`}
      />
      <span
        ref={activePillRef}
        data-segment-pill=""
        aria-hidden="true"
        className={`pointer-events-none absolute top-0.5 bottom-0.5 left-0 rounded-full opacity-0 ${
          onBlue
            ? 'bg-white shadow-[0_2px_10px_rgba(255,255,255,0.3)]'
            : 'segment-active-pill border shadow-[0_1px_4px_rgba(0,0,0,0.2)]'
        }`}
      />
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            ref={(el) => {
              if (el) buttonRefs.current.set(opt.value, el);
              else buttonRefs.current.delete(opt.value);
            }}
            type="button"
            aria-pressed={active}
            onPointerEnter={(e) => handleGuideEnter(e.currentTarget)}
            onClick={() => handleSelect(opt.value)}
            className={`emil-press touch-hit-h relative z-10 inline-flex items-center justify-center rounded-full font-medium whitespace-nowrap cursor-pointer ${
              onBlue
                ? 'flex-1 h-8 px-2.5 text-[12px] gap-1.5'
                : tight
                  ? `${fullWidth ? 'flex-1' : ''} h-8 sm:h-7 px-1.5 sm:px-2 lg:px-2.5 text-[11px] sm:text-[11.5px] gap-1`
                  : compact
                    ? `${fullWidth ? 'flex-1' : ''} h-8 sm:h-7 px-2 sm:px-2.5 lg:px-3 text-[11.5px] sm:text-[12px] gap-1 sm:gap-1.5`
                    : `${fullWidth ? 'flex-1' : ''} h-8 sm:h-auto px-2.5 sm:px-3 py-1 text-[12px] gap-1.5`
            } ${
              onBlue
                ? active
                  ? 'text-[#1D4ED8] font-semibold'
                  : 'text-white/85 hover:text-white'
                : active
                  ? 'text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <span>{opt.label}</span>
            {opt.count !== undefined && (
              <AnimatedNumber
                value={opt.count}
                className={`text-[11px] ${
                  onBlue
                    ? active
                      ? 'text-[#1D4ED8]/80'
                      : 'text-white/70'
                    : active
                      ? 'text-[var(--text-secondary)]'
                      : 'text-[var(--text-muted)]'
                }`}
              />
            )}
          </button>
        );
      })}
    </div>
  );
}
