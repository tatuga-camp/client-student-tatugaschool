import React, { useEffect, useRef, useState } from "react";
import { LuChevronUp, LuX } from "react-icons/lu";
import { demoLanguageData as t } from "../../data/languages/demo";
import { GuideContent, GuideProgressBar, GuideViewProps } from "./DemoPanel";
import { GUIDE_Z } from "./guideStyles";

type Props = GuideViewProps & {
  /** Reports the bar's own height so the app can be kept clear of it. */
  onHeight: (height: number) => void;
};

/** Phones and narrow screens: a bar at the bottom; tapping it opens the steps as a sheet. */
function DemoBar({ onHeight, ...props }: Props) {
  const { language: lang, progress } = props;
  const [open, setOpen] = useState(false);
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const bar = barRef.current;
    if (!bar) return;
    const report = () => onHeight(bar.getBoundingClientRect().height);
    report();
    const observer = new ResizeObserver(report);
    observer.observe(bar);
    return () => observer.disconnect();
  }, [onHeight]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const title = progress.currentStep
    ? progress.currentStep.title(lang)
    : t.allDone(lang);

  return (
    <>
      <div
        ref={barRef}
        data-demo-guide="bar"
        style={{
          position: "fixed",
          left: 0,
          right: 0,
          bottom: 0,
          zIndex: GUIDE_Z.bar,
          paddingBottom: "env(safe-area-inset-bottom)",
        }}
        // The app ends where the bar begins (LAYOUT_CSS in DemoGuide), so
        // the bar never lies over the tab bar or a sheet.
        className="border-t-2 border-icon-color/15 bg-white font-Anuphan shadow-[0_-8px_24px_rgba(56,55,103,0.12)]"
      >
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-expanded={open}
          aria-label={`${title} — ${t.showSteps(lang)}`}
          className="flex w-full items-center gap-3 px-4 py-2.5 text-left"
        >
          <span className="shrink-0 rounded-full bg-warning-color px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-icon-color">
            {t.demoBadge(lang)}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-bold text-icon-color">
              {title}
            </span>
            <span className="mt-1 block">
              <GuideProgressBar progress={progress} language={lang} />
            </span>
          </span>
          <LuChevronUp
            aria-hidden
            className="shrink-0 text-xl text-icon-color/70"
          />
        </button>
      </div>

      {open && (
        <div
          className="fixed inset-0 font-Anuphan"
          style={{ zIndex: GUIDE_Z.sheet }}
          data-demo-guide="sheet"
        >
          <button
            type="button"
            aria-label={t.close(lang)}
            onClick={() => setOpen(false)}
            className="demo-fade-in absolute inset-0 h-full w-full bg-icon-color/50"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label={props.topic.title(lang)}
            className="demo-sheet-up absolute inset-x-0 bottom-0 max-h-[85dvh] overflow-y-auto rounded-t-3xl bg-white px-5 pt-3"
            style={{
              paddingBottom: "calc(1.25rem + env(safe-area-inset-bottom))",
            }}
          >
            <div className="mb-2 flex justify-end">
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label={t.close(lang)}
                className="flex h-10 w-10 items-center justify-center rounded-full text-xl text-icon-color/70 transition-colors hover:bg-background-color"
              >
                <LuX aria-hidden />
              </button>
            </div>
            <GuideContent
              {...props}
              onAction={(stepId) => {
                props.onAction(stepId);
                setOpen(false);
              }}
            />
          </div>
        </div>
      )}
    </>
  );
}

export default DemoBar;
