import { useEffect, useRef, useState, type JSX } from 'react';
import { AlertTriangle, Check, Moon, Sparkles, Sun } from 'lucide-react';
import { formatHeaderDate, getLocalDateKey } from '../lib/date';
import { gsap, prefersReducedMotion, SplitText, useGSAP } from '../lib/gsapSetup';
import { useMagneticRef } from '../lib/interactions';
import type { AppView, ThemeMode } from '../types';
import { SegmentedControl } from './SegmentedControl';
import { SoundMenu } from './SoundMenu';

const NAV_OPTIONS: ReadonlyArray<{ value: AppView; label: string }> = [
  { value: 'overview', label: 'Overview' },
  { value: 'tasks', label: 'Tasks' },
  { value: 'exams', label: 'Exams' },
  { value: 'goals', label: 'Goals' },
  { value: 'roadmaps', label: 'Roadmaps' },
  { value: 'timer', label: 'Timer' },
];

function formatLiveHeaderStamp(now: Date = new Date()): string {
  const date = formatHeaderDate(now);
  const rawHours = now.getHours();
  const period = rawHours >= 12 ? 'PM' : 'AM';
  const hh = rawHours % 12 || 12;
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `${date} · ${hh}:${mm} ${period}`;
}

export function Header(props: {
  theme: ThemeMode;
  activeView: AppView;
  onViewChange: (view: AppView) => void;
  onToggleTheme: () => void;
  showLoadExample: boolean;
  onLoadExample: () => void;
  storageWarning: boolean;
  className?: string;
}): JSX.Element {
  const {
    theme,
    activeView,
    onViewChange,
    onToggleTheme,
    showLoadExample,
    onLoadExample,
    storageWarning,
    className = '',
  } = props;

  const [stamp, setStamp] = useState<string>(() => formatLiveHeaderStamp());
  const [examplePhase, setExamplePhase] = useState<'idle' | 'loading' | 'done'>('idle');
  const headerRef = useRef<HTMLElement>(null);
  const brandRef = useRef<HTMLSpanElement>(null);
  const themeIconRef = useRef<HTMLSpanElement>(null);
  const themeBtnRef = useMagneticRef<HTMLButtonElement>({ strength: 0.28, maxPx: 5 });
  const exampleBtnRef = useMagneticRef<HTMLButtonElement>({ strength: 0.26, maxPx: 5 });
  const exampleTimersRef = useRef<number[]>([]);

  useEffect(() => {
    return () => {
      for (const id of exampleTimersRef.current) window.clearTimeout(id);
    };
  }, []);

  useEffect(() => {
    let lastKey = `${getLocalDateKey()}-${new Date().getHours()}-${new Date().getMinutes()}`;

    const refresh = (): void => {
      const now = new Date();
      const nextKey = `${getLocalDateKey(now)}-${now.getHours()}-${now.getMinutes()}`;
      if (nextKey !== lastKey) {
        lastKey = nextKey;
        setStamp(formatLiveHeaderStamp(now));
      }
    };

    const id = window.setInterval(refresh, 15_000);
    const onVisibility = (): void => {
      if (document.visibilityState === 'visible') refresh();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  const { contextSafe } = useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        if (brandRef.current) {
          const split = SplitText.create(brandRef.current, { type: 'chars', aria: 'auto' });
          gsap.from(split.chars, {
            y: 8,
            autoAlpha: 0,
            duration: 0.36,
            stagger: 0.022,
            ease: 'focusEase',
          });
        }
      });
      return () => mm.revert();
    },
    { scope: headerRef }
  );

  const handleToggleTheme = contextSafe(() => {
    onToggleTheme();
    if (!prefersReducedMotion()) {
      if (themeIconRef.current) {
        gsap.fromTo(
          themeIconRef.current,
          { rotation: -95, scale: 0.6 },
          { rotation: 0, scale: 1, duration: 0.38, ease: 'back.out(2)', overwrite: 'auto' }
        );
      }
      if (themeBtnRef.current) {
        gsap.fromTo(
          themeBtnRef.current,
          { scaleX: 1.14, scaleY: 0.86 },
          { scaleX: 1, scaleY: 1, duration: 0.24, ease: 'back.out(2)', overwrite: 'auto' }
        );
      }
    }
  });

  const handleLoadExampleClick = (): void => {
    if (examplePhase !== 'idle') return;
    if (prefersReducedMotion()) {
      onLoadExample();
      return;
    }
    setExamplePhase('loading');
    const t1 = window.setTimeout(() => {
      setExamplePhase('done');
      const t2 = window.setTimeout(() => {
        setExamplePhase('idle');
        onLoadExample();
      }, 120);
      exampleTimersRef.current.push(t2);
    }, 200);
    exampleTimersRef.current.push(t1);
  };

  const isDark = theme === 'dark';

  return (
    <header
      ref={headerRef}
      className={`sticky top-0 lg:static z-30 shrink-0 pt-[env(safe-area-inset-top)] border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] ${className}`}
    >
      <div className="px-2.5 sm:px-4 lg:px-5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-x-2 gap-y-1.5 sm:gap-2.5 lg:gap-3 min-h-12 py-1.5 sm:py-0 sm:h-12">
        <button
          type="button"
          onClick={() => onViewChange('overview')}
          aria-label="Focus OS overview"
          className="order-1 btn-press touch-hit-h flex items-center gap-2 shrink-0 cursor-pointer"
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
            className="shrink-0 text-[var(--text-primary)]"
          >
            <rect
              x="1.5"
              y="1.5"
              width="21"
              height="21"
              rx="3"
              stroke="var(--text-primary)"
              strokeWidth="1.5"
            />
            <rect x="7" y="7" width="10" height="10" rx="1.5" fill="var(--accent)" />
          </svg>
          <span
            ref={brandRef}
            className="font-semibold tracking-[-0.02em] text-[14px] text-[var(--text-primary)] whitespace-nowrap"
          >
            Focus OS
          </span>
        </button>

        <span
          className="hidden sm:block sm:order-2 h-4 w-px bg-[var(--border-hairline)] shrink-0"
          aria-hidden="true"
        />

        <nav
          aria-label="Workspace sections"
          className="order-3 w-full sm:order-2 sm:w-auto min-w-0 overflow-x-auto no-scrollbar pb-0.5 sm:pb-0"
        >
          <SegmentedControl
            options={NAV_OPTIONS}
            value={activeView}
            onChange={onViewChange}
            ariaLabel="Workspace sections"
            tight
            fullWidth
          />
        </nav>

        <div className="order-2 sm:order-3 sm:ml-auto flex items-center gap-1.5 sm:gap-2 shrink-0">
          {storageWarning && (
            <div
              role="status"
              title="Changes could not be saved to local storage"
              aria-label="Warning: changes could not be saved to local storage"
              className="inline-flex items-center gap-1.5 h-7 px-2 rounded-[var(--radius-ctrl)] border border-[var(--amber)]/35 bg-[var(--amber-soft)] text-[var(--amber)] text-[11px] font-medium"
            >
              <AlertTriangle size={13} strokeWidth={1.5} aria-hidden="true" />
              <span className="hidden md:inline whitespace-nowrap">Storage unavailable</span>
            </div>
          )}

          {showLoadExample && (
            <button
              ref={exampleBtnRef}
              type="button"
              onClick={handleLoadExampleClick}
              disabled={examplePhase !== 'idle'}
              className="emil-press touch-hit-h relative overflow-hidden h-8 sm:h-7 min-w-[84px] lg:min-w-[154px] px-2.5 lg:px-3 rounded-full inline-flex items-center justify-center gap-1.5 border border-[var(--border-hover)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-surface)] text-[12px] font-medium text-[var(--text-primary)] whitespace-nowrap cursor-pointer disabled:cursor-default"
            >
              <span
                aria-hidden="true"
                className={`btn-progress-sweep pointer-events-none absolute inset-0 ${
                  examplePhase === 'done' ? 'bg-[var(--emerald-soft)]' : 'bg-[var(--accent-soft)]'
                }`}
                style={{
                  transform: `scaleX(${examplePhase === 'idle' ? 0 : 1})`,
                  opacity: examplePhase === 'idle' ? 0 : 1,
                }}
              />
              {examplePhase === 'done' ? (
                <>
                  <Check size={13} strokeWidth={2.4} className="relative z-10 text-[var(--emerald)]" aria-hidden="true" />
                  <span className="relative z-10 text-[var(--emerald)]">Loaded</span>
                </>
              ) : (
                <>
                  <Sparkles size={13} strokeWidth={1.5} className="relative z-10" aria-hidden="true" />
                  <span className="relative z-10 hidden lg:inline">Load example data</span>
                  <span className="relative z-10 lg:hidden">Example</span>
                </>
              )}
            </button>
          )}

          <span
            className={`${
              showLoadExample ? 'hidden 2xl:inline' : 'hidden xl:inline'
            } text-[12px] text-[var(--text-muted)] font-mono-tabular whitespace-nowrap`}
          >
            {stamp}
          </span>

          <SoundMenu />

          <button
            ref={themeBtnRef}
            type="button"
            onClick={handleToggleTheme}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="emil-press touch-hit w-9 h-9 sm:w-8 sm:h-8 rounded-full inline-flex items-center justify-center border border-[var(--border-hairline)] hover:border-[var(--border-hover)] bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <span ref={themeIconRef} className="icon-morph-slot">
              <span className="icon-morph-item" data-active={isDark ? 'true' : 'false'}>
                <Sun size={15} strokeWidth={1.5} aria-hidden="true" />
              </span>
              <span className="icon-morph-item" data-active={!isDark ? 'true' : 'false'}>
                <Moon size={15} strokeWidth={1.5} aria-hidden="true" />
              </span>
            </span>
          </button>
        </div>
      </div>
    </header>
  );
}
