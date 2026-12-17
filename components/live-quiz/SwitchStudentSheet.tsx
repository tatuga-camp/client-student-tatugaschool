import { quizLiveLanguage as t } from "../../data/languages";
import type { Language } from "../../interfaces";
import { Sheet } from "../app/Sheet";

/** Asks before a student signs out of the game so someone else can play. */
export function SwitchStudentSheet({
  open,
  name,
  started,
  busy,
  onCancel,
  onConfirm,
  lang,
}: {
  open: boolean;
  /** Who is playing on this phone; empty before the server has said. */
  name: string;
  /** The first question has come: points may already be won. */
  started: boolean;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
  lang: Language;
}) {
  return (
    <Sheet
      open={open}
      onClose={onCancel}
      dismissible={!busy}
      ariaLabel={t.switchTitle(lang, name)}
    >
      <div className="flex flex-col gap-3 pb-2 font-Anuphan text-icon-color">
        <h2 className="break-words pr-8 text-lg font-extrabold">
          {t.switchTitle(lang, name)}
        </h2>
        <p className="text-sm text-icon-color/70">
          {t.switchBody(lang)}
          {started && ` ${t.switchKeepsPoints(lang)}`}
        </p>
        <button
          type="button"
          onClick={onConfirm}
          disabled={busy}
          className="chunky-btn mt-1 w-full disabled:opacity-50"
        >
          {t.signOut(lang)}
        </button>
        <button
          type="button"
          onClick={onCancel}
          disabled={busy}
          className="chunky-btn chunky-btn-secondary w-full disabled:opacity-50"
        >
          {t.keepPlaying(lang)}
        </button>
      </div>
    </Sheet>
  );
}
