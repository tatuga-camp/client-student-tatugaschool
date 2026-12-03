import { isDemoMode } from "../demo/mode";

// In demo mode (demo/mode.ts) what the app remembers (the last subject, the
// last class code) is kept under names of its own, so a real student's
// remembered values on this device are neither read nor replaced.
const keyFor = (key: string) => (isDemoMode() ? `demo-app:${key}` : key);

export function safeGet(key: string): string | null {
  try {
    return localStorage.getItem(keyFor(key));
  } catch {
    return null;
  }
}

export function safeSet(key: string, value: string): void {
  try {
    localStorage.setItem(keyFor(key), value);
  } catch {
    // storage blocked or full
  }
}

export function safeRemove(key: string): void {
  try {
    localStorage.removeItem(keyFor(key));
  } catch {
    // storage blocked
  }
}
