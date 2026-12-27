import { useRef, type JSX } from 'react';
import { ExamsCard } from './components/ExamsCard';
import { GoalsCard } from './components/GoalsCard';
import { Header } from './components/Header';
import { PomodoroCard } from './components/PomodoroCard';
import { TodoCard } from './components/TodoCard';
import { gsap, useGSAP } from './lib/gsapSetup';
import { useFocusStore } from './store/useFocusStore';

export function App(): JSX.Element {
  const {
    state,
    storageWarning,
    isEmpty,
    toggleTheme,
    loadExampleData,
    addTask,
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
  } = useFocusStore();

  const appRef = useRef<HTMLDivElement>(null);
  const pinnedTask = state.tasks.find((t) => t.id === state.pinnedTaskId && !t.completed) ?? null;

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        gsap.from('.world-panel', {
          y: 14,
          autoAlpha: 0,
          duration: 0.42,
          stagger: 0.055,
          ease: 'focusEase',
          clearProps: 'transform,opacity,visibility',
        });
      });
      return () => mm.revert();
    },
    { scope: appRef }
  );

  return (
    <div
      ref={appRef}
      className="min-h-dvh lg:h-dvh lg:overflow-hidden flex flex-col lg:grid lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_372px] bg-[var(--bg-canvas)] text-[var(--text-primary)]"
    >
      <div className="klein-draft-canvas flex flex-col min-h-0">
        <Header
          theme={state.theme}
          onToggleTheme={toggleTheme}
          showLoadExample={isEmpty}
          onLoadExample={loadExampleData}
          storageWarning={storageWarning}
        />

        <main className="flex-1 min-h-0 p-4 lg:p-5 flex flex-col gap-4">
          <div className="world-panel flex-[1.12] min-h-[300px] lg:min-h-0 flex flex-col">
            <TodoCard
              tasks={state.tasks}
              pinnedTaskId={state.pinnedTaskId}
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
                onAdd={addExam}
                onUpdate={updateExam}
                onToggleArchive={toggleArchiveExam}
                onDelete={deleteExam}
              />
            </div>

            <div className="world-panel min-h-[240px] lg:min-h-0 flex flex-col">
              <GoalsCard
                goals={state.goals}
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

      <aside className="world-panel min-h-[420px] lg:min-h-0 flex flex-col">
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
      </aside>
    </div>
  );
}

export default App;
