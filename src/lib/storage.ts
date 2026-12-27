import type {
  CustomRoadmap,
  CustomRoadmapMilestone,
  CustomRoadmapTopic,
  DarkThemePreset,
  Exam,
  FocusOSState,
  Goal,
  GoalStatus,
  LightThemePreset,
  PomodoroConfig,
  PomodoroMode,
  PomodoroSessionState,
  Priority,
  RoadmapNodeStatus,
  Task,
  ThemeMode,
} from '../types';
import { getLocalDateKey, parseLocalDate } from './date';
import { cloneDefaultOverviewLayout, sanitizeOverviewLayout } from './layout';
import {
  FOCUS_SESSIONS_PER_CYCLE,
  MAX_POMODORO_MIN,
  MIN_POMODORO_MIN,
  getDurationMs,
  reconcileOnLoad,
} from './pomodoro';

export const STORAGE_KEY = 'focus_os_state_v1';

export const DEFAULT_POMODORO_CONFIG: PomodoroConfig = {
  focusMin: 25,
  shortBreakMin: 5,
  longBreakMin: 15,
  autoStartBreaks: false,
  soundEnabled: true,
};

const VALID_PRIORITIES = new Set<Priority>(['low', 'medium', 'high']);
const VALID_GOAL_STATUSES = new Set<GoalStatus>(['active', 'up_next', 'completed']);
const VALID_THEMES = new Set<ThemeMode>(['dark', 'light']);
const VALID_DARK_THEMES = new Set<DarkThemePreset>(['obsidian', 'graphite', 'oled', 'mineral']);
const VALID_LIGHT_THEMES = new Set<LightThemePreset>(['paper', 'alabaster', 'sage', 'concrete']);
const VALID_ROADMAP_STATUSES = new Set<RoadmapNodeStatus>(['learning', 'done', 'skip']);
const VALID_MODES = new Set<PomodoroMode>(['focus', 'short_break', 'long_break']);
const VALID_SESSION_STATUSES = new Set<PomodoroSessionState['status']>([
  'idle',
  'running',
  'paused',
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.round(value)));
}

export function clampPomodoroMinutes(value: unknown, fallback: number): number {
  return clampInt(value, MIN_POMODORO_MIN, MAX_POMODORO_MIN, fallback);
}

export function clampGoalProgress(value: unknown, fallback: number = 0): number {
  return clampInt(value, 0, 100, fallback);
}

function offsetDateKey(base: Date, daysOffset: number): string {
  return getLocalDateKey(new Date(base.getFullYear(), base.getMonth(), base.getDate() + daysOffset));
}

export function createDefaultState(now: Date = new Date()): FocusOSState {
  const pomodoroConfig: PomodoroConfig = { ...DEFAULT_POMODORO_CONFIG };
  return {
    version: 1,
    theme: 'dark',
    darkTheme: 'obsidian',
    lightTheme: 'paper',
    tasks: [],
    exams: [],
    goals: [],
    pinnedTaskId: null,
    pomodoroConfig,
    pomodoroSession: {
      mode: 'focus',
      status: 'idle',
      remainingMs: getDurationMs('focus', pomodoroConfig),
      targetEndTime: null,
      cycleCount: 0,
      completedToday: 0,
      lastSessionDate: getLocalDateKey(now),
    },
    roadmapProgress: {},
    customRoadmaps: [],
    overviewLayout: cloneDefaultOverviewLayout(),
  };
}

function sanitizeConfig(raw: unknown): PomodoroConfig {
  if (!isRecord(raw)) return { ...DEFAULT_POMODORO_CONFIG };
  return {
    focusMin: clampPomodoroMinutes(raw.focusMin, DEFAULT_POMODORO_CONFIG.focusMin),
    shortBreakMin: clampPomodoroMinutes(raw.shortBreakMin, DEFAULT_POMODORO_CONFIG.shortBreakMin),
    longBreakMin: clampPomodoroMinutes(raw.longBreakMin, DEFAULT_POMODORO_CONFIG.longBreakMin),
    autoStartBreaks:
      typeof raw.autoStartBreaks === 'boolean'
        ? raw.autoStartBreaks
        : DEFAULT_POMODORO_CONFIG.autoStartBreaks,
    soundEnabled:
      typeof raw.soundEnabled === 'boolean'
        ? raw.soundEnabled
        : DEFAULT_POMODORO_CONFIG.soundEnabled,
  };
}

function sanitizeTasks(raw: unknown, fallbackTime: number): Task[] {
  if (!Array.isArray(raw)) return [];
  const tasks: Task[] = [];
  for (const item of raw) {
    if (!isRecord(item)) continue;
    if (!isNonEmptyString(item.id) || !isNonEmptyString(item.title)) continue;
    if (typeof item.priority !== 'string' || !VALID_PRIORITIES.has(item.priority as Priority)) {
      continue;
    }
    const task: Task = {
      id: item.id,
      title: item.title.trim(),
      priority: item.priority as Priority,
      completed: Boolean(item.completed),
      createdAt:
        typeof item.createdAt === 'number' && Number.isFinite(item.createdAt)
          ? item.createdAt
          : fallbackTime,
    };
    if (typeof item.dueDate === 'string' && parseLocalDate(item.dueDate)) {
      task.dueDate = item.dueDate;
    }
    if (typeof item.notes === 'string' && item.notes.trim().length > 0) {
      task.notes = item.notes.trim();
    }
    tasks.push(task);
  }
  return tasks;
}

function sanitizeExams(raw: unknown): Exam[] {
  if (!Array.isArray(raw)) return [];
  const exams: Exam[] = [];
  for (const item of raw) {
    if (!isRecord(item)) continue;
    if (!isNonEmptyString(item.id) || !isNonEmptyString(item.subject)) continue;
    if (typeof item.date !== 'string' || !parseLocalDate(item.date)) continue;
    const exam: Exam = {
      id: item.id,
      subject: item.subject.trim(),
      date: item.date,
      archived: Boolean(item.archived),
    };
    if (typeof item.notes === 'string' && item.notes.trim().length > 0) {
      exam.notes = item.notes.trim();
    }
    exams.push(exam);
  }
  return exams;
}

function sanitizeGoals(raw: unknown): Goal[] {
  if (!Array.isArray(raw)) return [];
  const goals: Goal[] = [];
  for (const item of raw) {
    if (!isRecord(item)) continue;
    if (!isNonEmptyString(item.id) || !isNonEmptyString(item.title)) continue;
    if (typeof item.status !== 'string' || !VALID_GOAL_STATUSES.has(item.status as GoalStatus)) {
      continue;
    }
    const goal: Goal = {
      id: item.id,
      title: item.title.trim(),
      status: item.status as GoalStatus,
      progress: clampGoalProgress(item.progress, item.status === 'completed' ? 100 : 0),
    };
    if (typeof item.description === 'string' && item.description.trim().length > 0) {
      goal.description = item.description.trim();
    }
    if (typeof item.targetDate === 'string' && parseLocalDate(item.targetDate)) {
      goal.targetDate = item.targetDate;
    }
    if (typeof item.completedAt === 'number' && Number.isFinite(item.completedAt)) {
      goal.completedAt = item.completedAt;
    }
    goals.push(goal);
  }
  return goals;
}

function sanitizeRoadmapProgress(raw: unknown): Record<string, RoadmapNodeStatus> {
  if (!isRecord(raw)) return {};
  const result: Record<string, RoadmapNodeStatus> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (key.trim().length === 0) continue;
    if (typeof value === 'string' && VALID_ROADMAP_STATUSES.has(value as RoadmapNodeStatus)) {
      result[key] = value as RoadmapNodeStatus;
    }
  }
  return result;
}

function sanitizeCustomTopics(raw: unknown): CustomRoadmapTopic[] {
  if (!Array.isArray(raw)) return [];
  const topics: CustomRoadmapTopic[] = [];
  for (const item of raw) {
    if (!isRecord(item)) continue;
    if (!isNonEmptyString(item.id) || !isNonEmptyString(item.label)) continue;
    topics.push({ id: item.id, label: item.label.trim() });
  }
  return topics;
}

function sanitizeCustomRoadmaps(raw: unknown): CustomRoadmap[] {
  if (!Array.isArray(raw)) return [];
  const roadmaps: CustomRoadmap[] = [];
  for (const item of raw) {
    if (!isRecord(item)) continue;
    if (!isNonEmptyString(item.id) || !isNonEmptyString(item.title)) continue;
    const milestones: CustomRoadmapMilestone[] = [];
    if (Array.isArray(item.milestones)) {
      for (const m of item.milestones) {
        if (!isRecord(m)) continue;
        if (!isNonEmptyString(m.id) || !isNonEmptyString(m.title)) continue;
        const milestone: CustomRoadmapMilestone = {
          id: m.id,
          title: m.title.trim(),
          left: sanitizeCustomTopics(m.left),
          right: sanitizeCustomTopics(m.right),
        };
        if (typeof m.phase === 'string' && m.phase.trim().length > 0) {
          milestone.phase = m.phase.trim();
        }
        milestones.push(milestone);
      }
    }
    const roadmap: CustomRoadmap = {
      id: item.id,
      title: item.title.trim(),
      milestones,
    };
    if (typeof item.subtitle === 'string' && item.subtitle.trim().length > 0) {
      roadmap.subtitle = item.subtitle.trim();
    }
    roadmaps.push(roadmap);
  }
  return roadmaps;
}

function sanitizeSession(
  raw: unknown,
  config: PomodoroConfig,
  now: number,
): PomodoroSessionState {
  const todayKey = getLocalDateKey(new Date(now));
  const fallback: PomodoroSessionState = {
    mode: 'focus',
    status: 'idle',
    remainingMs: getDurationMs('focus', config),
    targetEndTime: null,
    cycleCount: 0,
    completedToday: 0,
    lastSessionDate: todayKey,
  };

  if (!isRecord(raw)) return fallback;

  const mode: PomodoroMode =
    typeof raw.mode === 'string' && VALID_MODES.has(raw.mode as PomodoroMode)
      ? (raw.mode as PomodoroMode)
      : 'focus';

  let status: PomodoroSessionState['status'] =
    typeof raw.status === 'string' &&
    VALID_SESSION_STATUSES.has(raw.status as PomodoroSessionState['status'])
      ? (raw.status as PomodoroSessionState['status'])
      : 'idle';

  const targetEndTime =
    typeof raw.targetEndTime === 'number' && Number.isFinite(raw.targetEndTime)
      ? raw.targetEndTime
      : null;

  if (status === 'running' && targetEndTime === null) {
    status = 'idle';
  }

  const remainingMs =
    typeof raw.remainingMs === 'number' && Number.isFinite(raw.remainingMs) && raw.remainingMs >= 0
      ? raw.remainingMs
      : getDurationMs(mode, config);

  const cycleCount = clampInt(raw.cycleCount, 0, FOCUS_SESSIONS_PER_CYCLE - 1, 0);
  const completedToday =
    typeof raw.completedToday === 'number' &&
    Number.isFinite(raw.completedToday) &&
    raw.completedToday >= 0
      ? Math.floor(raw.completedToday)
      : 0;

  const lastSessionDate =
    typeof raw.lastSessionDate === 'string' && parseLocalDate(raw.lastSessionDate)
      ? raw.lastSessionDate
      : todayKey;

  return reconcileOnLoad(
    {
      mode,
      status,
      remainingMs,
      targetEndTime: status === 'running' ? targetEndTime : null,
      cycleCount,
      completedToday,
      lastSessionDate,
    },
    config,
    now,
  );
}

export function loadState(now: number = Date.now()): FocusOSState {
  const fallback = createDefaultState(new Date(now));
  try {
    const rawText = localStorage.getItem(STORAGE_KEY);
    if (!rawText) return fallback;
    const parsed: unknown = JSON.parse(rawText);
    if (!isRecord(parsed) || parsed.version !== 1) return fallback;

    const theme: ThemeMode =
      typeof parsed.theme === 'string' && VALID_THEMES.has(parsed.theme as ThemeMode)
        ? (parsed.theme as ThemeMode)
        : 'dark';
    const darkTheme: DarkThemePreset =
      typeof parsed.darkTheme === 'string' &&
      VALID_DARK_THEMES.has(parsed.darkTheme as DarkThemePreset)
        ? (parsed.darkTheme as DarkThemePreset)
        : 'obsidian';
    const lightTheme: LightThemePreset =
      typeof parsed.lightTheme === 'string' &&
      VALID_LIGHT_THEMES.has(parsed.lightTheme as LightThemePreset)
        ? (parsed.lightTheme as LightThemePreset)
        : 'paper';
    const pomodoroConfig = sanitizeConfig(parsed.pomodoroConfig);
    const tasks = sanitizeTasks(parsed.tasks, now);
    const exams = sanitizeExams(parsed.exams);
    const goals = sanitizeGoals(parsed.goals);

    const candidatePin = typeof parsed.pinnedTaskId === 'string' ? parsed.pinnedTaskId : null;
    const pinnedTaskId =
      candidatePin && tasks.some((t) => t.id === candidatePin && !t.completed)
        ? candidatePin
        : null;

    const pomodoroSession = sanitizeSession(parsed.pomodoroSession, pomodoroConfig, now);
    const roadmapProgress = sanitizeRoadmapProgress(parsed.roadmapProgress);
    const customRoadmaps = sanitizeCustomRoadmaps(parsed.customRoadmaps);
    const overviewLayout = sanitizeOverviewLayout(parsed.overviewLayout);

    return {
      version: 1,
      theme,
      darkTheme,
      lightTheme,
      tasks,
      exams,
      goals,
      pinnedTaskId,
      pomodoroConfig,
      pomodoroSession,
      roadmapProgress,
      customRoadmaps,
      overviewLayout,
    };
  } catch {
    return fallback;
  }
}

export function saveState(state: FocusOSState): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function createExampleState(now: Date = new Date()): FocusOSState {
  const ts = now.getTime();
  const pomodoroConfig: PomodoroConfig = { ...DEFAULT_POMODORO_CONFIG };

  const tasks: Task[] = [
    {
      id: 'ex-task-1',
      title: 'Review OS virtual memory & paging notes',
      priority: 'high',
      completed: false,
      createdAt: ts - 3_600_000 * 5,
    },
    {
      id: 'ex-task-2',
      title: 'Finish linear algebra problem set 6',
      priority: 'high',
      completed: false,
      createdAt: ts - 3_600_000 * 4,
    },
    {
      id: 'ex-task-3',
      title: 'Outline distributed systems lab report',
      priority: 'medium',
      completed: false,
      createdAt: ts - 3_600_000 * 3,
    },
    {
      id: 'ex-task-4',
      title: 'Clean up lecture flashcard deck',
      priority: 'low',
      completed: false,
      createdAt: ts - 3_600_000 * 2,
    },
    {
      id: 'ex-task-5',
      title: 'Submit weekly seminar reading response',
      priority: 'medium',
      completed: true,
      createdAt: ts - 3_600_000 * 24,
    },
  ];

  const exams: Exam[] = [
    {
      id: 'ex-exam-1',
      subject: 'Operating Systems Midterm',
      date: offsetDateKey(now, 1),
      notes: 'Ch. 1-6, scheduling & virtual memory',
      archived: false,
    },
    {
      id: 'ex-exam-2',
      subject: 'Linear Algebra Quiz',
      date: offsetDateKey(now, 3),
      notes: 'Eigenvalues, orthogonality, SVD intro',
      archived: false,
    },
    {
      id: 'ex-exam-3',
      subject: 'Computer Networks Lab Practical',
      date: offsetDateKey(now, 5),
      notes: 'TCP congestion control & DNS trace',
      archived: false,
    },
    {
      id: 'ex-exam-4',
      subject: 'Algorithms Final',
      date: offsetDateKey(now, 14),
      notes: 'Dynamic programming & graph flows',
      archived: false,
    },
    {
      id: 'ex-exam-5',
      subject: 'Discrete Math Diagnostic',
      date: offsetDateKey(now, -2),
      notes: 'Completed — review proofs feedback',
      archived: false,
    },
  ];

  const goals: Goal[] = [
    {
      id: 'ex-goal-1',
      title: 'Master dynamic programming patterns',
      description: 'Solve 20 core DP problems with clean write-ups',
      status: 'active',
      progress: 50,
      targetDate: offsetDateKey(now, 14),
    },
    {
      id: 'ex-goal-2',
      title: 'Build SQLite toy storage engine',
      description: 'B-tree page layout and basic WAL recovery',
      status: 'active',
      progress: 25,
      targetDate: offsetDateKey(now, 30),
    },
    {
      id: 'ex-goal-3',
      title: 'Read Designing Data-Intensive Applications',
      description: 'Complete chapters 5 through 9 with summaries',
      status: 'up_next',
      progress: 0,
      targetDate: offsetDateKey(now, 45),
    },
    {
      id: 'ex-goal-4',
      title: 'Complete semester Git workflow guide',
      description: 'Document team branching and review checklist',
      status: 'completed',
      progress: 100,
      targetDate: offsetDateKey(now, -3),
      completedAt: ts - 86_400_000 * 3,
    },
  ];

  return {
    version: 1,
    theme: 'dark',
    darkTheme: 'obsidian',
    lightTheme: 'paper',
    tasks,
    exams,
    goals,
    pinnedTaskId: 'ex-task-1',
    pomodoroConfig,
    pomodoroSession: {
      mode: 'focus',
      status: 'idle',
      remainingMs: getDurationMs('focus', pomodoroConfig),
      targetEndTime: null,
      cycleCount: 1,
      completedToday: 2,
      lastSessionDate: getLocalDateKey(now),
    },
    roadmapProgress: {},
    customRoadmaps: [],
    overviewLayout: cloneDefaultOverviewLayout(),
  };
}
