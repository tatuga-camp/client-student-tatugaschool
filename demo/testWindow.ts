// A stand-in browser for the demo's unit tests (node:test has no window).
// Not a test file itself; the *.test.ts files next to it use it.

type Globals = {
  window?: unknown;
  document?: unknown;
  localStorage?: unknown;
  sessionStorage?: unknown;
  fetch?: unknown;
  XMLHttpRequest?: unknown;
};
const globals = globalThis as unknown as Globals;

export function memoryStorage() {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (key: string) => (map.has(key) ? (map.get(key) as string) : null),
    setItem: (key: string, value: string) => void map.set(key, String(value)),
    removeItem: (key: string) => void map.delete(key),
    clear: () => map.clear(),
    key: (index: number) => Array.from(map.keys())[index] ?? null,
    get length() {
      return map.size;
    },
  };
}

export type TestWindow = {
  localStorage: ReturnType<typeof memoryStorage>;
  sessionStorage: ReturnType<typeof memoryStorage>;
  location: { pathname: string; search: string; href: string; origin: string };
  /** Reads and writes of document.cookie. */
  cookieUses: () => number;
  /** fetch calls and XMLHttpRequests made. */
  networkCalls: () => number;
};

const saved: Globals = {};

/**
 * Installs a window with working storages, a document whose cookie counts
 * every read and write, and a fetch / XMLHttpRequest that count and throw.
 */
export function installTestWindow(): TestWindow {
  for (const key of [
    "window",
    "document",
    "localStorage",
    "sessionStorage",
    "fetch",
    "XMLHttpRequest",
  ] as const) {
    if (!(key in saved)) saved[key] = globals[key];
  }
  let cookieUses = 0;
  let networkCalls = 0;
  const localStorage = memoryStorage();
  const sessionStorage = memoryStorage();
  const document = {
    get cookie() {
      cookieUses += 1;
      return "";
    },
    set cookie(_value: string) {
      cookieUses += 1;
    },
  };
  const location = {
    pathname: "/",
    search: "",
    href: "",
    origin: "http://localhost:8282",
  };
  const win: Record<string, unknown> = {
    localStorage,
    sessionStorage,
    document,
    location,
    navigator: { language: "en-US" },
    atob: (value: string) => Buffer.from(value, "base64").toString(),
  };
  // As in a browser, a top-level window is its own parent.
  win.parent = win;
  globals.window = win;
  globals.document = document;
  globals.localStorage = localStorage;
  globals.sessionStorage = sessionStorage;
  globals.fetch = () => {
    networkCalls += 1;
    throw new Error("fetch must not be called in the demo");
  };
  globals.XMLHttpRequest = class {
    constructor() {
      networkCalls += 1;
      throw new Error("XMLHttpRequest must not be used in the demo");
    }
  };
  return {
    localStorage,
    sessionStorage,
    location,
    cookieUses: () => cookieUses,
    networkCalls: () => networkCalls,
  };
}

export function removeTestWindow(): void {
  for (const key of Object.keys(saved) as (keyof Globals)[]) {
    if (saved[key] === undefined) delete globals[key];
    else globals[key] = saved[key];
    delete saved[key];
  }
}
