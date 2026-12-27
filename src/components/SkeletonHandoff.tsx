import { useLayoutEffect, useRef, useState, type JSX, type ReactNode } from 'react';
import { prefersReducedMotion } from '../lib/gsapSetup';

export type SkeletonVariant = 'overview' | 'list' | 'roadmap';

function SkeletonBlocks(props: { variant: SkeletonVariant }): JSX.Element {
  const { variant } = props;

  if (variant === 'overview') {
    return (
      <div className="p-3 sm:p-4 lg:p-5 h-full flex flex-col gap-3 sm:gap-4">
        <div className="skeleton-shimmer flex-[1.12] min-h-[200px] rounded-[var(--radius-card)] border border-[var(--border-hairline)]/60" />
        <div className="flex-1 min-h-[160px] grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4">
          <div className="skeleton-shimmer rounded-[var(--radius-card)] border border-[var(--border-hairline)]/60" />
          <div className="skeleton-shimmer rounded-[var(--radius-card)] border border-[var(--border-hairline)]/60" />
        </div>
      </div>
    );
  }

  if (variant === 'roadmap') {
    return (
      <div className="max-w-[780px] mx-auto w-full py-6 px-3 flex flex-col items-center gap-6">
        <div className="skeleton-shimmer h-9 w-56 rounded-full" />
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="w-full grid grid-cols-1 md:grid-cols-[1fr_200px_1fr] gap-3 items-center">
            <div className="skeleton-shimmer h-14 rounded-[10px] hidden md:block" />
            <div className="skeleton-shimmer h-10 w-full max-w-[220px] mx-auto rounded-[8px]" />
            <div className="skeleton-shimmer h-14 rounded-[10px] hidden md:block" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="max-w-[780px] mx-auto w-full p-4 sm:p-6 flex flex-col gap-3">
      <div className="skeleton-shimmer h-8 w-40 rounded-full" />
      <div className="skeleton-shimmer h-9 w-full rounded-full" />
      {[0, 1, 2, 3, 4].map((i) => (
        <div
          key={i}
          className="skeleton-shimmer h-12 w-full rounded-[var(--radius-ctrl)] border border-[var(--border-hairline)]/40"
        />
      ))}
    </div>
  );
}

export function SkeletonHandoff(props: {
  triggerKey: string;
  variant: SkeletonVariant;
  children: ReactNode;
  className?: string;
}): JSX.Element {
  const { triggerKey, variant, children, className = '' } = props;
  const [phase, setPhase] = useState<'ready' | 'loading'>('ready');
  const prevKeyRef = useRef(triggerKey);

  useLayoutEffect(() => {
    if (prevKeyRef.current === triggerKey) return;
    prevKeyRef.current = triggerKey;
    if (prefersReducedMotion()) return;

    setPhase('loading');
    const id = window.setTimeout(() => {
      setPhase('ready');
    }, 180);
    return () => window.clearTimeout(id);
  }, [triggerKey]);

  return (
    <div className={`relative ${className}`}>
      <div
        className="handoff-content flex-1 min-h-0 flex flex-col"
        data-handoff={phase}
      >
        {children}
      </div>
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 z-20 transition-opacity duration-200 ${
          phase === 'loading' ? 'opacity-90' : 'opacity-0'
        }`}
      >
        <SkeletonBlocks variant={variant} />
      </div>
    </div>
  );
}
