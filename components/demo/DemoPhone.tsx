import React, { useEffect, useRef, useState } from "react";
import { PHONE_HEIGHT, PHONE_WIDTH, phoneScale } from "../../demo/frame";

// The bezel around the screen, the strip at the top of the screen that holds
// the clock and the camera pill, and the strip at the bottom with the home
// bar (it also keeps the app's tab bar out of the rounded corners). The app
// gets the rest of the screen: PHONE_WIDTH wide, PHONE_HEIGHT less the strips.
const BEZEL = 12;
const STATUS_HEIGHT = 44;
const HOME_HEIGHT = 20;
/** Space kept free around the phone inside its stage. */
const MARGIN = 16;

/** The size of the app's own viewport inside the phone, in CSS px. */
export const PHONE_VIEWPORT = {
  width: PHONE_WIDTH,
  height: PHONE_HEIGHT - STATUS_HEIGHT - HOME_HEIGHT,
};

type Props = {
  /** The app: an iframe that fills the screen below the status strip. */
  children: React.ReactNode;
  /** Shown above the phone when there is room for it. */
  label?: string;
};

/**
 * An iPhone-style frame drawn with CSS only (no device image is downloaded).
 * The phone is laid out at its real size, 390 CSS px wide, and scaled down as
 * a whole to fit a short window, so the app inside always sees a real phone
 * viewport and its own phone layout is what shows.
 */
export function DemoPhone({ children, label }: Props) {
  const stageRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const fit = () => {
      const box = stage.getBoundingClientRect();
      setScale(
        phoneScale(
          { width: box.width - MARGIN * 2, height: box.height - MARGIN * 2 },
          { width: BEZEL * 2, height: BEZEL * 2 },
        ),
      );
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(stage);
    return () => observer.disconnect();
  }, []);

  const width = PHONE_WIDTH + BEZEL * 2;
  const height = PHONE_HEIGHT + BEZEL * 2;

  return (
    <div
      ref={stageRef}
      data-demo-guide="stage"
      className="relative flex h-full min-w-0 flex-1 items-center justify-center overflow-hidden"
    >
      {label && (
        <p className="pointer-events-none absolute left-6 top-5 hidden rounded-full bg-white px-3 py-1 text-xs font-bold uppercase tracking-wide text-primary-color shadow-sm xl:block">
          {label}
        </p>
      )}
      {/* Takes the scaled size in the layout; the phone inside is scaled from its corner. */}
      <div style={{ width: width * scale, height: height * scale }}>
        <div
          data-demo-guide="phone"
          data-scale={scale}
          className="relative bg-icon-color shadow-[0_24px_60px_rgba(56,55,103,0.35)]"
          style={{
            width,
            height,
            padding: BEZEL,
            borderRadius: 56,
            transform: `scale(${scale})`,
            transformOrigin: "top left",
          }}
        >
          {/* Side buttons */}
          <span
            aria-hidden
            className="absolute -left-[3px] top-[120px] h-8 w-[3px] rounded-l bg-icon-color"
          />
          <span
            aria-hidden
            className="absolute -left-[3px] top-[176px] h-14 w-[3px] rounded-l bg-icon-color"
          />
          <span
            aria-hidden
            className="absolute -right-[3px] top-[200px] h-20 w-[3px] rounded-r bg-icon-color"
          />
          <div
            className="relative flex h-full w-full flex-col overflow-hidden bg-white"
            style={{ borderRadius: 56 - BEZEL }}
          >
            <div
              aria-hidden
              className="relative flex shrink-0 items-center justify-between bg-white px-8 text-[15px] font-semibold text-icon-color"
              style={{ height: STATUS_HEIGHT }}
            >
              <span>9:41</span>
              <span className="absolute left-1/2 top-[9px] h-[26px] w-[104px] -translate-x-1/2 rounded-full bg-icon-color" />
              <span className="flex items-center gap-1.5">
                <span className="flex items-end gap-[2px]">
                  <span className="h-[5px] w-[3px] rounded-sm bg-icon-color" />
                  <span className="h-[7px] w-[3px] rounded-sm bg-icon-color" />
                  <span className="h-[9px] w-[3px] rounded-sm bg-icon-color" />
                  <span className="h-[11px] w-[3px] rounded-sm bg-icon-color/30" />
                </span>
                <span className="flex h-[12px] w-[24px] items-center rounded-[4px] border border-icon-color/50 p-[1.5px]">
                  <span className="h-full w-[70%] rounded-[2px] bg-icon-color" />
                </span>
              </span>
            </div>
            <div className="relative min-h-0 flex-1">{children}</div>
            <div
              aria-hidden
              className="flex shrink-0 items-center justify-center bg-white"
              style={{ height: HOME_HEIGHT }}
            >
              <span className="h-[5px] w-[134px] rounded-full bg-icon-color/80" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
