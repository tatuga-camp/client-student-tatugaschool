// LiveAvatar's wiring: the mood a mascot plays on mount reaches MascotAvatar
// only when the device does not ask for reduced motion (spec 13). LiveAvatar
// has no hooks, so it is called as a plain function and the element tree it
// returns is read; window.matchMedia is stubbed per test.
import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import type { ReactElement } from "react";
import { LiveAvatar } from "./LiveAvatar";
import MascotAvatar from "../student/MascotAvatar";
import { PhotoOrFallback } from "../app/PhotoOrFallback";

const MASCOT_PHOTO = "https://storage.tatugaschool.com/AVATAR/animation/mascot_16/original.png";
const REAL_PHOTO = "https://storage.tatugaschool.com/students/s1.jpg";

const g = globalThis as unknown as { window?: unknown };
const hadWindow = "window" in g;
const oldWindow = g.window;

function deviceReducesMotion(reduce: boolean) {
  g.window = {
    matchMedia: (query: string) => ({
      matches: reduce && query === "(prefers-reduced-motion: reduce)",
    }),
  };
}

afterEach(() => {
  if (hadWindow) g.window = oldWindow;
  else delete g.window;
});

type Props = Record<string, unknown>;

function inner(photo: string, mood?: "happy" | "sad"): ReactElement<Props> {
  const outer = LiveAvatar({ photo, name: "Nida", size: 96, id: "p1", mood }) as ReactElement<{
    children: ReactElement<Props>;
  }>;
  return outer.props.children;
}

test("LiveAvatar: a mascot plays its mood clip when motion is allowed", () => {
  deviceReducesMotion(false);
  const happy = inner(MASCOT_PHOTO, "happy");
  assert.equal(happy.type, MascotAvatar);
  assert.equal(happy.props.reactOnMount, "happy");
  assert.equal(happy.props.idle, false);
  assert.equal(inner(MASCOT_PHOTO, "sad").props.reactOnMount, "sad");
  assert.equal(inner(MASCOT_PHOTO).props.reactOnMount, undefined);
});

test("LiveAvatar: no mood clip reaches MascotAvatar under reduced motion", () => {
  deviceReducesMotion(true);
  for (const mood of ["happy", "sad"] as const) {
    const el = inner(MASCOT_PHOTO, mood);
    assert.equal(el.type, MascotAvatar);
    assert.equal(el.props.reactOnMount, undefined);
  }
});

test("LiveAvatar: a photo student gets a still picture, never MascotAvatar", () => {
  deviceReducesMotion(false);
  const el = inner(REAL_PHOTO, "happy");
  assert.equal(el.type, PhotoOrFallback);
  assert.equal(el.props.src, REAL_PHOTO);
  assert.equal(inner("", "sad").props.src, null);
});
