import { useEffect, useId, useRef, useState, type FormEvent, type JSX } from 'react';
import {
  Check,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  SlidersHorizontal,
  Target,
  X,
} from 'lucide-react';
import { playCompletionChime, unlockAudio } from '../lib/audio';
import { burstFromElement } from '../lib/burst';
import { gsap, prefersReducedMotion, useGSAP } from '../lib/gsapSetup';
import { formatClock, getDurationMs, getLiveRemainingMs } from '../lib/pomodoro';
import type {
  PomodoroConfig,
  PomodoroMode,
  PomodoroSessionState,
  Task,
  WorkspaceStyle,
} from '../types';
import { SegmentedControl } from './SegmentedControl';

const MODE_OPTIONS: ReadonlyArray<{ value: PomodoroMode; label: string }> = [
  { value: 'focus', label: 'Focus' },
  { value: 'short_break', label: 'Short' },
  { value: 'long_break', label: 'Long' },
];

const MODE_LABELS: Record<PomodoroMode, string> = {
  focus: 'Focus',
  short_break: 'Short Break',
  long_break: 'Long Break',
};

function parseMinutes(raw: string): number | null {
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const parsed = Number(trimmed);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 120) return null;
  return parsed;
}

export function PomodoroCard(props: {
  variant: WorkspaceStyle;
  config: PomodoroConfig;
  session: PomodoroSessionState;
  pinnedTask: Task | null;
  onStart: () => void;
  onPause: () => void;
  onReset: () => void;
  onSkip: () => void;
  onComplete: () => void;
  onModeChange: (mode: PomodoroMode) => void;
  onConfigChange: (patch: Partial<PomodoroConfig>) => void;
  onCompletePinnedTask: (id: string) => void;
  onUnpinTask: () => void;
  onSyncMidnight: () => void;
}): JSX.Element {
  const {
    variant,
    config,
    session,
    pinnedTask,
    onStart,
    onPause,
    onReset,
    onSkip,
    onComplete,
    onModeChange,
    onConfigChange,
    onCompletePinnedTask,
    onUnpinTask,
    onSyncMidnight,
  } = props;

  const isKlein = variant === 'klein';
  const ringSize = isKlein ? 204 : 144;
  const ringCenter = ringSize / 2;
  const ringRadius = isKlein ? 94 : 64;
  const ringStroke = isKlein ? 4 : 3.5;
  const ringCircumference = 2 * Math.PI * ringRadius;

  const [displayMs, setDisplayMs] = useState<number>(() => getLiveRemainingMs(session, Date.now()));
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [focusDraft, setFocusDraft] = useState(() => String(config.focusMin));
  const [shortDraft, setShortDraft] = useState(() => String(config.shortBreakMin));
  const [longDraft, setLongDraft] = useState(() => String(config.longBreakMin));
  const [configError, setConfigError] = useState<string | null>(null);

  const popoverId = useId();
  const focusInputId = useId();
  const shortInputId = useId();
  const longInputId = useId();
  const autoStartId = useId();
  const soundId = useId();

  const lastCompletedEndTimeRef = useRef<number | null>(null);
  const onSyncMidnightRef = useRef(onSyncMidnight);
  const settingsContainerRef = useRef<HTMLDivElement>(null);
  const settingsTriggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const dialWrapRef = useRef<HTMLDivElement>(null);
  const clockRef = useRef<HTMLDivElement>(null);
  const modeLabelRef = useRef<HTMLSpanElement>(null);
  const markDoneBtnRef = useRef<HTMLButtonElement>(null);
  const prevModeRef = useRef<PomodoroMode>(session.mode);

  useEffect(() => {
    onSyncMidnightRef.current = onSyncMidnight;
  }, [onSyncMidnight]);

  useEffect(() => {
    if (session.status !== 'running') {
      lastCompletedEndTimeRef.current = null;
    }
  }, [session.status]);

  // Anti-drift timer tick synced against targetEndTime
  useEffect(() => {
    const syncTick = (): void => {
      const remaining = getLiveRemainingMs(session, Date.now());
      setDisplayMs(remaining);

      if (
        session.status === 'running' &&
        remaining <= 0 &&
        session.targetEndTime !== null &&
        lastCompletedEndTimeRef.current !== session.targetEndTime
      ) {
        lastCompletedEndTimeRef.current = session.targetEndTime;
        if (config.soundEnabled) {
          playCompletionChime(session.mode === 'focus' ? 'focus' : 'break');
        }
        burstFromElement(dialWrapRef.current, {
          count: 22,
          velocityMin: 120,
          velocityMax: 290,
          colors: isKlein
            ? ['#FFFFFF', '#93C5FD', '#34D399']
            : ['#FACC15', '#FDE047', '#34D399'],
        });
        onComplete();
      }
    };

    syncTick();
    if (session.status !== 'running') return;

    const intervalId = window.setInterval(syncTick, 250);
    const onVisibility = (): void => {
      if (document.visibilityState === 'visible') syncTick();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [session, config.soundEnabled, isKlein, onComplete]);

  // Midnight rollover sync
  useEffect(() => {
    const intervalId = window.setInterval(() => onSyncMidnightRef.current(), 60_000);
    const onVisibility = (): void => {
      if (document.visibilityState === 'visible') onSyncMidnightRef.current();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  // Document title sync
  useEffect(() => {
    if (session.status === 'running' || session.status === 'paused') {
      document.title = `${formatClock(displayMs)} • ${MODE_LABELS[session.mode]}`;
    } else {
      document.title = 'Focus OS';
    }
  }, [displayMs, session.mode, session.status]);

  useEffect(() => {
    return () => {
      document.title = 'Focus OS';
    };
  }, []);

  // Global Space shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.code !== 'Space' && e.key !== ' ') return;
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target;
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable ||
          target.closest('input, textarea, select, button, a, [contenteditable="true"]'))
      ) {
        return;
      }
      e.preventDefault();
      if (session.status === 'running') {
        onPause();
      } else {
        unlockAudio();
        onStart();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [session.status, onPause, onStart]);

  // Settings popover outside/Escape close
  useEffect(() => {
    if (!settingsOpen) return;
    const onPointerDown = (e: PointerEvent): void => {
      const container = settingsContainerRef.current;
      if (container && e.target instanceof Node && !container.contains(e.target)) {
        setSettingsOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setSettingsOpen(false);
        settingsTriggerRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [settingsOpen]);

  // Mode change ScrambleText + pop
  useGSAP(
    () => {
      if (prevModeRef.current === session.mode) return;
      prevModeRef.current = session.mode;
      if (prefersReducedMotion()) return;
      if (modeLabelRef.current) {
        gsap.to(modeLabelRef.current, {
          duration: 0.45,
          scrambleText: {
            text: MODE_LABELS[session.mode],
            chars: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
            speed: 0.65,
          },
        });
      }
      if (clockRef.current) {
        gsap.fromTo(
          clockRef.current,
          { scale: 0.93, y: 3 },
          { scale: 1, y: 0, duration: 0.34, ease: 'snapPop', overwrite: 'auto' }
        );
      }
    },
    { dependencies: [session.mode] }
  );

  // Settings popover animation
  useGSAP(
    () => {
      if (!settingsOpen || !popoverRef.current || prefersReducedMotion()) return;
      gsap.fromTo(
        popoverRef.current,
        { scale: 0.93, y: -6, autoAlpha: 0, transformOrigin: 'top right' },
        { scale: 1, y: 0, autoAlpha: 1, duration: 0.22, ease: 'snapPop', clearProps: 'transform' }
      );
    },
    { dependencies: [settingsOpen] }
  );

  const toggleSettings = (): void => {
    if (!settingsOpen) {
      setFocusDraft(String(config.focusMin));
      setShortDraft(String(config.shortBreakMin));
      setLongDraft(String(config.longBreakMin));
      setConfigError(null);
    }
    setSettingsOpen((open) => !open);
  };

  const handleSaveDurations = (e: FormEvent<HTMLFormElement>): void => {
    e.preventDefault();
    const focusMin = parseMinutes(focusDraft);
    const shortBreakMin = parseMinutes(shortDraft);
    const longBreakMin = parseMinutes(longDraft);
    if (focusMin === null || shortBreakMin === null || longBreakMin === null) {
      setConfigError('Enter whole minutes between 1 and 120.');
      return;
    }
    setConfigError(null);
    onConfigChange({ focusMin, shortBreakMin, longBreakMin });
    setSettingsOpen(false);
    settingsTriggerRef.current?.focus();
  };

  const handlePrimaryAction = (): void => {
    if (clockRef.current && !prefersReducedMotion()) {
      gsap.fromTo(
        clockRef.current,
        { scale: 0.95 },
        { scale: 1, duration: 0.28, ease: 'snapPop', overwrite: 'auto' }
      );
    }
    if (session.status === 'running') {
      onPause();
    } else {
      unlockAudio();
      onStart();
    }
  };

  const handleMarkDone = (): void => {
    if (!pinnedTask) return;
    burstFromElement(markDoneBtnRef.current, {
      count: 14,
      colors: isKlein ? ['#FFFFFF', '#93C5FD', '#34D399'] : ['#FACC15', '#34D399'],
      velocityMin: 90,
      velocityMax: 210,
    });
    onCompletePinnedTask(pinnedTask.id);
  };

  const isRunning = session.status === 'running';
  const isFocus = session.mode === 'focus';
  const totalMs = getDurationMs(session.mode, config);
  const remainingFraction = totalMs > 0 ? Math.min(1, Math.max(0, displayMs / totalMs)) : 0;
  const dashOffset = ringCircumference * (1 - remainingFraction);
  const filledDots = Math.min(4, Math.max(0, session.cycleCount));

  const settingsPopover = settingsOpen && (
    <div
      ref={popoverRef}
      id={popoverId}
      role="dialog"
      aria-label="Timer settings"
      className="popover-surface origin-top-right absolute top-full right-0 mt-2 w-[264px] max-w-[calc(100vw-2rem)] z-50 rounded-[var(--radius-card)] border border-[var(--border-hover)] p-3.5 text-[var(--text-primary)]"
    >
      <form onSubmit={handleSaveDurations} noValidate className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <span className="text-[12px] font-semibold text-[var(--text-primary)]">
            Durations (min)
          </span>
          <button
            type="button"
            onClick={() => {
              setSettingsOpen(false);
              settingsTriggerRef.current?.focus();
            }}
            aria-label="Close timer settings"
            className="btn-press w-6 h-6 rounded-[4px] inline-flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] cursor-pointer"
          >
            <X size={13} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div className="flex flex-col gap-1">
            <label htmlFor={focusInputId} className="text-[11px] text-[var(--text-secondary)]">
              Focus
            </label>
            <input
              id={focusInputId}
              type="number"
              min={1}
              max={120}
              step={1}
              inputMode="numeric"
              value={focusDraft}
              onChange={(e) => {
                setFocusDraft(e.target.value);
                if (configError) setConfigError(null);
              }}
              className="h-8 w-full rounded-[var(--radius-ctrl)] border border-[var(--border-hairline)] focus:border-[var(--accent)] bg-[var(--bg-canvas)] px-2 text-[12px] font-mono-tabular text-[var(--text-primary)]"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor={shortInputId} className="text-[11px] text-[var(--text-secondary)]">
              Short
            </label>
            <input
              id={shortInputId}
              type="number"
              min={1}
              max={120}
              step={1}
              inputMode="numeric"
              value={shortDraft}
              onChange={(e) => {
                setShortDraft(e.target.value);
                if (configError) setConfigError(null);
              }}
              className="h-8 w-full rounded-[var(--radius-ctrl)] border border-[var(--border-hairline)] focus:border-[var(--accent)] bg-[var(--bg-canvas)] px-2 text-[12px] font-mono-tabular text-[var(--text-primary)]"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor={longInputId} className="text-[11px] text-[var(--text-secondary)]">
              Long
            </label>
            <input
              id={longInputId}
              type="number"
              min={1}
              max={120}
              step={1}
              inputMode="numeric"
              value={longDraft}
              onChange={(e) => {
                setLongDraft(e.target.value);
                if (configError) setConfigError(null);
              }}
              className="h-8 w-full rounded-[var(--radius-ctrl)] border border-[var(--border-hairline)] focus:border-[var(--accent)] bg-[var(--bg-canvas)] px-2 text-[12px] font-mono-tabular text-[var(--text-primary)]"
            />
          </div>
        </div>

        {configError && (
          <p role="alert" className="text-[11px] text-[var(--rose)] leading-snug">
            {configError}
          </p>
        )}

        <div className="border-t border-[var(--border-hairline)] pt-2.5 flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor={autoStartId}
              className="text-[12px] text-[var(--text-secondary)] cursor-pointer"
            >
              Auto-start breaks
            </label>
            <button
              id={autoStartId}
              type="button"
              role="switch"
              aria-checked={config.autoStartBreaks}
              onClick={() => onConfigChange({ autoStartBreaks: !config.autoStartBreaks })}
              className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-[background-color,border-color] duration-150 cursor-pointer ${
                config.autoStartBreaks
                  ? 'bg-[var(--accent)] border-[var(--accent)]'
                  : 'bg-[var(--bg-canvas)] border-[var(--border-hover)]'
              }`}
            >
              <span
                aria-hidden="true"
                className={`inline-block h-3.5 w-3.5 rounded-full transition-[transform] duration-150 ${
                  config.autoStartBreaks
                    ? 'translate-x-[18px] bg-[var(--accent-ink)]'
                    : 'translate-x-[2px] bg-[var(--text-secondary)]'
                }`}
              />
            </button>
          </div>

          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor={soundId}
              className="text-[12px] text-[var(--text-secondary)] cursor-pointer"
            >
              Sound chime
            </label>
            <button
              id={soundId}
              type="button"
              role="switch"
              aria-checked={config.soundEnabled}
              onClick={() => {
                const next = !config.soundEnabled;
                if (next) unlockAudio();
                onConfigChange({ soundEnabled: next });
              }}
              className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-[background-color,border-color] duration-150 cursor-pointer ${
                config.soundEnabled
                  ? 'bg-[var(--accent)] border-[var(--accent)]'
                  : 'bg-[var(--bg-canvas)] border-[var(--border-hover)]'
              }`}
            >
              <span
                aria-hidden="true"
                className={`inline-block h-3.5 w-3.5 rounded-full transition-[transform] duration-150 ${
                  config.soundEnabled
                    ? 'translate-x-[18px] bg-[var(--accent-ink)]'
                    : 'translate-x-[2px] bg-[var(--text-secondary)]'
                }`}
              />
            </button>
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-0.5">
          <button
            type="button"
            onClick={() => {
              setSettingsOpen(false);
              settingsTriggerRef.current?.focus();
            }}
            className="btn-press h-7 px-2.5 rounded-[var(--radius-ctrl)] border border-[var(--border-hairline)] hover:border-[var(--border-hover)] text-[12px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="btn-press h-7 px-3 rounded-[var(--radius-ctrl)] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[12px] font-semibold text-[var(--accent-ink)] cursor-pointer"
          >
            Save
          </button>
        </div>
      </form>
    </div>
  );

  // ========================================================================
  // VARIANT B: #9 Klein Grid — Committed Full-Height Right Focus Rail
  // ========================================================================
  if (isKlein) {
    return (
      <section
        aria-label="Pomodoro timer"
        className="klein-rail-grid relative h-full min-h-[380px] flex flex-col justify-between p-5 lg:p-6 text-white border-t lg:border-t-0 lg:border-l border-[var(--border-hairline)]"
      >
        <div className="flex items-center gap-2">
          <div className="flex-1 min-w-0">
            <SegmentedControl
              options={MODE_OPTIONS}
              value={session.mode}
              onChange={onModeChange}
              ariaLabel="Timer mode"
              tone="on-blue"
            />
          </div>

          <div ref={settingsContainerRef} className="relative shrink-0">
            <button
              ref={settingsTriggerRef}
              type="button"
              onClick={toggleSettings}
              aria-label="Timer settings"
              aria-expanded={settingsOpen}
              aria-controls={popoverId}
              className="btn-press w-9 h-9 rounded-[4px] inline-flex items-center justify-center border border-white/25 bg-white/10 hover:bg-white/20 text-white transition-[background-color,transform] duration-150 cursor-pointer"
            >
              <SlidersHorizontal size={15} strokeWidth={1.75} aria-hidden="true" />
            </button>
            {settingsPopover}
          </div>
        </div>

        <div className="my-auto py-6 flex flex-col items-center">
          <div
            ref={dialWrapRef}
            className="relative flex items-center justify-center"
            style={{ width: ringSize, height: ringSize }}
          >
            <svg width={ringSize} height={ringSize} viewBox={`0 0 ${ringSize} ${ringSize}`} aria-hidden="true">
              <circle
                cx={ringCenter}
                cy={ringCenter}
                r={ringRadius}
                fill="none"
                stroke="rgba(255,255,255,0.22)"
                strokeWidth={ringStroke}
              />
              <circle
                cx={ringCenter}
                cy={ringCenter}
                r={ringRadius}
                fill="none"
                stroke="#FFFFFF"
                strokeOpacity={remainingFraction > 0 ? 1 : 0}
                strokeWidth={ringStroke}
                strokeLinecap="square"
                strokeDasharray={ringCircumference}
                strokeDashoffset={dashOffset}
                transform={`rotate(-90 ${ringCenter} ${ringCenter})`}
                className="transition-[stroke-opacity] duration-150"
              />
            </svg>

            <div className="absolute inset-0 flex flex-col items-center justify-center select-none">
              <span
                ref={modeLabelRef}
                className="text-[12px] font-medium tracking-[0.04em] text-white/85"
              >
                {MODE_LABELS[session.mode]}
              </span>
              <div
                ref={clockRef}
                className="mt-1 text-[44px] font-semibold tracking-[-0.03em] leading-none font-mono-tabular text-white"
                aria-live="off"
              >
                {formatClock(displayMs)}
              </div>
              <span className="mt-2 font-mono-tabular text-[12px] text-white/80">
                {session.completedToday} today
              </span>
              <div
                className="mt-2.5 flex items-center gap-1.5"
                role="img"
                aria-label={`${filledDots} of 4 focus sessions completed in current cycle`}
              >
                {[0, 1, 2, 3].map((idx) => (
                  <span
                    key={idx}
                    aria-hidden="true"
                    className={`w-2 h-2 rounded-[2px] border border-white/60 ${
                      idx < filledDots ? 'bg-white' : 'bg-transparent'
                    }`}
                  />
                ))}
              </div>
            </div>
          </div>

          <div className="mt-6 flex items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={handlePrimaryAction}
              className="btn-press h-10 min-w-[104px] px-5 rounded-[4px] bg-white hover:bg-white/90 text-[#1D4ED8] text-[13px] font-semibold inline-flex items-center justify-center gap-2 transition-[background-color,transform] duration-150 cursor-pointer"
            >
              {isRunning ? (
                <>
                  <Pause size={15} strokeWidth={2} aria-hidden="true" />
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <Play size={15} strokeWidth={2} aria-hidden="true" />
                  <span>{session.status === 'paused' ? 'Resume' : 'Start'}</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onReset}
              aria-label="Reset timer"
              title="Reset timer"
              className="btn-press w-10 h-10 rounded-[4px] border border-white/35 bg-white/10 hover:bg-white/20 text-white inline-flex items-center justify-center transition-[background-color,transform] duration-150 cursor-pointer"
            >
              <RotateCcw size={15} strokeWidth={1.75} aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={onSkip}
              aria-label="Skip phase"
              title="Skip phase"
              className="btn-press w-10 h-10 rounded-[4px] border border-white/35 bg-white/10 hover:bg-white/20 text-white inline-flex items-center justify-center transition-[background-color,transform] duration-150 cursor-pointer"
            >
              <SkipForward size={15} strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="rounded-[4px] border border-white/25 bg-white/10 p-3.5 flex flex-col gap-2.5">
          {pinnedTask ? (
            <>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-white/80">
                    <Target size={13} strokeWidth={1.75} aria-hidden="true" />
                    <span>Focusing on:</span>
                  </div>
                  <p
                    className="mt-1 text-[13px] font-semibold text-white leading-snug line-clamp-2"
                    title={pinnedTask.title}
                  >
                    {pinnedTask.title}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onUnpinTask}
                  aria-label="Unpin task"
                  title="Unpin task"
                  className="btn-press w-6 h-6 rounded-[4px] shrink-0 inline-flex items-center justify-center text-white/75 hover:text-white hover:bg-white/15 cursor-pointer"
                >
                  <X size={13} strokeWidth={1.75} aria-hidden="true" />
                </button>
              </div>
              <button
                ref={markDoneBtnRef}
                type="button"
                onClick={handleMarkDone}
                className="btn-press w-full h-8 rounded-[4px] bg-white hover:bg-white/90 text-[#1D4ED8] text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 transition-[background-color,transform] duration-150 cursor-pointer"
              >
                <Check size={13} strokeWidth={2.2} aria-hidden="true" />
                <span>Mark Done</span>
              </button>
            </>
          ) : (
            <p className="text-[12px] text-white/80 text-center">
              Pin a task from Tasks to link it to your focus session.
            </p>
          )}
        </div>
      </section>
    );
  }

  // ========================================================================
  // VARIANT A: #3 Departure Board — Compact High-Contrast Graphite Card
  // ========================================================================
  const ringStrokeColor = isFocus ? 'var(--accent)' : 'var(--emerald)';

  return (
    <section
      aria-label="Pomodoro timer"
      className="arch-card relative p-3.5 flex flex-col shrink-0"
    >
      <div className="flex items-center justify-between gap-2">
        <SegmentedControl
          options={MODE_OPTIONS}
          value={session.mode}
          onChange={onModeChange}
          ariaLabel="Timer mode"
          compact
        />

        <div ref={settingsContainerRef} className="relative flex items-center gap-1.5 shrink-0">
          <button
            ref={settingsTriggerRef}
            type="button"
            onClick={toggleSettings}
            aria-label="Timer settings"
            aria-expanded={settingsOpen}
            aria-controls={popoverId}
            className="btn-press w-7 h-7 rounded-[var(--radius-ctrl)] inline-flex items-center justify-center border border-transparent hover:border-[var(--border-hairline)] hover:bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <SlidersHorizontal size={14} strokeWidth={1.5} aria-hidden="true" />
          </button>
          {settingsPopover}
        </div>
      </div>

      <div className="mt-3 flex flex-col items-center">
        <div
          ref={dialWrapRef}
          className="relative flex items-center justify-center"
          style={{ width: ringSize, height: ringSize }}
        >
          <svg width={ringSize} height={ringSize} viewBox={`0 0 ${ringSize} ${ringSize}`} aria-hidden="true">
            <circle
              cx={ringCenter}
              cy={ringCenter}
              r={ringRadius}
              fill="none"
              stroke="var(--border-hairline)"
              strokeWidth={ringStroke}
            />
            <circle
              cx={ringCenter}
              cy={ringCenter}
              r={ringRadius}
              fill="none"
              stroke={ringStrokeColor}
              strokeOpacity={remainingFraction > 0 ? 1 : 0}
              strokeWidth={ringStroke}
              strokeLinecap="round"
              strokeDasharray={ringCircumference}
              strokeDashoffset={dashOffset}
              transform={`rotate(-90 ${ringCenter} ${ringCenter})`}
              className="transition-[stroke,stroke-opacity] duration-150"
            />
          </svg>

          <div className="absolute inset-0 flex flex-col items-center justify-center select-none">
            <div
              ref={clockRef}
              className="text-[32px] font-semibold tracking-[-0.03em] leading-none font-mono-tabular text-[var(--text-primary)]"
              aria-live="off"
            >
              {formatClock(displayMs)}
            </div>
            <span
              ref={modeLabelRef}
              className="mt-1 text-[11px] font-medium text-[var(--text-muted)]"
            >
              {MODE_LABELS[session.mode]}
            </span>
            <div
              className="mt-2 flex items-center gap-1"
              role="img"
              aria-label={`${filledDots} of 4 focus sessions completed in current cycle`}
            >
              {[0, 1, 2, 3].map((idx) => (
                <span
                  key={idx}
                  aria-hidden="true"
                  className={`w-1.5 h-1.5 rounded-full ${
                    idx < filledDots
                      ? 'bg-[var(--accent)]'
                      : 'border border-[var(--border-hover)] bg-transparent'
                  }`}
                />
              ))}
            </div>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5 w-full">
          <button
            type="button"
            onClick={handlePrimaryAction}
            className={`btn-press h-8 px-3.5 rounded-[var(--radius-ctrl)] text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-[background-color,transform] duration-150 ${
              isFocus
                ? 'bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)]'
                : 'bg-[var(--emerald)] text-[#0B0D10]'
            }`}
          >
            {isRunning ? (
              <>
                <Pause size={13} strokeWidth={2} aria-hidden="true" />
                <span>Pause</span>
              </>
            ) : (
              <>
                <Play size={13} strokeWidth={2} aria-hidden="true" />
                <span>{session.status === 'paused' ? 'Resume' : 'Start'}</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onReset}
            className="btn-press h-8 px-2.5 rounded-[var(--radius-ctrl)] border border-[var(--border-hairline)] bg-[var(--bg-elevated)] hover:border-[var(--border-hover)] text-[12px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            Reset
          </button>

          <button
            type="button"
            onClick={onSkip}
            className="btn-press h-8 px-2.5 rounded-[var(--radius-ctrl)] border border-[var(--border-hairline)] bg-[var(--bg-elevated)] hover:border-[var(--border-hover)] text-[12px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            Skip
          </button>

          <span className="font-mono-tabular text-[11px] text-[var(--text-muted)] ml-1">
            {session.completedToday} today
          </span>
        </div>
      </div>

      <div className="border-t border-[var(--border-hairline)] pt-2.5 mt-3 min-h-[26px] flex items-center">
        {pinnedTask ? (
          <div className="flex items-center gap-1.5 w-full min-w-0">
            <Target size={13} strokeWidth={1.5} className="shrink-0 text-[var(--accent)]" aria-hidden="true" />
            <span className="text-[11.5px] font-medium text-[var(--text-primary)] truncate min-w-0 flex-1" title={pinnedTask.title}>
              {pinnedTask.title}
            </span>
            <button
              ref={markDoneBtnRef}
              type="button"
              onClick={handleMarkDone}
              className="btn-press h-6 px-2 rounded-[var(--radius-ctrl)] shrink-0 inline-flex items-center gap-1 border border-[var(--border-hairline)] bg-[var(--bg-elevated)] hover:border-[var(--emerald)] text-[11px] font-medium text-[var(--emerald)] cursor-pointer whitespace-nowrap"
            >
              <Check size={11} strokeWidth={2} aria-hidden="true" />
              <span>Done</span>
            </button>
            <button
              type="button"
              onClick={onUnpinTask}
              aria-label="Unpin task"
              className="btn-press w-6 h-6 rounded-[var(--radius-ctrl)] shrink-0 inline-flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] cursor-pointer"
            >
              <X size={12} strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>
        ) : (
          <p className="w-full text-[11.5px] text-[var(--text-muted)] text-center truncate">
            Pin a task from Tasks to link it here
          </p>
        )}
      </div>
    </section>
  );
}
