// Keep the react-query barrel above services/live-quiz: it loads services/auth
// before services/apiService (the auth <-> apiService cycle).
import { useGetLanguage, useSignIn } from "../../react-query";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { LuArrowRight, LuLoader, LuSearch, LuUserX } from "react-icons/lu";
import { quizLiveLanguage as t } from "../../data/languages";
import type { Language } from "../../interfaces";
import type { LiveGameInfo } from "../../interfaces/LiveQuiz";
import {
  GetLiveInfoService,
  JoinLivePublicService,
  JoinLiveStudentService,
  LiveKey,
} from "../../services/live-quiz";
import { getRefetchtoken } from "../../utils/cookie";
import { errorSwalContent } from "../../utils/errorSwal";
import {
  isPasswordRejection,
  isSignInCancelled,
  needsPassword,
} from "../../utils/signInError";
import { signInRequest } from "../../utils/signInRequest";
import { searchStudents } from "../../utils/studentSearch";
import { subjectDataLanguage } from "../../data/languages";
import { PasswordSheet } from "../signin/PasswordSheet";
import { StudentAvatar } from "../signin/StudentAvatar";
import { tintFor } from "../signin/mascotAvatars";
import { LanguagePill } from "../signin/LanguagePill";
import { unlockPhoneSound } from "./sound/usePhoneSound";
import { joinErrorMessage, liveErrorCode } from "./joinError";
import { LIVE_SIGNED_OUT } from "./freshSession";
import LoadingSpinner from "../common/LoadingSpinner";
import {
  browserToken,
  cleanNickname,
  NICKNAME_MAX,
  NICKNAME_MIN,
  nicknameLength,
  nicknameHasLetter,
  nicknameOk,
} from "./liveKey";

type Props = {
  liveKey: LiveKey;
  /** A player ticket came back: the page connects with it. */
  onJoined: (ticket: string) => void;
  /**
   * True at most once per page visit (and never after a kick): whether a
   * signed-in student may join without a tap. Owned by the page so it
   * survives this component remounting after a refused ticket.
   */
  claimAutoJoin: () => boolean;
  /** Forget the student signed in on this phone. */
  onSignOut: () => void;
};

type RosterEntry = NonNullable<LiveGameInfo["roster"]>[number];

/** A name tile's student, in the shape the sign-in pieces take. */
function asPicked(entry: RosterEntry) {
  return {
    id: entry.id,
    studentId: entry.id,
    firstName: entry.firstName,
    photo: entry.photo,
    blurHash: "",
  };
}

/** A refresh token that has not expired: the student is signed in here. */
function signedInHere(): boolean {
  const { refresh_token } = getRefetchtoken();
  if (!refresh_token) return false;
  try {
    const payload = refresh_token.split(".")[1];
    const json = JSON.parse(
      atob(payload.replace(/-/g, "+").replace(/_/g, "/")),
    ) as { exp?: number };
    return !json.exp || json.exp * 1000 > Date.now();
  } catch {
    return false;
  }
}

function errorText(error: unknown): string {
  try {
    return JSON.stringify(error ?? "");
  } catch {
    return "";
  }
}

function isNotFound(error: unknown): boolean {
  return (error as { statusCode?: number } | null)?.statusCode === 404;
}

function isNotEnrolled(error: unknown): boolean {
  return errorText(error).includes("LIVE_NOT_ENROLLED");
}

function Shell({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  const lang = useGetLanguage().data ?? "en";
  return (
    <div className="flex min-h-dvh w-full flex-col bg-background-color font-Anuphan text-icon-color">
      <div className="flex items-center justify-between gap-2 px-4 pb-2 pt-3">
        <div className="flex min-w-0 items-center gap-2">
          <b className="truncate text-base">{title}</b>
          <span className="shrink-0 rounded-md bg-primary-color/10 px-1.5 py-0.5 text-[11px] font-bold text-primary-color">
            {t.liveTag(lang)}
          </span>
        </div>
        <LanguagePill />
      </div>
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col px-4 pb-6">
        {children}
      </main>
    </div>
  );
}

function Message({
  text,
  tone = "plain",
  action,
}: {
  text: string;
  tone?: "plain" | "error";
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
      <p
        role={tone === "error" ? "alert" : undefined}
        className={`max-w-xs text-base font-bold ${
          tone === "error" ? "text-error-color" : "text-icon-color"
        }`}
      >
        {text}
      </p>
      {action}
    </div>
  );
}

/**
 * Joining a live game (spec 7): looks the game up, then a nickname for a
 * guest in a public game, a join at once for a signed-in student, or the
 * class's name list and sign-in for a class game opened from the QR code.
 */
export function LiveJoin({ liveKey, onJoined, claimAutoJoin, onSignOut }: Props) {
  const lang = useGetLanguage().data ?? "en";
  const keyId =
    "code" in liveKey ? `code:${liveKey.code}` : `token:${liveKey.token}`;
  const info = useQuery({
    queryKey: ["live-quiz-info", keyId],
    queryFn: () => GetLiveInfoService(liveKey),
    retry: false,
    refetchOnWindowFocus: false,
  });
  // Read after mount: cookies are not there during the static render.
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  useEffect(() => setSignedIn(signedInHere()), []);

  const [busy, setBusy] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [notEnrolled, setNotEnrolled] = useState(false);
  // Asked once per mount; when the page says no, a Join tap starts it.
  const autoJoinAsked = useRef(false);
  const [waitForTap, setWaitForTap] = useState(false);
  // Signing in from the roster clears the whole query cache (useSignIn), so
  // keep the last info seen: the join must not hang on the refetch.
  const [kept, setKept] = useState<LiveGameInfo | undefined>(undefined);
  useEffect(() => {
    if (info.data) setKept(info.data);
  }, [info.data]);

  const joinAsStudent = async () => {
    unlockPhoneSound();
    setBusy(true);
    setWaitForTap(false);
    setJoinError(null);
    setNotEnrolled(false);
    try {
      const { playerTicket } = await JoinLiveStudentService(liveKey);
      onJoined(playerTicket);
    } catch (error) {
      if (liveErrorCode(error) === LIVE_SIGNED_OUT) {
        // The server no longer takes this phone's session (cookies are
        // cleared): fall back to the name list or the nickname form.
        setSignedIn(false);
      } else if (isNotEnrolled(error)) setNotEnrolled(true);
      else setJoinError(joinErrorMessage(error, lang));
      setBusy(false);
    }
  };

  // Someone else's turn on this phone: back to the name list or the nickname.
  const switchStudent = () => {
    onSignOut();
    setSignedIn(false);
    setWaitForTap(false);
    setJoinError(null);
    setNotEnrolled(false);
  };

  const data = info.data ?? kept;

  // A signed-in student skips every box and joins at once.
  useEffect(() => {
    if (!data?.open || !signedIn || autoJoinAsked.current) return;
    autoJoinAsked.current = true;
    if (claimAutoJoin()) joinAsStudent();
    else setWaitForTap(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data?.open, signedIn]);

  if (info.isError && !data) {
    return (
      <Shell title={t.pageTitle(lang)}>
        <Message
          tone="error"
          text={isNotFound(info.error) ? t.notFound(lang) : t.loadFailed(lang)}
          action={
            isNotFound(info.error) ? (
              <Link href="/welcome" className="chunky-btn chunky-btn-secondary">
                {t.backToStart(lang)}
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => info.refetch()}
                className="chunky-btn"
              >
                {t.retry(lang)}
              </button>
            )
          }
        />
      </Shell>
    );
  }

  if (!data || signedIn === null) {
    return (
      <Shell title={t.pageTitle(lang)}>
        <div
          role="status"
          aria-label={t.loading(lang)}
          className="flex flex-1 items-center justify-center"
        >
          <LoadingSpinner width="40px" />
        </div>
      </Shell>
    );
  }

  const title = data.title || t.pageTitle(lang);

  if (!data.open) {
    return (
      <Shell title={title}>
        <Message
          text={t.closed(lang)}
          action={
            <Link href="/welcome" className="chunky-btn chunky-btn-secondary">
              {t.backToStart(lang)}
            </Link>
          }
        />
      </Shell>
    );
  }

  const signInWithRoster = (roster: RosterEntry[]) => (
    <RosterSignIn
      roster={roster}
      lang={lang}
      onSignedIn={() => {
        autoJoinAsked.current = true;
        setSignedIn(true);
        joinAsStudent();
      }}
    />
  );

  if (signedIn) {
    // A public game takes guests: if the signed-in join fails, the student
    // can still play with a nickname.
    const guest = data.access === "PUBLIC" ? { liveKey, onJoined } : null;
    const switchButton = (
      <button
        type="button"
        onClick={switchStudent}
        disabled={busy}
        className="chunky-btn chunky-btn-secondary disabled:opacity-50"
      >
        {t.notYou(lang)}
      </button>
    );
    return (
      <Shell title={title}>
        {notEnrolled && data.roster ? (
          // Signed in to another class on this phone: the QR code's name
          // list lets the right student sign in here.
          <>
            <p
              role="alert"
              className="pt-2 text-center text-sm font-bold text-error-color"
            >
              {t.notEnrolled(lang)}
            </p>
            {signInWithRoster(data.roster)}
          </>
        ) : notEnrolled ? (
          <JoinFailed
            text={t.notEnrolled(lang)}
            action={
              <Link href="/welcome" className="chunky-btn chunky-btn-secondary">
                {t.signInToClass(lang)}
              </Link>
            }
            guest={guest}
            lang={lang}
          />
        ) : joinError ? (
          <JoinFailed
            text={joinError}
            action={
              <>
                <button
                  type="button"
                  onClick={joinAsStudent}
                  disabled={busy}
                  className="chunky-btn disabled:opacity-50"
                >
                  {t.retry(lang)}
                </button>
                {switchButton}
              </>
            }
            guest={guest}
            lang={lang}
          />
        ) : waitForTap && !busy ? (
          <Message
            text={title}
            action={
              <>
                <button
                  type="button"
                  onClick={joinAsStudent}
                  className="chunky-btn"
                >
                  {t.join(lang)}
                  <LuArrowRight aria-hidden />
                </button>
                {switchButton}
              </>
            }
          />
        ) : (
          <Message
            text={t.joining(lang)}
            action={<LoadingSpinner width="32px" />}
          />
        )}
      </Shell>
    );
  }

  if (data.access === "PUBLIC") {
    return (
      <Shell title={title}>
        <NicknameForm liveKey={liveKey} lang={lang} onJoined={onJoined} />
      </Shell>
    );
  }

  if (data.roster) {
    return (
      <Shell title={title}>{signInWithRoster(data.roster)}</Shell>
    );
  }

  // A class game reached by code, or one whose list is hidden.
  return (
    <Shell title={title}>
      <Message
        text={noRosterMessage(liveKey, lang)}
        action={
          <Link href="/welcome" className="chunky-btn">
            {t.signInToClass(lang)}
            <LuArrowRight aria-hidden />
          </Link>
        }
      />
    </Shell>
  );
}

/**
 * A class game with no name list for a student who is not signed in. From
 * the QR code (a token) the student has already scanned, so the message
 * asks them to sign in and scan again; from a typed code, scanning is the
 * other way in.
 */
export function noRosterMessage(liveKey: LiveKey, lang: Language): string {
  return "token" in liveKey ? t.signInThenScan(lang) : t.scanOrSignIn(lang);
}

/**
 * A signed-in join that failed: the error and its action, and in a public
 * game the nickname form under it ("Or play as a guest").
 */
export function JoinFailed({
  text,
  action,
  guest,
  lang,
}: {
  text: string;
  action: React.ReactNode;
  guest: { liveKey: LiveKey; onJoined: (ticket: string) => void } | null;
  lang: Language;
}) {
  if (!guest) return <Message tone="error" text={text} action={action} />;
  return (
    <div className="flex flex-1 flex-col">
      <div className="flex flex-col items-center gap-3 pt-6 text-center">
        <p role="alert" className="max-w-xs text-base font-bold text-error-color">
          {text}
        </p>
        {action}
      </div>
      <p className="mt-8 border-t border-icon-color/10 pt-4 text-center text-sm font-semibold text-icon-color/70">
        {t.playAsGuest(lang)}
      </p>
      <NicknameForm liveKey={guest.liveKey} lang={lang} onJoined={guest.onJoined} />
    </div>
  );
}

function NicknameForm({
  liveKey,
  lang,
  onJoined,
}: {
  liveKey: LiveKey;
  lang: Language;
  onJoined: (ticket: string) => void;
}) {
  const [nickname, setNickname] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ok = nicknameOk(nickname);

  const join = async () => {
    if (!ok || busy) return;
    unlockPhoneSound();
    setBusy(true);
    setError(null);
    try {
      const { playerTicket } = await JoinLivePublicService(
        liveKey,
        cleanNickname(nickname),
        browserToken(),
      );
      onJoined(playerTicket);
    } catch (e) {
      setError(joinErrorMessage(e, lang));
      setBusy(false);
    }
  };

  return (
    <form
      className="flex flex-1 flex-col justify-center"
      onSubmit={(e) => {
        e.preventDefault();
        join();
      }}
    >
      <h1 className="text-xl font-extrabold">{t.nicknameTitle(lang)}</h1>
      <p className="mb-4 mt-1 text-sm text-icon-color/70">
        {t.nicknameDescription(lang)}
      </p>
      <label
        className="chunky flex items-center px-3 focus-within:border-primary-color"
        style={error ? { borderColor: "#F04438" } : undefined}
      >
        <input
          value={nickname}
          onChange={(e) => {
            setNickname(e.target.value);
            setError(null);
          }}
          aria-label={t.nicknameLabel(lang)}
          aria-invalid={error ? true : undefined}
          placeholder={t.nicknameLabel(lang)}
          autoComplete="off"
          autoFocus
          enterKeyHint="go"
          className="min-h-12 w-full bg-transparent text-icon-color outline-none placeholder:text-icon-color/40"
          style={{ fontSize: 16 }}
        />
      </label>
      <div className="mt-1 flex justify-between gap-2 text-xs">
        <p role="alert" className="font-semibold text-error-color">
          {error ??
            (nicknameLength(nickname) >= NICKNAME_MIN &&
            !nicknameHasLetter(nickname)
              ? t.nicknameNeedsLetter(lang)
              : "")}
        </p>
        <p
          className={`shrink-0 ${
            nicknameLength(nickname) > NICKNAME_MAX
              ? "text-error-color"
              : "text-icon-color/60"
          }`}
        >
          {t.nicknameRule(lang, NICKNAME_MIN, NICKNAME_MAX)}
        </p>
      </div>
      <button
        type="submit"
        disabled={!ok || busy}
        className="chunky-btn mt-4 w-full disabled:opacity-50"
      >
        {busy ? t.joining(lang) : t.join(lang)}
        <LuArrowRight aria-hidden />
      </button>
    </form>
  );
}

function RosterSignIn({
  roster,
  lang,
  onSignedIn,
}: {
  roster: RosterEntry[];
  lang: Language;
  onSignedIn: () => void;
}) {
  const signIn = useSignIn();
  const [search, setSearch] = useState("");
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [pwStudent, setPwStudent] = useState<RosterEntry | null>(null);
  const [pwOpen, setPwOpen] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [pickError, setPickError] = useState<string | null>(null);

  const visible = useMemo(
    () => searchStudents(roster, search, false),
    [roster, search],
  );

  const handlePick = async (entry: RosterEntry) => {
    if (pendingId) return;
    unlockPhoneSound();
    setPendingId(entry.id);
    setPickError(null);
    try {
      await signIn.mutateAsync(signInRequest({ studentId: entry.id }));
    } catch (error) {
      if (needsPassword(error)) {
        setPasswordError(null);
        setPwStudent(entry);
        setPwOpen(true);
      } else if (!isSignInCancelled(error)) {
        setPickError(errorSwalContent(error).text || t.joinFailed(lang));
      }
      setPendingId(null);
      return;
    }
    setPendingId(null);
    onSignedIn();
  };

  const handlePassword = async (password: string) => {
    if (!pwStudent || signIn.isPending) return;
    unlockPhoneSound();
    try {
      await signIn.mutateAsync(
        signInRequest({ studentId: pwStudent.id }, password),
      );
    } catch (error) {
      if (isSignInCancelled(error)) return;
      const { text } = errorSwalContent(error);
      setPasswordError(
        isPasswordRejection(text)
          ? subjectDataLanguage.wrongPassword(lang)
          : text,
      );
      setAttempt((n) => n + 1);
      return;
    }
    setPwOpen(false);
    onSignedIn();
  };

  return (
    <div className="flex flex-1 flex-col">
      <h1 className="mt-2 text-lg font-extrabold">{t.pickYourName(lang)}</h1>
      <label className="chunky mt-3 flex items-center gap-2 px-3 focus-within:border-primary-color">
        <LuSearch aria-hidden className="shrink-0 text-icon-color/50" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t.searchPlaceholder(lang)}
          aria-label={t.searchPlaceholder(lang)}
          className="min-h-11 w-full bg-transparent outline-none placeholder:text-icon-color/40"
          style={{ fontSize: 16 }}
        />
      </label>
      <p
        role="alert"
        className="mt-2 min-h-[20px] text-sm font-semibold text-error-color"
      >
        {pickError ?? ""}
      </p>
      {visible.length === 0 ? (
        <div className="flex flex-col items-center py-8 text-center text-icon-color/60">
          <LuUserX aria-hidden className="text-2xl" />
          <p className="mt-2 text-sm">{t.noStudentsFound(lang)}</p>
        </div>
      ) : (
        <ul className="grid grid-cols-3 gap-2">
          {visible.map((entry) => {
            const pending = pendingId === entry.id;
            return (
              <li key={entry.id}>
                <button
                  type="button"
                  aria-disabled={pendingId !== null || undefined}
                  onClick={() => handlePick(entry)}
                  className="chunky relative flex w-full flex-col items-center gap-1 px-1 pb-2 pt-2.5 transition active:translate-y-0.5"
                  style={pending ? { borderColor: "#2C7CD1" } : undefined}
                >
                  <span
                    className="relative h-[54px] w-[54px] rounded-full"
                    style={{ background: tintFor(entry.id) }}
                  >
                    <StudentAvatar student={asPicked(entry)} size={54} />
                  </span>
                  <span className="w-full truncate text-xs font-bold">
                    {entry.firstName}
                  </span>
                  <span className="w-full truncate text-center text-[10px] font-semibold text-icon-color/60">
                    {t.numberShort(lang)} {entry.number}
                  </span>
                  {pending && (
                    <LuLoader
                      aria-hidden
                      className="absolute right-1.5 top-1.5 animate-spin text-primary-color"
                    />
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <PasswordSheet
        open={pwOpen}
        student={pwStudent ? asPicked(pwStudent) : null}
        error={passwordError}
        errorKey={attempt}
        pending={signIn.isPending}
        onEdit={() => setPasswordError(null)}
        onSubmit={handlePassword}
        onClose={() => {
          setPwOpen(false);
          setPasswordError(null);
        }}
      />
    </div>
  );
}
