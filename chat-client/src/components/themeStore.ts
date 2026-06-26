// Theme state for light/dark switching.
//
// The @enfin/chat SDK supports light/dark via the <Chat theme="..." />
// prop. It applies CSS variables under .theme-light / .theme-dark on
// the chat-container. There's no built-in toggle or persistence, so we
// manage the choice here and forward it as a prop to <Chat />, plus
// mirror the class onto document.documentElement so our own custom UI
// (sidebar, header, overlays) can react via CSS overrides.
import { useEffect, useState } from 'react';

export type EchoTheme = 'light' | 'dark';

const STORAGE_KEY = 'echo-theme';

// Subscribers — notified when the theme changes so useTheme() re-renders.
const subscribers = new Set<() => void>();

function emit() {
  for (const fn of subscribers) fn();
}

function isEchoTheme(value: string | null): value is EchoTheme {
  return value === 'light' || value === 'dark';
}

// Read the saved theme from localStorage. Returns 'light' when nothing
// is saved or the saved value is invalid. Safe to call before React
// mounts (used by index.html to avoid a flash of wrong theme).
export function getInitialTheme(): EchoTheme {
  if (typeof window === 'undefined') return 'light';
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (isEchoTheme(saved)) return saved;
  } catch {
    /* localStorage may be blocked — fall through */
  }
  return 'light';
}

let currentTheme: EchoTheme = getInitialTheme();

export function getTheme(): EchoTheme {
  return currentTheme;
}

export function setTheme(next: EchoTheme): void {
  if (next === currentTheme) return;
  currentTheme = next;
  try {
    window.localStorage.setItem(STORAGE_KEY, next);
  } catch {
    /* ignore — in-memory still works for this session */
  }
  emit();
}

export function toggleTheme(): void {
  setTheme(currentTheme === 'light' ? 'dark' : 'light');
}

// Hook — returns the current theme and re-renders on change. The
// returned value is always up-to-date because the hook bumps a version
// counter whenever the underlying value changes.
function useStoreVersion(): number {
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const fn = () => setVersion((v) => v + 1);
    subscribers.add(fn);
    return () => {
      subscribers.delete(fn);
    };
  }, []);
  return version;
}

export function useTheme(): EchoTheme {
  useStoreVersion();
  return currentTheme;
}