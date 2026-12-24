import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Tabs } from 'radix-ui';
import { BookOpen, Dumbbell, History, ListOrdered, Settings, Timer } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Toaster } from '@/components/ui/sonner';
import { useAppStatus } from '@/hooks/use-app-status';
import { useLibraryActions } from '@/hooks/use-library-actions';
import { useNotebook } from '@/hooks/use-notebook';
import { useRestTimer } from '@/hooks/use-rest-timer';
import { useRestore } from '@/hooks/use-restore';
import { useSyncStatus } from '@/hooks/use-sync-status';
import { useWorkoutActions } from '@/hooks/use-workout-actions';
import { downloadBackup, downloadSpreadsheet } from '@/lib/download';
import { allPlans, updateExercise, updateSavedSession, viewWorkout, type AppState, type Session } from '@/lib/workouts';
import { Brand } from './brand';
import { TimerDock } from './clock';
import { ConfirmDialog, discardQuestion, type Question } from './confirm-dialog';
import { MusclesSheet, NoteSheet } from './exercise-about';
import HistoryView from './history-view';
import { PageBar } from './kit';
import NotebookProblem from './notebook-problem';
import PlanSheets, { type PlanScreens } from './plan-sheets';
import QueueView from './queue-view';
import { SettingsSheet, TimerSheet } from './settings-sheet';
import TodayView from './today-view';
import WeightSettings from './weight-settings';
const ExercisePicker = lazy(() => import('./exercise-picker'));
const WorkoutPicker = lazy(() => import('./workout-picker'));
const ExerciseLibrary = lazy(() => import('./exercise-library'));
const SessionEditor = lazy(() => import('./session-editor'));
const MuscleVolume = lazy(() => import('./muscle-volume'));
const VersionsSheet = lazy(() => import('./versions-sheet'));

const TABS = [
  ['today', 'Today', Dumbbell],
  ['queue', 'Queue', ListOrdered],
  ['history', 'History', History],
  ['exercises', 'Exercises', BookOpen],
] as const;
type Tab = (typeof TABS)[number][0];

/** The signed-in or device-only app: four tabs, and the sheets that open over them. */
export default function WorkoutApp() {
  const notebook = useNotebook(),
    { state, commit } = notebook;
  const timer = useRestTimer(notebook),
    app = useAppStatus(notebook.settled),
    cloud = useSyncStatus();

  const [tab, setTab] = useState<Tab>('today'),
    [viewQueueId, setViewQueueId] = useState<string | null>(null),
    [question, ask] = useState<Question | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false),
    [timerOpen, setTimerOpen] = useState(false),
    [versionsOpen, setVersionsOpen] = useState(false),
    [volumeOpen, setVolumeOpen] = useState(false),
    [workoutPickerOpen, setWorkoutPickerOpen] = useState(false),
    [picker, setPicker] = useState<{ swapId?: string } | null>(null),
    [planScreens, setPlanScreens] = useState<PlanScreens>({}),
    [weightEntryId, setWeightEntryId] = useState<string | null>(null),
    [session, setSession] = useState<Session | null>(null),
    [about, setAbout] = useState<{ type: 'note' | 'muscles'; id: string } | null>(null);
  /** An exercise opened from today's workout, and how far down the workout to return to. */
  const [linked, setLinked] = useState<{ id: string; scroll: number } | null>(null),
    returnTo = useRef(0);

  const viewed = useMemo(() => (state ? viewWorkout(state, viewQueueId) : null), [state, viewQueueId]);
  useEffect(() => {
    if (!returnTo.current) window.scrollTo(0, 0);
  }, [tab]);
  const showTab = (next: Tab) => {
    setLinked(null);
    setTab(next);
  };
  const onToday = (queueId: string | null) => {
    setViewQueueId(queueId);
    showTab('today');
    window.scrollTo(0, 0);
  };
  const actions = useWorkoutActions({
    notebook,
    timer,
    ask,
    onToday,
    onSwap: entry => setPicker({ swapId: entry.id }),
  });
  const library = useLibraryActions(notebook, ask);
  const restore = useRestore(notebook, ask, () => {
    setSettingsOpen(false);
    setVersionsOpen(false);
    timer.clearDone();
    onToday(null);
  });

  const everywhere = (
    <>
      <Suspense fallback={null}>
        {versionsOpen && (
          <VersionsSheet state={state} onClose={() => setVersionsOpen(false)} onRestore={restore.restoreVersion} />
        )}
      </Suspense>
      {restore.fileInput}
      <ConfirmDialog question={question} onClose={() => ask(null)} />
    </>
  );
  if (!state)
    return (
      <div className="app">
        <div className="empty pt-24">
          {notebook.loadError ? (
            <NotebookProblem
              message={notebook.loadError}
              onBackup={restore.chooseFile}
              onVersions={() => setVersionsOpen(true)}
            />
          ) : (
            <h2>Opening your notebook…</h2>
          )}
        </div>
        {everywhere}
        <Toaster position="bottom-center" />
      </div>
    );

  const plans = allPlans(state),
    weightEntry = state.draft?.entries.find(e => e.id === weightEntryId),
    aboutExercise = state.library.find(e => e.id === about?.id),
    showNote = (id: string) => setAbout({ type: 'note', id }),
    showMuscles = (id: string) => setAbout({ type: 'muscles', id });
  const changeSettings = (change: Partial<AppState['settings']>) => {
    if (change.sound) timer.previewSound();
    commit(s => {
      const settings = { ...s.settings, ...change },
        unit = change.distanceUnit;
      if (!unit || !s.draft || s.draft.cardio.distance !== null) return { ...s, settings };
      return { ...s, settings, draft: { ...s.draft, cardio: { ...s.draft.cardio, unit } } };
    });
  };
  const needsReview = cloud?.phase === 'error' || cloud?.phase === 'conflict';
  const tools = (
    <>
      <button type="button" className="icon-btn" aria-label="Rest timer" onClick={() => setTimerOpen(true)}>
        <Timer size={22} />
      </button>
      <button
        type="button"
        className="icon-btn"
        aria-label={needsReview ? 'Settings: cloud sync needs attention' : 'Settings'}
        onClick={() => setSettingsOpen(true)}
      >
        <Settings size={22} />
        {needsReview && <span className="sync-dot" />}
      </button>
    </>
  );

  return (
    <div className={`app ${timer.active ? 'has-timer' : ''}`}>
      <Tabs.Root value={tab} onValueChange={next => showTab(next as Tab)}>
        <Tabs.List className="nav" aria-label="Main navigation">
          <Brand />
          {TABS.map(([id, name, Icon]) => (
            <Tabs.Trigger key={id} value={id}>
              <Icon size={22} />
              {name}
            </Tabs.Trigger>
          ))}
        </Tabs.List>
        {notebook.saveError && (
          <div role="alert" className="notice mt-3">
            <span className="flex-1 min-w-[200px]">
              Your latest changes couldn’t be saved. Export a backup before closing.
            </span>
            <Button size="sm" variant="outline" onClick={() => downloadBackup(state)}>
              Export backup
            </Button>
            <Button size="sm" onClick={() => commit(s => ({ ...s }))}>
              Try again
            </Button>
          </div>
        )}
        {cloud?.phase === 'conflict' && (
          <div role="alert" className="notice mt-3">
            <span className="flex-1 min-w-[180px]">This notebook was changed on two devices.</span>
            <Button size="sm" onClick={() => setSettingsOpen(true)}>
              Choose a version
            </Button>
          </div>
        )}
        <Tabs.Content value="today">
          <PageBar title="Today" detail={`${app.date}${app.online ? '' : ' · Offline'}`}>
            {tools}
          </PageBar>
          <TodayView
            state={state}
            draft={viewed}
            saveStatus={notebook.saveStatus}
            actions={actions}
            returnTo={returnTo}
            onView={onToday}
            onAddExercise={() => setPicker({})}
            onExercise={id => {
              setLinked({ id, scroll: window.scrollY });
              setTab('exercises');
            }}
            onWeight={entry => setWeightEntryId(entry.id)}
            onSession={setSession}
            onRestart={() => setPlanScreens({ restart: true })}
            onAddWorkout={() => setWorkoutPickerOpen(true)}
            onNote={showNote}
          />
        </Tabs.Content>
        <Tabs.Content value="queue">
          <PageBar
            title="Queue"
            detail={`${plans.length > 1 ? `${plans[0].name} · ` : ''}Cycle ${state.cycle} · ${state.queue.length} left`}
          >
            {tools}
          </PageBar>
          <QueueView
            state={state}
            actions={actions}
            onPreview={onToday}
            onAdd={() => setWorkoutPickerOpen(true)}
            onRestart={() => setPlanScreens({ restart: true })}
            onPlans={() => setPlanScreens({ list: true })}
          />
        </Tabs.Content>
        <Tabs.Content value="history">
          <PageBar title="History">{tools}</PageBar>
          <HistoryView state={state} onVolume={() => setVolumeOpen(true)} onSession={setSession} />
        </Tabs.Content>
        <Tabs.Content value="exercises">
          <Suspense fallback={<PageBar title="Exercises">{tools}</PageBar>}>
            <ExerciseLibrary
              state={state}
              tools={tools}
              linkedId={linked?.id}
              onReturn={() => {
                returnTo.current = linked?.scroll ?? 0;
                showTab('today');
              }}
              onSession={setSession}
              onRename={library.rename}
              onDelete={library.remove}
              onMerge={library.merge}
              onNote={showNote}
              onMuscles={showMuscles}
              onPerHand={library.changePerHand}
            />
          </Suspense>
        </Tabs.Content>
      </Tabs.Root>
      {timer.active && (
        <TimerDock
          timer={state.timer}
          done={timer.done}
          onOpen={() => setTimerOpen(true)}
          onToggle={timer.togglePause}
          onAdd={timer.addHalfMinute}
          onDismiss={timer.dismiss}
        />
      )}

      <Suspense fallback={null}>
        {picker && (
          <ExercisePicker
            state={state}
            swapping={!!picker.swapId}
            onClose={() => setPicker(null)}
            onSelect={(id, name) => {
              actions.pickExercise(id, name, picker.swapId);
              setPicker(null);
            }}
          />
        )}
        {workoutPickerOpen && (
          <WorkoutPicker
            state={state}
            onClose={() => setWorkoutPickerOpen(false)}
            onAdd={actions.addToQueue}
            onCreate={actions.createWorkout}
            onCreateExercise={actions.createExercise}
          />
        )}
      </Suspense>
      {weightEntry && (
        <WeightSettings
          entry={weightEntry}
          onClose={() => setWeightEntryId(null)}
          onStep={step => library.changeStep(weightEntry.exerciseId, step)}
          onPerHand={perHand => library.changePerHand(weightEntry.exerciseId, perHand)}
        />
      )}
      {timerOpen && (
        <TimerSheet state={state} onClose={() => setTimerOpen(false)} onStart={timer.start} onChange={changeSettings} />
      )}
      {settingsOpen && (
        <SettingsSheet
          state={state}
          offlineReady={app.offlineReady}
          persistent={app.persistent}
          installPrompt={app.canInstall}
          onClose={() => setSettingsOpen(false)}
          onChange={changeSettings}
          onExport={kind => (kind === 'json' ? downloadBackup(state) : downloadSpreadsheet(state))}
          onImport={restore.chooseFile}
          onVersions={() => setVersionsOpen(true)}
          onPersist={app.persist}
          onInstall={app.install}
        />
      )}
      <PlanSheets
        notebook={notebook}
        actions={actions}
        ask={ask}
        screens={planScreens}
        onScreens={setPlanScreens}
        onRestarted={() => {
          timer.clearDone();
          onToday(null);
        }}
        onSession={setSession}
        onMuscles={showMuscles}
      />
      <Suspense fallback={null}>
        {volumeOpen && <MuscleVolume state={state} onClose={() => setVolumeOpen(false)} onMuscles={showMuscles} />}
        {session && (
          <SessionEditor
            key={session.id}
            session={session}
            state={state}
            onDelete={saved => library.deleteSession(saved, () => setSession(null))}
            onDiscard={run => ask(discardQuestion(run))}
            onClose={() => setSession(null)}
            onSave={async (original, edited, extra, originalExtra) => {
              await commit(s => updateSavedSession(s, original, edited, extra, originalExtra));
              toast.success('Workout updated');
            }}
          />
        )}
      </Suspense>
      {aboutExercise && about!.type === 'note' && (
        <NoteSheet
          exercise={aboutExercise}
          onClose={() => setAbout(null)}
          onSave={note => {
            commit(s => updateExercise(s, aboutExercise.id, { note }));
          }}
        />
      )}
      {aboutExercise && about!.type === 'muscles' && (
        <MusclesSheet
          exercise={aboutExercise}
          onClose={() => setAbout(null)}
          onChange={muscles => {
            commit(s => updateExercise(s, aboutExercise.id, { muscles }));
          }}
        />
      )}
      {everywhere}
      <Toaster
        position="bottom-center"
        offset={{ bottom: timer.active ? 104 : 24 }}
        mobileOffset={{ bottom: `calc(${timer.active ? 148 : 80}px + env(safe-area-inset-bottom))` }}
      />
    </div>
  );
}
