import { useRef, useState, type JSX } from 'react';
import { DepartureBanner } from './components/DepartureBanner';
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
    setWorkspaceStyle,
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

  const [examComposerSignal, setExamComposerSignal] = useState(0);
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
    { dependencies: [state.workspaceStyle], scope: appRef }
  );

  const headerProps = {
    theme: state.theme,
    workspaceStyle: state.workspaceStyle,
    onWorkspaceStyleChange: setWorkspaceStyle,
    onToggleTheme: toggleTheme,
    showLoadExample: isEmpty,
    onLoadExample: loadExampleData,
    storageWarning,
  };

  if (state.workspaceStyle === 'klein') {
    return (
      <div
        ref={appRef}
        className="min-h-dvh lg:h-dvh lg:overflow-hidden flex flex-col lg:grid lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_372px] bg-[var(--bg-canvas)] text-[var(--text-primary)]"
      >
        <div className="klein-draft-canvas flex flex-col min-h-0">
          <Header {...headerProps} />

          <main className="flex-1 min-h-0 p-4 lg:p-5 flex flex-col gap-4">
            <div className="world-panel flex-[1.12] min-h-[300px] lg:min-h-0 flex flex-col">
              <TodoCard
                variant="klein"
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
                  variant="klein"
                  exams={state.exams}
                  openComposerSignal={examComposerSignal}
                  onAdd={addExam}
                  onUpdate={updateExam}
                  onToggleArchive={toggleArchiveExam}
                  onDelete={deleteExam}
                />
              </div>

              <div className="world-panel min-h-[240px] lg:min-h-0 flex flex-col">
                <GoalsCard
                  variant="klein"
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
            variant="klein"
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

  return (
    <div
      ref={appRef}
      className="min-h-dvh lg:h-dvh lg:overflow-hidden flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]"
    >
      <Header {...headerProps} />

      <div className="world-panel shrink-0">
        <DepartureBanner
          exams={state.exams}
          onQuickAddExam={() => setExamComposerSignal((n) => n + 1)}
        />
      </div>

      <main className="flex-1 min-h-0 w-full max-w-[1440px] mx-auto p-4 lg:px-5 lg:py-4 grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-3 flex flex-col gap-4 min-h-0">
          <div className="world-panel shrink-0">
            <PomodoroCard
              variant="departure"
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

          <div className="world-panel flex-1 min-h-[220px] lg:min-h-0 flex flex-col">
            <ExamsCard
              variant="departure"
              exams={state.exams}
              openComposerSignal={examComposerSignal}
              onAdd={addExam}
              onUpdate={updateExam}
              onToggleArchive={toggleArchiveExam}
              onDelete={deleteExam}
            />
          </div>
        </div>

        <div className="world-panel lg:col-span-5 min-h-[300px] lg:min-h-0 flex flex-col">
          <TodoCard
            variant="departure"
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

        <div className="world-panel lg:col-span-4 min-h-[260px] lg:min-h-0 flex flex-col">
          <GoalsCard
            variant="departure"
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

export default App;
