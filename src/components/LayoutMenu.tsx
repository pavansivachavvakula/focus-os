import { useEffect, useId, useRef, useState, type JSX } from 'react';
import { Check, LayoutGrid, RotateCcw } from 'lucide-react';
import { attachMagnetic, computeOriginFromRect } from '../lib/interactions';
import {
  DEFAULT_GRID_ROWS,
  GRID_COLS,
  OVERVIEW_LAYOUT_PRESETS,
  OVERVIEW_TILE_IDS,
  isDefaultOverviewLayout,
  tilesEqual,
} from '../lib/layout';
import type { OverviewLayout, OverviewTileId, TileRect } from '../types';

function PresetThumb(props: { tiles: Record<OverviewTileId, TileRect> }): JSX.Element {
  const { tiles } = props;
  return (
    <span
      aria-hidden="true"
      className="w-11 h-7 p-0.5 rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] grid gap-[2px] shrink-0"
      style={{
        gridTemplateColumns: `repeat(${GRID_COLS}, minmax(0, 1fr))`,
        gridTemplateRows: `repeat(${DEFAULT_GRID_ROWS}, minmax(0, 1fr))`,
      }}
    >
      {OVERVIEW_TILE_IDS.map((id) => {
        const rect = tiles[id];
        return (
          <span
            key={id}
            className={`rounded-[2px] ${
              id === 'tasks' ? 'bg-[var(--accent)]/65' : 'bg-[var(--text-muted)]/45'
            }`}
            style={{
              gridColumn: `${rect.x + 1} / span ${rect.w}`,
              gridRow: `${rect.y + 1} / span ${rect.h}`,
            }}
          />
        );
      })}
    </span>
  );
}

export function LayoutMenu(props: {
  layout: OverviewLayout;
  customizeMode: boolean;
  onToggleCustomize: () => void;
  onSelectLayout: (layout: OverviewLayout) => void;
  onResetLayout: () => void;
}): JSX.Element {
  const { layout, customizeMode, onToggleCustomize, onSelectLayout, onResetLayout } = props;
  const [open, setOpen] = useState(false);
  const [menuOrigin, setMenuOrigin] = useState('top right');
  const [squashing, setSquashing] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const squashTimerRef = useRef<number | null>(null);
  const popoverId = useId();

  useEffect(() => {
    const el = triggerRef.current;
    if (!el) return;
    return attachMagnetic(el, { strength: 0.28, maxPx: 5 });
  }, []);

  useEffect(() => {
    return () => {
      if (squashTimerRef.current !== null) window.clearTimeout(squashTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent): void => {
      if (
        containerRef.current &&
        e.target instanceof Node &&
        !containerRef.current.contains(e.target)
      ) {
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

  const handleToggleCustomize = (): void => {
    setSquashing(true);
    if (squashTimerRef.current !== null) window.clearTimeout(squashTimerRef.current);
    squashTimerRef.current = window.setTimeout(() => setSquashing(false), 180);
    onToggleCustomize();
  };

  const isDefault = isDefaultOverviewLayout(layout);

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        ref={triggerRef}
        type="button"
        onClick={handleToggleOpen}
        aria-label="Customize layout"
        aria-expanded={open}
        aria-controls={popoverId}
        title="Customize layout"
        className={`emil-press touch-hit relative w-9 h-9 sm:w-8 sm:h-8 rounded-full inline-flex items-center justify-center border cursor-pointer ${
          customizeMode
            ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
            : 'border-[var(--border-hairline)] hover:border-[var(--border-hover)] bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
        }`}
      >
        <LayoutGrid size={15} strokeWidth={1.5} aria-hidden="true" />
        {(customizeMode || !isDefault) && (
          <span
            aria-hidden="true"
            className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-[var(--accent)]"
          />
        )}
      </button>

      {open && (
        <div
          id={popoverId}
          role="dialog"
          aria-label="Overview layout settings"
          style={{ transformOrigin: menuOrigin }}
          className="emil-popover popover-surface fixed left-3 right-3 top-[calc(env(safe-area-inset-top)+56px)] sm:absolute sm:left-auto sm:right-0 sm:top-[calc(100%+8px)] sm:w-64 z-50 rounded-[14px] border border-[var(--border-hairline)] p-3 flex flex-col gap-3"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
              Customize tiles
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={customizeMode}
              aria-label="Customize tiles"
              data-squashing={squashing ? 'true' : 'false'}
              onClick={handleToggleCustomize}
              className={`toggle-squash-track relative inline-flex items-center w-9 h-5 rounded-full border shrink-0 cursor-pointer ${
                customizeMode
                  ? 'bg-[var(--accent)] border-[var(--accent)]'
                  : 'bg-[var(--bg-elevated)] border-[var(--border-hover)]'
              }`}
            >
              <span
                aria-hidden="true"
                className="toggle-squash-thumb absolute left-0 w-3.5 h-3.5 rounded-full bg-white shadow-sm"
                style={{
                  '--thumb-x': customizeMode ? '18px' : '2px',
                  transform: `translateX(${customizeMode ? '18px' : '2px'})`,
                } as React.CSSProperties}
              />
            </button>
          </div>

          <div className="pt-2 border-t border-[var(--border-hairline)] flex flex-col gap-1.5">
            <span className="text-[11.5px] font-medium text-[var(--text-secondary)]">Presets</span>
            <ul className="flex flex-col gap-1" role="radiogroup" aria-label="Layout presets">
              {OVERVIEW_LAYOUT_PRESETS.map((preset) => {
                const selected = tilesEqual(layout.tiles, preset.tiles);
                return (
                  <li key={preset.id}>
                    <button
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() =>
                        onSelectLayout({
                          tiles: preset.tiles,
                          railWidth: layout.railWidth,
                        })
                      }
                      className={`btn-press touch-hit-h w-full px-2 py-1.5 rounded-[var(--radius-ctrl)] border flex items-center gap-2.5 text-left transition-[background-color,border-color] duration-150 cursor-pointer ${
                        selected
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                          : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)]/45 hover:bg-[var(--bg-elevated)]/70'
                      }`}
                    >
                      <PresetThumb tiles={preset.tiles} />
                      <span className="min-w-0 flex-1 text-[12px] font-medium text-[var(--text-primary)] truncate">
                        {preset.label}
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
          </div>

          <div className="pt-2 border-t border-[var(--border-hairline)] flex flex-col gap-2">
            <button
              type="button"
              disabled={isDefault}
              onClick={onResetLayout}
              className="emil-press touch-hit-h w-full h-8 px-2.5 rounded-[var(--radius-ctrl)] border border-[var(--border-hairline)] hover:border-[var(--border-hover)] bg-[var(--bg-elevated)] text-[12px] font-medium text-[var(--text-primary)] inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-default disabled:hover:border-[var(--border-hairline)]"
            >
              <RotateCcw size={12.5} strokeWidth={1.75} aria-hidden="true" />
              <span>Reset layout</span>
            </button>
            <p className="text-[10.5px] leading-snug text-[var(--text-muted)] text-center">
              Drag edges to resize · Top bar to move
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
