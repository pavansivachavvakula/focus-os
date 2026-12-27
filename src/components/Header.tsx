import { useEffect, useRef, useState, type JSX } from 'react';
import { AlertTriangle, Moon, Sparkles, Sun } from 'lucide-react';
import { formatHeaderDate, getLocalDateKey } from '../lib/date';
import { gsap, prefersReducedMotion, SplitText, useGSAP } from '../lib/gsapSetup';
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
}): JSX.Element {
  const {
    theme,
    activeView,
    onViewChange,
    onToggleTheme,
    showLoadExample,
    onLoadExample,
    storageWarning,
  } = props;

  const [stamp, setStamp] = useState<string>(() => formatLiveHeaderStamp());
  const headerRef = useRef<HTMLElement>(null);
  const brandRef = useRef<HTMLSpanElement>(null);
  const themeIconRef = useRef<HTMLSpanElement>(null);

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
    if (!prefersReducedMotion() && themeIconRef.current) {
      gsap.fromTo(
        themeIconRef.current,
        { rotation: -95, scale: 0.6 },
        { rotation: 0, scale: 1, duration: 0.38, ease: 'back.out(2)', overwrite: 'auto' }
      );
    }
  });

  const isDark = theme === 'dark';

  return (
    <header
      ref={headerRef}
      className="relative sticky top-0 lg:static z-30 shrink-0 pt-[env(safe-area-inset-top)] border-b border-[var(--border-hairline)] bg-[var(--bg-surface)]"
    >
      <div className="px-3 sm:px-4 lg:px-5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-x-2 gap-y-1.5 sm:gap-3 min-h-12 py-1.5 sm:py-0 sm:h-12">
        <button
          type="button"
          onClick={() => onViewChange('overview')}
          aria-label="Focus OS overview"
          className="order-1 btn-press flex items-center gap-2 shrink-0 cursor-pointer"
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
          className="order-3 w-full sm:order-2 sm:w-auto min-w-0 overflow-x-auto no-scrollbar -mx-1 px-1 sm:mx-0 sm:px-0 pb-1 sm:pb-0"
        >
          <SegmentedControl
            options={NAV_OPTIONS}
            value={activeView}
            onChange={onViewChange}
            ariaLabel="Workspace sections"
            compact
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
              type="button"
              onClick={onLoadExample}
              className="emil-press h-8 sm:h-7 px-2.5 sm:px-3 rounded-full inline-flex items-center gap-1.5 border border-[var(--border-hover)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-surface)] text-[12px] font-medium text-[var(--text-primary)] whitespace-nowrap cursor-pointer"
            >
              <Sparkles size={13} strokeWidth={1.5} aria-hidden="true" />
              <span className="hidden sm:inline">Load example data</span>
              <span className="sm:hidden">Example</span>
            </button>
          )}

          <span className="hidden md:inline text-[12px] text-[var(--text-muted)] font-mono-tabular whitespace-nowrap">
            {stamp}
          </span>

          <SoundMenu />

          <button
            type="button"
            onClick={handleToggleTheme}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="emil-press w-9 h-9 sm:w-8 sm:h-8 rounded-full inline-flex items-center justify-center border border-[var(--border-hairline)] hover:border-[var(--border-hover)] bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <span ref={themeIconRef} className="inline-flex items-center justify-center">
              {isDark ? (
                <Sun size={15} strokeWidth={1.5} aria-hidden="true" />
              ) : (
                <Moon size={15} strokeWidth={1.5} aria-hidden="true" />
              )}
            </span>
          </button>
        </div>
      </div>
    </header>
  );
}
