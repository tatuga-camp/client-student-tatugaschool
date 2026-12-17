import type { Language } from "../../interfaces";
import type { LiveYou } from "../../interfaces/LiveQuiz";
import { quizLiveLanguage as t } from "../../data/languages";
import { LiveAvatar } from "./LiveAvatar";

/**
 * The lobby on the phone: "You're in" and own picture (spec 6.2). No player
 * count: phones get no new `state` when others join, so it would go stale.
 */
export function PlayWaiting({
  you,
  onSwitch,
  lang,
}: {
  you: LiveYou;
  /** Wrong name, or someone else's turn on this phone. */
  onSwitch: () => void;
  lang: Language;
}) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 px-4 pb-6 text-center">
      <LiveAvatar
        photo={you.photo}
        name={you.name}
        id={you.playerId}
        size={96}
        mood="happy"
      />
      <b className="max-w-full break-words text-lg">{t.youreIn(lang, you.name)}</b>
      <p className="max-w-xs text-sm text-icon-color/70">{t.lookAtScreen(lang)}</p>
      <button
        type="button"
        onClick={onSwitch}
        className="chunky-btn chunky-btn-secondary mt-3"
      >
        {t.notYou(lang)}
      </button>
    </div>
  );
}
