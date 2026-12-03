// How the page around the phone (components/demo/DemoHost.tsx) and the app
// inside it (components/demo/DemoGuide.tsx) talk.
//
// On a computer the demo runs the student app in a same-origin iframe sized
// like a phone, so the app sees a real 390px viewport. The fake server, the
// demo store and the ring live inside the iframe; the checklist panel and the
// finish card live outside it. They talk with window.postMessage:
//
//   app  -> host  "state"   the store, the route and the language, sent on
//                           load, after every store change and every route
//                           change. The host works out progress from it, so
//                           the panel is right even when site data is blocked
//                           and the two windows share no storage.
//   host -> app   "hello"   asks for a "state" (the host mounted after the app
//                           had already sent one).
//   host -> app   "action"  the panel's step button was pressed: the app runs
//                           the step's requests on its fake server.
//
// Both sides check the sender: same origin, and the very window they expect.

import type { DemoRoute } from "./guide";
import type { DemoTopicId } from "./mode";
import { DEMO_TOPIC_IDS } from "./mode";
import type { DemoStore } from "./store";

export const FRAME_SOURCE = "tatuga-demo";

/** Width and height of the phone's screen, in CSS px: what the framed app sees. */
export const PHONE_WIDTH = 390;
export const PHONE_HEIGHT = 844;

export type FrameState = {
  topic: DemoTopicId;
  language: "en" | "th";
  /** The framed app's path with its query, to come back to after a reload. */
  path: string;
  route: DemoRoute;
  store: DemoStore;
  /** False when the app could not keep the store beyond this page load. */
  persistent: boolean;
};

export type AppMessage = {
  source: typeof FRAME_SOURCE;
  type: "state";
  state: FrameState;
};

export type HostMessage =
  | { source: typeof FRAME_SOURCE; type: "hello" }
  | { source: typeof FRAME_SOURCE; type: "action"; stepId: string };

/**
 * True for a path of this site: one leading slash. "//host/x" and "/\host/x"
 * are addresses of another site to a browser, and control characters are
 * dropped by it before it reads the address.
 */
export function isAppPath(path: unknown): path is string {
  return (
    typeof path === "string" &&
    path.startsWith("/") &&
    !path.startsWith("//") &&
    !path.startsWith("/\\") &&
    !/[\u0000-\u001f]/.test(path)
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** The message as an app message, or null for anything else. */
export function asAppMessage(data: unknown): AppMessage | null {
  if (!isRecord(data) || data.source !== FRAME_SOURCE) return null;
  if (data.type !== "state" || !isRecord(data.state)) return null;
  const state = data.state;
  if (!DEMO_TOPIC_IDS.some((topic) => topic === state.topic)) return null;
  if (state.language !== "en" && state.language !== "th") return null;
  if (typeof state.path !== "string" || !isAppPath(state.path)) return null;
  if (!isRecord(state.route) || typeof state.route.pathname !== "string") {
    return null;
  }
  if (!isRecord(state.route.query)) return null;
  if (!isRecord(state.store) || state.store.topic !== state.topic) return null;
  return data as unknown as AppMessage;
}

/** The message as a host message, or null for anything else. */
export function asHostMessage(data: unknown): HostMessage | null {
  if (!isRecord(data) || data.source !== FRAME_SOURCE) return null;
  if (data.type === "hello") return { source: FRAME_SOURCE, type: "hello" };
  if (data.type === "action" && typeof data.stepId === "string") {
    return { source: FRAME_SOURCE, type: "action", stepId: data.stepId };
  }
  return null;
}

type WindowLike = {
  parent?: unknown;
  location?: { pathname?: string; origin?: string };
};

/**
 * True when `win` is the app inside the demo's phone frame: its parent is a
 * different window, of this same site, showing a /demo/ page. A page that
 * frames the app from elsewhere throws on access and counts as no frame.
 */
export function isInDemoFrame(win?: WindowLike): boolean {
  const self = win ?? (typeof window === "undefined" ? undefined : window);
  if (!self) return false;
  try {
    const parent = self.parent as WindowLike | undefined;
    if (!parent || parent === self) return false;
    const pathname = parent.location?.pathname;
    return (
      typeof pathname === "string" &&
      pathname.startsWith("/demo/") &&
      parent.location?.origin === self.location?.origin
    );
  } catch {
    return false;
  }
}

/** True when this window sits in any frame at all, the demo's or a stranger's. */
export function isFramed(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.parent !== window;
  } catch {
    return true;
  }
}

/**
 * The window whose address bar the visitor sees: the page around the phone
 * when this is the framed app, else this window.
 */
export function demoTopWindow(): Window {
  return isInDemoFrame() ? window.parent : window;
}

/** App -> host. Does nothing outside the demo's frame. */
export function postToHost(message: AppMessage): void {
  if (!isInDemoFrame()) return;
  try {
    window.parent.postMessage(message, window.location.origin);
  } catch {
    // the host is gone (the page is unloading)
  }
}

/** Host -> app. */
export function postToApp(
  frame: HTMLIFrameElement | null,
  message: HostMessage,
): void {
  try {
    frame?.contentWindow?.postMessage(message, window.location.origin);
  } catch {
    // the frame is gone or mid-navigation; the app says hello again by itself
  }
}

/**
 * The scale that fits the phone (screen plus `chrome` px of bezel on each
 * axis) into the room there is, never above 1 and never below `min`.
 */
export function phoneScale(
  room: { width: number; height: number },
  chrome: { width: number; height: number },
  min = 0.4,
): number {
  const byHeight = room.height / (PHONE_HEIGHT + chrome.height);
  const byWidth = room.width / (PHONE_WIDTH + chrome.width);
  const scale = Math.min(1, byHeight, byWidth);
  if (!Number.isFinite(scale)) return 1;
  return Math.max(min, scale);
}

// Where the app was, so a reload of the page around the phone (or a window
// resized across the breakpoint) comes back to the same screen. Kept per
// topic: Back after "Next topic" returns to where the earlier topic was left.
const PATH_KEY = "tatuga-demo-path";
const pathKey = (topic: DemoTopicId) => `${PATH_KEY}:${topic}`;

/** A page the app can be sent back to: this site's, and not the entry page. */
const isRememberable = (path: unknown): path is string =>
  isAppPath(path) && !path.startsWith("/demo/");

function tabStorage(): Storage | null {
  try {
    return window.sessionStorage ?? null;
  } catch {
    return null;
  }
}

/** Remembers the app's path for `topic`. Kept for this tab only; best effort. */
export function rememberDemoPath(topic: DemoTopicId, path: string): void {
  if (typeof window === "undefined") return;
  if (!isRememberable(path)) return;
  try {
    tabStorage()?.setItem(pathKey(topic), path);
  } catch {
    // not remembered: the topic opens on its start page
  }
}

/** The path remembered for `topic`, or null. */
export function recallDemoPath(topic: DemoTopicId): string | null {
  if (typeof window === "undefined") return null;
  try {
    const path = tabStorage()?.getItem(pathKey(topic));
    return isRememberable(path) ? path : null;
  } catch {
    return null;
  }
}

/** Forgets the path remembered for `topic`; with no topic, for every topic. */
export function forgetDemoPath(topic?: DemoTopicId): void {
  if (typeof window === "undefined") return;
  try {
    const storage = tabStorage();
    for (const id of topic ? [topic] : DEMO_TOPIC_IDS) {
      storage?.removeItem(pathKey(id));
    }
  } catch {
    // nothing to forget
  }
}
