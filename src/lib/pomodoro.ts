import type { PomodoroConfig, PomodoroMode, PomodoroSessionState } from '../types';
import { getLocalDateKey } from './date';

export const FOCUS_SESSIONS_PER_CYCLE = 4;
export const MIN_POMODORO_MIN = 1;
export const MAX_POMODORO_MIN = 120;

export function getDurationMs(mode: PomodoroMode, config: PomodoroConfig): number {
  switch (mode) {
    case 'focus':
      return config.focusMin * 60_000;
    case 'short_break':
      return config.shortBreakMin * 60_000;
    case 'long_break':
      return config.longBreakMin * 60_000;
  }
}

export function getLiveRemainingMs(
  session: PomodoroSessionState,
  now: number = Date.now(),
): number {
  if (session.status === 'running' && session.targetEndTime !== null) {
    return Math.max(0, session.targetEndTime - now);
  }
  return Math.max(0, session.remainingMs);
}

export function formatClock(ms: number): string {
  const totalSeconds = Math.ceil(Math.max(0, ms) / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function syncMidnight(
  session: PomodoroSessionState,
  now: number = Date.now(),
): PomodoroSessionState {
  const today = getLocalDateKey(new Date(now));
  if (session.lastSessionDate === today) return session;
  return {
    ...session,
    completedToday: 0,
    lastSessionDate: today,
  };
}

export function startTimer(
  session: PomodoroSessionState,
  now: number = Date.now(),
): PomodoroSessionState {
  const synced = syncMidnight(session, now);
  if (synced.remainingMs <= 0) return synced;
  if (synced.status === 'running' && synced.targetEndTime !== null) return synced;
  return {
    ...synced,
    status: 'running',
    targetEndTime: now + synced.remainingMs,
  };
}

export function pauseTimer(
  session: PomodoroSessionState,
  now: number = Date.now(),
): PomodoroSessionState {
  const remainingMs = getLiveRemainingMs(session, now);
  return {
    ...session,
    status: 'paused',
    remainingMs,
    targetEndTime: null,
  };
}

export function resetTimer(
  session: PomodoroSessionState,
  config: PomodoroConfig,
): PomodoroSessionState {
  return {
    ...session,
    status: 'idle',
    targetEndTime: null,
    remainingMs: getDurationMs(session.mode, config),
  };
}

export function switchMode(
  session: PomodoroSessionState,
  mode: PomodoroMode,
  config: PomodoroConfig,
): PomodoroSessionState {
  return {
    ...session,
    mode,
    status: 'idle',
    targetEndTime: null,
    remainingMs: getDurationMs(mode, config),
  };
}

export function completeCurrentPhase(
  session: PomodoroSessionState,
  config: PomodoroConfig,
  now: number = Date.now(),
  triggeredBySkip: boolean = false,
): PomodoroSessionState {
  const base = syncMidnight(session, now);

  if (base.mode === 'focus') {
    const isLongBreak = base.cycleCount >= FOCUS_SESSIONS_PER_CYCLE - 1;
    const nextMode: PomodoroMode = isLongBreak ? 'long_break' : 'short_break';
    const nextCycleCount = isLongBreak ? 0 : base.cycleCount + 1;
    const nextCompletedToday = triggeredBySkip ? base.completedToday : base.completedToday + 1;
    const nextRemainingMs = getDurationMs(nextMode, config);
    const shouldAutoStart = !triggeredBySkip && config.autoStartBreaks;

    return {
      ...base,
      mode: nextMode,
      status: shouldAutoStart ? 'running' : 'idle',
      remainingMs: nextRemainingMs,
      targetEndTime: shouldAutoStart ? now + nextRemainingMs : null,
      cycleCount: nextCycleCount,
      completedToday: nextCompletedToday,
    };
  }

  return {
    ...base,
    mode: 'focus',
    status: 'idle',
    remainingMs: getDurationMs('focus', config),
    targetEndTime: null,
  };
}

export function reconcileOnLoad(
  session: PomodoroSessionState,
  config: PomodoroConfig,
  now: number = Date.now(),
): PomodoroSessionState {
  const synced = syncMidnight(session, now);

  if (synced.status === 'running' && synced.targetEndTime !== null) {
    if (synced.targetEndTime <= now) {
      const completed = completeCurrentPhase(synced, config, now, false);
      const endedToday =
        getLocalDateKey(new Date(synced.targetEndTime)) === getLocalDateKey(new Date(now));

      return {
        ...completed,
        // Avoid crediting a focus session that finished on a previous calendar day.
        completedToday:
          synced.mode === 'focus' && !endedToday
            ? synced.completedToday
            : completed.completedToday,
        status: 'idle',
        targetEndTime: null,
      };
    }

    return {
      ...synced,
      remainingMs: Math.max(0, synced.targetEndTime - now),
    };
  }

  if (synced.status === 'running' && synced.targetEndTime === null) {
    return {
      ...synced,
      status: 'idle',
    };
  }

  return synced;
}
