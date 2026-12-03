import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { flushSync } from "react-dom";
import { demoLanguageData as t } from "../../data/languages/demo";
import {
  FRAME_SOURCE,
  FrameState,
  asAppMessage,
  postToApp,
  recallDemoPath,
  rememberDemoPath,
} from "../../demo/frame";
import type { DemoRoute } from "../../demo/guide";
import { DemoTopicId, demoWindowName } from "../../demo/mode";
import {
  DemoStore,
  isDemoStorePersistent,
  loadDemoStore,
} from "../../demo/store";
import DemoPanel from "./DemoPanel";
import { DemoPhone } from "./DemoPhone";
import FinishCard from "./FinishCard";
import { GUIDE_CSS } from "./guideStyles";
import {
  isLeavingDemoPage,
  markLeavingDemoPage,
  useGuideView,
} from "./useGuideView";

type Props = {
  topicId: DemoTopicId;
  /** The app page the phone opens on. */
  startPath: string;
  /** The language until the app inside reports its own. */
  language: "en" | "th";
};

const NO_ROUTE: DemoRoute = { pathname: "", query: {} };

// The page behind the phone: background-color with a soft primary-color glow.
const STAGE_BACKGROUND =
  "radial-gradient(60% 55% at 50% 45%, rgba(44,124,209,0.16), rgba(44,124,209,0) 70%), #F7F8FA";

/**
 * The demo on a computer (lg and up): the real student app in a phone frame,
 * with the checklist panel to its right.
 *
 * The app runs in a same-origin iframe sized like a phone, so it sees a real
 * 390px viewport and lays itself out as on a phone. The ring is drawn by the
 * app inside the phone (components/demo/DemoGuide.tsx). The panel out here
 * works from what the app tells it (demo/frame.ts).
 */
function DemoHost({ topicId, startPath, language }: Props) {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [state, setState] = useState<FrameState | null>(null);
  // Until the app has spoken: the store as this page reads it.
  const [ownStore] = useState<DemoStore>(() => loadDemoStore(topicId));
  const [ownPersistent, setOwnPersistent] = useState(true);
  useEffect(() => {
    setOwnPersistent(isDemoStorePersistent());
  }, []);
  // The iframe's address and name are set once: changing either later would
  // load the app again and throw away where the visitor is.
  const [frame, setFrame] = useState(() => ({
    src: startPath,
    name: demoWindowName(topicId, language),
  }));
  // The app goes back into the phone (the page did not leave after all, or
  // the browser brought it back): on the screen the visitor was on.
  const comeBack = useCallback(() => {
    markLeavingDemoPage(false);
    setFrame((was) => ({ ...was, src: recallDemoPath(topicId) ?? was.src }));
    setLeaving(false);
  }, [topicId]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (event.source !== frameRef.current?.contentWindow) return;
      const message = asAppMessage(event.data);
      if (!message || message.state.topic !== topicId) return;
      if (isLeavingDemoPage()) return;
      setState(message.state);
      rememberDemoPath(topicId, message.state.path);
    };
    window.addEventListener("message", onMessage);
    // The app may have loaded, and spoken, before this was listening.
    postToApp(frameRef.current, { source: FRAME_SOURCE, type: "hello" });
    return () => window.removeEventListener("message", onMessage);
  }, [topicId]);

  // A browser Back from the page left to (back-forward cache) shows this
  // page again: listen to the app again.
  useEffect(() => {
    const restored = (event: PageTransitionEvent) => {
      if (event.persisted) comeBack();
    };
    window.addEventListener("pageshow", restored);
    return () => window.removeEventListener("pageshow", restored);
  }, [comeBack]);

  const lang = state?.language ?? language;
  const store = state?.store ?? ownStore;
  const route = state?.route ?? NO_ROUTE;
  // Leaving (Start over, Exit, Sign up, next topic): the app comes out of the
  // phone at once.
  const [leaving, setLeaving] = useState(false);
  const onLeave = useCallback(() => {
    flushSync(() => setLeaving(true));
  }, []);
  const view = useGuideView({
    topicId,
    store,
    route,
    language: lang,
    onLeave,
    onStay: comeBack,
  });

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  // The step's panel button is carried out inside the app, where the fake
  // server and the screens' cached data are.
  const [actionBusy, setActionBusy] = useState(false);
  const busyTimer = useRef<number | null>(null);
  const runAction = useCallback((stepId: string) => {
    postToApp(frameRef.current, {
      source: FRAME_SOURCE,
      type: "action",
      stepId,
    });
    // No reply is waited for: the step ticks when the store changes.
    setActionBusy(true);
    if (busyTimer.current !== null) window.clearTimeout(busyTimer.current);
    busyTimer.current = window.setTimeout(() => setActionBusy(false), 800);
  }, []);
  useEffect(
    () => () => {
      if (busyTimer.current !== null) window.clearTimeout(busyTimer.current);
    },
    [],
  );

  const title = useMemo(() => t.phoneTitle(lang), [lang]);

  return (
    <div
      data-demo-guide="host"
      className="fixed inset-0 flex font-Anuphan text-icon-color"
      style={{ background: STAGE_BACKGROUND }}
    >
      <style>{GUIDE_CSS}</style>
      <DemoPhone label={t.studentView(lang)}>
        {!leaving && (
          <iframe
            ref={frameRef}
            src={frame.src}
            name={frame.name}
            title={title}
            data-demo-frame=""
            onLoad={() =>
              postToApp(frameRef.current, {
                source: FRAME_SOURCE,
                type: "hello",
              })
            }
            className="absolute inset-0 block h-full w-full border-0 bg-background-color"
          />
        )}
      </DemoPhone>
      <DemoPanel
        language={lang}
        topic={view.topic}
        progress={view.progress}
        freshDoneIds={view.freshDoneIds}
        persistent={state?.persistent ?? ownPersistent}
        onAction={runAction}
        actionBusy={actionBusy}
        onStartOver={view.startOver}
        onExit={view.exit}
        onSignUp={view.signUp}
      />
      {view.showFinish && (
        <FinishCard
          language={lang}
          title={view.topic.finishTitle(lang)}
          body={view.topic.finishBody(lang)}
          nextTopicTitle={view.nextTopicTitle}
          onNextTopic={view.goToNextTopic}
          onSignUp={view.signUp}
          onBackToHowTo={view.exit}
          onDismiss={view.dismissFinish}
        />
      )}
    </div>
  );
}

export default DemoHost;
