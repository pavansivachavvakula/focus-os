import { useEffect, useId, useRef, useState, type FormEvent, type JSX } from 'react';
import {
  Check,
  Maximize2,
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
import { attachMagnetic, attachVelocityTilt, useMagneticRef, useVelocityTiltRef } from '../lib/interactions';
import { formatClock, getDurationMs, getLiveRemainingMs } from '../lib/pomodoro';
import type {
  PomodoroConfig,
  PomodoroMode,
  PomodoroSessionState,
  Task,
} from '../types';
import { AnimatedNumber } from './AnimatedNumber';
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
  config: PomodoroConfig;
  session: PomodoroSessionState;
  pinnedTask: Task | null;
  onOpen?: () => void;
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
    config,
    session,
    pinnedTask,
    onOpen,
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

  const ringSize = 204;
  const ringCenter = ringSize / 2;
  const ringRadius = 94;
  const ringStroke = 4;
  const ringCircumference = 2 * Math.PI * ringRadius;

  const [displayMs, setDisplayMs] = useState<number>(() => getLiveRemainingMs(session, Date.now()));
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [focusDraft, setFocusDraft] = useState(() => String(config.focusMin));
  const [shortDraft, setShortDraft] = useState(() => String(config.shortBreakMin));
  const [longDraft, setLongDraft] = useState(() => String(config.longBreakMin));
  const [configError, setConfigError] = useState<string | null>(null);
  const [squashingSwitch, setSquashingSwitch] = useState<'auto' | 'sound' | null>(null);
  const [savePhase, setSavePhase] = useState<'idle' | 'saving' | 'saved'>('idle');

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
  const squashTimerRef = useRef<number | null>(null);
  const saveTimersRef = useRef<number[]>([]);

  const primaryBtnRef = useMagneticRef<HTMLButtonElement>({ strength: 0.24, maxPx: 6 });
  const resetBtnRef = useMagneticRef<HTMLButtonElement>({ strength: 0.28, maxPx: 5 });
  const skipBtnRef = useMagneticRef<HTMLButtonElement>({ strength: 0.28, maxPx: 5 });
  const pinnedCardRef = useVelocityTiltRef<HTMLDivElement>({ maxDeg: 5, perspective: 800 });

  useEffect(() => {
    const dial = dialWrapRef.current;
    if (!dial) return;
    return attachVelocityTilt(dial, { maxDeg: 4.5, perspective: 800 });
  }, []);

  useEffect(() => {
    const btn = markDoneBtnRef.current;
    if (!btn) return;
    return attachMagnetic(btn, { strength: 0.22, maxPx: 5 });
  }, [pinnedTask?.id]);

  useEffect(() => {
    return () => {
      if (squashTimerRef.current !== null) window.clearTimeout(squashTimerRef.current);
      for (const id of saveTimersRef.current) window.clearTimeout(id);
    };
  }, []);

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
          colors: ['#FFFFFF', '#93C5FD', '#34D399'],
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
  }, [session, config.soundEnabled, onComplete]);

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

  const closeSettings = (): void => {
    const el = popoverRef.current;
    if (!el || prefersReducedMotion()) {
      setSettingsOpen(false);
      return;
    }
    gsap.killTweensOf(el);
    gsap.to(el, {
      scale: 0.96,
      autoAlpha: 0,
      duration: 0.14,
      ease: 'power2.out',
      transformOrigin: 'top right',
      overwrite: 'auto',
      onComplete: () => setSettingsOpen(false),
    });
  };

  // Settings popover outside/Escape close
  useEffect(() => {
    if (!settingsOpen) return;
    const onPointerDown = (e: PointerEvent): void => {
      const container = settingsContainerRef.current;
      if (container && e.target instanceof Node && !container.contains(e.target)) {
        closeSettings();
      }
    };
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeSettings();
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

  // Settings popover origin-aware open animation
  useGSAP(
    () => {
      if (!settingsOpen || !popoverRef.current || prefersReducedMotion()) return;
      gsap.killTweensOf(popoverRef.current);
      gsap.fromTo(
        popoverRef.current,
        { scale: 0.94, y: -6, autoAlpha: 0, filter: 'blur(2px)', transformOrigin: 'top right' },
        {
          scale: 1,
          y: 0,
          autoAlpha: 1,
          filter: 'blur(0px)',
          duration: 0.22,
          ease: 'snapPop',
          overwrite: 'auto',
          clearProps: 'transform,filter',
        }
      );
    },
    { dependencies: [settingsOpen] }
  );

  const pulseSwitchSquash = (key: 'auto' | 'sound'): void => {
    if (prefersReducedMotion()) return;
    setSquashingSwitch(key);
    if (squashTimerRef.current !== null) window.clearTimeout(squashTimerRef.current);
    squashTimerRef.current = window.setTimeout(() => {
      squashTimerRef.current = null;
      setSquashingSwitch(null);
    }, 220);
  };

  const toggleSettings = (): void => {
    if (settingsOpen) {
      closeSettings();
      return;
    }
    setFocusDraft(String(config.focusMin));
    setShortDraft(String(config.shortBreakMin));
    setLongDraft(String(config.longBreakMin));
    setConfigError(null);
    setSavePhase('idle');
    setSettingsOpen(true);
  };

  const handleSaveDurations = (e: FormEvent<HTMLFormElement>): void => {
    e.preventDefault();
    if (savePhase !== 'idle') return;
    const focusMin = parseMinutes(focusDraft);
    const shortBreakMin = parseMinutes(shortDraft);
    const longBreakMin = parseMinutes(longDraft);
    if (focusMin === null || shortBreakMin === null || longBreakMin === null) {
      setConfigError('Enter whole minutes between 1 and 120.');
      return;
    }
    setConfigError(null);
    onConfigChange({ focusMin, shortBreakMin, longBreakMin });
    if (prefersReducedMotion()) {
      setSettingsOpen(false);
      settingsTriggerRef.current?.focus();
      return;
    }
    setSavePhase('saving');
    const t1 = window.setTimeout(() => {
      setSavePhase('saved');
      const t2 = window.setTimeout(() => {
        setSavePhase('idle');
        closeSettings();
        settingsTriggerRef.current?.focus();
      }, 140);
      saveTimersRef.current.push(t2);
    }, 240);
    saveTimersRef.current.push(t1);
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
      colors: ['#FFFFFF', '#93C5FD', '#34D399'],
      velocityMin: 90,
      velocityMax: 210,
    });
    onCompletePinnedTask(pinnedTask.id);
  };

  const isRunning = session.status === 'running';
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
              closeSettings();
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
              data-squashing={squashingSwitch === 'auto' ? 'true' : 'false'}
              onClick={() => {
                pulseSwitchSquash('auto');
                onConfigChange({ autoStartBreaks: !config.autoStartBreaks });
              }}
              className={`toggle-squash-track relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border cursor-pointer ${
                config.autoStartBreaks
                  ? 'bg-[var(--accent)] border-[var(--accent)]'
                  : 'bg-[var(--bg-canvas)] border-[var(--border-hover)]'
              }`}
              style={{ ['--thumb-x' as string]: config.autoStartBreaks ? '18px' : '2px' }}
            >
              <span
                aria-hidden="true"
                className={`toggle-squash-thumb inline-block h-3.5 w-3.5 rounded-full ${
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
              data-squashing={squashingSwitch === 'sound' ? 'true' : 'false'}
              onClick={() => {
                const next = !config.soundEnabled;
                if (next) unlockAudio();
                pulseSwitchSquash('sound');
                onConfigChange({ soundEnabled: next });
              }}
              className={`toggle-squash-track relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border cursor-pointer ${
                config.soundEnabled
                  ? 'bg-[var(--accent)] border-[var(--accent)]'
                  : 'bg-[var(--bg-canvas)] border-[var(--border-hover)]'
              }`}
              style={{ ['--thumb-x' as string]: config.soundEnabled ? '18px' : '2px' }}
            >
              <span
                aria-hidden="true"
                className={`toggle-squash-thumb inline-block h-3.5 w-3.5 rounded-full ${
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
              closeSettings();
              settingsTriggerRef.current?.focus();
            }}
            className="btn-press h-7 px-2.5 rounded-[var(--radius-ctrl)] border border-[var(--border-hairline)] hover:border-[var(--border-hover)] text-[12px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={savePhase !== 'idle'}
            className={`btn-press relative overflow-hidden h-7 px-3 rounded-[var(--radius-ctrl)] text-[12px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:cursor-default ${
              savePhase === 'saved'
                ? 'bg-[var(--emerald)] text-white'
                : 'bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)]'
            }`}
          >
            <span
              aria-hidden="true"
              className="btn-progress-sweep pointer-events-none absolute inset-0 bg-white/25"
              style={{
                transform: `scaleX(${savePhase === 'idle' ? 0 : 1})`,
                opacity: savePhase === 'idle' ? 0 : 1,
              }}
            />
            {savePhase === 'saved' ? (
              <>
                <Check size={12.5} strokeWidth={2.5} className="relative z-10" aria-hidden="true" />
                <span className="relative z-10">Saved</span>
              </>
            ) : (
              <span className="relative z-10">Save</span>
            )}
          </button>
        </div>
      </form>
    </div>
  );

  return (
    <section
      aria-label="Pomodoro timer"
      className="klein-rail-grid relative h-full min-h-[380px] flex flex-col justify-between p-4 sm:p-5 lg:p-6 text-white border-t lg:border-t-0 lg:border-l border-[var(--border-hairline)]"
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

          <div ref={settingsContainerRef} className="relative flex items-center gap-1.5 shrink-0">
            {onOpen && (
              <button
                type="button"
                onClick={onOpen}
                aria-label="Open full timer view"
                title="Open Timer view"
                className="emil-press w-9 h-9 rounded-full inline-flex items-center justify-center border border-white/25 bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              >
                <Maximize2 size={14} strokeWidth={1.75} aria-hidden="true" />
              </button>
            )}
            <button
              ref={settingsTriggerRef}
              type="button"
              onClick={toggleSettings}
              aria-label="Timer settings"
              aria-expanded={settingsOpen}
              aria-controls={popoverId}
              className="emil-press w-9 h-9 rounded-full inline-flex items-center justify-center border border-white/25 bg-white/10 hover:bg-white/20 text-white cursor-pointer"
            >
              <SlidersHorizontal size={15} strokeWidth={1.75} aria-hidden="true" />
            </button>
            {settingsPopover}
          </div>
        </div>

        <div className="my-auto py-4 sm:py-6 flex flex-col items-center">
          <div
            ref={dialWrapRef}
            className="relative flex items-center justify-center w-[184px] h-[184px] sm:w-[204px] sm:h-[204px]"
          >
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute -inset-7 rounded-full blur-2xl transition-opacity duration-500 ${
                isRunning ? 'focus-halo opacity-80' : 'opacity-30'
              }`}
              style={{
                background:
                  'radial-gradient(circle, rgba(147, 197, 253, 0.45) 0%, rgba(59, 130, 246, 0.16) 50%, transparent 72%)',
              }}
            />
            <svg className="w-full h-full" viewBox={`0 0 ${ringSize} ${ringSize}`} aria-hidden="true">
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
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={dashOffset}
                transform={`rotate(-90 ${ringCenter} ${ringCenter})`}
                className="transition-[stroke-opacity,filter] duration-200"
                style={{
                  filter: isRunning
                    ? 'drop-shadow(0 0 10px rgba(255,255,255,0.65))'
                    : 'drop-shadow(0 0 4px rgba(255,255,255,0.2))',
                }}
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
                className="mt-1 text-[40px] sm:text-[44px] font-semibold tracking-[-0.03em] leading-none font-mono-tabular text-white"
                aria-live="off"
              >
                {formatClock(displayMs)}
              </div>
              <span className="mt-2 font-mono-tabular text-[12px] text-white/80">
                <AnimatedNumber value={session.completedToday} /> today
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
                    className={`w-2 h-2 rounded-full border border-white/60 transition-[background-color,box-shadow] duration-200 ${
                      idx < filledDots
                        ? 'bg-white shadow-[0_0_8px_rgba(255,255,255,0.65)]'
                        : 'bg-transparent'
                    }`}
                  />
                ))}
              </div>
            </div>
          </div>

          <div className="mt-6 flex items-center justify-center gap-2.5">
            <button
              ref={primaryBtnRef}
              type="button"
              onClick={handlePrimaryAction}
              className="emil-press relative overflow-hidden h-11 sm:h-10 w-[156px] px-4 rounded-full bg-white hover:bg-white/95 text-[#1D4ED8] text-[13px] font-semibold inline-flex items-center justify-center gap-2 shadow-[0_6px_20px_rgba(255,255,255,0.26)] cursor-pointer shrink-0"
            >
              {(session.status === 'running' || session.status === 'paused') && (
                <span
                  aria-hidden="true"
                  className="btn-progress-sweep pointer-events-none absolute inset-0 bg-[#1D4ED8]/14"
                  style={{ transform: `scaleX(${Math.max(0, Math.min(1, 1 - remainingFraction))})` }}
                />
              )}
              <span className="icon-morph-slot relative z-10">
                <span className="icon-morph-item" data-active={isRunning ? 'true' : 'false'}>
                  <Pause size={15} strokeWidth={2} aria-hidden="true" />
                </span>
                <span className="icon-morph-item" data-active={!isRunning ? 'true' : 'false'}>
                  <Play size={15} strokeWidth={2} aria-hidden="true" />
                </span>
              </span>
              <span className="relative z-10 whitespace-nowrap">
                {isRunning ? 'Pause' : session.status === 'paused' ? 'Resume' : 'Start'}
              </span>
              {(isRunning || session.status === 'paused') && (
                <span className="relative z-10 w-[4ch] text-right font-mono-tabular text-[11px] opacity-75 shrink-0">
                  {Math.round((1 - remainingFraction) * 100)}%
                </span>
              )}
            </button>

            <button
              ref={resetBtnRef}
              type="button"
              onClick={onReset}
              aria-label="Reset timer"
              title="Reset timer"
              className="expand-btn emil-press touch-hit h-11 w-11 sm:h-10 sm:w-10 rounded-full border border-white/35 bg-white/10 hover:bg-white/20 text-white text-[12px] font-medium inline-flex items-center justify-center cursor-pointer shrink-0"
            >
              <RotateCcw size={15} strokeWidth={1.75} className="shrink-0" aria-hidden="true" />
              <span className="expand-btn-label" aria-hidden="true">
                Reset
              </span>
            </button>

            <button
              ref={skipBtnRef}
              type="button"
              onClick={onSkip}
              aria-label="Skip phase"
              title="Skip phase"
              className="expand-btn emil-press touch-hit h-11 w-11 sm:h-10 sm:w-10 rounded-full border border-white/35 bg-white/10 hover:bg-white/20 text-white text-[12px] font-medium inline-flex items-center justify-center cursor-pointer shrink-0"
            >
              <SkipForward size={15} strokeWidth={1.75} className="shrink-0" aria-hidden="true" />
              <span className="expand-btn-label" aria-hidden="true">
                Skip
              </span>
            </button>
          </div>
        </div>

        <div
          ref={pinnedCardRef}
          className="rounded-[12px] border border-white/25 bg-white/10 p-3.5 min-h-[128px] flex flex-col justify-center gap-2.5 backdrop-blur-sm"
        >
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
                className="emil-press w-full h-8 rounded-full bg-white hover:bg-white/95 text-[#1D4ED8] text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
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
