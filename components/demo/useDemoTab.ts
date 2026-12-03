import { useRouter } from "next/router";
import { useEffect, useLayoutEffect } from "react";
import {
  demoTopWindow,
  forgetDemoPath,
  isFramed,
  isInDemoFrame,
} from "../../demo/frame";
import {
  demoTopicUsesWelcome,
  enterDemo,
  exitDemo,
  getDemoTopic,
  isDemoFlagStored,
} from "../../demo/mode";
import {
  demoLoadCheck,
  demoPathCheck,
  demoTopicForPath,
  isStaleRestoredPage,
} from "../../demo/reentry";
import { peekDemoStore } from "../../demo/store";

// Runs before paint (and before any page's data hooks start fetching) in the
// browser; plain useEffect on the server, where it never runs anyway.
const useBrowserLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

function readLocalStorage(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

const currentPath = () => window.location.pathname + window.location.search;

/** This tab stops being a demo tab and loads the page it is on as the real app. */
function leaveHere(): void {
  exitDemo();
  forgetDemoPath();
  window.location.reload();
}

/**
 * Keeps a tab and the page it shows in step with the demo flag. Called once,
 * in pages/_app.tsx. With no flag and no demo data in this browser it does
 * nothing at all.
 *
 * - A demo page opened without the flag (a new tab, a pasted link): the demo
 *   is turned back on for this tab, rather than asking the real API for a
 *   demo id.
 * - A tab in demo mode that loads or moves to a real page (a bookmark, a
 *   teacher's QR link, the welcome page in a topic that does not include it)
 *   leaves the demo, so a real student gets the real app.
 * - The app inside the demo's phone frame never leaves by itself: it sends
 *   the visitor's tab (the page around the phone) there instead.
 */
export function useDemoTab(): void {
  const router = useRouter();

  useBrowserLayoutEffect(() => {
    const path = currentPath();
    const topic = getDemoTopic();
    const framed = isInDemoFrame();
    if (topic) {
      const check = demoLoadCheck(
        path,
        topic,
        peekDemoStore(topic),
        readLocalStorage,
      );
      if (check.action === "switch") {
        // Another topic's demo page (Back after "Next topic").
        if (framed) {
          demoTopWindow().location.replace(`/demo/${check.topic}`);
        } else {
          // The flag is never absent in between, so none of this page's
          // requests can reach the real API.
          enterDemo(check.topic, check.language ?? undefined);
          if (isDemoFlagStored()) window.location.reload();
        }
      } else if (check.action === "leave") {
        // From the phone frame: the visitor's tab loads the page, and that
        // load ends the demo.
        if (framed) demoTopWindow().location.replace(path);
        else leaveHere();
      } else if (check.action === "restart") {
        // The page names something the demo no longer has, or the demo data
        // was kept in memory only and is gone: open the topic again.
        forgetDemoPath(topic);
        demoTopWindow().location.replace(`/demo/${topic}`);
      }
      return;
    }
    // In somebody's frame with no flag: not ours to turn into a demo.
    if (isFramed()) return;
    const found = demoTopicForPath(path, readLocalStorage);
    if (!found) return;
    enterDemo(found.topic, found.language ?? undefined);
    // Reload only when the flag will still be there afterwards. When the
    // browser cannot keep it, the demo carries on from memory in this page
    // (nothing has been fetched yet), instead of reloading for ever.
    if (isDemoFlagStored()) window.location.reload();
  }, []);

  // The same question after every change of page inside the app (the welcome
  // page reached by "sign in again", a link to a page that is not the demo's).
  useEffect(() => {
    const onDone = (url: string) => {
      const topic = getDemoTopic();
      if (!topic) return;
      const action = demoPathCheck(
        url,
        peekDemoStore(topic),
        demoTopicUsesWelcome(topic),
      );
      if (action !== "leave") return;
      if (isInDemoFrame()) demoTopWindow().location.replace(url);
      else leaveHere();
    };
    router.events.on("routeChangeComplete", onDone);
    return () => router.events.off("routeChangeComplete", onDone);
  }, [router.events]);

  // The checks above run once per page load. A page the browser restores from
  // its back/forward cache (Back after Exit or Sign up) runs none of them: it
  // would show demo data in a tab that has left the demo and ask the real API
  // for demo ids. Reload it so they run again. So is a demo page restored
  // after Start over: it shows a sample the demo no longer has.
  //
  // The topic is noted when the page is put away, not at mount: the demo's
  // entry page turns the demo on only after this effect has run.
  useEffect(() => {
    let topicWhenHidden = getDemoTopic();
    const onPageHide = () => {
      topicWhenHidden = getDemoTopic();
    };
    const onPageShow = (event: PageTransitionEvent) => {
      if (
        isStaleRestoredPage(
          event.persisted,
          topicWhenHidden,
          getDemoTopic(),
          currentPath(),
          peekDemoStore,
        )
      ) {
        window.location.reload();
      }
    };
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("pageshow", onPageShow);
    return () => {
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener("pageshow", onPageShow);
    };
  }, []);
}
