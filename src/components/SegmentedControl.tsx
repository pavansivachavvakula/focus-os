import { useLayoutEffect, useRef, type JSX } from 'react';
import { Flip, gsap, prefersReducedMotion } from '../lib/gsapSetup';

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
  tone?: 'default' | 'on-blue';
}): JSX.Element {
  const {
    options,
    value,
    onChange,
    ariaLabel,
    compact = false,
    tone = 'default',
  } = props;
  const containerRef = useRef<HTMLDivElement>(null);
  const pillStateRef = useRef<Flip.FlipState | null>(null);
  const isFirstRenderRef = useRef(true);

  const handleSelect = (nextValue: T): void => {
    if (nextValue === value) return;
    if (!prefersReducedMotion() && containerRef.current) {
      const pill = containerRef.current.querySelector('[data-segment-pill]');
      if (pill) {
        pillStateRef.current = Flip.getState(pill);
      }
    }
    onChange(nextValue);
  };

  useLayoutEffect(() => {
    if (isFirstRenderRef.current) {
      isFirstRenderRef.current = false;
      return;
    }
    const prevState = pillStateRef.current;
    pillStateRef.current = null;
    if (!prevState || !containerRef.current || prefersReducedMotion()) return;

    const pill = containerRef.current.querySelector('[data-segment-pill]');
    if (!pill) return;

    gsap.killTweensOf(pill);
    Flip.from(prevState, {
      targets: pill,
      duration: 0.32,
      ease: 'snapPop',
      scale: true,
      prune: true,
    });
  }, [value]);

  const onBlue = tone === 'on-blue';

  return (
    <div
      ref={containerRef}
      role="group"
      aria-label={ariaLabel}
      className={`inline-flex items-center p-0.5 rounded-[var(--radius-ctrl)] border ${
        onBlue
          ? 'bg-white/12 border-white/25 w-full'
          : 'bg-[var(--segment-track)] border-[var(--border-hairline)]'
      }`}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            aria-pressed={active}
            onClick={() => handleSelect(opt.value)}
            className={`btn-press relative inline-flex items-center justify-center gap-1.5 rounded-[calc(var(--radius-ctrl)-2px)] font-medium whitespace-nowrap cursor-pointer transition-[color,transform] duration-150 ${
              onBlue ? 'flex-1 h-8 px-2.5 text-[12px]' : compact ? 'h-7 px-2.5 text-[12px]' : 'px-2.5 py-1 text-[12px]'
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
            {active && (
              <span
                data-segment-pill=""
                aria-hidden="true"
                className={`pointer-events-none absolute inset-0 rounded-[calc(var(--radius-ctrl)-2px)] ${
                  onBlue
                    ? 'bg-white'
                    : 'segment-active-pill border'
                }`}
              />
            )}
            <span className="relative z-10">{opt.label}</span>
            {opt.count !== undefined && (
              <span
                className={`relative z-10 font-mono-tabular text-[11px] ${
                  onBlue
                    ? active
                      ? 'text-[#1D4ED8]/80'
                      : 'text-white/70'
                    : active
                      ? 'text-[var(--text-secondary)]'
                      : 'text-[var(--text-muted)]'
                }`}
              >
                {opt.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
