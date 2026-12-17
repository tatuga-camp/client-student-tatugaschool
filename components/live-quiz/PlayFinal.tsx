import type { Language } from "../../interfaces";
import type { LiveFinal, LiveYou } from "../../interfaces/LiveQuiz";
import { quizLiveLanguage as t } from "../../data/languages";
import { LiveAvatar } from "./LiveAvatar";

const PODIUM_TOP = 3;

/** The end: own final place and score, and the top three. */
export function PlayFinal({
  you,
  final,
  lang,
}: {
  you: LiveYou;
  final: LiveFinal | null;
  lang: Language;
}) {
  const mine = final?.standings.find((s) => s.playerId === you.playerId);
  const place = mine?.place ?? you.place;
  const score = mine?.gameScore ?? you.gameScore;
  const top = (final?.standings ?? [])
    .slice()
    .sort((a, b) => a.place - b.place)
    .slice(0, PODIUM_TOP);

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 px-4 pb-6 text-center">
      <LiveAvatar
        photo={you.photo}
        name={you.name}
        id={you.playerId}
        size={104}
        mood={place <= PODIUM_TOP ? "happy" : undefined}
      />
      <b className="text-2xl">{t.finalPlace(lang, place)}</b>
      <span className="text-base font-semibold text-primary-color">
        {t.points(lang, score)}
      </span>
      {top.length > 0 && (
        <div className="chunky w-full max-w-xs px-3 py-2 text-left">
          <span className="block px-1 pb-1 text-xs font-bold text-icon-color/70">
            {t.topPlayers(lang)}
          </span>
          <ol className="flex flex-col gap-1.5">
            {top.map((s) => (
              <li
                key={s.playerId}
                className={`flex items-center gap-2 rounded-xl px-1.5 py-1 text-sm font-semibold ${
                  s.playerId === you.playerId ? "bg-primary-color/10" : ""
                }`}
              >
                <span className="w-5 shrink-0 text-center text-icon-color/60">{s.place}</span>
                <LiveAvatar photo={s.photo} name={s.name} id={`final-${s.playerId}`} size={28} />
                <span className="min-w-0 flex-1 truncate">{s.name}</span>
                <span className="shrink-0 tabular-nums">{s.gameScore.toLocaleString()}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
      <p className="text-sm text-icon-color/70">{t.thanksForPlaying(lang)}</p>
    </div>
  );
}
