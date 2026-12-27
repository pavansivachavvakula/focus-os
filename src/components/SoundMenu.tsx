import { useEffect, useId, useRef, useState, type JSX } from 'react';
import {
  Activity,
  AudioLines,
  AudioWaveform,
  Bird,
  CloudRain,
  Flame,
  Leaf,
  Play,
  Radio,
  Square,
  Volume2,
  VolumeX,
  Waves,
  Wind,
  type LucideIcon,
} from 'lucide-react';
import { attachMagnetic, computeOriginFromRect } from '../lib/interactions';
import {
  getSoundsByCategory,
  SOUNDS,
  soundscapePlayer,
  type SoundCategory,
  type SoundId,
} from '../lib/soundscapes';
import { SegmentedControl, type SegmentOption } from './SegmentedControl';

const SOUND_VISUALS: Record<SoundId, { icon: LucideIcon; color: string; bg: string }> = {
  brown: { icon: AudioWaveform, color: 'var(--amber)', bg: 'var(--amber-soft)' },
  pink: { icon: AudioLines, color: 'var(--rose)', bg: 'var(--rose-soft)' },
  white: { icon: Radio, color: 'var(--text-primary)', bg: 'var(--slate-soft)' },
  green: { icon: Leaf, color: 'var(--emerald)', bg: 'var(--emerald-soft)' },
  grey: { icon: Activity, color: 'var(--text-secondary)', bg: 'var(--slate-soft)' },
  rain: { icon: CloudRain, color: 'var(--accent)', bg: 'var(--accent-soft)' },
  birds: { icon: Bird, color: 'var(--emerald)', bg: 'var(--emerald-soft)' },
  ocean: { icon: Waves, color: 'var(--accent)', bg: 'var(--accent-soft)' },
  fire: { icon: Flame, color: 'var(--amber)', bg: 'var(--amber-soft)' },
  wind: { icon: Wind, color: 'var(--text-secondary)', bg: 'var(--slate-soft)' },
};

const CATEGORY_OPTIONS: ReadonlyArray<SegmentOption<SoundCategory>> = [
  { value: 'noise', label: 'Noise', count: 5 },
  { value: 'ambient', label: 'Ambient', count: 5 },
];

export function SoundMenu(): JSX.Element {
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState<SoundCategory>('noise');
  const [activeId, setActiveId] = useState<SoundId | null>(null);
  const [volume, setVolume] = useState(55);
  const [muted, setMuted] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [menuOrigin, setMenuOrigin] = useState('top right');

  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverId = useId();
  const volumeInputId = useId();

  useEffect(() => {
    const el = triggerRef.current;
    if (!el) return;
    return attachMagnetic(el, { strength: 0.24, maxPx: 5 });
  }, []);

  useEffect(() => {
    return () => {
      soundscapePlayer.stop();
    };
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

  const effectiveVolume = muted ? 0 : volume / 100;
  const activeSound = activeId ? SOUNDS.find((s) => s.id === activeId) ?? null : null;
  const ActiveIcon = activeSound ? SOUND_VISUALS[activeSound.id].icon : null;
  const visibleSounds = getSoundsByCategory(category);

  const handleToggleSound = (id: SoundId): void => {
    if (activeId === id) {
      soundscapePlayer.stop();
      setActiveId(null);
      return;
    }
    const ok = soundscapePlayer.play(id, effectiveVolume);
    if (ok) {
      setActiveId(id);
    }
  };

  const handleStop = (): void => {
    soundscapePlayer.stop();
    setActiveId(null);
  };

  const handleVolumeChange = (nextPct: number): void => {
    setVolume(nextPct);
    if (muted && nextPct > 0) setMuted(false);
    soundscapePlayer.setVolume(nextPct / 100);
  };

  const handleToggleMute = (): void => {
    const nextMuted = !muted;
    setMuted(nextMuted);
    soundscapePlayer.setVolume(nextMuted ? 0 : volume / 100);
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

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        ref={triggerRef}
        type="button"
        onClick={handleToggleOpen}
        aria-label={activeSound ? `Sounds: playing ${activeSound.label}` : 'Sounds'}
        aria-expanded={open}
        aria-controls={popoverId}
        className={`emil-press touch-hit h-9 sm:h-8 px-2.5 sm:px-3 rounded-full inline-flex items-center justify-center gap-1.5 border text-[12px] font-medium whitespace-nowrap cursor-pointer ${
          activeSound
            ? 'border-[var(--accent)]/70 bg-[var(--accent-soft)] text-[var(--text-primary)] shadow-[0_0_12px_rgba(59,130,246,0.28)]'
            : 'border-[var(--border-hairline)] hover:border-[var(--border-hover)] bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
        }`}
      >
        {muted || volume === 0 ? (
          <VolumeX size={14} strokeWidth={1.6} aria-hidden="true" />
        ) : ActiveIcon ? (
          <ActiveIcon
            size={14}
            strokeWidth={1.75}
            aria-hidden="true"
            style={{ color: activeSound ? SOUND_VISUALS[activeSound.id].color : undefined }}
          />
        ) : (
          <Volume2 size={14} strokeWidth={1.6} aria-hidden="true" />
        )}
        <span className="hidden sm:inline max-w-[116px] truncate">
          {activeSound ? activeSound.label : 'Sounds'}
        </span>
      </button>

      {open && (
        <div
          id={popoverId}
          role="dialog"
          aria-label="Focus sounds"
          style={{ transformOrigin: menuOrigin }}
          className="emil-popover popover-surface fixed left-3 right-3 top-[calc(env(safe-area-inset-top)+56px)] max-h-[calc(100dvh-76px)] overflow-y-auto sm:absolute sm:left-auto sm:right-0 sm:top-[calc(100%+8px)] sm:max-h-none sm:overflow-visible sm:w-72 z-50 rounded-[14px] border border-[var(--border-hairline)] p-3 flex flex-col gap-3"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12.5px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
              Focus Sounds
            </span>
            {activeSound && (
              <button
                type="button"
                onClick={handleStop}
                className="btn-press h-6 px-2 rounded-[var(--radius-ctrl)] border border-[var(--border-hairline)] hover:border-[var(--border-hover)] bg-[var(--bg-elevated)] text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center gap-1 cursor-pointer"
              >
                <Square size={10} fill="currentColor" aria-hidden="true" />
                <span>Stop</span>
              </button>
            )}
          </div>

          <SegmentedControl
            options={CATEGORY_OPTIONS}
            value={category}
            onChange={setCategory}
            ariaLabel="Sound category"
            compact
          />

          <ul className="flex flex-col gap-1">
            {visibleSounds.map((sound) => {
              const isPlaying = activeId === sound.id;
              const visual = SOUND_VISUALS[sound.id];
              const Icon = visual.icon;
              return (
                <li key={sound.id}>
                  <button
                    type="button"
                    aria-pressed={isPlaying}
                    onClick={() => handleToggleSound(sound.id)}
                    className={`btn-press w-full px-2.5 py-2.5 sm:py-2 rounded-[var(--radius-ctrl)] border flex items-center gap-2.5 text-left transition-[background-color,border-color] duration-150 cursor-pointer ${
                      isPlaying
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)]/45 hover:bg-[var(--bg-elevated)]/70'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`w-8 h-8 rounded-[var(--radius-ctrl)] shrink-0 inline-flex items-center justify-center border ${
                        isPlaying ? 'border-[var(--accent)]/60' : 'border-transparent'
                      }`}
                      style={{ backgroundColor: visual.bg, color: visual.color }}
                    >
                      <Icon size={15} strokeWidth={1.75} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-[12.5px] font-medium text-[var(--text-primary)] truncate">
                        {sound.label}
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)] truncate">
                        {sound.description}
                      </div>
                    </div>
                    <span
                      aria-hidden="true"
                      className={`w-6 h-6 rounded-[var(--radius-ctrl)] shrink-0 inline-flex items-center justify-center ${
                        isPlaying
                          ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                          : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {isPlaying ? (
                        <Square size={10} fill="currentColor" />
                      ) : (
                        <Play size={11} className="translate-x-[0.5px]" fill="currentColor" />
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>

          <div className="pt-2 border-t border-[var(--border-hairline)] flex items-center gap-2">
            <button
              type="button"
              onClick={handleToggleMute}
              aria-label={muted ? 'Unmute sounds' : 'Mute sounds'}
              className="btn-press w-8 h-8 sm:w-7 sm:h-7 rounded-[var(--radius-ctrl)] shrink-0 inline-flex items-center justify-center border border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              {muted || volume === 0 ? (
                <VolumeX size={13.5} strokeWidth={1.6} aria-hidden="true" />
              ) : (
                <Volume2 size={13.5} strokeWidth={1.6} aria-hidden="true" />
              )}
            </button>

            <label htmlFor={volumeInputId} className="sr-only">
              Sound volume
            </label>
            <div
              className="glass-slider-wrap relative flex-1 min-w-0 flex items-center h-8 sm:h-6"
              data-dragging={dragging ? 'true' : 'false'}
            >
              <div className="glass-slider-track w-full">
                <div
                  className="glass-slider-fill"
                  style={{
                    transform: `scaleX(${(muted ? 0 : volume) / 100})`,
                    boxShadow:
                      !muted && volume > 0
                        ? '0 0 14px rgba(59, 130, 246, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.45)'
                        : 'none',
                  }}
                />
              </div>
              <span
                aria-hidden="true"
                className="glass-slider-thumb"
                style={{ left: `${muted ? 0 : volume}%` }}
              />
              <input
                id={volumeInputId}
                type="range"
                min={0}
                max={100}
                value={muted ? 0 : volume}
                onChange={(e) => handleVolumeChange(Number(e.target.value))}
                onPointerDown={() => setDragging(true)}
                onPointerUp={() => setDragging(false)}
                onPointerCancel={() => setDragging(false)}
                onBlur={() => setDragging(false)}
                className="glass-slider-input"
              />
            </div>
            <span className="w-9 text-right font-mono-tabular text-[11px] text-[var(--text-muted)]">
              {muted ? 0 : volume}%
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
