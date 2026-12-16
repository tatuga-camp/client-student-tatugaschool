// Pure helpers for the live quiz page. No service imports here (see the
// import-order note in pages/live/[key].tsx).

/**
 * What `/live/[key]` was opened with: the 6-digit code a student types
 * (spaces allowed, as the teacher's screen shows "482 913"), or the 32-hex
 * token inside the QR code. Anything else is not a game key.
 */
export function readLiveKey(
  raw: string | undefined,
): { code: string } | { token: string } | null {
  if (!raw) return null;
  const compact = raw.replace(/\s+/g, "");
  if (/^\d{6}$/.test(compact)) return { code: compact };
  if (/^[0-9a-f]{32}$/i.test(compact)) return { token: compact.toLowerCase() };
  return null;
}

/** The code or token itself, for storage keys and URLs. */
export function liveKeyValue(
  key: { code: string } | { token: string },
): string {
  return "code" in key ? key.code : key.token;
}

const BROWSER_KEY = "live-quiz:browser";

// Used when storage is blocked, so the same tab at least keeps one token.
let memoryToken: string | null = null;

function newToken(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID().replace(/-/g, "");
  }
  return Array.from({ length: 32 }, () =>
    Math.floor(Math.random() * 16).toString(16),
  ).join("");
}

/**
 * This phone's id for public games, made once and kept in localStorage, so a
 * guest who reloads rejoins as the same player.
 */
export function browserToken(): string {
  try {
    const stored = localStorage.getItem(BROWSER_KEY);
    if (stored) return stored;
    const token = newToken();
    localStorage.setItem(BROWSER_KEY, token);
    return token;
  } catch {
    memoryToken ??= newToken();
    return memoryToken;
  }
}

/** The sessionStorage key that keeps this tab's player ticket for a game. */
export function ticketKey(gameKey: string): string {
  return `live-quiz:ticket:${gameKey}`;
}

export function readTicket(gameKey: string): string | null {
  try {
    return sessionStorage.getItem(ticketKey(gameKey));
  } catch {
    return null;
  }
}

export function saveTicket(gameKey: string, ticket: string): void {
  try {
    sessionStorage.setItem(ticketKey(gameKey), ticket);
  } catch {
    // storage blocked: a reload asks to join again
  }
}

export function forgetTicket(gameKey: string): void {
  try {
    sessionStorage.removeItem(ticketKey(gameKey));
  } catch {
    // storage blocked
  }
}

export const NICKNAME_MIN = 2;
export const NICKNAME_MAX = 20;

/** Nickname length in characters as a person counts them (emoji = 1). */
export function nicknameLength(nickname: string): number {
  return Array.from(nickname.trim()).length;
}

export function nicknameOk(nickname: string): boolean {
  const n = nicknameLength(nickname);
  return n >= NICKNAME_MIN && n <= NICKNAME_MAX;
}
