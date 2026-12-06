import { useSyncExternalStore } from 'react';

/** Tiny observable value backed by localStorage/sessionStorage. */
function createStoredValue<T extends string>(key: string, fallback: T, storage: () => Storage) {
  const listeners = new Set<() => void>();
  const read = (): T => {
    try {
      return (storage().getItem(key) as T | null) ?? fallback;
    } catch {
      return fallback;
    }
  };
  let value = read();

  return {
    get: () => value,
    set(next: T) {
      value = next;
      try {
        storage().setItem(key, next);
      } catch {
        /* private mode etc. — keep the in-memory value */
      }
      listeners.forEach((listener) => listener());
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

/* ---------------------------------------------------------------- theme ---- */

export type ThemePreference = 'light' | 'dark' | 'system';

const themeStore = createStoredValue<ThemePreference>('triage-theme', 'system', () => localStorage);
const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');

function applyTheme() {
  const pref = themeStore.get();
  const dark = pref === 'dark' || (pref === 'system' && darkQuery.matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
}
themeStore.subscribe(applyTheme);
darkQuery.addEventListener('change', applyTheme);

export function useTheme() {
  const preference = useSyncExternalStore(themeStore.subscribe, themeStore.get);
  const systemDark = useSyncExternalStore(
    (cb) => {
      darkQuery.addEventListener('change', cb);
      return () => darkQuery.removeEventListener('change', cb);
    },
    () => darkQuery.matches,
  );
  const resolved: 'light' | 'dark' = preference === 'system' ? (systemDark ? 'dark' : 'light') : preference;
  return { preference, resolved, setPreference: themeStore.set };
}

/* ---------------------------------------------------------------- chaos ---- */

/**
 * Demo helper (development builds only): when on, quick status/priority changes
 * fail after a short delay so you can watch the optimistic update roll back.
 */
const chaosStore = createStoredValue<'on' | 'off'>('triage-chaos', 'off', () => sessionStorage);

export const chaos = {
  isOn: () => import.meta.env.DEV && chaosStore.get() === 'on',
  set: (on: boolean) => chaosStore.set(on ? 'on' : 'off'),
};

export function useChaosMode() {
  const value = useSyncExternalStore(chaosStore.subscribe, chaosStore.get);
  return [value === 'on', chaos.set] as const;
}
