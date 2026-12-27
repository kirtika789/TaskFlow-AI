import { useSyncExternalStore } from 'react';

/** Keep the names in step with public/theme.js and index.css. */
export const THEMES = {
  light: { label: 'Light', description: 'Minimalist, clean and elegant' },
  emerald: { label: 'Dark Emerald', description: 'Premium and sleek' },
};

const KEY = 'taskflow-theme';
const root = document.documentElement;
const listeners = new Set();

const current = () => (root.dataset.theme === 'emerald' ? 'emerald' : 'light');

function apply(theme) {
  root.dataset.theme = theme === 'emerald' ? 'emerald' : 'light';
  listeners.forEach((listener) => listener());
}

export function setTheme(theme) {
  apply(theme);
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    // Storage is blocked: the choice lasts until the page is reloaded.
  }
}

// Other open tabs follow the change.
window.addEventListener('storage', (event) => event.key === KEY && apply(event.newValue));

const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const useTheme = () => useSyncExternalStore(subscribe, current);
