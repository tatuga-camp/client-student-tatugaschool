// Ways out of the demo that existing screens (sign-out in the Me tab) call.
//
// The flag is not cleared here. The page being left is still mounted with
// demo data until the browser has unloaded it, and a request fired in that
// gap with the flag already off would go to the real API with demo ids. The
// destination clears it instead: /demo/exit ends the demo before going on,
// and a real page loaded in a demo tab ends it too (pages/_app.tsx,
// demoLoadCheck).
//
// Leaving is always a full page load of the visitor's own tab: from inside
// the phone frame that is the page around the phone, not the iframe.

import { demoTopWindow } from "./frame";
import { demoTopicUsesWelcome, getDemoTopic } from "./mode";
import { loadDemoStore, saveDemoStore } from "./store";

/** Ends the demo, then opens the homepage's how-to page. */
export const DEMO_EXIT_PATH = "/demo/exit";

/** Ends the demo, then opens the teacher app's sign-up page. */
export const DEMO_SIGN_UP_PATH = "/demo/exit?to=sign-up";

/** The student app's welcome page. */
const WELCOME_PATH = "/welcome";

/**
 * Sign-out pressed inside the demo. There is no session to end, and a real
 * student's cookies must be left exactly as they are. Returns false outside
 * demo mode, so the caller runs its normal sign-out.
 *
 * In a topic whose path includes the welcome page ("what-students-see") the
 * demo's student is signed out and the welcome page opens inside the demo.
 * In every other topic sign-out ends the demo: the visitor's tab loads the
 * real welcome page, which turns the demo off.
 */
export function demoLogout(): boolean {
  const topic = getDemoTopic();
  if (!topic) return false;
  if (demoTopicUsesWelcome(topic)) {
    const store = loadDemoStore(topic);
    if (store.signedInStudentId !== null) {
      store.signedInStudentId = null;
      saveDemoStore(store);
    }
    window.location.href = WELCOME_PATH;
  } else {
    demoTopWindow().location.href = WELCOME_PATH;
  }
  return true;
}
