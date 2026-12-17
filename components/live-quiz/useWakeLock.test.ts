// useWakeLock with a one-effect fake React, a fake navigator.wakeLock and a
// fake document (no browser DOM in node:test). tsx runs this file as
// CommonJS, so Module._load can swap "react" while the hook loads.
import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import Module from "node:module";

let cleanup: void | (() => void);
const fakeReact = {
  useEffect(run: () => void | (() => void)) {
    cleanup = run();
  },
};

const ModuleAny = Module as unknown as {
  _load: (request: string, ...rest: unknown[]) => unknown;
};
const realLoad = ModuleAny._load;
ModuleAny._load = function (request: string, ...rest: unknown[]) {
  if (request === "react") return fakeReact;
  return realLoad.call(this, request, ...rest);
};
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { useWakeLock } = require("./useWakeLock") as typeof import("./useWakeLock");
ModuleAny._load = realLoad;

class FakeSentinel {
  released = false;
  releaseCalls = 0;
  async release() {
    this.releaseCalls++;
    this.released = true;
  }
}

type Listener = () => void;
function install(withApi: boolean) {
  const sentinels: FakeSentinel[] = [];
  let refuse = false;
  const listeners = new Map<string, Listener[]>();
  const doc = {
    visibilityState: "visible" as "visible" | "hidden",
    addEventListener(e: string, fn: Listener) {
      listeners.set(e, [...(listeners.get(e) ?? []), fn]);
    },
    removeEventListener(e: string, fn: Listener) {
      listeners.set(e, (listeners.get(e) ?? []).filter((f) => f !== fn));
    },
  };
  const nav = withApi
    ? {
        wakeLock: {
          request: async (type: string) => {
            assert.equal(type, "screen");
            if (refuse) throw new Error("NotAllowedError");
            const s = new FakeSentinel();
            sentinels.push(s);
            return s;
          },
        },
      }
    : {};
  Object.defineProperty(globalThis, "navigator", { value: nav, configurable: true, writable: true });
  Object.defineProperty(globalThis, "document", { value: doc, configurable: true, writable: true });
  return {
    sentinels,
    doc,
    listeners,
    refuse(v: boolean) {
      refuse = v;
    },
    fire(e: string) {
      for (const fn of listeners.get(e) ?? []) fn();
    },
  };
}

const flush = () => new Promise((r) => setImmediate(r));

afterEach(() => {
  if (typeof cleanup === "function") cleanup();
  cleanup = undefined;
});

test("useWakeLock: asks for a screen lock while active", async () => {
  const env = install(true);
  useWakeLock(true);
  await flush();
  assert.equal(env.sentinels.length, 1);
});

test("useWakeLock: inactive asks for nothing and adds no listener", async () => {
  const env = install(true);
  useWakeLock(false);
  await flush();
  assert.equal(env.sentinels.length, 0);
  assert.equal(env.listeners.get("visibilitychange")?.length ?? 0, 0);
});

test("useWakeLock: no Wake Lock API (iOS 15) does nothing and does not throw", async () => {
  install(false);
  assert.doesNotThrow(() => useWakeLock(true));
  await flush();
});

test("useWakeLock: asks again when the page shows after the browser dropped the lock", async () => {
  const env = install(true);
  useWakeLock(true);
  await flush();
  // The browser releases the lock when the page hides.
  env.doc.visibilityState = "hidden";
  env.sentinels[0].released = true;
  env.fire("visibilitychange");
  await flush();
  assert.equal(env.sentinels.length, 1, "no request while hidden");
  env.doc.visibilityState = "visible";
  env.fire("visibilitychange");
  await flush();
  assert.equal(env.sentinels.length, 2);
});

test("useWakeLock: a held lock is not asked for twice", async () => {
  const env = install(true);
  useWakeLock(true);
  await flush();
  env.fire("visibilitychange");
  await flush();
  assert.equal(env.sentinels.length, 1);
});

test("useWakeLock: a refused request is tried again on the next show", async () => {
  const env = install(true);
  env.refuse(true);
  useWakeLock(true);
  await flush();
  assert.equal(env.sentinels.length, 0);
  env.refuse(false);
  env.fire("visibilitychange");
  await flush();
  assert.equal(env.sentinels.length, 1);
});

test("useWakeLock: cleanup releases the lock and stops listening", async () => {
  const env = install(true);
  useWakeLock(true);
  await flush();
  if (typeof cleanup === "function") cleanup();
  cleanup = undefined;
  await flush();
  assert.equal(env.sentinels[0].releaseCalls, 1);
  assert.equal(env.listeners.get("visibilitychange")?.length ?? 0, 0);
});

test("useWakeLock: a show while the first request is pending asks only once", async () => {
  const env = install(true);
  useWakeLock(true);
  // The page fires "visible" before the first request resolves.
  env.fire("visibilitychange");
  await flush();
  if (typeof cleanup === "function") cleanup();
  cleanup = undefined;
  await flush();
  assert.equal(env.sentinels.length, 1);
  for (const s of env.sentinels) assert.equal(s.released, true, "every granted lock is released");
});

test("useWakeLock: a lock granted after cleanup is released at once", async () => {
  const env = install(true);
  useWakeLock(true);
  // Unmount before the request resolves.
  if (typeof cleanup === "function") cleanup();
  cleanup = undefined;
  await flush();
  assert.equal(env.sentinels.length, 1);
  assert.equal(env.sentinels[0].releaseCalls, 1);
});
