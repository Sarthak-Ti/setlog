import { useState } from 'react';
import { ChevronRight, Download, FileSpreadsheet, History, Smartphone, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import CloudPanel from './cloud-panel';
import { Countdown } from './clock';
import { Segmented, Sheet, Toggle } from './kit';
import { setTheme, useTheme } from '@/lib/theme';
import { activeExercises, type AppState } from '@/lib/workouts';

type Settings = AppState['settings'];
const restTimes = [60, 90, 120, 180],
  canVibrate = typeof navigator !== 'undefined' && 'vibrate' in navigator;
export function SettingsSheet({
  state,
  offlineReady,
  persistent,
  installPrompt,
  onClose,
  onChange,
  onExport,
  onImport,
  onVersions,
  onPersist,
  onInstall,
}: {
  state: AppState;
  offlineReady: boolean;
  persistent: boolean;
  installPrompt: boolean;
  onClose: () => void;
  onChange: (change: Partial<Settings>) => void;
  onExport: (kind: 'json' | 'csv') => void;
  onImport: () => void;
  onVersions: () => void;
  onPersist: () => void;
  onInstall: () => void;
}) {
  const { choice } = useTheme(),
    s = state.settings,
    [install, setInstall] = useState(false);
  return (
    <Sheet tall title="Settings" onClose={onClose}>
      <div className="grid gap-7">
        <CloudPanel state={state} />
        <section>
          <h3 className="section-title">Appearance</h3>
          <Segmented
            label="Appearance"
            value={choice}
            onChange={setTheme}
            options={[
              { id: 'system', name: 'Match device' },
              { id: 'light', name: 'Light' },
              { id: 'dark', name: 'Dark' },
            ]}
          />
        </section>
        <section>
          <h3 className="section-title">Rest timer</h3>
          <Segmented
            label="Default rest"
            value={s.restSeconds}
            onChange={restSeconds => onChange({ restSeconds })}
            options={[...new Set([...restTimes, s.restSeconds])]
              .sort((a, b) => a - b)
              .map(n => ({ id: n, name: `${n}s` }))}
          />
          <div className="mt-2">
            <Toggle
              label="Start after each set"
              checked={s.autoTimer}
              onChange={autoTimer => onChange({ autoTimer })}
            />
            <Toggle label="Chime when rest ends" checked={s.sound} onChange={sound => onChange({ sound })} />
            <Toggle
              label="Vibrate when rest ends"
              detail={canVibrate ? undefined : 'Not supported by this browser.'}
              disabled={!canVibrate}
              checked={s.vibration}
              onChange={vibration => onChange({ vibration })}
            />
          </div>
          <p className="hint">
            Keep the app open to get alerts. If your phone locks, the countdown catches up when you return.
          </p>
        </section>
        <section>
          <h3 className="section-title">Distance</h3>
          <Segmented
            label="Distance unit"
            value={s.distanceUnit}
            onChange={distanceUnit => onChange({ distanceUnit })}
            options={[
              { id: 'mi', name: 'Miles' },
              { id: 'km', name: 'Kilometers' },
            ]}
          />
          <p className="hint mt-2">Applies to new sessions. Past ones keep their unit.</p>
        </section>
        <section>
          <h3 className="section-title">Your data</h3>
          <div className="choices">
            <button type="button" className="choice" onClick={() => onExport('json')}>
              <span className="choice-icon">
                <Download size={20} />
              </span>
              <span className="flex-1">
                Export backup<span className="hint block">Everything, as a file you can restore</span>
              </span>
            </button>
            <button type="button" className="choice" onClick={() => onExport('csv')}>
              <span className="choice-icon">
                <FileSpreadsheet size={20} />
              </span>
              <span className="flex-1">
                Export spreadsheet<span className="hint block">Workout history as CSV</span>
              </span>
            </button>
            <button type="button" className="choice" onClick={onImport}>
              <span className="choice-icon">
                <Upload size={20} />
              </span>
              <span className="flex-1">Restore a backup</span>
            </button>
            <button type="button" className="choice" onClick={onVersions}>
              <span className="choice-icon">
                <History size={20} />
              </span>
              <span className="flex-1">
                Earlier versions<span className="hint block">A copy from each day, kept on this device</span>
              </span>
            </button>
          </div>
          <Toggle
            label="Protect saved data"
            detail={persistent ? 'Your browser will keep Setlog’s data.' : 'Ask your browser not to clear it.'}
            checked={persistent}
            disabled={persistent}
            onChange={onPersist}
          />
        </section>
        <section>
          <h3 className="section-title">App</h3>
          {installPrompt ? (
            <Button variant="outline" className="w-full" onClick={onInstall}>
              <Smartphone size={18} />
              Add to home screen
            </Button>
          ) : (
            <div className="choices">
              <button type="button" className="choice" aria-expanded={install} onClick={() => setInstall(!install)}>
                <span className="choice-icon">
                  <Smartphone size={20} />
                </span>
                <span className="flex-1">Add to home screen</span>
                <ChevronRight size={17} className={install ? 'rotate-90' : ''} />
              </button>
            </div>
          )}
          {install && (
            <p className="hint">
              On iPhone, open Setlog in Safari, tap Share, then Add to Home Screen. On Android, use your browser’s
              Install app option.
            </p>
          )}
          <p className="hint mt-3">
            {offlineReady ? 'Ready to use offline.' : 'Open online once to use Setlog offline.'} Version {__VERSION__} ·{' '}
            {activeExercises(state).length} exercises · {state.history.length} sessions
          </p>
        </section>
      </div>
    </Sheet>
  );
}
export function TimerSheet({
  state,
  onClose,
  onStart,
  onChange,
}: {
  state: AppState;
  onClose: () => void;
  onStart: (seconds: number) => void;
  onChange: (change: Partial<Settings>) => void;
}) {
  return (
    <Sheet title="Rest timer" onClose={onClose}>
      <p className="num text-center text-7xl font-bold tracking-tight my-5">
        <Countdown timer={state.timer} fallback={state.settings.restSeconds} />
      </p>
      <div className="grid grid-cols-4 gap-2 mb-3">
        {restTimes.map(n => (
          <Button
            key={n}
            variant={n === state.settings.restSeconds ? 'default' : 'outline'}
            className="num px-0"
            onClick={() => {
              onStart(n);
              onClose();
            }}
          >
            {n}s
          </Button>
        ))}
      </div>
      <Toggle
        label="Start after each set"
        detail={`Uses your ${state.settings.restSeconds}-second default`}
        checked={state.settings.autoTimer}
        onChange={autoTimer => onChange({ autoTimer })}
      />
    </Sheet>
  );
}
