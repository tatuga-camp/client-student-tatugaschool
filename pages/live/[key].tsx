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
import { LivePlay } from "../../components/live-quiz/LivePlay";
import {
  createAutoJoinGate,
  forgetTicket,
  liveKeyValue,
  markKicked,
  readLiveKey,
  readTicket,
  saveTicket,
} from "../../components/live-quiz/liveKey";
import { quizLiveLanguage as t } from "../../data/languages";
import { useEndSession } from "../../hook/useLogout";
import type { LiveKey } from "../../services/live-quiz";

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

  const endSession = useEndSession();
  const signOut = useCallback(() => {
    endSession();
    dropTicket();
  }, [endSession, dropTicket]);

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
          onSignOut={signOut}
        />
      ) : (
        <LiveJoin
          liveKey={liveKey}
          claimAutoJoin={() => claimAutoJoin.current()}
          onSignOut={endSession}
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
