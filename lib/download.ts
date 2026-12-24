import { backupJSON, historyCSV, type AppState } from './workouts';

function download(content: string, name: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
const today = () => new Date().toISOString().slice(0, 10);
export const downloadBackup = (state: AppState, name = today()) =>
  download(backupJSON(state), `setlog-${name}.json`, 'application/json');
export const downloadSpreadsheet = (state: AppState) =>
  download(historyCSV(state), `setlog-${today()}.csv`, 'text/csv;charset=utf-8');
