// Which pages belong to the demo.
//
// A demo page opened without the demo flag (a new tab, a pasted link) would
// ask the real API for a demo id and bounce to the welcome page.
// demoTopicForPath spots such a URL: one whose ids belong to a demo store
// kept in this browser. Read-only; it never seeds or changes a store.
//
// The other way round, a tab in demo mode that loads a real page must leave
// the demo: demoPathCheck / demoLoadCheck.

import { DEMO_CLASS_CODE, DEMO_TOPIC_IDS, demoTopicUsesWelcome } from "./mode";
import type { DemoTopicId } from "./mode";

const MONGO_ID = /^[0-9a-f]{24}$/;

type StoredIds = {
  language?: unknown;
  subjects?: Array<{ id?: unknown }>;
  students?: Array<{ id?: unknown }>;
  assignments?: Array<{ id?: unknown }>;
  retiredIds?: unknown;
};

/** Ids the demo used to have: replaced by Start over. */
function retiredIdsOf(store: StoredIds): Set<string> {
  const ids = new Set<string>();
  if (Array.isArray(store.retiredIds)) {
    for (const id of store.retiredIds) {
      if (typeof id === "string") ids.add(id);
    }
  }
  return ids;
}

function idsOf(store: StoredIds): Set<string> {
  const ids = new Set<string>();
  for (const list of [store.subjects, store.students, store.assignments]) {
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      if (typeof item?.id === "string") ids.add(item.id);
    }
  }
  return ids;
}

function splitPath(path: string): { pathname: string; query: URLSearchParams } {
  const withoutHash = path.split("#")[0];
  const at = withoutHash.indexOf("?");
  return {
    pathname: at < 0 ? withoutHash : withoutHash.slice(0, at),
    query: new URLSearchParams(at < 0 ? "" : withoutHash.slice(at + 1)),
  };
}

const pathIdsOf = (pathname: string) =>
  pathname.split("/").filter((segment) => MONGO_ID.test(segment));

/** Where the demo's pages live, besides /demo/, /welcome and /. */
const DEMO_PAGE_PREFIXES = ["/subject/", "/student/"];

/** True for the pick-your-name page of the demo's own class code. */
export function isDemoCodePath(path: string): boolean {
  const { pathname, query } = splitPath(path);
  return (
    pathname === "/" &&
    (query.get("subject_code") ?? "").trim().toLowerCase() === DEMO_CLASS_CODE
  );
}

function parseStored(
  topic: DemoTopicId,
  getItem: (key: string) => string | null,
): StoredIds | null {
  let raw: string | null = null;
  try {
    raw = getItem(`demo:${topic}`);
  } catch {
    raw = null;
  }
  if (!raw) return null;
  try {
    const store = JSON.parse(raw) as StoredIds;
    return typeof store === "object" && store !== null ? store : null;
  } catch {
    return null;
  }
}

const languageOf = (store: StoredIds): "en" | "th" | null =>
  store.language === "en" || store.language === "th" ? store.language : null;

/**
 * The topic whose stored demo data owns `path`, with that store's language:
 * a path carrying one of its ids, or the demo class code's pick-your-name
 * page for a topic that runs through it.
 */
export function demoTopicForPath(
  path: string,
  getItem: (key: string) => string | null,
): { topic: DemoTopicId; language: "en" | "th" | null } | null {
  const { pathname } = splitPath(path);
  const pathIds = pathIdsOf(pathname);
  const codePage = isDemoCodePath(path);
  if (pathIds.length === 0 && !codePage) return null;

  for (const topic of DEMO_TOPIC_IDS) {
    const store = parseStored(topic, getItem);
    if (!store) continue;
    if (codePage) {
      if (demoTopicUsesWelcome(topic)) {
        return { topic, language: languageOf(store) };
      }
      continue;
    }
    const ids = idsOf(store);
    // An id the demo used to have counts too: the tab enters the demo and
    // demoPathCheck then sends it to the topic's start page.
    const retired = retiredIdsOf(store);
    if (pathIds.some((id) => ids.has(id) || retired.has(id))) {
      return { topic, language: languageOf(store) };
    }
  }
  return null;
}

/**
 * What to do with a page while the tab is in demo mode:
 * - "stay": a demo page;
 * - "leave": a real page. The welcome page and the pick-your-name page
 *   (`/welcome`, `/`) in a topic whose path does not run through them
 *   (`usesWelcome` false), the pick-your-name page of a real class code in
 *   any topic, a path naming a subject, student or assignment that is not
 *   in the demo store (a bookmark, a teacher's QR link), or any page that is
 *   not a subject's or a student's (a public progress or word-cloud link).
 *   The demo must end and the real app load;
 * - "restart": the path names something the demo no longer has (replaced by
 *   Start over), or the demo store itself is gone (it was kept in memory
 *   only): open the topic again at its start page.
 */
export function demoPathCheck(
  path: string,
  store: StoredIds | null,
  usesWelcome: boolean,
): "stay" | "leave" | "restart" {
  const { pathname, query } = splitPath(path);
  // The demo's own entry and exit pages look after themselves.
  if (pathname.startsWith("/demo/")) return "stay";
  if (pathname === "/welcome") return usesWelcome ? "stay" : "leave";
  if (pathname === "/") {
    if (!usesWelcome) return "leave";
    // No code: the server sends "/" to the welcome page anyway.
    return !query.has("subject_code") || isDemoCodePath(path)
      ? "stay"
      : "leave";
  }
  // Every other demo page is a subject's or a student's and names it by id.
  // Anything else is the real app's: the public pages (/progress/<token>,
  // /word-cloud/..., /qr-code-attendance/...) carry tokens or ids of real
  // records and are filled in by the server.
  if (!DEMO_PAGE_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
    return "leave";
  }
  const pathIds = pathIdsOf(pathname);
  if (pathIds.length === 0) return "leave";
  if (!store) return "restart";
  const ids = idsOf(store);
  if (pathIds.some((id) => ids.has(id))) return "stay";
  const retired = retiredIdsOf(store);
  return pathIds.some((id) => retired.has(id)) ? "restart" : "leave";
}

/**
 * demoPathCheck for a tab in demo mode, with one more answer. A path that is
 * not the tab's topic's may still be a demo page: another topic's (Back after
 * "Next topic"). Leaving the demo there would send that page's requests,
 * which carry demo ids, to the real API. "switch": the tab must go over to
 * the topic whose stored demo owns the path.
 */
export function demoLoadCheck(
  path: string,
  topic: DemoTopicId,
  store: StoredIds | null,
  getItem: (key: string) => string | null,
):
  | { action: "stay" | "leave" | "restart" }
  | { action: "switch"; topic: DemoTopicId; language: "en" | "th" | null } {
  const action = demoPathCheck(path, store, demoTopicUsesWelcome(topic));
  if (action !== "leave") return { action };
  const owner = demoTopicForPath(path, getItem);
  // The tab's own topic can only come back when its kept store and the one
  // read here disagree; switching to it would reload for ever.
  if (!owner || owner.topic === topic) return { action };
  return { action: "switch", topic: owner.topic, language: owner.language };
}

/**
 * A page the browser brings back from its back/forward cache runs no mount
 * effects, so it may no longer match the tab: a demo page restored after the
 * demo ended (Exit, Sign up, then Back) would ask the real API for demo ids,
 * and a real page restored inside the demo would ask the demo for real ids.
 * The same goes for a demo page restored after Start over replaced the
 * demo's data. True when such a page must be reloaded so the checks run
 * again.
 * `topicWhenHidden` is the tab's demo topic at the moment the page was put
 * away (pagehide). `path` is the restored page's path and `peekStore` reads
 * the demo store as it is kept now; it is called only inside the demo.
 */
export function isStaleRestoredPage(
  persisted: boolean,
  topicWhenHidden: DemoTopicId | null,
  topicNow: DemoTopicId | null,
  path: string,
  peekStore: (topic: DemoTopicId) => StoredIds | null,
): boolean {
  if (!persisted) return false;
  if (topicWhenHidden !== topicNow) return true;
  if (topicNow === null) return false;
  return (
    demoPathCheck(path, peekStore(topicNow), demoTopicUsesWelcome(topicNow)) !==
    "stay"
  );
}
