import { useEffect, useId, useRef, useState, type JSX } from 'react';
import { Check, Moon, Sun } from 'lucide-react';
import { gsap, prefersReducedMotion } from '../lib/gsapSetup';
import { attachMagnetic, computeOriginFromRect } from '../lib/interactions';
import type { DarkThemePreset, LightThemePreset, ThemeMode } from '../types';
import { SegmentedControl, type SegmentOption } from './SegmentedControl';

const MODE_OPTIONS: ReadonlyArray<SegmentOption<ThemeMode>> = [
  { value: 'dark', label: 'Dark' },
  { value: 'light', label: 'Light' },
];

interface ThemePresetOption<T extends string> {
  id: T;
  label: string;
  desc: string;
  swatches: readonly [string, string, string];
}

const DARK_THEME_PRESETS: ReadonlyArray<ThemePresetOption<DarkThemePreset>> = [
  {
    id: 'obsidian',
    label: 'Obsidian Neutral',
    desc: 'Zero-hue carbon black',
    swatches: ['#09090B', '#111113', '#26262B'],
  },
  {
    id: 'graphite',
    label: 'Warm Graphite',
    desc: 'Warm studio stone',
    swatches: ['#0E0D0C', '#161513', '#2D2A26'],
  },
  {
    id: 'oled',
    label: 'Pure OLED Ink',
    desc: 'True-black high contrast',
    swatches: ['#000000', '#0B0B0C', '#232326'],
  },
  {
    id: 'mineral',
    label: 'Mineral Ash',
    desc: 'Soft matte gunmetal',
    swatches: ['#121315', '#1A1C1F', '#30343B'],
  },
];

const LIGHT_THEME_PRESETS: ReadonlyArray<ThemePresetOption<LightThemePreset>> = [
  {
    id: 'paper',
    label: 'Crisp Paper',
    desc: 'Pure neutral Swiss white',
    swatches: ['#FAFAFA', '#FFFFFF', '#E4E4E7'],
  },
  {
    id: 'alabaster',
    label: 'Warm Alabaster',
    desc: 'Warm editorial linen',
    swatches: ['#F6F4EF', '#FDFCF9', '#DED8CB'],
  },
  {
    id: 'sage',
    label: 'Soft Sage Stone',
    desc: 'Mineral green-grey calm',
    swatches: ['#F3F5F3', '#FAFBF9', '#D5DDD6'],
  },
  {
    id: 'concrete',
    label: 'Studio Concrete',
    desc: 'Matte low-glare grey',
    swatches: ['#EAECEF', '#F4F5F7', '#CFD4DC'],
  },
];

export function ThemeMenu(props: {
  theme: ThemeMode;
  darkTheme: DarkThemePreset;
  lightTheme: LightThemePreset;
  onSetTheme: (theme: ThemeMode) => void;
  onSetDarkTheme: (preset: DarkThemePreset) => void;
  onSetLightTheme: (preset: LightThemePreset) => void;
}): JSX.Element {
  const { theme, darkTheme, lightTheme, onSetTheme, onSetDarkTheme, onSetLightTheme } = props;
  const [open, setOpen] = useState(false);
  const [menuOrigin, setMenuOrigin] = useState('top right');

  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const iconRef = useRef<HTMLSpanElement>(null);
  const popoverId = useId();

  useEffect(() => {
    const el = triggerRef.current;
    if (!el) return;
    return attachMagnetic(el, { strength: 0.28, maxPx: 5 });
  }, []);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent): void => {
      if (containerRef.current && e.target instanceof Node && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const pulseIcon = (): void => {
    if (prefersReducedMotion()) return;
    if (iconRef.current) {
      gsap.fromTo(
        iconRef.current,
        { rotation: -75, scale: 0.65 },
        { rotation: 0, scale: 1, duration: 0.34, ease: 'back.out(2)', overwrite: 'auto' },
      );
    }
    if (triggerRef.current) {
      gsap.fromTo(
        triggerRef.current,
        { scaleX: 1.12, scaleY: 0.88 },
        { scaleX: 1, scaleY: 1, duration: 0.24, ease: 'back.out(2)', overwrite: 'auto' },
      );
    }
  };

  const handleToggleOpen = (): void => {
    if (!open && triggerRef.current) {
      if (window.innerWidth < 640) {
        const rect = triggerRef.current.getBoundingClientRect();
        setMenuOrigin(computeOriginFromRect(rect, 12, window.innerWidth - 24));
      } else {
        setMenuOrigin('top right');
      }
    }
    setOpen((v) => !v);
  };

  const isDark = theme === 'dark';

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        ref={triggerRef}
        type="button"
        onClick={handleToggleOpen}
        aria-label="Theme settings"
        aria-expanded={open}
        aria-controls={popoverId}
        title="Theme settings"
        className="emil-press touch-hit w-9 h-9 sm:w-8 sm:h-8 rounded-full inline-flex items-center justify-center border border-[var(--border-hairline)] hover:border-[var(--border-hover)] bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
      >
        <span ref={iconRef} className="icon-morph-slot">
          <span className="icon-morph-item" data-active={isDark ? 'true' : 'false'}>
            <Sun size={15} strokeWidth={1.5} aria-hidden="true" />
          </span>
          <span className="icon-morph-item" data-active={!isDark ? 'true' : 'false'}>
            <Moon size={15} strokeWidth={1.5} aria-hidden="true" />
          </span>
        </span>
      </button>

      {open && (
        <div
          id={popoverId}
          role="dialog"
          aria-label="Appearance and themes"
          style={{ transformOrigin: menuOrigin }}
          className="emil-popover popover-surface fixed left-3 right-3 top-[calc(env(safe-area-inset-top)+56px)] sm:absolute sm:left-auto sm:right-0 sm:top-[calc(100%+8px)] sm:w-64 z-50 rounded-[14px] border border-[var(--border-hairline)] p-3 flex flex-col gap-3"
        >
          <div className="flex flex-col gap-2">
            <span className="text-[12px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
              Appearance
            </span>
            <SegmentedControl
              options={MODE_OPTIONS}
              value={theme}
              onChange={(next) => {
                if (next !== theme) {
                  pulseIcon();
                  onSetTheme(next);
                }
              }}
              ariaLabel="Color mode"
              compact
              fullWidth
            />
          </div>

          <div className="pt-2 border-t border-[var(--border-hairline)] flex flex-col gap-1.5">
            <span className="text-[11.5px] font-medium text-[var(--text-secondary)]">
              {isDark ? 'Dark Theme' : 'Light Theme'}
            </span>
            {isDark ? (
              <ul className="flex flex-col gap-1" role="radiogroup" aria-label="Dark theme presets">
                {DARK_THEME_PRESETS.map((preset) => {
                  const selected = darkTheme === preset.id;
                  return (
                    <li key={preset.id}>
                      <button
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => onSetDarkTheme(preset.id)}
                        className={`btn-press touch-hit-h w-full px-2.5 py-2 rounded-[var(--radius-ctrl)] border flex items-center gap-2.5 text-left transition-[background-color,border-color] duration-150 cursor-pointer ${
                          selected
                            ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                            : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)]/45 hover:bg-[var(--bg-elevated)]/70'
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className="inline-flex items-center -space-x-1 shrink-0"
                        >
                          {preset.swatches.map((hex) => (
                            <span
                              key={hex}
                              className="w-3.5 h-3.5 rounded-full border border-white/25"
                              style={{ backgroundColor: hex }}
                            />
                          ))}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-[12px] font-medium text-[var(--text-primary)] truncate">
                            {preset.label}
                          </span>
                          <span className="block text-[10.5px] text-[var(--text-muted)] truncate">
                            {preset.desc}
                          </span>
                        </span>
                        {selected && (
                          <Check
                            size={13.5}
                            strokeWidth={2.4}
                            className="shrink-0 text-[var(--accent)]"
                            aria-hidden="true"
                          />
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <ul className="flex flex-col gap-1" role="radiogroup" aria-label="Light theme presets">
                {LIGHT_THEME_PRESETS.map((preset) => {
                  const selected = lightTheme === preset.id;
                  return (
                    <li key={preset.id}>
                      <button
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => onSetLightTheme(preset.id)}
                        className={`btn-press touch-hit-h w-full px-2.5 py-2 rounded-[var(--radius-ctrl)] border flex items-center gap-2.5 text-left transition-[background-color,border-color] duration-150 cursor-pointer ${
                          selected
                            ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                            : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)]/45 hover:bg-[var(--bg-elevated)]/70'
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className="inline-flex items-center -space-x-1 shrink-0"
                        >
                          {preset.swatches.map((hex) => (
                            <span
                              key={hex}
                              className="w-3.5 h-3.5 rounded-full border border-black/15"
                              style={{ backgroundColor: hex }}
                            />
                          ))}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-[12px] font-medium text-[var(--text-primary)] truncate">
                            {preset.label}
                          </span>
                          <span className="block text-[10.5px] text-[var(--text-muted)] truncate">
                            {preset.desc}
                          </span>
                        </span>
                        {selected && (
                          <Check
                            size={13.5}
                            strokeWidth={2.4}
                            className="shrink-0 text-[var(--accent)]"
                            aria-hidden="true"
                          />
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
