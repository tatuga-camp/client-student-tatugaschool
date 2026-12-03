import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DemoRoute, dataStepsDone, guideProgress } from "../../demo/guide";
import { DEMO_EXIT_PATH, DEMO_SIGN_UP_PATH } from "../../demo/leave";
import type { DemoTopicId } from "../../demo/mode";
import type { DemoStore } from "../../demo/store";
import { getTopic, nextTopicId } from "../../demo/topics";
import { DEMO_DESKTOP_QUERY } from "./guideStyles";

const FINISH_DISMISSED_KEY = "tatuga-demo-finish-dismissed";

function readTabFlag(key: string): string | null {
  try {
    return window.sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeTabFlag(key: string, value: string | null): void {
  try {
    if (value === null) window.sessionStorage.removeItem(key);
    else window.sessionStorage.setItem(key, value);
  } catch {
    // storage blocked: the card simply shows again after a reload
  }
}

/** True from Tailwind `lg` up, false below, null until the browser has been asked. */
export function useIsDemoDesktop(): boolean | null {
  const [desktop, setDesktop] = useState<boolean | null>(null);
  useEffect(() => {
    const query = window.matchMedia(DEMO_DESKTOP_QUERY);
    const update = () => setDesktop(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  return desktop;
}

// Set once this page starts leaving (Start over, next topic, exit, sign up).
// The page stays mounted until the browser unloads it; nothing it still shows
// is recorded as seen meanwhile.
let leavingPage = false;

// A page still here this long after a way out was pressed did not leave (the
// way there failed or was stopped): it carries on as before. Nothing has
// been changed under it: Start over resets on the entry page.
export const LEAVE_GRACE_MS = 10_000;

/** The entry page's address that starts `topicId` again on a new sample. */
export function startOverUrl(topicId: DemoTopicId, language: "en" | "th"): string {
  return `/demo/${topicId}?lang=${language}&fresh=1`;
}

export function isLeavingDemoPage(): boolean {
  return leavingPage;
}

export function markLeavingDemoPage(leaving = true): void {
  leavingPage = leaving;
}

/**
 * What the checklist shows and its ways out, worked out from the demo store
 * and the app's route. Shared by the phone bar (in the app's own window) and
 * the panel beside the phone frame (in the page around the app).
 */
export function useGuideView(input: {
  topicId: DemoTopicId;
  store: DemoStore;
  route: DemoRoute;
  language: "en" | "th";
  /**
   * Called first by every way out: the page around the phone takes the app
   * out of the phone, so it is not seen working while the tab leaves.
   */
  onLeave?: () => void;
  /** Called when the page turned out not to leave: undo `onLeave`. */
  onStay?: () => void;
}) {
  const { topicId, store, route, language } = input;
  const onLeave = useRef(input.onLeave);
  onLeave.current = input.onLeave;
  const onStay = useRef(input.onStay);
  onStay.current = input.onStay;
  const stayTimer = useRef<number | null>(null);
  const leave = useCallback(() => {
    markLeavingDemoPage();
    onLeave.current?.();
    if (stayTimer.current !== null) window.clearTimeout(stayTimer.current);
    stayTimer.current = window.setTimeout(() => {
      stayTimer.current = null;
      if (!isLeavingDemoPage()) return;
      markLeavingDemoPage(false);
      onStay.current?.();
    }, LEAVE_GRACE_MS);
  }, []);
  useEffect(
    () => () => {
      if (stayTimer.current !== null) window.clearTimeout(stayTimer.current);
    },
    [],
  );
  const topic = getTopic(topicId);
  const progress = useMemo(
    () => guideProgress(topic, store, route),
    [topic, store, route],
  );

  // Ticks draw in only for steps that became done while the guide is open.
  const knownDone = useRef<Set<string> | null>(null);
  const freshDoneIds = knownDone.current
    ? progress.doneIds.filter((id) => !knownDone.current?.has(id))
    : [];
  useEffect(() => {
    knownDone.current = new Set(progress.doneIds);
  }, [progress.doneIds]);

  // A dismissed finish card stays closed for this tab, also across reloads
  // and while the visitor looks around other pages. It comes back only after
  // something the topic had them do is undone and done again.
  const madeEverything = dataStepsDone(topic, progress);
  const [finishDismissed, setFinishDismissed] = useState(
    () => readTabFlag(FINISH_DISMISSED_KEY) === topicId,
  );
  useEffect(() => {
    if (madeEverything) return;
    setFinishDismissed(false);
    writeTabFlag(FINISH_DISMISSED_KEY, null);
  }, [madeEverything]);
  const dismissFinish = useCallback(() => {
    setFinishDismissed(true);
    writeTabFlag(FINISH_DISMISSED_KEY, topicId);
  }, [topicId]);

  // All of these leave with a full page load of the visitor's tab, and none
  // clears the demo flag here: the page stays mounted with demo data until
  // the browser has unloaded it, and a request fired in that gap with the
  // flag already off would go to the real API. The destination ends the demo.
  // Nothing is reset here either: a page that does not leave after all (the
  // load was stopped) must still match its store.
  const startOver = useCallback(() => {
    leave();
    // The entry page makes the new sample (pages/demo/[topic].tsx, fresh=1)
    // and opens its start page.
    window.location.href = startOverUrl(topicId, language);
  }, [topicId, language, leave]);
  const exit = useCallback(() => {
    leave();
    window.location.href = DEMO_EXIT_PATH;
  }, [leave]);
  const signUp = useCallback(() => {
    leave();
    window.location.href = DEMO_SIGN_UP_PATH;
  }, [leave]);
  const nextId = nextTopicId(topicId);
  const goToNextTopic = useCallback(() => {
    if (!nextId) return;
    leave();
    // This topic's place is kept: Back from the next topic returns to it.
    window.location.href = `/demo/${nextId}?lang=${language}`;
  }, [nextId, language, leave]);

  return {
    topic,
    progress,
    freshDoneIds,
    showFinish: progress.finished && !finishDismissed,
    dismissFinish,
    startOver,
    exit,
    signUp,
    nextTopicTitle: nextId ? getTopic(nextId).title(language) : null,
    goToNextTopic,
  };
}
