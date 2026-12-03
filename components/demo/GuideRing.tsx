import React, { useEffect, useRef, useState } from "react";
import {
  RingMatch,
  markRingScrolled,
  newRingScrollMemory,
  ringScrollReason,
  startRingStep,
} from "../../demo/ringScroll";
import { GUIDE_Z } from "./guideStyles";

type Props = {
  /** `data-guide` names to look for, best first; the first one on screen is ringed. */
  targets: string[];
};

type Box = { top: number; left: number; width: number; height: number };

const PAD = 6;
// Room the tab bar (bottom) and a page header (top) take: a target behind
// them is brought into view.
const BOTTOM_COVER = 80;
const TOP_COVER = 60;

function isGuideChrome(node: Element | null): boolean {
  return !!node?.closest("[data-demo-guide]");
}

/**
 * The element to ring, or null. It must be rendered, inside the viewport and
 * not covered: a sheet over the page or the guide's own bar hides it.
 */
function findVisible(
  names: string[],
): (RingMatch<HTMLElement> & { box: Box }) | null {
  for (const [index, name] of names.entries()) {
    const nodes = document.querySelectorAll<HTMLElement>(
      `[data-guide="${CSS.escape(name)}"]`,
    );
    for (const element of Array.from(nodes)) {
      const rect = element.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;
      const x = rect.left + rect.width / 2;
      const y = rect.top + rect.height / 2;
      if (x < 0 || y < 0 || x > window.innerWidth || y > window.innerHeight)
        continue;
      const top = document.elementFromPoint(x, y);
      if (!top || !(element === top || element.contains(top))) continue;
      return {
        element,
        index,
        box: {
          top: rect.top,
          left: rect.left,
          width: rect.width,
          height: rect.height,
        },
      };
    }
  }
  return null;
}

/** The first rendered (possibly off-screen or covered) element for these names. */
function findRendered(names: string[]): RingMatch<HTMLElement> | null {
  for (const [index, name] of names.entries()) {
    const nodes = document.querySelectorAll<HTMLElement>(
      `[data-guide="${CSS.escape(name)}"]`,
    );
    for (const element of Array.from(nodes)) {
      const rect = element.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;
      // Kept in the page but hidden (a covered tab pane) is not it.
      if (getComputedStyle(element).visibility === "hidden") continue;
      return { element, index };
    }
  }
  return null;
}

/** True when the element's centre lies outside a scrolling or clipping ancestor. */
function isClippedByAncestor(element: HTMLElement): boolean {
  const rect = element.getBoundingClientRect();
  const x = rect.left + rect.width / 2;
  const y = rect.top + rect.height / 2;
  for (
    let n = element.parentElement;
    n && n !== document.body;
    n = n.parentElement
  ) {
    const style = getComputedStyle(n);
    if (
      !/(auto|scroll|hidden|clip)/.test(`${style.overflowX} ${style.overflowY}`)
    )
      continue;
    const box = n.getBoundingClientRect();
    if (x < box.left || x > box.right || y < box.top || y > box.bottom)
      return true;
  }
  return false;
}

/**
 * The layer the node sits in, or null for the page itself: one of the app's
 * sheets and pop-ups (they render into an overlay root, see
 * utils/frameRoutes.ts and components/app/OverlayScope.tsx) or anything
 * `position: fixed`.
 */
function layerOf(node: Element): Element | null {
  for (let n: Element | null = node; n; n = n.parentElement) {
    const parent = n.parentElement;
    if (
      parent &&
      (parent.id === "app-overlay-root" ||
        parent.hasAttribute("data-overlay-root"))
    ) {
      return n;
    }
    if (getComputedStyle(n).position === "fixed") return n;
  }
  return null;
}

/**
 * True when a layer of the app (a sheet, a pop-up) lies over the element.
 * Scrolling the page behind it helps nobody; the layer's own buttons come
 * first.
 */
function isUnderLayer(element: HTMLElement): boolean {
  const rect = element.getBoundingClientRect();
  const inView = (v: number, max: number) => Math.min(Math.max(v, 1), max - 1);
  // The element's own spot when it is on screen, else the nearest spot to it.
  const x = inView(rect.left + rect.width / 2, window.innerWidth);
  const y = inView(rect.top + rect.height / 2, window.innerHeight);
  const top = document.elementFromPoint(x, y);
  if (!top || element.contains(top) || isGuideChrome(top)) return false;
  const layer = layerOf(top);
  return !!layer && !layer.contains(element);
}

/** Room the phone's demo bar takes at the bottom (DemoGuide sets the variable). */
function barSpace(): number {
  const value = getComputedStyle(document.documentElement).getPropertyValue(
    "--demo-bar-space",
  );
  return Number.parseFloat(value) || 0;
}

function prefersReducedMotion(): boolean {
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

const sameBox = (a: Box | null, b: Box | null) =>
  a === b ||
  (!!a &&
    !!b &&
    a.top === b.top &&
    a.left === b.left &&
    a.width === b.width &&
    a.height === b.height);

/**
 * A pulsing warning-color ring drawn over the real control for the current
 * step. It follows the control on scroll, resize and page changes, never
 * takes pointer events, and draws nothing when the control is not on screen.
 * In the phone frame it is drawn inside the phone, by the framed app.
 */
function GuideRing({ targets }: Props) {
  const [box, setBox] = useState<Box | null>(null);
  const key = targets.join("|");
  // What the guide has scrolled to or the visitor has seen: demo/ringScroll.ts.
  const scrollMemory = useRef(newRingScrollMemory<HTMLElement>());
  const memoryKey = useRef(key);

  useEffect(() => {
    if (memoryKey.current !== key) {
      memoryKey.current = key;
      startRingStep(scrollMemory.current);
    }
    if (targets.length === 0) {
      setBox(null);
      return;
    }
    let frame = 0;
    const update = () => {
      frame = 0;
      const found = findVisible(targets);
      const next = found?.box ?? null;
      setBox((previous) => (sameBox(previous, next) ? previous : next));
      // Bring an off-screen (or tab-bar-covered) target into view, also one
      // clipped inside a scrolling pane. Once per element, and never for one
      // the visitor already had on screen: demo/ringScroll.ts.
      const match = findRendered(targets);
      const rendered = match?.element ?? null;
      const reason = ringScrollReason(found, match, scrollMemory.current);
      if (reason && rendered && !isGuideChrome(rendered)) {
        const rect = rendered.getBoundingClientRect();
        const offscreen =
          rect.bottom > window.innerHeight - BOTTOM_COVER - barSpace() ||
          rect.top < TOP_COVER;
        const clipped = isClippedByAncestor(rendered);
        if ((offscreen || clipped) && !isUnderLayer(rendered)) {
          markRingScrolled(scrollMemory.current, reason, rendered);
          rendered.scrollIntoView({
            block: "center",
            inline: clipped ? "center" : "nearest",
            behavior: prefersReducedMotion() ? "auto" : "smooth",
          });
        }
      }
    };
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };
    schedule();
    window.addEventListener("scroll", schedule, true);
    window.addEventListener("resize", schedule);
    const observer = new MutationObserver(schedule);
    observer.observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["class", "style", "data-guide", "hidden", "inert"],
    });
    // Springs (sliding tabs, sheets) move things without events.
    const timer = window.setInterval(schedule, 300);
    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule, true);
      window.removeEventListener("resize", schedule);
      observer.disconnect();
      window.clearInterval(timer);
    };
    // `key` stands for `targets`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  if (!box) return null;
  return (
    <div
      aria-hidden
      data-demo-guide="ring"
      className="demo-ring pointer-events-none fixed rounded-2xl border-[3px] border-warning-color"
      style={{
        zIndex: GUIDE_Z.ring,
        top: box.top - PAD,
        left: box.left - PAD,
        width: box.width + PAD * 2,
        height: box.height + PAD * 2,
      }}
    />
  );
}

export default GuideRing;
