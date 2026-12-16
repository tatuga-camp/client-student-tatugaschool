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

/** The sessionStorage key that marks this tab as kicked from a game. */
export function kickedKey(gameKey: string): string {
  return `live-quiz:kicked:${gameKey}`;
}

export function markKicked(gameKey: string): void {
  try {
    sessionStorage.setItem(kickedKey(gameKey), "1");
  } catch {
    // storage blocked: the server still refuses the rejoin
  }
}

export function wasKicked(gameKey: string): boolean {
  try {
    return sessionStorage.getItem(kickedKey(gameKey)) === "1";
  } catch {
    return false;
  }
}

/**
 * The join-at-once rule for a signed-in student: at most once per page visit,
 * and never in a tab that was kicked from this game. A refused ticket sends
 * the page back to joining; without this, a ticket the socket keeps refusing
 * would loop join -> refuse -> join with no tap in between.
 */
export function createAutoJoinGate(gameKey: string): () => boolean {
  let used = false;
  return () => {
    if (used || wasKicked(gameKey)) return false;
    used = true;
    return true;
  };
}

export const NICKNAME_MIN = 2;
export const NICKNAME_MAX = 20;

/**
 * The nickname as the server keeps it: trimmed, inner spaces collapsed.
 * Send this string, so the server sees exactly what nicknameOk measured.
 */
export function cleanNickname(nickname: string): string {
  return nickname.trim().replace(/\s+/g, " ");
}

/** Nickname length in characters as a person counts them (emoji = 1). */
export function nicknameLength(nickname: string): number {
  return Array.from(cleanNickname(nickname)).length;
}

/** The server also wants one letter or digit (any script): not just emoji. */
export function nicknameHasLetter(nickname: string): boolean {
  return /[\p{L}\p{N}]/u.test(nickname);
}

export function nicknameOk(nickname: string): boolean {
  const n = nicknameLength(nickname);
  return n >= NICKNAME_MIN && n <= NICKNAME_MAX && nicknameHasLetter(nickname);
}
