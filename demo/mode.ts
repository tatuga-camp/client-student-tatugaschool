// Demo mode flag and the demo's own language.
//
// Both live in sessionStorage, so they belong to one browser tab and are gone
// when it closes. A signed-in student who opens the demo keeps their real
// language preference (localStorage.language) untouched. The demo's phone
// frame (components/demo/DemoHost.tsx) runs the app in a same-origin iframe:
// an iframe shares its tab's sessionStorage, so the page around the phone and
// the app inside it read the same flag.
//
// Every function here is safe to call on the server and in a browser that
// blocks storage. When sessionStorage cannot be written, the flag and the
// language are kept in memory instead, so the demo still runs for this page
// load. The flag (and the language) is then also carried in window.name, the
// one thing a window keeps across a reload without site storage. The framed
// app gets the same carrier from its iframe's `name` attribute
// (demoWindowName), which is how it learns the topic when nothing is stored.

import { isMemoryStorage } from "./storageShim";

export type DemoTopicId = "what-students-see" | "hand-in-work";

/** Every live topic, in the order the how-to lists them (and "next topic" follows). */
export const DEMO_TOPIC_IDS: DemoTopicId[] = [
  "what-students-see",
  "hand-in-work",
];

/**
 * Topics whose path runs through the welcome page (`/welcome`) and the
 * pick-your-name page (`/?subject_code=…`). In every other topic reaching
 * one of them ends the demo (demo/reentry.ts, demo/leave.ts).
 */
const WELCOME_TOPICS: DemoTopicId[] = ["what-students-see"];

export function demoTopicUsesWelcome(topic: DemoTopicId): boolean {
  return WELCOME_TOPICS.includes(topic);
}

/**
 * The class code of every demo subject. Real codes are six hex characters
 * (the server makes them with crypto.randomBytes(3).toString("hex")), so a
 * code with letters after "f" can never belong to a real subject, while it
 * still passes the app's own check for a code (six letters or digits).
 */
export const DEMO_CLASS_CODE = "tatuga";

type DemoLanguage = "en" | "th";

const FLAG_KEY = "tatuga-demo";
const LANGUAGE_KEY = "tatuga-demo-lang";

function tabStorage(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    // The getter itself throws when the browser blocks storage.
    return window.sessionStorage ?? null;
  } catch {
    return null;
  }
}

// Values sessionStorage refused to keep. Browser only, gone on a page load.
const memory = new Map<string, string>();

// The flag as window.name carries it when sessionStorage cannot keep it:
// "tatuga-demo:<topic>" or "tatuga-demo:<topic>:<language>".
const NAME_PREFIX = "tatuga-demo:";

/** The window name that carries `topic` (and `language`) into a window with no storage. */
export function demoWindowName(
  topic: DemoTopicId,
  language?: DemoLanguage | null,
): string {
  return NAME_PREFIX + topic + (language ? `:${language}` : "");
}

/** True when values put in sessionStorage are still there after a page load. */
function tabStorageKeeps(): boolean {
  const storage = tabStorage();
  if (!storage || isMemoryStorage(storage)) return false;
  try {
    // Some browsers hand the object over and throw only on use.
    storage.getItem(FLAG_KEY);
    return true;
  } catch {
    return false;
  }
}

/** What window.name carries. Trusted only when sessionStorage keeps nothing. */
function readName(): { topic: string; language: string | null } | null {
  if (typeof window === "undefined" || tabStorageKeeps()) return null;
  try {
    const name = window.name;
    if (typeof name !== "string" || !name.startsWith(NAME_PREFIX)) return null;
    const [topic, language] = name.slice(NAME_PREFIX.length).split(":");
    return { topic, language: language ?? null };
  } catch {
    return null;
  }
}

/** Puts the flag in window.name, or takes ours out again with null. */
function writeName(
  topic: DemoTopicId | null,
  language?: DemoLanguage | null,
): void {
  if (typeof window === "undefined") return;
  try {
    if (topic !== null) {
      window.name = demoWindowName(topic, language);
    } else if (
      typeof window.name === "string" &&
      window.name.startsWith(NAME_PREFIX)
    ) {
      window.name = "";
    }
  } catch {
    // no carrier: the demo lasts for this page load only
  }
}

function readStored(key: string): string | null {
  try {
    return tabStorage()?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function read(key: string): string | null {
  if (typeof window === "undefined") return null;
  return memory.get(key) ?? readStored(key);
}

function write(key: string, value: string): void {
  if (typeof window === "undefined") return;
  try {
    const storage = tabStorage();
    if (!storage) throw new Error("sessionStorage is not available");
    storage.setItem(key, value);
    memory.delete(key);
  } catch {
    // storage blocked or full: keep it for this page load only
    memory.set(key, value);
  }
}

function remove(key: string): void {
  memory.delete(key);
  try {
    tabStorage()?.removeItem(key);
  } catch {
    // nothing to clear
  }
}

/** The topic this tab is running, or null when the tab is not in demo mode. */
export function getDemoTopic(): DemoTopicId | null {
  const stored = read(FLAG_KEY) ?? readName()?.topic;
  return DEMO_TOPIC_IDS.find((topic) => topic === stored) ?? null;
}

/** False on the server, with no flag, or with a flag naming no live topic. */
export function isDemoMode(): boolean {
  return getDemoTopic() !== null;
}

/**
 * True when the flag is kept in sessionStorage, so it survives a full page
 * load. False when the tab is not in demo mode or the flag lives in memory only.
 */
export function isDemoFlagStored(): boolean {
  // An in-memory stand-in (demo/storageShim.ts) does not survive a page load.
  if (isMemoryStorage(tabStorage())) return false;
  const stored = readStored(FLAG_KEY);
  return stored !== null && stored === getDemoTopic();
}

/** Turns demo mode on for this tab. Without `language` the demo language is left as it is. */
export function enterDemo(topic: DemoTopicId, language?: DemoLanguage): void {
  write(FLAG_KEY, topic);
  if (language) write(LANGUAGE_KEY, language);
  // sessionStorage will not hold the flag past this page: carry it in the window.
  if (tabStorageKeeps()) writeName(null);
  else writeName(topic, getDemoLanguage());
}

/** Turns demo mode off for this tab: clears the flag and the demo language. */
export function exitDemo(): void {
  remove(FLAG_KEY);
  remove(LANGUAGE_KEY);
  writeName(null);
}

export function getDemoLanguage(): DemoLanguage | null {
  const stored = read(LANGUAGE_KEY) ?? readName()?.language;
  return stored === "en" || stored === "th" ? stored : null;
}

export function setDemoLanguage(language: DemoLanguage): void {
  write(LANGUAGE_KEY, language);
  if (!tabStorageKeeps()) {
    const topic = getDemoTopic();
    if (topic) writeName(topic, language);
  }
}
