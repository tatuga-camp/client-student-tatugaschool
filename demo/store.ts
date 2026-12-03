// The demo's data: one store per topic, kept in localStorage["demo:<topic>"].
//
// loadDemoStore always hands back a separate copy, so a caller can change it
// freely and nothing is kept until saveDemoStore is called.
//
// When localStorage cannot be used (blocked, full) the store lives in memory
// for this page load and isDemoStorePersistent() turns false, so the guide can
// tell the visitor that progress will not be kept. A copy also goes to
// sessionStorage when that still works, so a reload in the same tab finds the
// same sample instead of a new seed with new ids. The same goes for a
// localStorage replaced by the in-memory stand-in (demo/storageShim.ts): it
// accepts the write but keeps nothing beyond the page.
//
// In the phone frame the store is read and written by the app inside the
// iframe (where the fake server runs); the page around it gets a copy with
// every change (demo/frame.ts), so the panel works with site data blocked too.

import type {
  Announcement,
  Assignment,
  Attendance,
  AttendanceRow,
  AttendanceStatusList,
  AttendanceTable,
  CommentOnAnnouncement,
  CommentOnAssignment,
  FileOnAssignment,
  FileOnStudentOnAssignment,
  Grade,
  ScoreOnStudent,
  ScoreOnSubject,
  Student,
  StudentNotification,
  StudentOnAssignment,
  StudentOnSubject,
  Subject,
  TeacherOnSubject,
} from "../interfaces";
import { DemoTopicId, getDemoLanguage } from "./mode";
import { seedHandInWork } from "./seeds/hand-in-work";
import { seedWhatStudentsSee } from "./seeds/what-students-see";
import { isMemoryStorage } from "./storageShim";

/**
 * Raise this when the stored shape changes in a way old stores cannot follow:
 * older stores are thrown away and re-seeded. Adding a list to
 * OPTIONAL_LIST_KEYS does not need it (a missing list reads as empty).
 */
export const DEMO_STORE_VERSION = 1;

/** An attendance table with its status list, as the API returns it. */
export type DemoAttendanceTable = AttendanceTable & {
  statusLists: AttendanceStatusList[];
};

export type DemoStore = {
  version: number;
  topic: DemoTopicId;
  language: "en" | "th";
  /**
   * The demo's "signed in": the id of the student the visitor picked, or
   * null on the welcome and pick-your-name pages. Real sign-in cookies are
   * neither read nor written in demo mode.
   */
  signedInStudentId: string | null;
  /** The sample school's id; every record carries it as `schoolId`. */
  schoolId: string;
  students: Student[];
  subjects: Subject[];
  studentOnSubjects: StudentOnSubject[];
  teacherOnSubjects: TeacherOnSubject[];
  /** Point items of each subject. */
  scoreOnSubjects: ScoreOnSubject[];
  /** Points given to a student from a point item. */
  scoreOnStudents: ScoreOnStudent[];
  /** Each table carries its status list (`statusLists`), as the API returns it. */
  attendanceTables: DemoAttendanceTable[];
  /** One row per attendance check. */
  attendanceRows: AttendanceRow[];
  /** One per student per attendance row. */
  attendances: Attendance[];
  /** Grade ranges (`gradeRules`) of each subject. */
  grades: Grade[];
  assignments: Assignment[];
  /** Files the teacher attached to an assignment. */
  fileOnAssignments: FileOnAssignment[];
  /** One per student per assignment: status, score. */
  studentOnAssignments: StudentOnAssignment[];
  /** What a student handed in (TEXT, LINK or FILE) for a studentOnAssignment. */
  fileOnStudentOnAssignments: FileOnStudentOnAssignment[];
  commentOnAssignments: CommentOnAssignment[];
  /** Each with its `files`, `reactions` and `_count`, as the API returns it. */
  announcements: Announcement[];
  commentOnAnnouncements: CommentOnAnnouncement[];
  notifications: StudentNotification[];
  /**
   * `data-guide` names a "seen" step has seen on screen (see demo/guide.ts).
   * Written by the guide, never by the fake server. Start over clears it.
   */
  seenGuides: string[];
  /**
   * Ids of subjects, students and assignments this demo no longer has
   * (replaced by Start over). A page load of such a URL (browser Back, a
   * reload) is sent to the topic's start page instead of being taken for a
   * real page.
   */
  retiredIds?: string[];
};

const MAX_RETIRED_IDS = 300;

/** Remembers ids the demo has dropped. Changes `store`; nothing is saved here. */
export function retireDemoIds(store: DemoStore, ids: string[]): void {
  const all = [...(store.retiredIds ?? []), ...ids];
  store.retiredIds = Array.from(new Set(all)).slice(-MAX_RETIRED_IDS);
}

// Looked up on use, not at import time: the seed modules import this one for
// DEMO_STORE_VERSION, so either file may be loaded first.
const SEEDS: Record<DemoTopicId, (language: "en" | "th") => DemoStore> = {
  "what-students-see": (language) => seedWhatStudentsSee(language),
  "hand-in-work": (language) => seedHandInWork(language),
};

/** Lists every stored store must have. */
const LIST_KEYS = [
  "students",
  "subjects",
  "studentOnSubjects",
  "teacherOnSubjects",
  "scoreOnSubjects",
  "scoreOnStudents",
  "attendanceTables",
  "attendanceRows",
  "attendances",
  "grades",
  "assignments",
  "fileOnAssignments",
  "studentOnAssignments",
  "fileOnStudentOnAssignments",
  "commentOnAssignments",
  "announcements",
  "commentOnAnnouncements",
  "notifications",
] as const satisfies readonly (keyof DemoStore)[];

/**
 * Lists added after the first release: a stored store without one gets [];
 * one that has it must hold records with ids. Add a new list here and to
 * emptyDemoLists(), and the version can stay as it is.
 */
const OPTIONAL_LIST_KEYS = [] as const satisfies readonly (keyof DemoStore)[];

/** Every list, empty. Seeds spread this in and fill what they need. */
export function emptyDemoLists(): Pick<
  DemoStore,
  (typeof LIST_KEYS)[number] | "seenGuides"
> {
  return {
    students: [],
    subjects: [],
    studentOnSubjects: [],
    teacherOnSubjects: [],
    scoreOnSubjects: [],
    scoreOnStudents: [],
    attendanceTables: [],
    attendanceRows: [],
    attendances: [],
    grades: [],
    assignments: [],
    fileOnAssignments: [],
    studentOnAssignments: [],
    fileOnStudentOnAssignments: [],
    commentOnAssignments: [],
    announcements: [],
    commentOnAnnouncements: [],
    notifications: [],
    seenGuides: [],
  };
}

// Serialized stores that could not be written to localStorage.
const memory = new Map<DemoTopicId, string>();
let persistent = true;
const listeners = new Set<() => void>();

const storageKey = (topic: DemoTopicId) => `demo:${topic}`;

function browserStorage(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    // The getter itself throws when the browser blocks storage.
    return window.localStorage ?? null;
  } catch {
    return null;
  }
}

function tabStorage(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.sessionStorage ?? null;
  } catch {
    return null;
  }
}

/** The copy kept in sessionStorage after a failed localStorage write. */
function readTabCopy(topic: DemoTopicId): string | null {
  try {
    return tabStorage()?.getItem(storageKey(topic)) ?? null;
  } catch {
    return null;
  }
}

function writeTabCopy(topic: DemoTopicId, raw: string | null): void {
  try {
    const storage = tabStorage();
    if (raw === null) storage?.removeItem(storageKey(topic));
    else storage?.setItem(storageKey(topic), raw);
  } catch {
    // no copy: the store lasts for this page load only
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasId(value: unknown): boolean {
  return isRecord(value) && typeof value.id === "string";
}

/** The stored text as a usable store for `topic`, or null when it is outdated or damaged. */
export function parseDemoStore(
  raw: string,
  topic: DemoTopicId,
): DemoStore | null {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isRecord(value)) return null;
  if (value.version !== DEMO_STORE_VERSION) return null;
  if (value.topic !== topic) return null;
  if (value.language !== "en" && value.language !== "th") return null;
  if (typeof value.schoolId !== "string") return null;
  for (const key of LIST_KEYS) {
    const list = value[key];
    if (!Array.isArray(list) || !list.every(hasId)) return null;
  }
  for (const key of OPTIONAL_LIST_KEYS as readonly string[]) {
    const list = value[key];
    if (list === undefined) value[key] = [];
    else if (!Array.isArray(list) || !list.every(hasId)) return null;
  }
  const seen = value.seenGuides;
  if (!Array.isArray(seen) || !seen.every((name) => typeof name === "string")) {
    value.seenGuides = [];
  }
  // "Signed in" must name a student the store has, or nobody.
  const signedIn = value.signedInStudentId;
  const known =
    typeof signedIn === "string" &&
    (value.students as { id?: unknown }[]).some(
      (student) => student.id === signedIn,
    );
  if (!known) value.signedInStudentId = null;
  if (value.retiredIds !== undefined) {
    const retired = value.retiredIds;
    if (
      !Array.isArray(retired) ||
      !retired.every((id) => typeof id === "string")
    ) {
      delete value.retiredIds;
    }
  }
  return value as unknown as DemoStore;
}

/** Reads without seeding. A storage read failure marks the store as not persistent. */
function readStore(topic: DemoTopicId): DemoStore | null {
  const kept = memory.get(topic);
  if (kept !== undefined) {
    // Newer than whatever localStorage still holds: the last write failed.
    return parseDemoStore(kept, topic);
  }
  // Left by an earlier page load of this tab whose localStorage write failed:
  // also newer than localStorage.
  const copy = readTabCopy(topic);
  if (copy !== null) {
    const fromCopy = parseDemoStore(copy, topic);
    if (fromCopy) {
      persistent = false;
      return fromCopy;
    }
  }
  const storage = browserStorage();
  if (!storage) {
    persistent = false;
    return null;
  }
  let raw: string | null;
  try {
    raw = storage.getItem(storageKey(topic));
  } catch {
    persistent = false;
    return null;
  }
  return raw === null ? null : parseDemoStore(raw, topic);
}

function writeStore(store: DemoStore): void {
  const raw = JSON.stringify(store);
  try {
    const storage = browserStorage();
    if (!storage) throw new Error("localStorage is not available");
    storage.setItem(storageKey(store.topic), raw);
    memory.delete(store.topic);
    // An in-memory stand-in took the write but loses it with the page.
    const kept = !isMemoryStorage(storage);
    writeTabCopy(store.topic, kept ? null : raw);
    persistent = kept;
  } catch {
    memory.set(store.topic, raw);
    writeTabCopy(store.topic, raw);
    persistent = false;
  }
}

// Mirrors detectInitialLanguage in utils/language.ts (demo language, then the
// saved preference, then the browser), so sample names match the language the
// screens are shown in. Read-only.
function seedLanguage(): "en" | "th" {
  const demoLanguage = getDemoLanguage();
  if (demoLanguage) return demoLanguage;
  if (typeof window === "undefined") return "en";
  try {
    const saved = browserStorage()?.getItem("language");
    if (saved === "en" || saved === "th") return saved;
  } catch {
    // fall through to the browser language
  }
  try {
    const browser = (window.navigator?.language ?? "").toLowerCase();
    return browser.startsWith("th") ? "th" : "en";
  } catch {
    return "en";
  }
}

function notify(): void {
  for (const listener of Array.from(listeners)) {
    try {
      listener();
    } catch (error) {
      // One broken listener must not undo a save or silence the others.
      console.error("[demo] store listener failed", error);
    }
  }
}

/**
 * The topic's store. Seeds (and keeps) a fresh one when nothing usable is
 * stored: absent, older version, damaged JSON or wrong shape.
 */
export function loadDemoStore(topic: DemoTopicId): DemoStore {
  const stored = readStore(topic);
  if (stored) return stored;
  const seeded = SEEDS[topic](seedLanguage());
  // Kept quietly: a first load is not a change subscribers need to hear about.
  writeStore(seeded);
  return seeded;
}

/** The topic's store as it is kept now, or null when there is none. Never seeds. */
export function peekDemoStore(topic: DemoTopicId): DemoStore | null {
  return readStore(topic);
}

/** Keeps the store (localStorage, or memory when that fails) and tells subscribers. Never throws. */
export function saveDemoStore(store: DemoStore): void {
  writeStore(store);
  notify();
}

/** The ids a page URL can carry: demo/reentry.ts looks for them in the path. */
export function demoPathIds(store: DemoStore): string[] {
  return [
    ...store.subjects.map((subject) => subject.id),
    ...store.students.map((student) => student.id),
    ...store.assignments.map((assignment) => assignment.id),
  ];
}

/** Start over: replaces the topic's store with a fresh seed in the same language. */
export function resetDemoStore(topic: DemoTopicId): DemoStore {
  const previous = readStore(topic);
  const language = getDemoLanguage() ?? previous?.language ?? seedLanguage();
  const seeded = SEEDS[topic](language);
  if (previous) {
    retireDemoIds(seeded, [
      ...(previous.retiredIds ?? []),
      ...demoPathIds(previous),
    ]);
  }
  saveDemoStore(seeded);
  return seeded;
}

/** Calls `listener` after every save or reset. Returns the unsubscribe function. */
export function subscribeDemoStore(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** False once localStorage could not be read or written: progress lasts only for this page load. */
export function isDemoStorePersistent(): boolean {
  // An in-memory stand-in (demo/storageShim.ts) accepts writes but keeps
  // nothing beyond this page.
  if (isMemoryStorage(browserStorage())) return false;
  return persistent;
}
