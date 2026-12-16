import Head from "next/head";
import { useCallback, useEffect, useRef, useState } from "react";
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
  createAutoJoinGate,
  forgetTicket,
  liveKeyValue,
  markKicked,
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
  fromStorage,
  onDropTicket,
  onKicked,
}: {
  ticket: string;
  /** Read back from sessionStorage, not issued in this visit. */
  fromStorage: boolean;
  /** Forget the ticket and go back to joining. */
  onDropTicket: () => void;
  onKicked: () => void;
}) {
  const lang = useGetLanguage().data ?? "en";
  const player = useLiveQuizPlayer(ticket);
  const { status, state, you } = player;
  const refused = status === "gone" && !state;

  // A stored ticket the server no longer takes (the game ended in another
  // visit): drop it and go back to joining. A ticket issued in this visit
  // that is refused waits for a Retry tap instead, so a socket that keeps
  // refusing can never loop join -> refuse -> join on its own.
  useEffect(() => {
    if (refused && fromStorage) onDropTicket();
  }, [refused, fromStorage, onDropTicket]);

  useEffect(() => {
    if (status === "kicked") onKicked();
  }, [status, onKicked]);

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
        ) : refused && !fromStorage ? (
          <>
            <p role="alert" className="text-base font-bold text-error-color">
              {t.joinFailed(lang)}
            </p>
            <button type="button" onClick={onDropTicket} className="chunky-btn">
              {t.retry(lang)}
            </button>
          </>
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
  const [ticket, setTicket] = useState<
    { value: string; fromStorage: boolean } | null | undefined
  >(undefined);
  // Lives here, not in LiveJoin, so it survives LiveJoin remounting.
  const claimAutoJoin = useRef(createAutoJoinGate(gameKey));

  useEffect(() => {
    claimAutoJoin.current = createAutoJoinGate(gameKey);
    const stored = readTicket(gameKey);
    setTicket(stored ? { value: stored, fromStorage: true } : null);
  }, [gameKey]);

  const dropTicket = useCallback(() => {
    forgetTicket(gameKey);
    setTicket(null);
  }, [gameKey]);

  const kicked = useCallback(() => {
    forgetTicket(gameKey);
    markKicked(gameKey);
  }, [gameKey]);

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
          key={ticket.value}
          ticket={ticket.value}
          fromStorage={ticket.fromStorage}
          onDropTicket={dropTicket}
          onKicked={kicked}
        />
      ) : (
        <LiveJoin
          liveKey={liveKey}
          claimAutoJoin={() => claimAutoJoin.current()}
          onJoined={(next) => {
            saveTicket(gameKey, next);
            setTicket({ value: next, fromStorage: false });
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
