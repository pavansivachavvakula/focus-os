import { useCallback, useEffect, useRef, useState, type JSX } from 'react';
import { ArrowLeft } from 'lucide-react';
import { ExamsCard } from './components/ExamsCard';
import { GoalsCard } from './components/GoalsCard';
import { Header } from './components/Header';
import { PomodoroCard } from './components/PomodoroCard';
import { RoadmapsView } from './components/RoadmapsView';
import { TasksView } from './components/TasksView';
import { TodoCard } from './components/TodoCard';
import { gsap, useGSAP } from './lib/gsapSetup';
import { useFocusStore } from './store/useFocusStore';
import type { AppView } from './types';

function readViewFromHash(): AppView {
  if (typeof window === 'undefined') return 'overview';
  const raw = window.location.hash.replace(/^#\/?/, '').toLowerCase();
  if (
    raw === 'tasks' ||
    raw === 'exams' ||
    raw === 'goals' ||
    raw === 'roadmaps' ||
    raw === 'timer'
  ) {
    return raw;
  }
  return 'overview';
}

export function App(): JSX.Element {
  const {
    state,
    storageWarning,
    isEmpty,
    toggleTheme,
    loadExampleData,
    addTask,
    updateTask,
    toggleTask,
    updateTaskTitle,
    updateTaskPriority,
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
  } = useFocusStore();

  const [activeView, setActiveView] = useState<AppView>(() => readViewFromHash());
  const appRef = useRef<HTMLDivElement>(null);
  const pinnedTask = state.tasks.find((t) => t.id === state.pinnedTaskId && !t.completed) ?? null;

  useEffect(() => {
    const onHashChange = (): void => setActiveView(readViewFromHash());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const navigateTo = useCallback((view: AppView): void => {
    setActiveView(view);
    const nextHash = view === 'overview' ? '' : `#${view}`;
    if (window.location.hash !== nextHash) {
      window.history.pushState(null, '', nextHash || window.location.pathname + window.location.search);
    }
  }, []);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        gsap.from('.world-panel', {
          y: 12,
          autoAlpha: 0,
          duration: 0.36,
          stagger: 0.045,
          ease: 'focusEase',
          clearProps: 'transform,opacity,visibility',
        });
      });
      return () => mm.revert();
    },
    { scope: appRef, dependencies: [activeView] }
  );

  const headerProps = {
    theme: state.theme,
    activeView,
    onViewChange: navigateTo,
    onToggleTheme: toggleTheme,
    showLoadExample: isEmpty,
    onLoadExample: loadExampleData,
    storageWarning,
  };

  if (activeView === 'tasks') {
    return (
      <div
        ref={appRef}
        className="klein-draft-canvas min-h-dvh lg:h-dvh lg:overflow-hidden flex flex-col text-[var(--text-primary)]"
      >
        <Header {...headerProps} />
        <div className="world-panel flex-1 min-h-0 flex flex-col">
          <TasksView
            tasks={state.tasks}
            pinnedTaskId={state.pinnedTaskId}
            onBack={() => navigateTo('overview')}
            onAdd={addTask}
            onUpdate={updateTask}
            onToggle={toggleTask}
            onDelete={deleteTask}
            onClearCompleted={clearCompletedTasks}
            onPin={pinTask}
          />
        </div>
      </div>
    );
  }

  if (activeView === 'exams') {
    return (
      <div
        ref={appRef}
        className="klein-draft-canvas min-h-dvh lg:h-dvh lg:overflow-hidden flex flex-col text-[var(--text-primary)]"
      >
        <Header {...headerProps} />
        <main className="world-panel flex-1 min-h-0 w-full max-w-[960px] mx-auto p-3 sm:p-4 lg:p-6 pb-[max(1rem,env(safe-area-inset-bottom))] flex flex-col gap-3">
          <div className="shrink-0">
            <button
              type="button"
              onClick={() => navigateTo('overview')}
              className="btn-press h-8 sm:h-7 px-2.5 rounded-[var(--radius-ctrl)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:border-[var(--border-hover)] text-[12px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft size={13} strokeWidth={1.75} aria-hidden="true" />
              <span>Back to Overview</span>
            </button>
          </div>
          <div className="flex-1 min-h-[360px] flex flex-col">
            <ExamsCard
              exams={state.exams}
              onAdd={addExam}
              onUpdate={updateExam}
              onToggleArchive={toggleArchiveExam}
              onDelete={deleteExam}
            />
          </div>
        </main>
      </div>
    );
  }

  if (activeView === 'goals') {
    return (
      <div
        ref={appRef}
        className="klein-draft-canvas min-h-dvh lg:h-dvh lg:overflow-hidden flex flex-col text-[var(--text-primary)]"
      >
        <Header {...headerProps} />
        <main className="world-panel flex-1 min-h-0 w-full max-w-[960px] mx-auto p-3 sm:p-4 lg:p-6 pb-[max(1rem,env(safe-area-inset-bottom))] flex flex-col gap-3">
          <div className="shrink-0">
            <button
              type="button"
              onClick={() => navigateTo('overview')}
              className="btn-press h-8 sm:h-7 px-2.5 rounded-[var(--radius-ctrl)] border border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:border-[var(--border-hover)] text-[12px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft size={13} strokeWidth={1.75} aria-hidden="true" />
              <span>Back to Overview</span>
            </button>
          </div>
          <div className="flex-1 min-h-[360px] flex flex-col">
            <GoalsCard
              goals={state.goals}
              onAdd={addGoal}
              onUpdate={updateGoal}
              onSetProgress={setGoalProgress}
              onSetStatus={setGoalStatus}
              onDelete={deleteGoal}
            />
          </div>
        </main>
      </div>
    );
  }

  if (activeView === 'roadmaps') {
    return (
      <div
        ref={appRef}
        className="klein-draft-canvas min-h-dvh lg:h-dvh lg:overflow-hidden flex flex-col text-[var(--text-primary)]"
      >
        <Header {...headerProps} />
        <div className="world-panel flex-1 min-h-0 flex flex-col">
          <RoadmapsView
            progress={state.roadmapProgress}
            customRoadmaps={state.customRoadmaps}
            onBack={() => navigateTo('overview')}
            onSetNodeStatus={setRoadmapNodeStatus}
            onResetProgress={resetRoadmapProgress}
            onAddRoadmap={addCustomRoadmap}
            onAddMilestone={addCustomRoadmapMilestone}
            onDeleteRoadmap={deleteCustomRoadmap}
            onDeleteMilestone={deleteCustomRoadmapMilestone}
          />
        </div>
      </div>
    );
  }

  if (activeView === 'timer') {
    return (
      <div
        ref={appRef}
        className="klein-rail-grid min-h-dvh lg:h-dvh lg:overflow-hidden flex flex-col text-[var(--text-primary)]"
      >
        <Header {...headerProps} />
        <main className="world-panel flex-1 min-h-0 flex flex-col items-center justify-center p-3 sm:p-4 lg:p-6 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <div className="w-full max-w-[440px] flex flex-col gap-3 h-full max-h-[680px]">
            <div className="shrink-0">
              <button
                type="button"
                onClick={() => navigateTo('overview')}
                className="btn-press h-8 sm:h-7 px-2.5 rounded-[var(--radius-ctrl)] border border-white/25 bg-white/10 hover:bg-white/20 text-[12px] text-white inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft size={13} strokeWidth={1.75} aria-hidden="true" />
                <span>Back to Overview</span>
              </button>
            </div>
            <div className="flex-1 min-h-[420px] rounded-[var(--radius-card)] overflow-hidden border border-white/25">
              <PomodoroCard
                config={state.pomodoroConfig}
                session={state.pomodoroSession}
                pinnedTask={pinnedTask}
                onStart={startPomodoro}
                onPause={pausePomodoro}
                onReset={resetPomodoro}
                onSkip={skipPomodoro}
                onComplete={completePomodoro}
                onModeChange={setPomodoroMode}
                onConfigChange={updatePomodoroConfig}
                onCompletePinnedTask={toggleTask}
                onUnpinTask={() => pinTask(null)}
                onSyncMidnight={syncMidnight}
              />
            </div>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div
      ref={appRef}
      className="min-h-dvh lg:h-dvh lg:overflow-hidden flex flex-col lg:grid lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_372px] bg-[var(--bg-canvas)] text-[var(--text-primary)]"
    >
      <div className="klein-draft-canvas flex flex-col min-h-0">
        <Header {...headerProps} />

        <main className="flex-1 min-h-0 p-3 sm:p-4 lg:p-5 flex flex-col gap-3 sm:gap-4">
          <div className="world-panel flex-[1.12] min-h-[300px] lg:min-h-0 flex flex-col">
            <TodoCard
              tasks={state.tasks}
              pinnedTaskId={state.pinnedTaskId}
              onOpen={() => navigateTo('tasks')}
              onAdd={addTask}
              onToggle={toggleTask}
              onUpdateTitle={updateTaskTitle}
              onUpdatePriority={updateTaskPriority}
              onDelete={deleteTask}
              onClearCompleted={clearCompletedTasks}
              onPin={pinTask}
            />
          </div>

          <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="world-panel min-h-[240px] lg:min-h-0 flex flex-col">
              <ExamsCard
                exams={state.exams}
                onOpen={() => navigateTo('exams')}
                onAdd={addExam}
                onUpdate={updateExam}
                onToggleArchive={toggleArchiveExam}
                onDelete={deleteExam}
              />
            </div>

            <div className="world-panel min-h-[240px] lg:min-h-0 flex flex-col">
              <GoalsCard
                goals={state.goals}
                onOpen={() => navigateTo('goals')}
                onAdd={addGoal}
                onUpdate={updateGoal}
                onSetProgress={setGoalProgress}
                onSetStatus={setGoalStatus}
                onDelete={deleteGoal}
              />
            </div>
          </div>
        </main>
      </div>

      <aside className="world-panel min-h-[420px] lg:min-h-0 flex flex-col pb-[env(safe-area-inset-bottom)] lg:pb-0">
        <PomodoroCard
          config={state.pomodoroConfig}
          session={state.pomodoroSession}
          pinnedTask={pinnedTask}
          onOpen={() => navigateTo('timer')}
          onStart={startPomodoro}
          onPause={pausePomodoro}
          onReset={resetPomodoro}
          onSkip={skipPomodoro}
          onComplete={completePomodoro}
          onModeChange={setPomodoroMode}
          onConfigChange={updatePomodoroConfig}
          onCompletePinnedTask={toggleTask}
          onUnpinTask={() => pinTask(null)}
          onSyncMidnight={syncMidnight}
        />
      </aside>
    </div>
  );
}

export default App;
