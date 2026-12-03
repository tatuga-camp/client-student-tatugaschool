import { afterEach, test } from "node:test";
import assert from "node:assert/strict";
import {
  FRAME_SOURCE,
  PHONE_HEIGHT,
  PHONE_WIDTH,
  asAppMessage,
  asHostMessage,
  forgetDemoPath,
  isAppPath,
  isInDemoFrame,
  phoneScale,
  recallDemoPath,
  rememberDemoPath,
} from "./frame";
import { seedHandInWork } from "./seeds/hand-in-work";
import { installTestWindow, removeTestWindow } from "./testWindow";

afterEach(() => removeTestWindow());

const state = () => ({
  topic: "hand-in-work" as const,
  language: "en" as const,
  path: "/subject/abc?tab=classwork",
  route: { pathname: "/subject/[subjectId]", query: { subjectId: "abc" } },
  store: seedHandInWork("en"),
  persistent: true,
});

test("asAppMessage: takes a well-formed state message and nothing else", () => {
  const message = { source: FRAME_SOURCE, type: "state", state: state() };
  assert.equal(asAppMessage(message), message);
  // What structured clone hands over is the same shape.
  assert.ok(asAppMessage(JSON.parse(JSON.stringify(message))));
  assert.equal(asAppMessage(null), null);
  assert.equal(asAppMessage("state"), null);
  assert.equal(asAppMessage({ ...message, source: "someone-else" }), null);
  assert.equal(asAppMessage({ ...message, type: "hello" }), null);
  assert.equal(
    asAppMessage({ ...message, state: { ...state(), topic: "no-such-topic" } }),
    null,
  );
  assert.equal(
    asAppMessage({ ...message, state: { ...state(), language: "fr" } }),
    null,
  );
  assert.equal(
    asAppMessage({
      ...message,
      state: { ...state(), path: "https://evil.example/" },
    }),
    null,
  );
  // An address of another site that starts with a slash.
  for (const path of ["//evil.example/x", "/\\evil.example/x", "/\t/evil.example"]) {
    assert.equal(
      asAppMessage({ ...message, state: { ...state(), path } }),
      null,
      path,
    );
  }
  // A store of another topic than the message claims.
  assert.equal(
    asAppMessage({
      ...message,
      state: {
        ...state(),
        store: { ...state().store, topic: "what-students-see" },
      },
    }),
    null,
  );
});

test("asHostMessage: hello and action only, rebuilt from plain fields", () => {
  assert.deepEqual(
    asHostMessage({ source: FRAME_SOURCE, type: "hello", extra: 1 }),
    {
      source: FRAME_SOURCE,
      type: "hello",
    },
  );
  assert.deepEqual(
    asHostMessage({ source: FRAME_SOURCE, type: "action", stepId: "grade" }),
    { source: FRAME_SOURCE, type: "action", stepId: "grade" },
  );
  assert.equal(asHostMessage({ source: FRAME_SOURCE, type: "action" }), null);
  assert.equal(asHostMessage({ source: FRAME_SOURCE, type: "state" }), null);
  assert.equal(asHostMessage({ type: "hello" }), null);
  assert.equal(asHostMessage(undefined), null);
});

test("isInDemoFrame: only inside the demo's own page of this same site", () => {
  const origin = "http://localhost:8282";
  const top = {
    location: { pathname: "/demo/hand-in-work", origin },
  } as Record<string, unknown>;
  top.parent = top;
  // The page around the phone is not in a frame.
  assert.equal(isInDemoFrame(top), false);
  const app = { parent: top, location: { pathname: "/subject/abc", origin } };
  assert.equal(isInDemoFrame(app), true);
  // Framed by an ordinary page of the app: not the demo's frame.
  const plain = { location: { pathname: "/welcome", origin } };
  assert.equal(
    isInDemoFrame({ parent: plain, location: { pathname: "/", origin } }),
    false,
  );
  // Framed by another site: reading its location throws.
  const stranger = Object.defineProperty({}, "location", {
    get() {
      throw new Error("SecurityError");
    },
  });
  assert.equal(
    isInDemoFrame({ parent: stranger, location: { pathname: "/", origin } }),
    false,
  );
});

test("phoneScale: full size when there is room, scaled to a short window, never tiny", () => {
  const chrome = { width: 24, height: 24 };
  assert.equal(phoneScale({ width: 1000, height: 868 }, chrome), 1);
  assert.equal(phoneScale({ width: 1000, height: 2000 }, chrome), 1);
  // 1366x700: 668px of height for an 868px phone.
  const short = phoneScale({ width: 1014, height: 668 }, chrome);
  assert.ok(Math.abs(short - 668 / (PHONE_HEIGHT + 24)) < 1e-9);
  assert.ok(short * (PHONE_HEIGHT + 24) <= 668 + 1e-6);
  // A narrow stage limits by width.
  const narrow = phoneScale({ width: 300, height: 2000 }, chrome);
  assert.ok(Math.abs(narrow - 300 / (PHONE_WIDTH + 24)) < 1e-9);
  assert.equal(phoneScale({ width: 10, height: 10 }, chrome), 0.4);
  assert.equal(phoneScale({ width: NaN, height: NaN }, chrome), 1);
});

test("the remembered path: this tab, this topic, app pages only", () => {
  installTestWindow();
  assert.equal(recallDemoPath("hand-in-work"), null);
  rememberDemoPath("hand-in-work", "/subject/abc?tab=me");
  assert.equal(recallDemoPath("hand-in-work"), "/subject/abc?tab=me");
  assert.equal(recallDemoPath("what-students-see"), null);
  // The entry page itself is never where the app "was".
  rememberDemoPath("hand-in-work", "/demo/hand-in-work");
  assert.equal(recallDemoPath("hand-in-work"), "/subject/abc?tab=me");
  rememberDemoPath("hand-in-work", "https://evil.example/");
  assert.equal(recallDemoPath("hand-in-work"), "/subject/abc?tab=me");
  rememberDemoPath("hand-in-work", "//evil.example/x");
  assert.equal(recallDemoPath("hand-in-work"), "/subject/abc?tab=me");
  forgetDemoPath();
  assert.equal(recallDemoPath("hand-in-work"), null);
});

test("isAppPath: one leading slash, nothing a browser reads as another site", () => {
  for (const path of ["/", "/welcome", "/subject/abc?tab=me", "/?subject_code=tatuga"]) {
    assert.equal(isAppPath(path), true, path);
  }
  for (const path of [
    "",
    "welcome",
    "https://evil.example/",
    "//evil.example/x",
    "/\\evil.example/x",
    "/\t/evil.example/x",
    "/\n/evil.example/x",
    null,
    undefined,
    7,
  ]) {
    assert.equal(isAppPath(path), false, String(path));
  }
});

test("the remembered path: a stored value that is not an app page is never given back", () => {
  const win = installTestWindow();
  rememberDemoPath("hand-in-work", "/welcome");
  // Written by something else on this site.
  for (const bad of ["//evil.example/x", "/\\evil.example", "/demo/hand-in-work", "x"]) {
    win.sessionStorage.setItem("tatuga-demo-path:hand-in-work", bad);
    assert.equal(recallDemoPath("hand-in-work"), null, bad);
  }
});

test("the remembered path: each topic keeps its own (Back after Next topic)", () => {
  installTestWindow();
  rememberDemoPath("what-students-see", "/subject/abc?tab=me");
  rememberDemoPath("hand-in-work", "/subject/def/assignment/ghi");
  assert.equal(recallDemoPath("what-students-see"), "/subject/abc?tab=me");
  assert.equal(recallDemoPath("hand-in-work"), "/subject/def/assignment/ghi");
  // Opening a topic from its card forgets only that topic's place.
  forgetDemoPath("hand-in-work");
  assert.equal(recallDemoPath("hand-in-work"), null);
  assert.equal(recallDemoPath("what-students-see"), "/subject/abc?tab=me");
  // Leaving the demo forgets them all.
  rememberDemoPath("hand-in-work", "/welcome");
  forgetDemoPath();
  assert.equal(recallDemoPath("hand-in-work"), null);
  assert.equal(recallDemoPath("what-students-see"), null);
});

test("the remembered path: blocked storage remembers nothing and never throws", () => {
  const blocked = Object.defineProperty({}, "sessionStorage", {
    get() {
      throw new Error("SecurityError");
    },
  });
  (globalThis as unknown as { window?: unknown }).window = blocked;
  try {
    assert.doesNotThrow(() => rememberDemoPath("hand-in-work", "/welcome"));
    assert.equal(recallDemoPath("hand-in-work"), null);
    assert.doesNotThrow(() => forgetDemoPath());
  } finally {
    delete (globalThis as unknown as { window?: unknown }).window;
  }
});
