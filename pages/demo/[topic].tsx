import { useQueryClient } from "@tanstack/react-query";
import Head from "next/head";
import { useRouter } from "next/router";
import { useEffect, useRef, useState } from "react";
import LoadingSpinner from "../../components/common/LoadingSpinner";
import DemoHost from "../../components/demo/DemoHost";
import { useIsDemoDesktop } from "../../components/demo/useGuideView";
import { demoLanguageData } from "../../data/languages/demo";
import { forgetDemoPath, isFramed, recallDemoPath } from "../../demo/frame";
import { demoDisplayLanguage } from "../../demo/language";
import {
  DEMO_TOPIC_IDS,
  DemoTopicId,
  demoTopicUsesWelcome,
  enterDemo,
  exitDemo,
  getDemoLanguage,
  isDemoMode,
} from "../../demo/mode";
import { demoPathCheck } from "../../demo/reentry";
import { installDemoStorageShim } from "../../demo/storageShim";
import { loadDemoStore, resetDemoStore } from "../../demo/store";
import { demoStartUrl } from "../../demo/topics";

// Where the demo's ways out lead. The fallbacks are the public addresses.
const HOMEPAGE_URL =
  process.env.NEXT_PUBLIC_HOMEPAGE_URL || "https://tatugaschool.com";
const TEACHER_APP_URL =
  process.env.NEXT_PUBLIC_MAIN_CLIENT_URL || "https://app.tatugaschool.com";

function asTopic(value: unknown): DemoTopicId | null {
  return DEMO_TOPIC_IDS.find((topic) => topic === value) ?? null;
}

function asLanguage(value: unknown): "en" | "th" | undefined {
  return value === "en" || value === "th" ? value : undefined;
}

type Entered = { topic: DemoTopicId; path: string; language: "en" | "th" };

/**
 * The public way into the demo: /demo/<topic>?lang=<en|th>. Turns demo mode
 * on for this tab and makes sure the topic has its sample data (with
 * &fresh=1, the guide's Start over, a new sample replaces the one kept).
 * Then:
 * - on a computer (lg and up) it stays here and shows the app in a phone
 *   frame beside the checklist panel (components/demo/DemoHost.tsx);
 * - on a phone or a narrow window it replaces the URL with the topic's start
 *   page, and the app fills the screen with the guide's bar at the bottom.
 * /demo/exit (any name that is not a topic) is the way out: it ends the demo
 * and goes on to the homepage's how-to page, or with ?to=sign-up to the
 * teacher app's sign-up page. Runs only in the browser.
 */
export default function DemoEntryPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const isDesktop = useIsDemoDesktop();
  const [entered, setEntered] = useState<Entered | null>(null);
  const [language, setLanguage] = useState<"en" | "th">("en");
  // Start over is carried out once per page load, however often the effect
  // below runs.
  const startedOver = useRef(false);

  useEffect(() => {
    if (!router.isReady) return;
    const urlLanguage = asLanguage(router.query.lang);
    setLanguage(urlLanguage ?? demoDisplayLanguage());

    // Never a frame inside the frame: this page loaded inside the phone (or
    // any other frame) takes over the visitor's tab instead.
    if (isFramed()) {
      try {
        window.top?.location.replace(window.location.href);
      } catch {
        // a stranger's frame: nothing to take over, and no demo in it
      }
      return;
    }

    const topic = asTopic(router.query.topic);
    if (!topic) {
      // The demo ends here, on a page that shows no demo data and sends no
      // requests, before going on.
      exitDemo();
      forgetDemoPath();
      window.location.replace(
        router.query.to === "sign-up"
          ? `${TEACHER_APP_URL}/auth/sign-up`
          : `${HOMEPAGE_URL}/how-to`,
      );
      return;
    }

    // A browser that blocks site data: the real screens read storage
    // directly, so give them an in-memory one for this page load.
    installDemoStorageShim();
    // The demo always has a language of its own: the card's, else the one it
    // already had, else the app's usual detection. The saved preference of a
    // real student on this device is read here once and never written.
    const demoLanguage =
      urlLanguage ?? getDemoLanguage() ?? demoDisplayLanguage();
    enterDemo(topic, demoLanguage);
    if (!isDemoMode()) {
      // The flag did not take: an app page would ask the real API.
      window.location.replace(`${HOMEPAGE_URL}/how-to`);
      return;
    }
    // Start over (components/demo/useGuideView.ts): the new sample is made
    // here, once the page that asked for it is gone, so that page can never
    // be left showing a sample the store no longer has.
    const fresh = router.query.fresh === "1";
    if (fresh && !startedOver.current) {
      startedOver.current = true;
      resetDemoStore(topic);
    }
    const store = loadDemoStore(topic);
    // Nothing fetched before the flag was set may be shown in the demo.
    queryClient.clear();

    // A how-to card (it carries ?lang=) opens the topic on its start page.
    // Without it this is a reload, or the app handing over to the phone
    // frame: come back to the screen the visitor was on, if it still is one.
    const start = demoStartUrl(topic, store);
    const fromCard = urlLanguage !== undefined || fresh;
    const remembered = fromCard ? null : recallDemoPath(topic);
    const path =
      remembered &&
      demoPathCheck(remembered, store, demoTopicUsesWelcome(topic)) === "stay"
        ? remembered
        : start;
    if (fromCard) {
      forgetDemoPath(topic);
      // Drop ?lang= so a reload keeps the language chosen since, and
      // &fresh=1 so it keeps the sample.
      window.history.replaceState(window.history.state, "", `/demo/${topic}`);
    }
    setLanguage(demoLanguage);
    setEntered({ topic, path, language: demoLanguage });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    router.isReady,
    router.query.topic,
    router.query.lang,
    router.query.fresh,
  ]);

  // A phone or a narrow window (also a window made narrow later): the app
  // itself, full screen, on the page the visitor is on.
  const narrow = entered !== null && isDesktop === false;
  useEffect(() => {
    if (!entered || !narrow) return;
    // A client-side change of page, not a page load: a browser that blocks
    // site data keeps the demo in this page's memory only.
    void router.replace(recallDemoPath(entered.topic) ?? entered.path);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entered, narrow]);

  return (
    <>
      <Head>
        <title>Tatuga School Demo</title>
        <meta name="robots" content="noindex" />
      </Head>
      {entered && isDesktop ? (
        <DemoHost
          key={entered.topic}
          topicId={entered.topic}
          startPath={entered.path}
          language={entered.language}
        />
      ) : (
        <div className="flex h-dvh flex-col items-center justify-center gap-3 bg-background-color font-Anuphan text-icon-color">
          <LoadingSpinner width="40px" />
          <p>{demoLanguageData.opening(language)}</p>
        </div>
      )}
    </>
  );
}
