import React from "react";
import { LuRotateCcw, LuSparkles } from "react-icons/lu";
import { demoLanguageData as t } from "../../data/languages/demo";
import type { DemoTopic, GuideProgress } from "../../demo/guide";
import type { Language } from "../../interfaces";

/** Width of the desktop panel beside the phone. */
export const DEMO_PANEL_WIDTH = 320;

export type GuideViewProps = {
  language: Language;
  topic: DemoTopic;
  progress: GuideProgress;
  /** Steps that became done since the guide mounted: their tick draws in. */
  freshDoneIds: string[];
  persistent: boolean;
  /** The current step's panel button (DemoStep.action) was pressed. */
  onAction: (stepId: string) => void;
  /** True while that press is being carried out. */
  actionBusy: boolean;
  onStartOver: () => void;
  onExit: () => void;
  onSignUp: () => void;
};

export function GuideProgressBar({
  progress,
  language,
}: Pick<GuideViewProps, "progress" | "language">) {
  const percent =
    progress.total === 0 ? 0 : (progress.doneCount / progress.total) * 100;
  return (
    <div className="flex items-center gap-3">
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={progress.total}
        aria-valuenow={progress.doneCount}
        aria-label={t.progress(language, progress.doneCount, progress.total)}
        className="h-2 flex-1 overflow-hidden rounded-full bg-primary-color/15"
      >
        <div
          className="demo-progress-fill h-full rounded-full bg-success-color"
          style={{ width: `${percent}%` }}
        />
      </div>
      <span className="shrink-0 text-sm font-semibold tabular-nums text-icon-color/80">
        {t.progress(language, progress.doneCount, progress.total)}
      </span>
    </div>
  );
}

function Tick({ fresh }: { fresh: boolean }) {
  return (
    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-success-color text-white">
      <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden>
        <path
          d="M5 12.5l4.5 4.5L19 7.5"
          fill="none"
          stroke="currentColor"
          strokeWidth={3}
          strokeLinecap="round"
          strokeLinejoin="round"
          className={fresh ? "demo-tick-fresh" : undefined}
        />
      </svg>
    </span>
  );
}

/** Everything the panel shows; the phone sheet shows the same. */
export function GuideContent(props: GuideViewProps) {
  const { language: lang, topic, progress, freshDoneIds, persistent } = props;
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-3">
        <span className="w-max rounded-full bg-warning-color px-2.5 py-0.5 text-xs font-bold uppercase tracking-wide text-icon-color">
          {t.demoBadge(lang)}
        </span>
        <h2 className="text-xl font-bold leading-snug text-icon-color">
          {topic.title(lang)}
        </h2>
        <GuideProgressBar progress={progress} language={lang} />
      </div>

      <ol aria-label={t.stepsHeading(lang)} className="flex flex-col gap-1">
        {topic.steps.map((step, index) => {
          const done = progress.doneIds.includes(step.id);
          const current = progress.currentStep?.id === step.id;
          return (
            <li
              key={step.id}
              aria-current={current ? "step" : undefined}
              className={`flex gap-3 rounded-2xl px-3 py-2.5 ${
                current ? "bg-primary-color/10" : ""
              }`}
            >
              {done ? (
                <Tick fresh={freshDoneIds.includes(step.id)} />
              ) : (
                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 text-xs font-bold ${
                    current
                      ? "border-primary-color bg-primary-color text-white"
                      : "border-icon-color/20 text-icon-color/50"
                  }`}
                >
                  {index + 1}
                </span>
              )}
              <div className="min-w-0 flex-1">
                <p
                  className={`text-sm leading-6 ${
                    current
                      ? "font-bold text-icon-color"
                      : done
                        ? "text-icon-color/60"
                        : "text-icon-color/70"
                  }`}
                >
                  {step.title(lang)}
                  {done && (
                    <span className="sr-only"> ({t.stepDone(lang)})</span>
                  )}
                </p>
                {current && (
                  <p className="mt-1 text-sm leading-relaxed text-icon-color/80">
                    {step.body(lang)}
                  </p>
                )}
                {current && step.action && (
                  <button
                    type="button"
                    data-demo-action={step.id}
                    onClick={() => props.onAction(step.id)}
                    disabled={props.actionBusy}
                    className="mt-3 flex min-h-10 items-center gap-2 rounded-xl border-2 border-primary-color/30 bg-white px-3 py-1.5 text-left text-sm font-semibold text-primary-color transition-colors hover:bg-primary-color/10 disabled:opacity-60"
                  >
                    <LuSparkles aria-hidden className="shrink-0" />
                    {step.action.label(lang)}
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ol>

      {progress.finished && (
        <p className="rounded-2xl bg-success-color/10 px-3 py-2 text-sm font-semibold text-success-color">
          {t.allDone(lang)}
        </p>
      )}

      <p className="rounded-2xl bg-background-color px-3 py-2.5 text-xs leading-relaxed text-icon-color/70">
        {t.notice(lang)}
        {!persistent && (
          <>
            {" "}
            <span className="font-semibold text-error-color">
              {t.noticeNotKept(lang)}
            </span>
          </>
        )}
      </p>

      <div className="flex flex-col gap-2">
        <button
          type="button"
          data-demo-button="sign-up"
          onClick={props.onSignUp}
          className="flex h-11 items-center justify-center rounded-xl bg-primary-color px-4 font-semibold text-white transition-colors hover:bg-primary-color-hover active:bg-primary-color-focus"
        >
          {t.signUp(lang)}
        </button>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            data-demo-button="start-over"
            onClick={props.onStartOver}
            className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-icon-color/15 bg-white px-3 text-sm font-semibold text-icon-color transition-colors hover:bg-background-color"
          >
            <LuRotateCcw aria-hidden />
            {t.startOver(lang)}
          </button>
          <button
            type="button"
            data-demo-button="exit"
            onClick={props.onExit}
            className="flex h-10 items-center justify-center rounded-xl border border-icon-color/15 bg-white px-3 text-sm font-semibold text-icon-color transition-colors hover:bg-background-color"
          >
            {t.exit(lang)}
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Computers (lg and up): a column to the right of the phone frame. It is part
 * of the page's layout (components/demo/DemoHost.tsx), never over the phone.
 */
function DemoPanel(props: GuideViewProps) {
  return (
    <aside
      data-demo-guide="panel"
      aria-label={props.topic.title(props.language)}
      style={{ width: DEMO_PANEL_WIDTH }}
      className="h-full shrink-0 overflow-y-auto border-l-2 border-icon-color/10 bg-white px-5 py-6 font-Anuphan"
    >
      <GuideContent {...props} />
    </aside>
  );
}

export default DemoPanel;
