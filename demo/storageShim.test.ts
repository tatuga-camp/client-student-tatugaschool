import { afterEach, test } from "node:test";
import assert from "node:assert/strict";
import { enterDemo, exitDemo, isDemoFlagStored, isDemoMode } from "./mode";
import { installDemoStorageShim, isMemoryStorage } from "./storageShim";
import { isDemoStorePersistent, loadDemoStore, saveDemoStore } from "./store";

type Globals = { window?: unknown };
const globals = globalThis as unknown as Globals;

function blockedWindow(): Record<string, unknown> {
  const blocked = { navigator: { language: "en-US" } };
  for (const name of ["localStorage", "sessionStorage"]) {
    Object.defineProperty(blocked, name, {
      configurable: true,
      get() {
        throw new Error("SecurityError");
      },
    });
  }
  return blocked;
}

afterEach(() => {
  exitDemo();
  delete globals.window;
});

test("no window: nothing to do", () => {
  assert.deepEqual(installDemoStorageShim(), []);
});

test("working storage is left alone", () => {
  const map = new Map<string, string>();
  const storage = {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
    removeItem: (key: string) => void map.delete(key),
  };
  globals.window = { localStorage: storage, sessionStorage: storage };
  assert.deepEqual(installDemoStorageShim(), []);
  assert.equal(
    (globals.window as { localStorage: unknown }).localStorage,
    storage,
  );
  assert.equal(isMemoryStorage(storage), false);
});

test("blocked storage is replaced by a working in-memory one", () => {
  const blocked = blockedWindow();
  globals.window = blocked;
  assert.deepEqual(installDemoStorageShim(), [
    "localStorage",
    "sessionStorage",
  ]);
  const local = blocked.localStorage as Storage;
  assert.equal(isMemoryStorage(local), true);
  assert.equal(local.getItem("x"), null);
  local.setItem("x", "1");
  assert.equal(local.getItem("x"), "1");
  assert.equal(local.length, 1);
  assert.equal(local.key(0), "x");
  local.removeItem("x");
  assert.equal(local.length, 0);
  // Separate storages, as in a browser.
  (blocked.sessionStorage as Storage).setItem("y", "2");
  assert.equal(local.getItem("y"), null);
  // A second call finds them reachable and changes nothing.
  assert.deepEqual(installDemoStorageShim(), []);
  assert.equal(blocked.localStorage, local);
});

test("storage that throws only on use is replaced too", () => {
  const boom = () => {
    throw new Error("denied");
  };
  const throwing = { getItem: boom, setItem: boom, removeItem: boom };
  const target: Record<string, unknown> = {};
  for (const name of ["localStorage", "sessionStorage"]) {
    Object.defineProperty(target, name, {
      configurable: true,
      value: throwing,
    });
  }
  globals.window = target;
  assert.deepEqual(installDemoStorageShim(), [
    "localStorage",
    "sessionStorage",
  ]);
  assert.equal(isMemoryStorage(target.localStorage), true);
});

test("on the shim the demo runs, and still says progress is not kept", () => {
  globals.window = blockedWindow();
  installDemoStorageShim();
  enterDemo("hand-in-work", "en");
  assert.equal(isDemoMode(), true);
  // A page load would lose it, so a reload must not be relied on.
  assert.equal(isDemoFlagStored(), false);
  const store = loadDemoStore("hand-in-work");
  saveDemoStore(store);
  assert.equal(loadDemoStore("hand-in-work").schoolId, store.schoolId);
  assert.equal(isDemoStorePersistent(), false);
});

test("the app in the demo's phone frame takes over the stand-in of the page around it", () => {
  // The page around the phone: blocked storage, replaced by a stand-in.
  const host = blockedWindow();
  host.location = { pathname: "/demo/hand-in-work" };
  host.parent = host;
  globals.window = host;
  installDemoStorageShim();
  (host.localStorage as Storage).setItem("demo:hand-in-work", "the sample");

  // The app inside it: its own storage is blocked too.
  const app = blockedWindow();
  app.parent = host;
  globals.window = app;
  assert.deepEqual(installDemoStorageShim(), [
    "localStorage",
    "sessionStorage",
  ]);
  assert.equal(app.localStorage, host.localStorage);
  assert.equal(app.sessionStorage, host.sessionStorage);
  // One demo for both windows.
  assert.equal(
    (app.localStorage as Storage).getItem("demo:hand-in-work"),
    "the sample",
  );
});

test("a frame that is not the demo's gets a stand-in of its own", () => {
  const host = blockedWindow();
  host.location = { pathname: "/welcome" };
  host.parent = host;
  globals.window = host;
  installDemoStorageShim();
  const app = blockedWindow();
  app.parent = host;
  globals.window = app;
  installDemoStorageShim();
  assert.notEqual(app.localStorage, host.localStorage);
  // A stranger's page: reading it throws, and nothing is taken from it.
  const inStranger = blockedWindow();
  inStranger.parent = Object.defineProperty({}, "location", {
    get() {
      throw new Error("SecurityError");
    },
  });
  globals.window = inStranger;
  assert.deepEqual(installDemoStorageShim(), [
    "localStorage",
    "sessionStorage",
  ]);
  assert.equal(isMemoryStorage(inStranger.localStorage), true);
});
