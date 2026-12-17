import type { Language } from "../../interfaces";
import { quizLiveLanguage as t } from "../../data/languages";
import type { LivePlayerStatus } from "./useLiveQuizPlayer";

type Props = {
  status: LivePlayerStatus;
  /** From the last `state`; undefined before one arrives. */
  hostConnected: boolean | undefined;
  paused: boolean | undefined;
  lang: Language;
};

/**
 * A thin strip under the header for what is wrong with the connection, ours
 * first ("Reconnecting…"), then the teacher's, then a pause. Nothing when
 * all is well. The screen under it keeps working: a chosen answer is kept
 * and re-sent once the connection is back.
 */
export function ReconnectStrip({ status, hostConnected, paused, lang }: Props) {
  const text =
    status === "reconnecting"
      ? t.reconnecting(lang)
      : status === "live" && hostConnected === false
        ? t.waitingForTeacher(lang)
        : status === "live" && paused
          ? t.paused(lang)
          : null;
  if (!text) return null;
  return (
    <div
      role="status"
      className="bg-warning-color px-4 py-1 text-center text-xs font-bold text-icon-color"
    >
      {text}
    </div>
  );
}
