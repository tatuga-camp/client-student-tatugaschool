// Motion of the demo guide, as plain CSS (this app has no animation library
// for it): the ring's pulse, a tick drawing in, the phone sheet sliding up,
// the finish card popping in. All of it stops for prefers-reduced-motion.
// No quotes, ampersands, < or > in it: React escapes them in a <style>'s
// server-rendered text.

// warning-color (#FFCD1B) as rgb, for the ring's pulse shadow.
const WARNING_RGB = "255, 205, 27";

export const GUIDE_CSS = `
@keyframes demo-ring-pulse {
  from { box-shadow: 0 0 0 0 rgba(${WARNING_RGB}, 0.75); }
  to { box-shadow: 0 0 0 12px rgba(${WARNING_RGB}, 0); }
}
@keyframes demo-tick-draw { from { stroke-dashoffset: 24; } to { stroke-dashoffset: 0; } }
@keyframes demo-fade-in { from { opacity: 0; } to { opacity: 1; } }
@keyframes demo-sheet-up { from { transform: translateY(100%); } to { transform: translateY(0); } }
@keyframes demo-card-in {
  from { opacity: 0; transform: translateY(24px) scale(0.96); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}
.demo-ring { animation: demo-ring-pulse 1.4s ease-out infinite; }
.demo-tick-fresh { stroke-dasharray: 24; animation: demo-tick-draw 0.4s ease-out both; }
.demo-fade-in { animation: demo-fade-in 0.2s ease-out both; }
.demo-sheet-up { animation: demo-sheet-up 0.28s cubic-bezier(0.2, 0.8, 0.2, 1) both; }
.demo-card-in { animation: demo-card-in 0.32s cubic-bezier(0.2, 0.9, 0.3, 1.2) both; }
.demo-progress-fill { transition: width 0.5s ease-out; }
@media (prefers-reduced-motion: reduce) {
  .demo-ring { animation: none; box-shadow: 0 0 0 4px rgba(${WARNING_RGB}, 0.35); }
  .demo-tick-fresh, .demo-fade-in, .demo-sheet-up, .demo-card-in { animation: none; }
  .demo-progress-fill { transition: none; }
}
`;

/** Layers of the guide, above everything the app itself stacks (its top is 1200). */
export const GUIDE_Z = {
  bar: 1250,
  ring: 1300,
  sheet: 1400,
  finish: 1500,
} as const;

/** Tailwind `lg`: from here up the demo shows the phone frame and the panel. */
export const DEMO_DESKTOP_QUERY = "(min-width: 1024px)";
