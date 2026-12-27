import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  formatExamCountdown,
  formatHeaderDate,
  formatShortLocalDate,
  getDaysUntilLocalDate,
  getExamUrgency,
  getLocalDateKey,
  parseLocalDate,
} from '../date';
import {
  computeMagneticOffset,
  computeOriginFromRect,
  computeVelocityTilt,
} from '../interactions';
import {
  DEFAULT_OVERVIEW_LAYOUT,
  DEFAULT_RAIL_WIDTH,
  MAX_RAIL_WIDTH,
  MIN_RAIL_WIDTH,
  OVERVIEW_LAYOUT_PRESETS,
  OVERVIEW_TILE_IDS,
  cloneDefaultOverviewLayout,
  rectsOverlap,
  resolveTileMove,
  resolveTileResize,
  sanitizeOverviewLayout,
} from '../layout';
import {
  completeCurrentPhase,
  formatClock,
  getDurationMs,
  getLiveRemainingMs,
  pauseTimer,
  reconcileOnLoad,
  resetTimer,
  startTimer,
  switchMode,
  syncMidnight,
} from '../pomodoro';
import {
  DEFAULT_POMODORO_CONFIG,
  STORAGE_KEY,
  createDefaultState,
  createExampleState,
  loadState,
  saveState,
} from '../storage';
import { focusReducer } from '../../store/useFocusStore';
import {
  CLOUD_COMPUTING_ROADMAP,
  computeRoadmapStats,
  getRoadmapNodeIds,
} from '../roadmaps';
import { SOUNDS, getSoundsByCategory } from '../soundscapes';

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
  };
}

let storage: Storage;

beforeEach(() => {
  storage = createMemoryStorage();
  vi.stubGlobal('localStorage', storage);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('date helpers', () => {
  it('formats local date keys without UTC conversion', () => {
    const lateNight = new Date(2026, 11, 26, 23, 59, 59);
    expect(getLocalDateKey(lateNight)).toBe('2026-12-26');
    const earlyMorning = new Date(2027, 0, 1, 0, 1, 0);
    expect(getLocalDateKey(earlyMorning)).toBe('2027-01-01');
  });

  it('strictly validates YYYY-MM-DD dates with calendar round-trip', () => {
    expect(parseLocalDate('2026-12-26')).toEqual({ year: 2026, month: 12, day: 26 });
    expect(parseLocalDate('2024-02-29')).toEqual({ year: 2024, month: 2, day: 29 });
    expect(parseLocalDate('2026-02-29')).toBeNull();
    expect(parseLocalDate('2026-02-30')).toBeNull();
    expect(parseLocalDate('2026-13-01')).toBeNull();
    expect(parseLocalDate('2026-00-10')).toBeNull();
    expect(parseLocalDate('2026-12-00')).toBeNull();
    expect(parseLocalDate('26-12-26')).toBeNull();
    expect(parseLocalDate('2026-12-26T00:00:00Z')).toBeNull();
  });

  it('computes local-midnight day deltas accurately across DST, leap day, and year boundary', () => {
    const base = new Date(2026, 11, 26, 23, 30, 0);
    expect(getDaysUntilLocalDate('2026-12-26', base)).toBe(0);
    expect(getDaysUntilLocalDate('2026-12-27', base)).toBe(1);
    expect(getDaysUntilLocalDate('2026-12-29', base)).toBe(3);
    expect(getDaysUntilLocalDate('2027-01-02', base)).toBe(7);
    expect(getDaysUntilLocalDate('2026-12-25', base)).toBe(-1);
    expect(getDaysUntilLocalDate('2026-02-30', base)).toBeNull();

    // Leap day delta
    const feb28Leap = new Date(2024, 1, 28, 12, 0, 0);
    expect(getDaysUntilLocalDate('2024-02-29', feb28Leap)).toBe(1);
    expect(getDaysUntilLocalDate('2024-03-01', feb28Leap)).toBe(2);

    // DST transition window (spring forward in US)
    const beforeDst = new Date(2026, 2, 7, 23, 45, 0);
    expect(getDaysUntilLocalDate('2026-03-09', beforeDst)).toBe(2);

    // Fall back window
    const beforeFallBack = new Date(2026, 10, 1, 0, 30, 0);
    expect(getDaysUntilLocalDate('2026-11-02', beforeFallBack)).toBe(1);
  });

  it('formats short dates, header dates, urgency, and countdown labels', () => {
    const now = new Date(2026, 11, 26, 10, 0, 0);
    expect(formatShortLocalDate('2026-12-29', now)).toBe('Dec 29');
    expect(formatShortLocalDate('2027-01-14', now)).toBe('Jan 14, 2027');
    expect(formatShortLocalDate('invalid', now)).toBe('invalid');
    expect(formatHeaderDate(now)).toBe('Sat, Dec 26');

    expect(getExamUrgency(-1)).toBe('passed');
    expect(getExamUrgency(0)).toBe('urgent');
    expect(getExamUrgency(3)).toBe('urgent');
    expect(getExamUrgency(4)).toBe('soon');
    expect(getExamUrgency(7)).toBe('soon');
    expect(getExamUrgency(8)).toBe('upcoming');

    expect(formatExamCountdown(-2)).toBe('Passed');
    expect(formatExamCountdown(0)).toBe('Today');
    expect(formatExamCountdown(5)).toBe('5d left');
  });
});

describe('pomodoro engine', () => {
  const baseDate = new Date(2026, 11, 26, 10, 0, 0);
  const t0 = baseDate.getTime();

  it('formats clocks with ceiling rounding and supports >= 60 minutes', () => {
    expect(formatClock(25 * 60_000)).toBe('25:00');
    expect(formatClock(25 * 60_000 - 1)).toBe('25:00');
    expect(formatClock(25 * 60_000 - 1000)).toBe('24:59');
    expect(formatClock(1)).toBe('00:01');
    expect(formatClock(0)).toBe('00:00');
    expect(formatClock(-500)).toBe('00:00');
    expect(formatClock(120 * 60_000)).toBe('120:00');
  });

  it('tracks live remaining time without drift across a 12-minute tab sleep jump', () => {
    const idle = createDefaultState(baseDate).pomodoroSession;
    const running = startTimer(idle, t0);
    expect(running.status).toBe('running');
    expect(running.targetEndTime).toBe(t0 + 25 * 60_000);

    const afterSleep = t0 + 12 * 60_000;
    expect(getLiveRemainingMs(running, afterSleep)).toBe(13 * 60_000);

    const paused = pauseTimer(running, afterSleep);
    expect(paused.status).toBe('paused');
    expect(paused.targetEndTime).toBeNull();
    expect(paused.remainingMs).toBe(13 * 60_000);

    const resumed = startTimer(paused, afterSleep + 5 * 60_000);
    expect(resumed.status).toBe('running');
    expect(resumed.targetEndTime).toBe(afterSleep + 5 * 60_000 + 13 * 60_000);

    const switched = switchMode(resumed, 'short_break', DEFAULT_POMODORO_CONFIG);
    expect(switched.mode).toBe('short_break');
    expect(switched.status).toBe('idle');
    expect(switched.remainingMs).toBe(getDurationMs('short_break', DEFAULT_POMODORO_CONFIG));

    const reset = resetTimer(resumed, DEFAULT_POMODORO_CONFIG);
    expect(reset.status).toBe('idle');
    expect(reset.remainingMs).toBe(25 * 60_000);
  });

  it('follows the 4-session Long Break cycle and handles autoStartBreaks vs skip', () => {
    const config = { ...DEFAULT_POMODORO_CONFIG, autoStartBreaks: true };
    let session = createDefaultState(baseDate).pomodoroSession;

    // Focus 1 -> short_break (auto-started), cycleCount 1, completedToday 1
    session = completeCurrentPhase(session, config, t0, false);
    expect(session.mode).toBe('short_break');
    expect(session.status).toBe('running');
    expect(session.targetEndTime).toBe(t0 + 5 * 60_000);
    expect(session.cycleCount).toBe(1);
    expect(session.completedToday).toBe(1);

    // Break -> focus (always idle)
    session = completeCurrentPhase(session, config, t0 + 5 * 60_000, false);
    expect(session.mode).toBe('focus');
    expect(session.status).toBe('idle');
    expect(session.targetEndTime).toBeNull();

    // Focus 2 (skipped) -> short_break (NOT auto-started), completedToday unchanged
    session = completeCurrentPhase(session, config, t0 + 6 * 60_000, true);
    expect(session.mode).toBe('short_break');
    expect(session.status).toBe('idle');
    expect(session.targetEndTime).toBeNull();
    expect(session.cycleCount).toBe(2);
    expect(session.completedToday).toBe(1);

    // Back to focus -> complete Focus 3 -> short_break
    session = completeCurrentPhase(session, config, t0 + 7 * 60_000, false);
    session = completeCurrentPhase(session, config, t0 + 8 * 60_000, false);
    expect(session.mode).toBe('short_break');
    expect(session.cycleCount).toBe(3);
    expect(session.completedToday).toBe(2);

    // Back to focus -> complete 4th Focus -> long_break, cycleCount reset to 0
    session = completeCurrentPhase(session, config, t0 + 9 * 60_000, false);
    session = completeCurrentPhase(session, config, t0 + 10 * 60_000, false);
    expect(session.mode).toBe('long_break');
    expect(session.status).toBe('running');
    expect(session.remainingMs).toBe(15 * 60_000);
    expect(session.cycleCount).toBe(0);
    expect(session.completedToday).toBe(3);
  });

  it('resets completedToday on midnight rollover and catches up on reload without auto-starting', () => {
    const config = { ...DEFAULT_POMODORO_CONFIG, autoStartBreaks: true };
    const yesterday = new Date(2026, 11, 25, 22, 0, 0);
    const today = new Date(2026, 11, 26, 8, 0, 0);

    const rolled = syncMidnight(
      {
        mode: 'focus',
        status: 'idle',
        remainingMs: 25 * 60_000,
        targetEndTime: null,
        cycleCount: 2,
        completedToday: 5,
        lastSessionDate: getLocalDateKey(yesterday),
      },
      today.getTime(),
    );
    expect(rolled.completedToday).toBe(0);
    expect(rolled.lastSessionDate).toBe('2026-12-26');
    expect(rolled.cycleCount).toBe(2);

    // Focus elapsed earlier today while tab was closed: credits +1, forces idle
    const earlierToday = new Date(2026, 11, 26, 7, 0, 0).getTime();
    const caughtUpSameDay = reconcileOnLoad(
      {
        mode: 'focus',
        status: 'running',
        remainingMs: 25 * 60_000,
        targetEndTime: earlierToday + 25 * 60_000,
        cycleCount: 0,
        completedToday: 1,
        lastSessionDate: '2026-12-26',
      },
      config,
      today.getTime(),
    );
    expect(caughtUpSameDay.mode).toBe('short_break');
    expect(caughtUpSameDay.status).toBe('idle');
    expect(caughtUpSameDay.targetEndTime).toBeNull();
    expect(caughtUpSameDay.completedToday).toBe(2);
    expect(caughtUpSameDay.cycleCount).toBe(1);

    // Focus elapsed yesterday while tab was closed: resets completedToday to 0, forces idle
    const caughtUpPrevDay = reconcileOnLoad(
      {
        mode: 'focus',
        status: 'running',
        remainingMs: 25 * 60_000,
        targetEndTime: yesterday.getTime() + 25 * 60_000,
        cycleCount: 1,
        completedToday: 4,
        lastSessionDate: '2026-12-25',
      },
      config,
      today.getTime(),
    );
    expect(caughtUpPrevDay.mode).toBe('short_break');
    expect(caughtUpPrevDay.status).toBe('idle');
    expect(caughtUpPrevDay.targetEndTime).toBeNull();
    expect(caughtUpPrevDay.completedToday).toBe(0);
    expect(caughtUpPrevDay.lastSessionDate).toBe('2026-12-26');

    // Still-running timer updates remainingMs cleanly
    const active = reconcileOnLoad(
      {
        mode: 'focus',
        status: 'running',
        remainingMs: 25 * 60_000,
        targetEndTime: today.getTime() + 10 * 60_000,
        cycleCount: 0,
        completedToday: 0,
        lastSessionDate: '2026-12-26',
      },
      config,
      today.getTime(),
    );
    expect(active.status).toBe('running');
    expect(active.remainingMs).toBe(10 * 60_000);
  });
});

describe('storage validation and persistence', () => {
  const now = new Date(2026, 11, 26, 12, 0, 0);

  it('falls back safely on corrupted JSON, primitives, wrong version, and partial objects', () => {
    const cases = ['{broken', 'null', '42', '"hello"', '[]', JSON.stringify({ version: 2 })];
    for (const raw of cases) {
      storage.setItem(STORAGE_KEY, raw);
      const loaded = loadState(now.getTime());
      expect(loaded).toEqual(createDefaultState(now));
    }

    storage.setItem(STORAGE_KEY, JSON.stringify({ version: 1 }));
    expect(loadState(now.getTime())).toEqual(createDefaultState(now));
  });

  it('clamps values, strips invalid enums/dates/items, and clears invalid pinnedTaskId', () => {
    storage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        version: 1,
        theme: 'neon',
        pinnedTaskId: 't-done',
        pomodoroConfig: {
          focusMin: 999,
          shortBreakMin: 0,
          longBreakMin: Number.NaN,
          autoStartBreaks: 'yes',
          soundEnabled: false,
        },
        tasks: [
          { id: 't-valid', title: '  Keep me  ', priority: 'high', completed: false, createdAt: 10 },
          { id: 't-done', title: 'Already done', priority: 'low', completed: true, createdAt: 20 },
          { id: 't-bad-prio', title: 'Bad enum', priority: 'urgent', completed: false },
          { id: '', title: 'Empty id', priority: 'low', completed: false },
          null,
        ],
        exams: [
          { id: 'e-ok', subject: 'Math', date: '2026-12-30', notes: '  Ch 1  ', archived: false },
          { id: 'e-bad-date', subject: 'Bad', date: '2026-02-30', archived: false },
          { id: 'e-blank', subject: '   ', date: '2026-12-30', archived: false },
        ],
        goals: [
          {
            id: 'g-ok',
            title: 'Goal A',
            status: 'active',
            progress: 145,
            targetDate: '2026-02-30',
          },
          { id: 'g-low', title: 'Goal B', status: 'up_next', progress: -12 },
          { id: 'g-bad-status', title: 'Bad', status: 'archived', progress: 50 },
        ],
        pomodoroSession: {
          mode: 'bogus',
          status: 'running',
          remainingMs: -100,
          targetEndTime: null,
          cycleCount: 9,
          completedToday: -3,
          lastSessionDate: 'bad-date',
        },
      }),
    );

    const loaded = loadState(now.getTime());
    expect(loaded.theme).toBe('dark');
    expect(loaded.pinnedTaskId).toBeNull();
    expect(loaded.pomodoroConfig).toEqual({
      focusMin: 120,
      shortBreakMin: 1,
      longBreakMin: 15,
      autoStartBreaks: false,
      soundEnabled: false,
    });
    expect(loaded.tasks.map((t) => t.id)).toEqual(['t-valid', 't-done']);
    expect(loaded.tasks[0]?.title).toBe('Keep me');
    expect(loaded.exams).toEqual([
      { id: 'e-ok', subject: 'Math', date: '2026-12-30', notes: 'Ch 1', archived: false },
    ]);
    expect(loaded.goals).toEqual([
      { id: 'g-ok', title: 'Goal A', status: 'active', progress: 100 },
      { id: 'g-low', title: 'Goal B', status: 'up_next', progress: 0 },
    ]);
    expect(loaded.pomodoroSession).toEqual({
      mode: 'focus',
      status: 'idle',
      remainingMs: 120 * 60_000,
      targetEndTime: null,
      cycleCount: 3,
      completedToday: 0,
      lastSessionDate: '2026-12-26',
    });
  });

  it('round-trips createExampleState cleanly through saveState and loadState', () => {
    const example = createExampleState(now);
    expect(example.tasks).toHaveLength(5);
    expect(example.tasks.filter((t) => t.completed)).toHaveLength(1);
    expect(example.pinnedTaskId).not.toBeNull();
    expect(example.exams.map((e) => getDaysUntilLocalDate(e.date, now))).toEqual([
      1, 3, 5, 14, -2,
    ]);
    expect(new Set(example.goals.map((g) => g.status))).toEqual(
      new Set(['active', 'up_next', 'completed']),
    );

    expect(saveState(example)).toBe(true);
    const reloaded = loadState(now.getTime());
    expect(reloaded).toEqual(example);
  });

  it('returns false without throwing when localStorage.setItem fails', () => {
    vi.stubGlobal('localStorage', {
      ...storage,
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
    });
    expect(saveState(createDefaultState(now))).toBe(false);
  });
});

describe('focusReducer invariants', () => {
  const now = new Date(2026, 11, 26, 12, 0, 0);

  it('clears pinnedTaskId when pinned task is completed, deleted, or cleared', () => {
    let state = createDefaultState(now);
    state = focusReducer(state, {
      type: 'ADD_TASK',
      id: 't1',
      title: 'Deep work',
      priority: 'high',
      createdAt: now.getTime(),
    });
    state = focusReducer(state, { type: 'PIN_TASK', id: 't1' });
    expect(state.pinnedTaskId).toBe('t1');

    // Completing clears pin
    const completed = focusReducer(state, { type: 'TOGGLE_TASK', id: 't1' });
    expect(completed.pinnedTaskId).toBeNull();

    // Cannot pin completed or missing task
    expect(focusReducer(completed, { type: 'PIN_TASK', id: 't1' }).pinnedTaskId).toBeNull();
    expect(focusReducer(state, { type: 'PIN_TASK', id: 'missing' }).pinnedTaskId).toBe('t1');

    // Deleting clears pin
    const deleted = focusReducer(state, { type: 'DELETE_TASK', id: 't1' });
    expect(deleted.pinnedTaskId).toBeNull();
  });

  it('updates idle remainingMs on config change and clamps durations', () => {
    let state = createDefaultState(now);
    state = focusReducer(state, { type: 'UPDATE_POMODORO_CONFIG', patch: { focusMin: 400 } });
    expect(state.pomodoroConfig.focusMin).toBe(120);
    expect(state.pomodoroSession.remainingMs).toBe(120 * 60_000);

    state = focusReducer(state, { type: 'START_POMODORO', now: now.getTime() });
    state = focusReducer(state, { type: 'UPDATE_POMODORO_CONFIG', patch: { focusMin: 30 } });
    expect(state.pomodoroConfig.focusMin).toBe(30);
    expect(state.pomodoroSession.remainingMs).toBe(120 * 60_000);
  });

  it('handles goal completion timestamp and progress invariants', () => {
    let state = createDefaultState(now);
    state = focusReducer(state, {
      type: 'ADD_GOAL',
      id: 'g1',
      title: 'Ship Focus OS',
      status: 'active',
      now: now.getTime(),
    });
    state = focusReducer(state, { type: 'SET_GOAL_PROGRESS', id: 'g1', progress: 150 });
    expect(state.goals[0]?.progress).toBe(100);

    state = focusReducer(state, { type: 'SET_GOAL_PROGRESS', id: 'g1', progress: 45 });
    const done = focusReducer(state, {
      type: 'SET_GOAL_STATUS',
      id: 'g1',
      status: 'completed',
      now: now.getTime() + 1000,
    });
    expect(done.goals[0]?.progress).toBe(100);
    expect(done.goals[0]?.completedAt).toBe(now.getTime() + 1000);

    const reopened = focusReducer(done, {
      type: 'SET_GOAL_STATUS',
      id: 'g1',
      status: 'active',
    });
    expect(reopened.goals[0]?.status).toBe('active');
    expect(reopened.goals[0]?.completedAt).toBeUndefined();
  });

  it('updates task priority while preserving pinnedTaskId and ignores unknown ids', () => {
    let state = createDefaultState(now);
    state = focusReducer(state, {
      type: 'ADD_TASK',
      id: 't1',
      title: 'Deep work',
      priority: 'high',
      createdAt: now.getTime(),
    });
    state = focusReducer(state, { type: 'PIN_TASK', id: 't1' });

    const moved = focusReducer(state, { type: 'UPDATE_TASK_PRIORITY', id: 't1', priority: 'low' });
    expect(moved.tasks[0]?.priority).toBe('low');
    expect(moved.pinnedTaskId).toBe('t1');

    const ignored = focusReducer(moved, {
      type: 'UPDATE_TASK_PRIORITY',
      id: 'missing',
      priority: 'medium',
    });
    expect(ignored).toBe(moved);
  });

  it('defaults to dark theme and preserves active theme when loading example data', () => {
    let state = createDefaultState(now);
    expect(state.theme).toBe('dark');
    state = focusReducer(state, { type: 'SET_THEME', theme: 'light' });
    state = focusReducer(state, { type: 'LOAD_EXAMPLE_DATA', now: now.getTime() });
    expect(state.theme).toBe('light');
    expect(state.tasks).toHaveLength(5);
  });
});

describe('soundscapes catalog', () => {
  it('defines 10 unique sounds split evenly into noise and ambient categories', () => {
    expect(SOUNDS).toHaveLength(10);
    expect(new Set(SOUNDS.map((s) => s.id)).size).toBe(10);

    const noise = getSoundsByCategory('noise');
    const ambient = getSoundsByCategory('ambient');
    expect(noise).toHaveLength(5);
    expect(ambient).toHaveLength(5);

    expect(noise.map((s) => s.id)).toEqual(expect.arrayContaining(['brown', 'pink', 'white']));
    expect(ambient.map((s) => s.id)).toEqual(expect.arrayContaining(['birds', 'rain']));
  });
});

describe('roadmaps data, stats, and reducer', () => {
  const now = new Date(2026, 11, 26, 12, 0, 0);

  it('defines unique Cloud Computing node IDs and computes progress stats accurately', () => {
    const ids = getRoadmapNodeIds(CLOUD_COMPUTING_ROADMAP);
    expect(ids.length).toBeGreaterThan(80);
    expect(new Set(ids).size).toBe(ids.length);

    const stats = computeRoadmapStats(CLOUD_COMPUTING_ROADMAP, {
      'cc-intro': 'done',
      'cc-pre-python': 'done',
      'cc-pre-linux': 'learning',
      'cc-pre-shell': 'skip',
      'unrelated-id': 'done',
    });
    expect(stats.total).toBe(ids.length);
    expect(stats.done).toBe(2);
    expect(stats.learning).toBe(1);
    expect(stats.skipped).toBe(1);
    expect(stats.percent).toBe(Math.round((2 / ids.length) * 100));
  });

  it('handles roadmap status updates, resets, custom roadmaps, and preserves progress on example load', () => {
    let state = createDefaultState(now);
    state = focusReducer(state, {
      type: 'SET_ROADMAP_NODE_STATUS',
      nodeId: 'cc-intro',
      status: 'learning',
    });
    expect(state.roadmapProgress['cc-intro']).toBe('learning');

    state = focusReducer(state, {
      type: 'SET_ROADMAP_NODE_STATUS',
      nodeId: 'cc-intro',
      status: 'done',
    });
    expect(state.roadmapProgress['cc-intro']).toBe('done');

    state = focusReducer(state, {
      type: 'LOAD_EXAMPLE_DATA',
      now: now.getTime(),
    });
    expect(state.roadmapProgress['cc-intro']).toBe('done');

    state = focusReducer(state, {
      type: 'ADD_CUSTOM_ROADMAP',
      id: 'rm-sys',
      title: 'System Design',
      subtitle: 'Distributed basics',
    });
    expect(state.customRoadmaps).toHaveLength(1);

    state = focusReducer(state, {
      type: 'ADD_CUSTOM_ROADMAP_MILESTONE',
      roadmapId: 'rm-sys',
      title: 'Caching',
      phase: 'Scale',
      leftLabels: ['Redis'],
      rightLabels: ['CDN'],
    });
    expect(state.customRoadmaps[0]?.milestones).toHaveLength(1);

    const customNodeId = state.customRoadmaps[0]!.milestones[0]!.id;
    state = focusReducer(state, {
      type: 'SET_ROADMAP_NODE_STATUS',
      nodeId: customNodeId,
      status: 'done',
    });
    expect(state.roadmapProgress[customNodeId]).toBe('done');

    state = focusReducer(state, {
      type: 'DELETE_CUSTOM_ROADMAP',
      roadmapId: 'rm-sys',
    });
    expect(state.customRoadmaps).toHaveLength(0);
    expect(state.roadmapProgress[customNodeId]).toBeUndefined();

    state = focusReducer(state, {
      type: 'RESET_ROADMAP_PROGRESS',
      nodeIds: ['cc-intro'],
    });
    expect(state.roadmapProgress['cc-intro']).toBeUndefined();
  });

  it('sanitizes invalid roadmap entries cleanly on loadState', () => {
    const storage = createMemoryStorage();
    vi.stubGlobal('localStorage', storage);
    storage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        version: 1,
        roadmapProgress: { 'cc-intro': 'done', 'bad-status': 'paused', '': 'done' },
        customRoadmaps: [
          {
            id: 'rm-1',
            title: 'Rust',
            milestones: [
              {
                id: 'm-1',
                title: 'Ownership',
                left: [{ id: 't-1', label: 'Borrowing' }, { id: '', label: 'Bad' }],
                right: [],
              },
            ],
          },
          { id: '', title: 'Invalid' },
        ],
      }),
    );

    const loaded = loadState(now.getTime());
    expect(loaded.roadmapProgress).toEqual({ 'cc-intro': 'done' });
    expect(loaded.customRoadmaps).toEqual([
      {
        id: 'rm-1',
        title: 'Rust',
        milestones: [
          {
            id: 'm-1',
            title: 'Ownership',
            left: [{ id: 't-1', label: 'Borrowing' }],
            right: [],
          },
        ],
      },
    ]);
  });
});

describe('interaction math helpers', () => {
  it('computes magnetic offsets proportionally and clamps to maxPx', () => {
    expect(computeMagneticOffset(12, -8, 0.25, 6)).toEqual({ x: 3, y: -2 });
    expect(computeMagneticOffset(100, -100, 0.25, 6)).toEqual({ x: 6, y: -6 });
    expect(computeMagneticOffset(0, 0, 0.3, 5)).toEqual({ x: 0, y: 0 });
  });

  it('computes velocity tilt directionally and clamps to maxDeg', () => {
    expect(computeVelocityTilt(0, 0, 4)).toEqual({ rotateX: -0, rotateY: 0 });
    expect(computeVelocityTilt(0.5, -0.5, 4)).toEqual({ rotateX: 1.6, rotateY: 1.6 });
    expect(computeVelocityTilt(5, 5, 4)).toEqual({ rotateX: -4, rotateY: 4 });
  });

  it('computes origin-aware popover transform-origin clamped inside menu width', () => {
    expect(computeOriginFromRect({ left: 100, width: 40 }, 12, 300)).toBe('108px top');
    expect(computeOriginFromRect({ left: 0, width: 10 }, 12, 300)).toBe('16px top');
    expect(computeOriginFromRect({ left: 400, width: 40 }, 12, 300)).toBe('284px top');
  });
});

describe('reorder and undo reducer actions', () => {
  it('reorders tasks within same priority, across priorities, and ignores unknown ids', () => {
    const base = createDefaultState(new Date('2026-12-27T09:00:00Z'));
    let state = focusReducer(base, { type: 'ADD_TASK', id: 'a', title: 'A', priority: 'high', createdAt: 1 });
    state = focusReducer(state, { type: 'ADD_TASK', id: 'b', title: 'B', priority: 'medium', createdAt: 2 });
    state = focusReducer(state, { type: 'ADD_TASK', id: 'c', title: 'C', priority: 'low', createdAt: 3 });
    // order: c, b, a
    expect(state.tasks.map((t) => t.id)).toEqual(['c', 'b', 'a']);

    const moved = focusReducer(state, {
      type: 'REORDER_TASK',
      sourceId: 'c',
      targetId: 'a',
      targetPriority: 'high',
    });
    expect(moved.tasks.map((t) => t.id)).toEqual(['b', 'a', 'c']);
    expect(moved.tasks[2]?.priority).toBe('high');

    const ignored = focusReducer(moved, {
      type: 'REORDER_TASK',
      sourceId: 'missing',
      targetId: 'a',
    });
    expect(ignored).toBe(moved);
  });

  it('restores snapshot on RESTORE_SNAPSHOT while preserving active theme', () => {
    const snapshot = createExampleState(new Date('2026-12-27T09:00:00Z'));
    const mutated = focusReducer(
      focusReducer(snapshot, { type: 'DELETE_EXAM', id: snapshot.exams[0]!.id }),
      { type: 'SET_THEME', theme: 'light' },
    );
    expect(mutated.exams).toHaveLength(snapshot.exams.length - 1);

    const restored = focusReducer(mutated, { type: 'RESTORE_SNAPSHOT', snapshot });
    expect(restored.exams).toEqual(snapshot.exams);
    expect(restored.theme).toBe('light');
  });
});

describe('dark theme presets', () => {
  it('defaults to obsidian, switches presets cleanly, forces dark mode, and preserves across load/undo', () => {
    const base = createDefaultState(new Date('2026-12-27T09:00:00Z'));
    expect(base.darkTheme).toBe('obsidian');

    const lightState = focusReducer(base, { type: 'SET_THEME', theme: 'light' });
    const graphite = focusReducer(lightState, { type: 'SET_DARK_THEME', darkTheme: 'graphite' });
    expect(graphite.theme).toBe('dark');
    expect(graphite.darkTheme).toBe('graphite');

    const withExample = focusReducer(graphite, { type: 'LOAD_EXAMPLE_DATA', now: Date.now() });
    expect(withExample.darkTheme).toBe('graphite');

    const restored = focusReducer(withExample, { type: 'RESTORE_SNAPSHOT', snapshot: base });
    expect(restored.darkTheme).toBe('graphite');
  });

  it('sanitizes invalid darkTheme values on loadState', () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ version: 1, theme: 'dark', darkTheme: 'neon-slop' }),
    );
    expect(loadState().darkTheme).toBe('obsidian');

    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ version: 1, theme: 'dark', darkTheme: 'oled' }),
    );
    expect(loadState().darkTheme).toBe('oled');
  });
});

describe('light theme presets', () => {
  it('defaults to paper, switches presets cleanly, forces light mode, and preserves across load/undo', () => {
    const base = createDefaultState(new Date('2026-12-27T09:00:00Z'));
    expect(base.lightTheme).toBe('paper');

    const sage = focusReducer(base, { type: 'SET_LIGHT_THEME', lightTheme: 'sage' });
    expect(sage.theme).toBe('light');
    expect(sage.lightTheme).toBe('sage');

    const withExample = focusReducer(sage, { type: 'LOAD_EXAMPLE_DATA', now: Date.now() });
    expect(withExample.lightTheme).toBe('sage');

    const restored = focusReducer(withExample, { type: 'RESTORE_SNAPSHOT', snapshot: base });
    expect(restored.lightTheme).toBe('sage');
  });

  it('sanitizes invalid lightTheme values on loadState', () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ version: 1, theme: 'light', lightTheme: 'garish-pink' }),
    );
    expect(loadState().lightTheme).toBe('paper');

    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ version: 1, theme: 'light', lightTheme: 'alabaster' }),
    );
    expect(loadState().lightTheme).toBe('alabaster');
  });
});

function expectNoOverlaps(tiles: Record<(typeof OVERVIEW_TILE_IDS)[number], { x: number; y: number; w: number; h: number }>): void {
  for (let i = 0; i < OVERVIEW_TILE_IDS.length; i++) {
    const a = tiles[OVERVIEW_TILE_IDS[i]!];
    for (let j = i + 1; j < OVERVIEW_TILE_IDS.length; j++) {
      const b = tiles[OVERVIEW_TILE_IDS[j]!];
      expect(rectsOverlap(a, b)).toBe(false);
    }
  }
}

describe('overview layout engine and persistence', () => {
  it('shrinks neighbor in place on resize and pushes down past minimum size without overlap', () => {
    const start = cloneDefaultOverviewLayout().tiles;

    // Widen exams from w:6 -> w:8: goals shrinks from x:6,w:6 -> x:8,w:4
    const widened = resolveTileResize(start, 'exams', { x: 0, y: 6, w: 8, h: 6 }, 'e');
    expect(widened.exams).toEqual({ x: 0, y: 6, w: 8, h: 6 });
    expect(widened.goals).toEqual({ x: 8, y: 6, w: 4, h: 6 });
    expectNoOverlaps(widened);

    // Widen exams from w:6 -> w:10: goals cannot go below MIN_TILE_W (3), so it pushes down
    const pushed = resolveTileResize(start, 'exams', { x: 0, y: 6, w: 10, h: 6 }, 'e');
    expect(pushed.exams).toEqual({ x: 0, y: 6, w: 10, h: 6 });
    expect(pushed.goals.y).toBe(12);
    expectNoOverlaps(pushed);

    // Grow tasks down from h:6 -> h:8: both exams and goals shrink in place to y:8,h:4
    const grownDown = resolveTileResize(start, 'tasks', { x: 0, y: 0, w: 12, h: 8 }, 's');
    expect(grownDown.tasks).toEqual({ x: 0, y: 0, w: 12, h: 8 });
    expect(grownDown.exams).toEqual({ x: 0, y: 8, w: 6, h: 4 });
    expect(grownDown.goals).toEqual({ x: 6, y: 8, w: 6, h: 4 });
    expectNoOverlaps(grownDown);

    // Grow tasks down from h:6 -> h:10: neighbors cannot shrink below MIN_TILE_H (3), so push down
    const pushedRow = resolveTileResize(start, 'tasks', { x: 0, y: 0, w: 12, h: 10 }, 's');
    expect(pushedRow.tasks).toEqual({ x: 0, y: 0, w: 12, h: 10 });
    expect(pushedRow.exams.y).toBe(10);
    expect(pushedRow.goals.y).toBe(10);
    expectNoOverlaps(pushedRow);
  });

  it('swaps cleanly on direct moves and avoids overlaps on arbitrary moves', () => {
    const start = cloneDefaultOverviewLayout().tiles;

    // Drag exams onto goals -> instant swap
    const swapped = resolveTileMove(start, 'exams', 6, 6);
    expect(swapped.exams).toEqual({ x: 6, y: 6, w: 6, h: 6 });
    expect(swapped.goals).toEqual({ x: 0, y: 6, w: 6, h: 6 });
    expectNoOverlaps(swapped);

    // Drag tasks down to row 6 -> swaps with bottom row
    const rowSwapped = resolveTileMove(start, 'tasks', 0, 6);
    expect(rowSwapped.tasks).toEqual({ x: 0, y: 6, w: 12, h: 6 });
    expect(rowSwapped.exams).toEqual({ x: 0, y: 0, w: 6, h: 6 });
    expect(rowSwapped.goals).toEqual({ x: 6, y: 0, w: 6, h: 6 });
    expectNoOverlaps(rowSwapped);

    // Partial overlap move still resolves without any overlap
    const partial = resolveTileMove(start, 'exams', 3, 6);
    expect(partial.exams).toEqual({ x: 3, y: 6, w: 6, h: 6 });
    expectNoOverlaps(partial);
  });

  it('sanitizes invalid/overlapping layouts and clamps railWidth on loadState', () => {
    const sanitized = sanitizeOverviewLayout({
      railWidth: 9999,
      tiles: {
        tasks: { x: 0, y: 0, w: 20, h: 1 },
        exams: { x: 0, y: 0, w: 6, h: 6 },
        goals: { x: 'bad', y: 0, w: 6, h: 6 },
      },
    });
    expect(sanitized.railWidth).toBe(MAX_RAIL_WIDTH);
    expect(sanitized.tiles.tasks.w).toBe(12);
    expect(sanitized.tiles.tasks.h).toBe(3);
    expectNoOverlaps(sanitized.tiles);

    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        version: 1,
        overviewLayout: {
          railWidth: 50,
          tiles: {
            tasks: { x: 0, y: 0, w: 6, h: 6 },
            exams: { x: 0, y: 0, w: 6, h: 6 },
            goals: { x: 0, y: 0, w: 6, h: 6 },
          },
        },
      }),
    );
    const loaded = loadState();
    expect(loaded.overviewLayout.railWidth).toBe(MIN_RAIL_WIDTH);
    expectNoOverlaps(loaded.overviewLayout.tiles);

    const example = createExampleState(new Date('2026-12-27T09:00:00Z'));
    saveState(example);
    expect(loadState().overviewLayout).toEqual(DEFAULT_OVERVIEW_LAYOUT);
  });

  it('handles reducer actions and preserves overviewLayout across load example and undo restore', () => {
    const base = createDefaultState(new Date('2026-12-27T09:00:00Z'));
    const columnsPreset = OVERVIEW_LAYOUT_PRESETS.find((p) => p.id === 'columns')!;

    const withPreset = focusReducer(base, {
      type: 'SET_OVERVIEW_LAYOUT',
      layout: { tiles: columnsPreset.tiles, railWidth: 440 },
    });
    expect(withPreset.overviewLayout.tiles).toEqual(columnsPreset.tiles);
    expect(withPreset.overviewLayout.railWidth).toBe(440);

    const withTiles = focusReducer(withPreset, {
      type: 'SET_OVERVIEW_TILES',
      tiles: {
        tasks: { x: 0, y: 0, w: 8, h: 6 },
        exams: { x: 8, y: 0, w: 4, h: 6 },
        goals: { x: 0, y: 6, w: 12, h: 6 },
      },
    });
    expect(withTiles.overviewLayout.railWidth).toBe(440);
    expect(withTiles.overviewLayout.tiles.tasks.w).toBe(8);

    const withRail = focusReducer(withTiles, { type: 'SET_RAIL_WIDTH', railWidth: 900 });
    expect(withRail.overviewLayout.railWidth).toBe(MAX_RAIL_WIDTH);

    const withExample = focusReducer(withRail, { type: 'LOAD_EXAMPLE_DATA', now: Date.now() });
    expect(withExample.overviewLayout).toEqual(withRail.overviewLayout);

    const restored = focusReducer(withExample, { type: 'RESTORE_SNAPSHOT', snapshot: base });
    expect(restored.overviewLayout).toEqual(withRail.overviewLayout);

    const reset = focusReducer(restored, { type: 'RESET_OVERVIEW_LAYOUT' });
    expect(reset.overviewLayout).toEqual(DEFAULT_OVERVIEW_LAYOUT);
    expect(reset.overviewLayout.railWidth).toBe(DEFAULT_RAIL_WIDTH);
  });
});
