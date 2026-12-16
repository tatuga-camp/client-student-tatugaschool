import Head from "next/head";
import { useEffect, useState } from "react";
// Keep the react-query barrel above the live-quiz components: it loads
// services/auth before services/apiService. Entering apiService first (via
// services/live-quiz) hits the auth <-> apiService cycle and throws a TDZ
// ReferenceError at build time.
import { useGetLanguage } from "../../react-query";
import RouteParamsGate, {
  queryString,
} from "../../components/common/RouteParamsGate";
import LoadingSpinner from "../../components/common/LoadingSpinner";
import { LiveJoin } from "../../components/live-quiz/LiveJoin";
import {
  forgetTicket,
  liveKeyValue,
  readLiveKey,
  readTicket,
  saveTicket,
} from "../../components/live-quiz/liveKey";
import { useLiveQuizPlayer } from "../../components/live-quiz/useLiveQuizPlayer";
import { quizLiveLanguage as t } from "../../data/languages";
import type { LiveKey } from "../../services/live-quiz";

/**
 * The game once joined. A plain waiting screen for now: the playing screens
 * (one per phase) take its place.
 */
function LivePlay({
  ticket,
  onTicketRefused,
}: {
  ticket: string;
  onTicketRefused: () => void;
}) {
  const lang = useGetLanguage().data ?? "en";
  const player = useLiveQuizPlayer(ticket);
  const { status, state, you } = player;

  // A stored ticket the server no longer takes (the game ended in another
  // visit): drop it and go back to joining.
  useEffect(() => {
    if (status === "gone" && !state) onTicketRefused();
  }, [status, state, onTicketRefused]);

  const title = state?.title || t.pageTitle(lang);
  return (
    <div className="flex min-h-dvh w-full flex-col bg-background-color font-Anuphan text-icon-color">
      <div className="flex items-center gap-2 px-4 pb-2 pt-3">
        <b className="truncate text-base">{title}</b>
        <span className="shrink-0 rounded-md bg-primary-color/10 px-1.5 py-0.5 text-[11px] font-bold text-primary-color">
          {t.liveTag(lang)}
        </span>
      </div>
      {status === "reconnecting" && (
        <div
          role="status"
          className="bg-warning-color px-4 py-1 text-center text-xs font-bold text-icon-color"
        >
          {t.reconnecting(lang)}
        </div>
      )}
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-3 px-4 pb-6 text-center">
        {status === "kicked" ? (
          <p className="text-base font-bold">{t.kicked(lang)}</p>
        ) : status === "gone" ? (
          <p className="text-base font-bold">{t.gone(lang)}</p>
        ) : !state || !you ? (
          <>
            <LoadingSpinner width="40px" />
            <p className="text-sm text-icon-color/70">{t.connecting(lang)}</p>
          </>
        ) : (
          <>
            <b className="text-lg">{t.youreIn(lang, you.name)}</b>
            <p className="max-w-xs text-sm text-icon-color/70">
              {t.lookAtScreen(lang)}
            </p>
            <span className="rounded-full border border-icon-color/15 bg-white px-3 py-1 text-xs font-semibold">
              {t.players(lang, state.playerCount)}
            </span>
          </>
        )}
      </main>
    </div>
  );
}

function LiveGame({ liveKey, gameKey }: { liveKey: LiveKey; gameKey: string }) {
  const lang = useGetLanguage().data ?? "en";
  // undefined until sessionStorage has been read (after mount).
  const [ticket, setTicket] = useState<string | null | undefined>(undefined);

  useEffect(() => setTicket(readTicket(gameKey)), [gameKey]);

  return (
    <>
      <Head>
        <title>{t.pageTitle(lang)}</title>
      </Head>
      {ticket === undefined ? (
        <div className="flex h-dvh w-full items-center justify-center">
          <LoadingSpinner width="40px" />
        </div>
      ) : ticket ? (
        <LivePlay
          ticket={ticket}
          onTicketRefused={() => {
            forgetTicket(gameKey);
            setTicket(null);
          }}
        />
      ) : (
        <LiveJoin
          liveKey={liveKey}
          onJoined={(next) => {
            saveTicket(gameKey, next);
            setTicket(next);
          }}
        />
      )}
    </>
  );
}

function Page() {
  return (
    <RouteParamsGate
      read={(query) => {
        const liveKey = readLiveKey(queryString(query.key));
        if (!liveKey) return null;
        return { liveKey, gameKey: liveKeyValue(liveKey) };
      }}
    >
      {(params) => <LiveGame {...params} />}
    </RouteParamsGate>
  );
}

export default Page;
