import { useSyncExternalStore } from 'react';
// Appearance belongs to this device, so it is not part of the synced notebook.
export type ThemeChoice = 'system' | 'light' | 'dark';
const KEY = 'setlog-theme',
  system = matchMedia('(prefers-color-scheme: dark)'),
  listeners = new Set<() => void>();
export function themeChoice(): ThemeChoice {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'light' || v === 'dark' ? v : 'system';
  } catch {
    return 'system';
  }
}
const isDark = () => {
  const c = themeChoice();
  return c === 'dark' || (c === 'system' && system.matches);
};
function apply() {
  document.documentElement.classList.toggle('dark', isDark());
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', isDark() ? '#0e1117' : '#f2f4f8');
  listeners.forEach(f => f());
}
export function setTheme(choice: ThemeChoice) {
  try {
    if (choice === 'system') localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, choice);
  } catch {}
  apply();
}
system.addEventListener('change', apply);
apply();
const subscribe = (f: () => void) => {
  listeners.add(f);
  return () => {
    listeners.delete(f);
  };
};
export const useTheme = () => ({
  choice: useSyncExternalStore(subscribe, themeChoice),
  dark: useSyncExternalStore(subscribe, isDark),
});
