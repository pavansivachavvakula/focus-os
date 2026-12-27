import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  CustomRoadmap,
  CustomRoadmapMilestone,
  DarkThemePreset,
  Exam,
  FocusOSState,
  Goal,
  GoalStatus,
  LightThemePreset,
  OverviewLayout,
  OverviewTileId,
  PomodoroConfig,
  PomodoroMode,
  Priority,
  RoadmapNodeStatus,
  Task,
  ThemeMode,
  TileRect,
} from '../types';
import { parseLocalDate } from '../lib/date';
import {
  clampRailWidth,
  cloneDefaultOverviewLayout,
  isDefaultOverviewLayout,
  sanitizeOverviewLayout,
} from '../lib/layout';
import {
  completeCurrentPhase,
  getDurationMs,
  pauseTimer,
  resetTimer,
  startTimer,
  switchMode,
  syncMidnight as syncSessionMidnight,
} from '../lib/pomodoro';
import {
  clampGoalProgress,
  clampPomodoroMinutes,
  createExampleState,
  loadState,
  saveState,
} from '../lib/storage';

export type FocusAction =
  | { type: 'SET_THEME'; theme: ThemeMode }
  | { type: 'SET_DARK_THEME'; darkTheme: DarkThemePreset }
  | { type: 'SET_LIGHT_THEME'; lightTheme: LightThemePreset }
  | { type: 'TOGGLE_THEME' }
  | { type: 'LOAD_EXAMPLE_DATA'; now?: number }
  | {
      type: 'ADD_TASK';
      title: string;
      priority: Priority;
      dueDate?: string;
      notes?: string;
      id?: string;
      createdAt?: number;
    }
  | {
      type: 'UPDATE_TASK';
      id: string;
      title: string;
      priority: Priority;
      dueDate?: string;
      notes?: string;
    }
  | { type: 'TOGGLE_TASK'; id: string }
  | { type: 'UPDATE_TASK_TITLE'; id: string; title: string }
  | { type: 'UPDATE_TASK_PRIORITY'; id: string; priority: Priority }
  | { type: 'REORDER_TASK'; sourceId: string; targetId: string; targetPriority?: Priority }
  | { type: 'RESTORE_SNAPSHOT'; snapshot: FocusOSState }
  | { type: 'DELETE_TASK'; id: string }
  | { type: 'CLEAR_COMPLETED_TASKS' }
  | { type: 'PIN_TASK'; id: string | null }
  | { type: 'ADD_EXAM'; subject: string; date: string; notes?: string; id?: string }
  | { type: 'UPDATE_EXAM'; id: string; subject: string; date: string; notes?: string }
  | { type: 'TOGGLE_ARCHIVE_EXAM'; id: string }
  | { type: 'DELETE_EXAM'; id: string }
  | {
      type: 'ADD_GOAL';
      title: string;
      description?: string;
      status: GoalStatus;
      targetDate?: string;
      id?: string;
      now?: number;
    }
  | { type: 'UPDATE_GOAL'; id: string; title: string; description?: string; targetDate?: string }
  | { type: 'SET_GOAL_PROGRESS'; id: string; progress: number }
  | { type: 'SET_GOAL_STATUS'; id: string; status: GoalStatus; now?: number }
  | { type: 'DELETE_GOAL'; id: string }
  | { type: 'UPDATE_POMODORO_CONFIG'; patch: Partial<PomodoroConfig> }
  | { type: 'SET_POMODORO_MODE'; mode: PomodoroMode }
  | { type: 'START_POMODORO'; now?: number }
  | { type: 'PAUSE_POMODORO'; now?: number }
  | { type: 'RESET_POMODORO' }
  | { type: 'SKIP_POMODORO'; now?: number }
  | { type: 'COMPLETE_POMODORO'; now?: number }
  | { type: 'SYNC_MIDNIGHT'; now?: number }
  | { type: 'SET_ROADMAP_NODE_STATUS'; nodeId: string; status: RoadmapNodeStatus | null }
  | { type: 'RESET_ROADMAP_PROGRESS'; nodeIds: string[] }
  | { type: 'ADD_CUSTOM_ROADMAP'; title: string; subtitle?: string; id?: string }
  | {
      type: 'ADD_CUSTOM_ROADMAP_MILESTONE';
      roadmapId: string;
      title: string;
      phase?: string;
      leftLabels: string[];
      rightLabels: string[];
    }
  | { type: 'DELETE_CUSTOM_ROADMAP'; roadmapId: string }
  | { type: 'DELETE_CUSTOM_ROADMAP_MILESTONE'; roadmapId: string; milestoneId: string }
  | { type: 'SET_OVERVIEW_TILES'; tiles: Record<OverviewTileId, TileRect> }
  | { type: 'SET_RAIL_WIDTH'; railWidth: number }
  | { type: 'SET_OVERVIEW_LAYOUT'; layout: OverviewLayout }
  | { type: 'RESET_OVERVIEW_LAYOUT' };

function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function normalizeOptionalText(value: string | undefined): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function normalizeOptionalDate(value: string | undefined): string | undefined {
  if (typeof value !== 'string') return undefined;
  return parseLocalDate(value) ? value : undefined;
}

export function focusReducer(state: FocusOSState, action: FocusAction): FocusOSState {
  switch (action.type) {
    case 'SET_THEME':
      return state.theme === action.theme ? state : { ...state, theme: action.theme };

    case 'SET_DARK_THEME':
      return state.theme === 'dark' && state.darkTheme === action.darkTheme
        ? state
        : { ...state, theme: 'dark', darkTheme: action.darkTheme };

    case 'SET_LIGHT_THEME':
      return state.theme === 'light' && state.lightTheme === action.lightTheme
        ? state
        : { ...state, theme: 'light', lightTheme: action.lightTheme };

    case 'TOGGLE_THEME':
      return { ...state, theme: state.theme === 'dark' ? 'light' : 'dark' };

    case 'LOAD_EXAMPLE_DATA': {
      const example = createExampleState(new Date(action.now ?? Date.now()));
      return {
        ...example,
        theme: state.theme,
        darkTheme: state.darkTheme,
        lightTheme: state.lightTheme,
        roadmapProgress: state.roadmapProgress,
        customRoadmaps: state.customRoadmaps,
        overviewLayout: state.overviewLayout,
      };
    }

    case 'ADD_TASK': {
      const title = action.title.trim();
      if (!title) return state;
      const dueDate = normalizeOptionalDate(action.dueDate);
      const notes = normalizeOptionalText(action.notes);
      const task: Task = {
        id: action.id ?? createId(),
        title,
        priority: action.priority,
        completed: false,
        createdAt: action.createdAt ?? Date.now(),
        ...(dueDate !== undefined ? { dueDate } : {}),
        ...(notes !== undefined ? { notes } : {}),
      };
      return { ...state, tasks: [task, ...state.tasks] };
    }

    case 'UPDATE_TASK': {
      const title = action.title.trim();
      if (!title) return state;
      const dueDate = normalizeOptionalDate(action.dueDate);
      const notes = normalizeOptionalText(action.notes);
      let found = false;
      const tasks = state.tasks.map((task) => {
        if (task.id !== action.id) return task;
        found = true;
        const next: Task = {
          id: task.id,
          title,
          priority: action.priority,
          completed: task.completed,
          createdAt: task.createdAt,
        };
        if (dueDate !== undefined) next.dueDate = dueDate;
        if (notes !== undefined) next.notes = notes;
        return next;
      });
      return found ? { ...state, tasks } : state;
    }

    case 'TOGGLE_TASK': {
      let found = false;
      let becameCompleted = false;
      const tasks = state.tasks.map((task) => {
        if (task.id !== action.id) return task;
        found = true;
        becameCompleted = !task.completed;
        return { ...task, completed: becameCompleted };
      });
      if (!found) return state;
      const pinnedTaskId =
        becameCompleted && state.pinnedTaskId === action.id ? null : state.pinnedTaskId;
      return { ...state, tasks, pinnedTaskId };
    }

    case 'UPDATE_TASK_TITLE': {
      const title = action.title.trim();
      if (!title) return state;
      let found = false;
      const tasks = state.tasks.map((task) => {
        if (task.id !== action.id) return task;
        found = true;
        return { ...task, title };
      });
      return found ? { ...state, tasks } : state;
    }

    case 'UPDATE_TASK_PRIORITY': {
      let found = false;
      let changed = false;
      const tasks = state.tasks.map((task) => {
        if (task.id !== action.id) return task;
        found = true;
        if (task.priority === action.priority) return task;
        changed = true;
        return { ...task, priority: action.priority };
      });
      return found && changed ? { ...state, tasks } : state;
    }

    case 'REORDER_TASK': {
      const sourceIndex = state.tasks.findIndex((task) => task.id === action.sourceId);
      const targetIndex = state.tasks.findIndex((task) => task.id === action.targetId);
      if (sourceIndex === -1 || targetIndex === -1) return state;
      const sourceTask = state.tasks[sourceIndex];
      if (!sourceTask) return state;
      const nextPriority = action.targetPriority ?? sourceTask.priority;
      if (action.sourceId === action.targetId && sourceTask.priority === nextPriority) {
        return state;
      }
      const nextTasks = [...state.tasks];
      nextTasks.splice(sourceIndex, 1);
      const updatedTask: Task =
        nextPriority !== sourceTask.priority
          ? { ...sourceTask, priority: nextPriority }
          : sourceTask;
      const insertIndex = sourceIndex < targetIndex ? targetIndex : targetIndex;
      nextTasks.splice(insertIndex, 0, updatedTask);
      return { ...state, tasks: nextTasks };
    }

    case 'RESTORE_SNAPSHOT':
      return {
        ...action.snapshot,
        theme: state.theme,
        darkTheme: state.darkTheme,
        lightTheme: state.lightTheme,
        overviewLayout: state.overviewLayout,
      };

    case 'DELETE_TASK': {
      const tasks = state.tasks.filter((task) => task.id !== action.id);
      if (tasks.length === state.tasks.length) return state;
      const pinnedTaskId = state.pinnedTaskId === action.id ? null : state.pinnedTaskId;
      return { ...state, tasks, pinnedTaskId };
    }

    case 'CLEAR_COMPLETED_TASKS': {
      const tasks = state.tasks.filter((task) => !task.completed);
      if (tasks.length === state.tasks.length) return state;
      const pinnedStillActive =
        state.pinnedTaskId !== null && tasks.some((task) => task.id === state.pinnedTaskId);
      return {
        ...state,
        tasks,
        pinnedTaskId: pinnedStillActive ? state.pinnedTaskId : null,
      };
    }

    case 'PIN_TASK': {
      if (action.id === null) {
        return state.pinnedTaskId === null ? state : { ...state, pinnedTaskId: null };
      }
      const canPin = state.tasks.some((task) => task.id === action.id && !task.completed);
      if (!canPin || state.pinnedTaskId === action.id) return state;
      return { ...state, pinnedTaskId: action.id };
    }

    case 'ADD_EXAM': {
      const subject = action.subject.trim();
      if (!subject || !parseLocalDate(action.date)) return state;
      const notes = normalizeOptionalText(action.notes);
      const exam: Exam = {
        id: action.id ?? createId(),
        subject,
        date: action.date,
        archived: false,
      };
      if (notes !== undefined) exam.notes = notes;
      return { ...state, exams: [...state.exams, exam] };
    }

    case 'UPDATE_EXAM': {
      const subject = action.subject.trim();
      if (!subject || !parseLocalDate(action.date)) return state;
      const notes = normalizeOptionalText(action.notes);
      let found = false;
      const exams = state.exams.map((exam) => {
        if (exam.id !== action.id) return exam;
        found = true;
        const next: Exam = {
          id: exam.id,
          subject,
          date: action.date,
          archived: exam.archived,
        };
        if (notes !== undefined) next.notes = notes;
        return next;
      });
      return found ? { ...state, exams } : state;
    }

    case 'TOGGLE_ARCHIVE_EXAM': {
      let found = false;
      const exams = state.exams.map((exam) => {
        if (exam.id !== action.id) return exam;
        found = true;
        return { ...exam, archived: !exam.archived };
      });
      return found ? { ...state, exams } : state;
    }

    case 'DELETE_EXAM': {
      const exams = state.exams.filter((exam) => exam.id !== action.id);
      return exams.length === state.exams.length ? state : { ...state, exams };
    }

    case 'ADD_GOAL': {
      const title = action.title.trim();
      if (!title) return state;
      const description = normalizeOptionalText(action.description);
      const targetDate = normalizeOptionalDate(action.targetDate);
      const goal: Goal = {
        id: action.id ?? createId(),
        title,
        status: action.status,
        progress: action.status === 'completed' ? 100 : 0,
      };
      if (description !== undefined) goal.description = description;
      if (targetDate !== undefined) goal.targetDate = targetDate;
      if (action.status === 'completed') goal.completedAt = action.now ?? Date.now();
      return { ...state, goals: [...state.goals, goal] };
    }

    case 'UPDATE_GOAL': {
      const title = action.title.trim();
      if (!title) return state;
      const description = normalizeOptionalText(action.description);
      const targetDate = normalizeOptionalDate(action.targetDate);
      let found = false;
      const goals = state.goals.map((goal) => {
        if (goal.id !== action.id) return goal;
        found = true;
        const next: Goal = {
          id: goal.id,
          title,
          status: goal.status,
          progress: goal.progress,
        };
        if (description !== undefined) next.description = description;
        if (targetDate !== undefined) next.targetDate = targetDate;
        if (goal.completedAt !== undefined) next.completedAt = goal.completedAt;
        return next;
      });
      return found ? { ...state, goals } : state;
    }

    case 'SET_GOAL_PROGRESS': {
      let found = false;
      const progress = clampGoalProgress(action.progress);
      const goals = state.goals.map((goal) => {
        if (goal.id !== action.id) return goal;
        found = true;
        return { ...goal, progress };
      });
      return found ? { ...state, goals } : state;
    }

    case 'SET_GOAL_STATUS': {
      let found = false;
      const goals = state.goals.map((goal) => {
        if (goal.id !== action.id) return goal;
        found = true;
        if (action.status === 'completed') {
          return {
            ...goal,
            status: 'completed' as const,
            progress: 100,
            completedAt: action.now ?? Date.now(),
          };
        }
        const next: Goal = {
          id: goal.id,
          title: goal.title,
          status: action.status,
          progress: goal.progress,
        };
        if (goal.description !== undefined) next.description = goal.description;
        if (goal.targetDate !== undefined) next.targetDate = goal.targetDate;
        return next;
      });
      return found ? { ...state, goals } : state;
    }

    case 'DELETE_GOAL': {
      const goals = state.goals.filter((goal) => goal.id !== action.id);
      return goals.length === state.goals.length ? state : { ...state, goals };
    }

    case 'UPDATE_POMODORO_CONFIG': {
      const prev = state.pomodoroConfig;
      const pomodoroConfig: PomodoroConfig = {
        focusMin:
          action.patch.focusMin !== undefined
            ? clampPomodoroMinutes(action.patch.focusMin, prev.focusMin)
            : prev.focusMin,
        shortBreakMin:
          action.patch.shortBreakMin !== undefined
            ? clampPomodoroMinutes(action.patch.shortBreakMin, prev.shortBreakMin)
            : prev.shortBreakMin,
        longBreakMin:
          action.patch.longBreakMin !== undefined
            ? clampPomodoroMinutes(action.patch.longBreakMin, prev.longBreakMin)
            : prev.longBreakMin,
        autoStartBreaks:
          action.patch.autoStartBreaks !== undefined
            ? Boolean(action.patch.autoStartBreaks)
            : prev.autoStartBreaks,
        soundEnabled:
          action.patch.soundEnabled !== undefined
            ? Boolean(action.patch.soundEnabled)
            : prev.soundEnabled,
      };

      const prevModeDuration = getDurationMs(state.pomodoroSession.mode, prev);
      const nextModeDuration = getDurationMs(state.pomodoroSession.mode, pomodoroConfig);
      const pomodoroSession =
        state.pomodoroSession.status === 'idle' && prevModeDuration !== nextModeDuration
          ? { ...state.pomodoroSession, remainingMs: nextModeDuration }
          : state.pomodoroSession;

      return { ...state, pomodoroConfig, pomodoroSession };
    }

    case 'SET_POMODORO_MODE':
      return {
        ...state,
        pomodoroSession: switchMode(state.pomodoroSession, action.mode, state.pomodoroConfig),
      };

    case 'START_POMODORO':
      return {
        ...state,
        pomodoroSession: startTimer(state.pomodoroSession, action.now ?? Date.now()),
      };

    case 'PAUSE_POMODORO':
      return {
        ...state,
        pomodoroSession: pauseTimer(state.pomodoroSession, action.now ?? Date.now()),
      };

    case 'RESET_POMODORO':
      return {
        ...state,
        pomodoroSession: resetTimer(state.pomodoroSession, state.pomodoroConfig),
      };

    case 'SKIP_POMODORO':
      return {
        ...state,
        pomodoroSession: completeCurrentPhase(
          state.pomodoroSession,
          state.pomodoroConfig,
          action.now ?? Date.now(),
          true,
        ),
      };

    case 'COMPLETE_POMODORO':
      return {
        ...state,
        pomodoroSession: completeCurrentPhase(
          state.pomodoroSession,
          state.pomodoroConfig,
          action.now ?? Date.now(),
          false,
        ),
      };

    case 'SYNC_MIDNIGHT': {
      const nextSession = syncSessionMidnight(state.pomodoroSession, action.now ?? Date.now());
      return nextSession === state.pomodoroSession
        ? state
        : { ...state, pomodoroSession: nextSession };
    }

    case 'SET_ROADMAP_NODE_STATUS': {
      const nodeId = action.nodeId.trim();
      if (!nodeId) return state;
      const current = state.roadmapProgress[nodeId];
      if (action.status === null) {
        if (current === undefined) return state;
        const nextProgress = { ...state.roadmapProgress };
        delete nextProgress[nodeId];
        return { ...state, roadmapProgress: nextProgress };
      }
      if (current === action.status) return state;
      return {
        ...state,
        roadmapProgress: { ...state.roadmapProgress, [nodeId]: action.status },
      };
    }

    case 'RESET_ROADMAP_PROGRESS': {
      if (action.nodeIds.length === 0) return state;
      let changed = false;
      const nextProgress = { ...state.roadmapProgress };
      for (const id of action.nodeIds) {
        if (nextProgress[id] !== undefined) {
          delete nextProgress[id];
          changed = true;
        }
      }
      return changed ? { ...state, roadmapProgress: nextProgress } : state;
    }

    case 'ADD_CUSTOM_ROADMAP': {
      const title = action.title.trim();
      if (!title) return state;
      const subtitle = normalizeOptionalText(action.subtitle);
      const roadmap: CustomRoadmap = {
        id: action.id ?? `rm-${createId()}`,
        title,
        ...(subtitle !== undefined ? { subtitle } : {}),
        milestones: [],
      };
      return { ...state, customRoadmaps: [...state.customRoadmaps, roadmap] };
    }

    case 'ADD_CUSTOM_ROADMAP_MILESTONE': {
      const title = action.title.trim();
      if (!title) return state;
      const phase = normalizeOptionalText(action.phase);
      const mId = `m-${createId()}`;
      const cleanLabels = (labels: string[], side: 'l' | 'r') =>
        labels
          .map((l) => l.trim())
          .filter((l) => l.length > 0)
          .map((label, idx) => ({ id: `${mId}-${side}-${idx}`, label }));
      const milestone: CustomRoadmapMilestone = {
        id: mId,
        title,
        ...(phase !== undefined ? { phase } : {}),
        left: cleanLabels(action.leftLabels, 'l'),
        right: cleanLabels(action.rightLabels, 'r'),
      };
      let found = false;
      const customRoadmaps = state.customRoadmaps.map((rm) => {
        if (rm.id !== action.roadmapId) return rm;
        found = true;
        return { ...rm, milestones: [...rm.milestones, milestone] };
      });
      return found ? { ...state, customRoadmaps } : state;
    }

    case 'DELETE_CUSTOM_ROADMAP': {
      const target = state.customRoadmaps.find((rm) => rm.id === action.roadmapId);
      if (!target) return state;
      const nextProgress = { ...state.roadmapProgress };
      for (const m of target.milestones) {
        delete nextProgress[m.id];
        for (const t of m.left) delete nextProgress[t.id];
        for (const t of m.right) delete nextProgress[t.id];
      }
      return {
        ...state,
        customRoadmaps: state.customRoadmaps.filter((rm) => rm.id !== action.roadmapId),
        roadmapProgress: nextProgress,
      };
    }

    case 'DELETE_CUSTOM_ROADMAP_MILESTONE': {
      let found = false;
      const nextProgress = { ...state.roadmapProgress };
      const customRoadmaps = state.customRoadmaps.map((rm) => {
        if (rm.id !== action.roadmapId) return rm;
        const target = rm.milestones.find((m) => m.id === action.milestoneId);
        if (!target) return rm;
        found = true;
        delete nextProgress[target.id];
        for (const t of target.left) delete nextProgress[t.id];
        for (const t of target.right) delete nextProgress[t.id];
        return {
          ...rm,
          milestones: rm.milestones.filter((m) => m.id !== action.milestoneId),
        };
      });
      return found ? { ...state, customRoadmaps, roadmapProgress: nextProgress } : state;
    }

    case 'SET_OVERVIEW_TILES': {
      const overviewLayout = sanitizeOverviewLayout({
        tiles: action.tiles,
        railWidth: state.overviewLayout.railWidth,
      });
      return { ...state, overviewLayout };
    }

    case 'SET_RAIL_WIDTH': {
      const railWidth = clampRailWidth(action.railWidth);
      if (railWidth === state.overviewLayout.railWidth) return state;
      return { ...state, overviewLayout: { ...state.overviewLayout, railWidth } };
    }

    case 'SET_OVERVIEW_LAYOUT': {
      const overviewLayout = sanitizeOverviewLayout(action.layout);
      return { ...state, overviewLayout };
    }

    case 'RESET_OVERVIEW_LAYOUT':
      if (isDefaultOverviewLayout(state.overviewLayout)) return state;
      return { ...state, overviewLayout: cloneDefaultOverviewLayout() };
  }
}

export interface UndoEntry {
  id: number;
  label: string;
  snapshot: FocusOSState;
}

export function useFocusStore() {
  const [state, setState] = useState<FocusOSState>(() => loadState());
  const [storageWarning, setStorageWarning] = useState(false);
  const [undoEntry, setUndoEntry] = useState<UndoEntry | null>(null);
  const stateRef = useRef<FocusOSState>(state);
  const undoIdRef = useRef(0);
  stateRef.current = state;

  useEffect(() => {
    const darkCanvas: Record<DarkThemePreset, string> = {
      obsidian: '#09090B',
      graphite: '#0E0D0C',
      oled: '#000000',
      mineral: '#121315',
    };
    const lightCanvas: Record<LightThemePreset, string> = {
      paper: '#FAFAFA',
      alabaster: '#F6F4EF',
      sage: '#F3F5F3',
      concrete: '#EAECEF',
    };
    document.documentElement.dataset.theme = state.theme;
    document.documentElement.dataset.darkTheme = state.darkTheme;
    document.documentElement.dataset.lightTheme = state.lightTheme;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute(
        'content',
        state.theme === 'light' ? lightCanvas[state.lightTheme] : darkCanvas[state.darkTheme],
      );
    }
  }, [state.theme, state.darkTheme, state.lightTheme]);

  const dispatch = useCallback((action: FocusAction, undoLabel?: string) => {
    const prev = stateRef.current;
    const next = focusReducer(prev, action);
    if (next === prev) return;
    if (undoLabel) {
      undoIdRef.current += 1;
      setUndoEntry({ id: undoIdRef.current, label: undoLabel, snapshot: prev });
    }
    stateRef.current = next;
    const saved = saveState(next);
    setStorageWarning(!saved);
    setState(next);
  }, []);

  const undoLastAction = useCallback(() => {
    setUndoEntry((current) => {
      if (!current) return null;
      dispatch({ type: 'RESTORE_SNAPSHOT', snapshot: current.snapshot });
      return null;
    });
  }, [dispatch]);

  const dismissUndo = useCallback(() => {
    setUndoEntry(null);
  }, []);

  const setTheme = useCallback(
    (theme: ThemeMode) => dispatch({ type: 'SET_THEME', theme }),
    [dispatch],
  );
  const setDarkTheme = useCallback(
    (darkTheme: DarkThemePreset) => dispatch({ type: 'SET_DARK_THEME', darkTheme }),
    [dispatch],
  );
  const setLightTheme = useCallback(
    (lightTheme: LightThemePreset) => dispatch({ type: 'SET_LIGHT_THEME', lightTheme }),
    [dispatch],
  );
  const toggleTheme = useCallback(() => dispatch({ type: 'TOGGLE_THEME' }), [dispatch]);
  const loadExampleData = useCallback(() => dispatch({ type: 'LOAD_EXAMPLE_DATA' }), [dispatch]);

  const addTask = useCallback(
    (title: string, priority: Priority, dueDate?: string, notes?: string) =>
      dispatch({ type: 'ADD_TASK', title, priority, dueDate, notes }),
    [dispatch],
  );
  const updateTask = useCallback(
    (
      id: string,
      patch: { title: string; priority: Priority; dueDate?: string; notes?: string },
    ) => dispatch({ type: 'UPDATE_TASK', id, ...patch }),
    [dispatch],
  );
  const toggleTask = useCallback((id: string) => dispatch({ type: 'TOGGLE_TASK', id }), [dispatch]);
  const updateTaskTitle = useCallback(
    (id: string, title: string) => dispatch({ type: 'UPDATE_TASK_TITLE', id, title }),
    [dispatch],
  );
  const updateTaskPriority = useCallback(
    (id: string, priority: Priority) => dispatch({ type: 'UPDATE_TASK_PRIORITY', id, priority }),
    [dispatch],
  );
  const reorderTask = useCallback(
    (sourceId: string, targetId: string, targetPriority?: Priority) =>
      dispatch({ type: 'REORDER_TASK', sourceId, targetId, targetPriority }),
    [dispatch],
  );
  const deleteTask = useCallback(
    (id: string) => dispatch({ type: 'DELETE_TASK', id }, 'Task deleted'),
    [dispatch],
  );
  const clearCompletedTasks = useCallback(
    () => dispatch({ type: 'CLEAR_COMPLETED_TASKS' }, 'Completed tasks cleared'),
    [dispatch],
  );
  const pinTask = useCallback((id: string | null) => dispatch({ type: 'PIN_TASK', id }), [dispatch]);

  const addExam = useCallback(
    (exam: { subject: string; date: string; notes?: string }) =>
      dispatch({ type: 'ADD_EXAM', ...exam }),
    [dispatch],
  );
  const updateExam = useCallback(
    (id: string, patch: { subject: string; date: string; notes?: string }) =>
      dispatch({ type: 'UPDATE_EXAM', id, ...patch }),
    [dispatch],
  );
  const toggleArchiveExam = useCallback(
    (id: string) => dispatch({ type: 'TOGGLE_ARCHIVE_EXAM', id }),
    [dispatch],
  );
  const deleteExam = useCallback(
    (id: string) => dispatch({ type: 'DELETE_EXAM', id }, 'Exam deleted'),
    [dispatch],
  );

  const addGoal = useCallback(
    (goal: { title: string; description?: string; status: GoalStatus; targetDate?: string }) =>
      dispatch({ type: 'ADD_GOAL', ...goal }),
    [dispatch],
  );
  const updateGoal = useCallback(
    (id: string, patch: { title: string; description?: string; targetDate?: string }) =>
      dispatch({ type: 'UPDATE_GOAL', id, ...patch }),
    [dispatch],
  );
  const setGoalProgress = useCallback(
    (id: string, progress: number) => dispatch({ type: 'SET_GOAL_PROGRESS', id, progress }),
    [dispatch],
  );
  const setGoalStatus = useCallback(
    (id: string, status: GoalStatus) => dispatch({ type: 'SET_GOAL_STATUS', id, status }),
    [dispatch],
  );
  const deleteGoal = useCallback(
    (id: string) => dispatch({ type: 'DELETE_GOAL', id }, 'Goal deleted'),
    [dispatch],
  );

  const updatePomodoroConfig = useCallback(
    (patch: Partial<PomodoroConfig>) => dispatch({ type: 'UPDATE_POMODORO_CONFIG', patch }),
    [dispatch],
  );
  const setPomodoroMode = useCallback(
    (mode: PomodoroMode) => dispatch({ type: 'SET_POMODORO_MODE', mode }),
    [dispatch],
  );
  const startPomodoro = useCallback(() => dispatch({ type: 'START_POMODORO' }), [dispatch]);
  const pausePomodoro = useCallback(() => dispatch({ type: 'PAUSE_POMODORO' }), [dispatch]);
  const resetPomodoro = useCallback(() => dispatch({ type: 'RESET_POMODORO' }), [dispatch]);
  const skipPomodoro = useCallback(() => dispatch({ type: 'SKIP_POMODORO' }), [dispatch]);
  const completePomodoro = useCallback(() => dispatch({ type: 'COMPLETE_POMODORO' }), [dispatch]);
  const syncMidnight = useCallback(() => dispatch({ type: 'SYNC_MIDNIGHT' }), [dispatch]);

  const setRoadmapNodeStatus = useCallback(
    (nodeId: string, status: RoadmapNodeStatus | null) =>
      dispatch({ type: 'SET_ROADMAP_NODE_STATUS', nodeId, status }),
    [dispatch],
  );
  const resetRoadmapProgress = useCallback(
    (nodeIds: string[]) => dispatch({ type: 'RESET_ROADMAP_PROGRESS', nodeIds }, 'Roadmap progress reset'),
    [dispatch],
  );
  const addCustomRoadmap = useCallback(
    (title: string, subtitle?: string): string => {
      const id = `rm-${createId()}`;
      dispatch({ type: 'ADD_CUSTOM_ROADMAP', title, subtitle, id });
      return id;
    },
    [dispatch],
  );
  const addCustomRoadmapMilestone = useCallback(
    (
      roadmapId: string,
      title: string,
      phase: string | undefined,
      leftLabels: string[],
      rightLabels: string[],
    ) =>
      dispatch({
        type: 'ADD_CUSTOM_ROADMAP_MILESTONE',
        roadmapId,
        title,
        phase,
        leftLabels,
        rightLabels,
      }),
    [dispatch],
  );
  const deleteCustomRoadmap = useCallback(
    (roadmapId: string) => dispatch({ type: 'DELETE_CUSTOM_ROADMAP', roadmapId }, 'Roadmap deleted'),
    [dispatch],
  );
  const deleteCustomRoadmapMilestone = useCallback(
    (roadmapId: string, milestoneId: string) =>
      dispatch({ type: 'DELETE_CUSTOM_ROADMAP_MILESTONE', roadmapId, milestoneId }),
    [dispatch],
  );

  const setOverviewTiles = useCallback(
    (tiles: Record<OverviewTileId, TileRect>) => dispatch({ type: 'SET_OVERVIEW_TILES', tiles }),
    [dispatch],
  );
  const setRailWidth = useCallback(
    (railWidth: number) => dispatch({ type: 'SET_RAIL_WIDTH', railWidth }),
    [dispatch],
  );
  const setOverviewLayout = useCallback(
    (layout: OverviewLayout) => dispatch({ type: 'SET_OVERVIEW_LAYOUT', layout }),
    [dispatch],
  );
  const resetOverviewLayout = useCallback(
    () => dispatch({ type: 'RESET_OVERVIEW_LAYOUT' }),
    [dispatch],
  );

  const isEmpty =
    state.tasks.length === 0 && state.exams.length === 0 && state.goals.length === 0;

  return {
    state,
    storageWarning,
    isEmpty,
    undoEntry,
    undoLastAction,
    dismissUndo,
    setTheme,
    setDarkTheme,
    setLightTheme,
    toggleTheme,
    loadExampleData,
    addTask,
    updateTask,
    toggleTask,
    updateTaskTitle,
    updateTaskPriority,
    reorderTask,
    deleteTask,
    clearCompletedTasks,
    pinTask,
    addExam,
    updateExam,
    toggleArchiveExam,
    deleteExam,
    addGoal,
    updateGoal,
    setGoalProgress,
    setGoalStatus,
    deleteGoal,
    updatePomodoroConfig,
    setPomodoroMode,
    startPomodoro,
    pausePomodoro,
    resetPomodoro,
    skipPomodoro,
    completePomodoro,
    syncMidnight,
    setRoadmapNodeStatus,
    resetRoadmapProgress,
    addCustomRoadmap,
    addCustomRoadmapMilestone,
    deleteCustomRoadmap,
    deleteCustomRoadmapMilestone,
    setOverviewTiles,
    setRailWidth,
    setOverviewLayout,
    resetOverviewLayout,
  };
}
