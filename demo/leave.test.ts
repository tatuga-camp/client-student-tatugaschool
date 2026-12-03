import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { DEMO_EXIT_PATH, DEMO_SIGN_UP_PATH, demoLogout } from "./leave";
import { enterDemo, exitDemo, isDemoMode } from "./mode";
import { loadDemoStore, saveDemoStore } from "./store";
import { signInSample } from "./seeds/sampleSubject";
import { TestWindow, installTestWindow, removeTestWindow } from "./testWindow";

let win: TestWindow;

beforeEach(() => {
  win = installTestWindow();
});

afterEach(() => {
  exitDemo();
  removeTestWindow();
});

test("demoLogout does nothing outside demo mode", () => {
  assert.equal(demoLogout(), false);
  assert.equal(win.location.href, "");
  assert.equal(win.cookieUses(), 0);
});

test("in a topic that includes the welcome page, sign-out signs the demo student out and stays in the demo", () => {
  enterDemo("what-students-see", "en");
  const store = loadDemoStore("what-students-see");
  signInSample(store, 4);
  saveDemoStore(store);
  assert.equal(demoLogout(), true);
  assert.equal(loadDemoStore("what-students-see").signedInStudentId, null);
  assert.equal(win.location.href, "/welcome");
  // Still the demo: the welcome page is on this topic's path.
  assert.equal(isDemoMode(), true);
  assert.equal(win.cookieUses(), 0, "a real student's cookies are left alone");
});

test("in any other topic sign-out sends the visitor's tab to the real welcome page", () => {
  enterDemo("hand-in-work", "en");
  const before = loadDemoStore("hand-in-work").signedInStudentId;
  assert.notEqual(before, null);
  assert.equal(demoLogout(), true);
  assert.equal(win.location.href, "/welcome");
  // The sample stays as it was, so coming back to the demo finds it whole.
  assert.equal(loadDemoStore("hand-in-work").signedInStudentId, before);
  // The flag is cleared by the page that loads next, not here.
  assert.equal(isDemoMode(), true);
  assert.equal(win.cookieUses(), 0);
});

test("from the phone frame sign-out moves the page around the phone, not the frame", () => {
  enterDemo("hand-in-work", "en");
  const top = {
    location: {
      pathname: "/demo/hand-in-work",
      origin: win.location.origin,
      href: "",
    },
  };
  (globalThis as unknown as { window: { parent: unknown } }).window.parent =
    top;
  assert.equal(demoLogout(), true);
  assert.equal(top.location.href, "/welcome");
  assert.equal(win.location.href, "");
});

test("the exit paths go through the demo's own exit page", () => {
  assert.equal(DEMO_EXIT_PATH, "/demo/exit");
  assert.equal(DEMO_SIGN_UP_PATH, "/demo/exit?to=sign-up");
});
