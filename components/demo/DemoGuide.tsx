import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/router";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  DemoRoute,
  markGuideSeen,
  pendingSeenGuides,
  stepTargets,
} from "../../demo/guide";
import {
  FRAME_SOURCE,
  FrameState,
  asHostMessage,
  isInDemoFrame,
  postToHost,
  rememberDemoPath,
} from "../../demo/frame";
import { subscribeDemoUnavailable } from "../../demo/adapter";
import { DemoTopicId, getDemoTopic } from "../../demo/mode";
import { handleDemoRequest } from "../../demo/server/router";
import {
  DemoStore,
  isDemoStorePersistent,
  loadDemoStore,
  saveDemoStore,
  subscribeDemoStore,
} from "../../demo/store";
import { getTopic } from "../../demo/topics";
import { demoLanguageData } from "../../data/languages/demo";
import { useGetLanguage } from "../../react-query";
import { DESK_QUERY } from "../../utils/layoutQueries";
import DemoBar from "./DemoBar";
import FinishCard from "./FinishCard";
import GuideRing from "./GuideRing";
import { GUIDE_CSS, GUIDE_Z } from "./guideStyles";
import {
  isLeavingDemoPage,
  markLeavingDemoPage,
  useGuideView,
  useIsDemoDesktop,
} from "./useGuideView";

const BAR_CLASS = "demo-guide-bar";
// How long the "Not available in the demo" notice stays up.
const NOTICE_MS = 3500;
// How long a "seen" step's element must stay on screen to count.
const SEEN_DWELL_MS = 600;

// The app ends where the phone bar begins: its frame and everything laid out
// by the screen's height (components/app/PhoneFrame.tsx) give up the bar's
// height, so the bar never covers the tab bar or the foot of a sheet. Only
// while the bar is shown (the class is on <html>). No quotes, ampersands,
// < or > in it.
const LAYOUT_CSS = `
html.${BAR_CLASS} .app-frame { height: calc(100dvh - var(--demo-bar-space, 0px)); }
html.${BAR_CLASS} .phone-screen { --screen-h: calc(100dvh - var(--demo-bar-space, 0px)); }
@media ${DESK_QUERY} {
  html.${BAR_CLASS} .app-frame { height: auto; bottom: var(--demo-bar-space, 0px); }
  html.${BAR_CLASS} .app-frame-card .phone-screen { --screen-h: calc(100dvh - 48px - var(--demo-bar-space, 0px)); }
}
`;

// Inside the phone frame on a computer: a phone shows no scrollbars, so the
// panes scroll (wheel, trackpad, touch) without the desktop's bars.
const FRAMED_CSS = `
* { scrollbar-width: none; }
*::-webkit-scrollbar { display: none; }
`;

/**
 * True while an open modal of the app (aria-modal: an expanded sheet, the
 * turned-in screen) stands over `element`, which then is not seen.
 */
function isUnderAppModal(element: Element): boolean {
  return Array.from(document.querySelectorAll('[aria-modal="true"]')).some(
    (modal) =>
      modal.getClientRects().length > 0 &&
      !modal.closest("[data-demo-guide]") &&
      !modal.contains(element) &&
      !element.contains(modal),
  );
}

/** True when an element `data-guide="<name>"` outside the guide itself takes up room on the page. */
function isGuideOnScreen(name: string): boolean {
  const selector = `[data-guide="${CSS.escape(name)}"]`;
  return Array.from(document.querySelectorAll(selector)).some(
    (element) =>
      element.getClientRects().length > 0 &&
      getComputedStyle(element).visibility !== "hidden" &&
      !element.closest("[data-demo-guide]") &&
      // A tab pane that is not the open one is kept in the page but inert.
      !element.closest("[inert]") &&
      !isUnderAppModal(element),
  );
}

/**
 * Completes the topic's "seen" steps: watches the page for their elements
 * and records each name in the store the first time it is on screen.
 */
function useSeenGuides(topicId: DemoTopicId, names: string[]): void {
  // A string, so the effect restarts only when the waiting names change.
  const key = names.join(" ");
  useEffect(() => {
    // Back from the page left to (back-forward cache): watch again.
    const restored = (event: PageTransitionEvent) => {
      if (event.persisted) markLeavingDemoPage(false);
    };
    window.addEventListener("pageshow", restored);
    return () => window.removeEventListener("pageshow", restored);
  }, []);
  useEffect(() => {
    const waiting = key === "" ? [] : key.split(" ");
    if (waiting.length === 0) return;
    let frame = 0;
    let recheck: number | undefined;
    // When each name came on screen; it counts once it has stayed there
    // SEEN_DWELL_MS (not when it flashes by as a pop-up closes and the page
    // behind it slides away).
    const since = new Map<string, number>();
    const check = () => {
      frame = 0;
      if (isLeavingDemoPage()) return;
      const now = Date.now();
      const onScreen = waiting.filter(isGuideOnScreen);
      for (const name of waiting) {
        if (!onScreen.includes(name)) since.delete(name);
      }
      const found = onScreen.filter((name) => {
        if (!since.has(name)) since.set(name, now);
        return now - (since.get(name) ?? now) >= SEEN_DWELL_MS;
      });
      if (found.length < onScreen.length) {
        window.clearTimeout(recheck);
        recheck = window.setTimeout(schedule, SEEN_DWELL_MS);
      }
      if (found.length === 0) return;
      const store = loadDemoStore(topicId);
      let changed = false;
      for (const name of found) changed = markGuideSeen(store, name) || changed;
      if (changed) saveDemoStore(store);
    };
    const schedule = () => {
      if (frame === 0) frame = window.requestAnimationFrame(check);
    };
    check();
    const observer = new MutationObserver(schedule);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: [
        "class",
        "style",
        "hidden",
        "open",
        "inert",
        "data-guide",
      ],
    });
    return () => {
      observer.disconnect();
      window.clearTimeout(recheck);
      if (frame !== 0) window.cancelAnimationFrame(frame);
    };
  }, [topicId, key]);
}

/**
 * The demo guide inside the app's own window. Renders nothing outside demo
 * mode, and nothing on the demo's entry page (it draws its own).
 *
 * - In the phone frame (a computer): only the ring on the real control. The
 *   checklist is the panel of the page around the phone; this tells that
 *   page the store and the route, and carries out its step buttons.
 * - Outside it on a phone or a narrow window: the bar at the bottom, its
 *   sheet, the ring and the finish card.
 * - Outside it on a computer (a reload, a pasted link, a window made wider):
 *   hands over to the phone frame page.
 */
function DemoGuide() {
  const [topicId, setTopicId] = useState<DemoTopicId | null>(null);
  const router = useRouter();

  // Read after mount only: the server render and first paint never show it.
  useEffect(() => {
    setTopicId(getDemoTopic());
  }, [router.asPath]);

  if (!topicId || router.pathname.startsWith("/demo/")) return null;
  return <ActiveGuide topicId={topicId} />;
}

function ActiveGuide({ topicId }: { topicId: DemoTopicId }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const isDesktop = useIsDemoDesktop();
  // Fixed for the life of the page: a window does not move in or out of a frame.
  const [framed] = useState(() => isInDemoFrame());

  const [store, setStore] = useState<DemoStore>(() => loadDemoStore(topicId));
  const [persistent, setPersistent] = useState(true);
  useEffect(() => {
    const refresh = () => {
      setStore(loadDemoStore(topicId));
      setPersistent(isDemoStorePersistent());
    };
    refresh();
    return subscribeDemoStore(refresh);
  }, [topicId]);

  const detected = useGetLanguage().data;
  const lang = detected ?? store.language;

  const route: DemoRoute = useMemo(
    () => ({ pathname: router.pathname, query: router.query }),
    [router.pathname, router.query],
  );
  const view = useGuideView({ topicId, store, route, language: lang });
  const { topic, progress } = view;
  useSeenGuides(topicId, pendingSeenGuides(topic, store));

  // A step's panel button: its requests go to the fake server, then every
  // query is fetched again so the screen shows what changed.
  const [actionBusy, setActionBusy] = useState(false);
  const runAction = useCallback(
    (stepId: string) => {
      const step = getTopic(topicId).steps.find((item) => item.id === stepId);
      if (!step?.action) return;
      setActionBusy(true);
      try {
        for (const request of step.action.requests(loadDemoStore(topicId))) {
          handleDemoRequest({
            method: request.method,
            path: request.path,
            query: {},
            body: request.body,
          });
        }
        void queryClient.invalidateQueries();
      } finally {
        setActionBusy(false);
      }
    },
    [topicId, queryClient],
  );

  // Saving something the demo does not have: a short notice over the app,
  // whatever the screen itself makes of the refusal.
  const [noticeOpen, setNoticeOpen] = useState(false);
  useEffect(() => {
    let timer: number | undefined;
    const unsubscribe = subscribeDemoUnavailable(() => {
      setNoticeOpen(true);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setNoticeOpen(false), NOTICE_MS);
    });
    return () => {
      unsubscribe();
      window.clearTimeout(timer);
    };
  }, []);

  // In the phone frame: tell the page around the phone what it needs for the
  // panel, on every change, and whenever it asks.
  const frameState: FrameState = useMemo(
    () => ({
      topic: topicId,
      language: lang,
      path: router.asPath,
      route,
      store,
      persistent,
    }),
    [topicId, lang, router.asPath, route, store, persistent],
  );
  const latestState = useRef(frameState);
  latestState.current = frameState;
  useEffect(() => {
    if (!framed || !router.isReady) return;
    postToHost({ source: FRAME_SOURCE, type: "state", state: frameState });
  }, [framed, router.isReady, frameState]);
  useEffect(() => {
    if (!framed) return;
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (event.source !== window.parent) return;
      const message = asHostMessage(event.data);
      if (!message) return;
      if (message.type === "hello") {
        postToHost({
          source: FRAME_SOURCE,
          type: "state",
          state: latestState.current,
        });
      } else {
        runAction(message.stepId);
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [framed, runAction]);

  // On a computer outside the frame: the phone frame page takes over, on the
  // screen the visitor is on.
  const handingOver = !framed && isDesktop === true && router.isReady;
  useEffect(() => {
    if (!handingOver) return;
    // The address bar, not router.asPath: until the router is ready that is
    // the page's pattern ("/subject/[subjectId]"), not its path.
    rememberDemoPath(
      topicId,
      window.location.pathname + window.location.search,
    );
    // A client-side change of page, not a page load: a browser that blocks
    // site data keeps the demo in this page's memory only.
    void router.replace(`/demo/${topicId}`);
    // Once, with the path as it is now.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [handingOver, topicId]);

  // Make room for the phone bar.
  const showBar = !framed && isDesktop === false;
  const [barHeight, setBarHeight] = useState(0);
  useEffect(() => {
    if (!showBar) return;
    const html = document.documentElement;
    html.classList.add(BAR_CLASS);
    return () => html.classList.remove(BAR_CLASS);
  }, [showBar]);
  useEffect(() => {
    if (!showBar) return;
    const html = document.documentElement;
    html.style.setProperty("--demo-bar-space", `${Math.ceil(barHeight)}px`);
    return () => {
      html.style.removeProperty("--demo-bar-space");
    };
  }, [showBar, barHeight]);

  const targets = progress.currentStep
    ? stepTargets(progress.currentStep, route)
    : [];
  // The finish card is the page's (in the frame: the page around the phone).
  const showFinish = view.showFinish && showBar;
  const showRing = (framed || showBar) && !view.showFinish;

  return (
    <>
      <style>{GUIDE_CSS + LAYOUT_CSS + (framed ? FRAMED_CSS : "")}</style>
      {showBar && (
        <DemoBar
          language={lang}
          topic={topic}
          progress={progress}
          freshDoneIds={view.freshDoneIds}
          persistent={persistent}
          onAction={runAction}
          actionBusy={actionBusy}
          onStartOver={view.startOver}
          onExit={view.exit}
          onSignUp={view.signUp}
          onHeight={setBarHeight}
        />
      )}
      {showRing && <GuideRing targets={targets} />}
      {noticeOpen && (
        <div
          role="status"
          data-demo-guide="notice"
          style={{
            zIndex: GUIDE_Z.sheet,
            top: "calc(env(safe-area-inset-top) + 12px)",
          }}
          className="demo-fade-in pointer-events-none fixed inset-x-3 flex justify-center font-Anuphan"
        >
          <span className="max-w-sm rounded-2xl border-2 border-icon-color/15 bg-white px-4 py-2.5 text-center text-sm font-semibold leading-snug text-icon-color shadow-[0_8px_24px_rgba(56,55,103,0.25)]">
            <span className="mr-2 rounded-full bg-warning-color px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide">
              {demoLanguageData.demoBadge(lang)}
            </span>
            {demoLanguageData.unavailable(lang)}
          </span>
        </div>
      )}
      {showFinish && (
        <FinishCard
          language={lang}
          title={topic.finishTitle(lang)}
          body={topic.finishBody(lang)}
          nextTopicTitle={view.nextTopicTitle}
          onNextTopic={view.goToNextTopic}
          onSignUp={view.signUp}
          onBackToHowTo={view.exit}
          onDismiss={view.dismissFinish}
        />
      )}
    </>
  );
}

export default DemoGuide;
