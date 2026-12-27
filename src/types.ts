export type Priority = 'low' | 'medium' | 'high';
export type GoalStatus = 'active' | 'up_next' | 'completed';
export type PomodoroMode = 'focus' | 'short_break' | 'long_break';
export type ThemeMode = 'dark' | 'light';
export type DarkThemePreset = 'obsidian' | 'graphite' | 'oled' | 'mineral';
export type LightThemePreset = 'paper' | 'alabaster' | 'sage' | 'concrete';
export type AppView = 'overview' | 'tasks' | 'exams' | 'goals' | 'roadmaps' | 'timer';
export type RoadmapNodeStatus = 'learning' | 'done' | 'skip';
export type OverviewTileId = 'tasks' | 'exams' | 'goals';

export interface TileRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface OverviewLayout {
  tiles: Record<OverviewTileId, TileRect>;
  railWidth: number;
}

export interface CustomRoadmapTopic {
  id: string;
  label: string;
}

export interface CustomRoadmapMilestone {
  id: string;
  title: string;
  phase?: string;
  left: CustomRoadmapTopic[];
  right: CustomRoadmapTopic[];
}

export interface CustomRoadmap {
  id: string;
  title: string;
  subtitle?: string;
  milestones: CustomRoadmapMilestone[];
}

export interface Task {
  id: string;
  title: string;
  priority: Priority;
  completed: boolean;
  createdAt: number;
  dueDate?: string; // YYYY-MM-DD local
  notes?: string;
}

export interface Exam {
  id: string;
  subject: string;
  date: string; // YYYY-MM-DD local
  notes?: string;
  archived: boolean;
}

export interface Goal {
  id: string;
  title: string;
  description?: string;
  status: GoalStatus;
  progress: number; // 0-100 integer
  targetDate?: string; // YYYY-MM-DD local
  completedAt?: number;
}

export interface PomodoroConfig {
  focusMin: number;
  shortBreakMin: number;
  longBreakMin: number;
  autoStartBreaks: boolean;
  soundEnabled: boolean;
}

export interface PomodoroSessionState {
  mode: PomodoroMode;
  status: 'idle' | 'running' | 'paused';
  remainingMs: number;
  targetEndTime: number | null;
  cycleCount: number; // 0..3 completed focus sessions in current 4-session cycle
  completedToday: number;
  lastSessionDate: string; // local YYYY-MM-DD
}

export interface FocusOSState {
  version: 1;
  theme: ThemeMode;
  darkTheme: DarkThemePreset;
  lightTheme: LightThemePreset;
  tasks: Task[];
  exams: Exam[];
  goals: Goal[];
  pinnedTaskId: string | null;
  pomodoroConfig: PomodoroConfig;
  pomodoroSession: PomodoroSessionState;
  roadmapProgress: Record<string, RoadmapNodeStatus>;
  customRoadmaps: CustomRoadmap[];
  overviewLayout: OverviewLayout;
}
