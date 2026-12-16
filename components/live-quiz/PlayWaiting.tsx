import type { Language } from "../../interfaces";
import type { LiveState, LiveYou } from "../../interfaces/LiveQuiz";
import { quizLiveLanguage as t } from "../../data/languages";
import { LiveAvatar } from "./LiveAvatar";

/** The lobby on the phone: "You're in", own picture, how many have joined. */
export function PlayWaiting({
  state,
  you,
  lang,
}: {
  state: LiveState;
  you: LiveYou;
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
      <span className="rounded-full border border-icon-color/15 bg-white px-3 py-1 text-xs font-semibold">
        {t.players(lang, state.playerCount)}
      </span>
    </div>
  );
}
