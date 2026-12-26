import { useEffect, useRef, useState, type JSX } from 'react';
import { AlertTriangle, Moon, Sparkles, Sun } from 'lucide-react';
import { formatHeaderDate, getLocalDateKey } from '../lib/date';
import { gsap, prefersReducedMotion, SplitText, useGSAP } from '../lib/gsapSetup';
import type { ThemeMode, WorkspaceStyle } from '../types';
import { SegmentedControl } from './SegmentedControl';

const STYLE_OPTIONS: ReadonlyArray<{ value: WorkspaceStyle; label: string }> = [
  { value: 'departure', label: 'Departure' },
  { value: 'klein', label: 'Klein Grid' },
];

function formatLiveHeaderStamp(now: Date = new Date()): string {
  const date = formatHeaderDate(now);
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `${date} · ${hh}:${mm}`;
}

export function Header(props: {
  theme: ThemeMode;
  workspaceStyle: WorkspaceStyle;
  onWorkspaceStyleChange: (style: WorkspaceStyle) => void;
  onToggleTheme: () => void;
  showLoadExample: boolean;
  onLoadExample: () => void;
  storageWarning: boolean;
}): JSX.Element {
  const {
    theme,
    workspaceStyle,
    onWorkspaceStyleChange,
    onToggleTheme,
    showLoadExample,
    onLoadExample,
    storageWarning,
  } = props;

  const [stamp, setStamp] = useState<string>(() => formatLiveHeaderStamp());
  const headerRef = useRef<HTMLElement>(null);
  const brandRef = useRef<HTMLSpanElement>(null);
  const logoArcRef = useRef<SVGCircleElement>(null);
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
        const tl = gsap.timeline({ defaults: { ease: 'focusEase' } });
        if (logoArcRef.current) {
          tl.fromTo(
            logoArcRef.current,
            { drawSVG: '0% 0%' },
            { drawSVG: '0% 75%', duration: 0.65, ease: 'power3.out' },
            0
          );
        }
        if (brandRef.current) {
          const split = SplitText.create(brandRef.current, { type: 'chars', aria: 'auto' });
          tl.from(
            split.chars,
            {
              y: 8,
              autoAlpha: 0,
              duration: 0.36,
              stagger: 0.022,
            },
            0.05
          );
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
  const isKlein = workspaceStyle === 'klein';

  return (
    <header
      ref={headerRef}
      className={`relative z-30 h-12 shrink-0 px-4 lg:px-5 flex items-center justify-between gap-3 border-b border-[var(--border-hairline)] ${
        isKlein ? 'bg-[var(--bg-surface)]' : 'bg-[var(--bg-canvas)]'
      }`}
    >
      <div className="flex items-center gap-3 min-w-0">
        <div className="flex items-center gap-2 shrink-0">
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
              rx={isKlein ? '3' : '5'}
              stroke={isKlein ? 'var(--text-primary)' : 'var(--border-hover)'}
              strokeWidth="1.5"
            />
            {isKlein ? (
              <rect x="7" y="7" width="10" height="10" rx="1.5" fill="var(--accent)" />
            ) : (
              <>
                <circle
                  cx="12"
                  cy="12"
                  r="6"
                  stroke="var(--border-hairline)"
                  strokeWidth="1.8"
                />
                <circle
                  ref={logoArcRef}
                  cx="12"
                  cy="12"
                  r="6"
                  stroke="var(--accent)"
                  strokeWidth="2"
                  strokeLinecap="round"
                  transform="rotate(-90 12 12)"
                />
                <circle cx="12" cy="12" r="1.5" fill="currentColor" />
              </>
            )}
          </svg>
          <span
            ref={brandRef}
            className="font-semibold tracking-[-0.02em] text-[14px] text-[var(--text-primary)] whitespace-nowrap"
          >
            Focus OS
          </span>
        </div>

        <span
          className="hidden sm:block h-4 w-px bg-[var(--border-hairline)] shrink-0"
          aria-hidden="true"
        />

        <div className="shrink-0">
          <SegmentedControl
            options={STYLE_OPTIONS}
            value={workspaceStyle}
            onChange={onWorkspaceStyleChange}
            ariaLabel="Workspace layout style"
            compact
          />
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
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
            className="btn-press h-7 px-2.5 rounded-[var(--radius-ctrl)] inline-flex items-center gap-1.5 border border-[var(--border-hover)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-surface)] text-[12px] font-medium text-[var(--text-primary)] whitespace-nowrap transition-[background-color,border-color,transform] duration-150 cursor-pointer"
          >
            <Sparkles size={13} strokeWidth={1.5} aria-hidden="true" />
            <span className="hidden sm:inline">Load example data</span>
            <span className="sm:hidden">Example</span>
          </button>
        )}

        <span className="hidden md:inline text-[12px] text-[var(--text-muted)] font-mono-tabular whitespace-nowrap">
          {stamp}
        </span>

        <button
          type="button"
          onClick={handleToggleTheme}
          aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          className="btn-press w-8 h-8 rounded-[var(--radius-ctrl)] inline-flex items-center justify-center border border-[var(--border-hairline)] hover:border-[var(--border-hover)] bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-[background-color,border-color,color,transform] duration-150 cursor-pointer"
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
    </header>
  );
}
