import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { LuPlay } from "react-icons/lu";
import type { Language } from "../../interfaces";
import type { LiveAttachment } from "../../interfaces/LiveQuiz";
import { quizLiveLanguage as t } from "../../data/languages";

/**
 * The question's video or sound clip on this phone. Nothing loads or plays
 * until the student taps: the room hears the teacher's screen. The media
 * element is always mounted so `play()` runs inside the tap, which iPhone
 * requires; after that the native controls take over (pause, replay).
 */
export function ClipButton({
  attachment,
  lang,
  compact = false,
}: {
  attachment: LiveAttachment;
  lang: Language;
  /** A slim button above the choices, for the `open` phase. */
  compact?: boolean;
}) {
  const mediaRef = useRef<HTMLVideoElement & HTMLAudioElement>(null);
  const [shown, setShown] = useState(false);
  const [failed, setFailed] = useState(false);
  const video = attachment.kind === "VIDEO";

  const start = () => {
    // Shown first, then played, all inside the tap.
    flushSync(() => setShown(true));
    mediaRef.current?.play().catch(() => {
      // Refused or not loadable: the controls stay for another try.
    });
  };

  const media = video ? (
    <video
      ref={mediaRef}
      src={attachment.url}
      playsInline
      controls
      preload="none"
      disablePictureInPicture
      controlsList="nodownload"
      onError={() => setFailed(true)}
      className={`${shown ? "block" : "hidden"} max-h-[40dvh] w-full rounded-2xl bg-black`}
    />
  ) : (
    <audio
      ref={mediaRef}
      src={attachment.url}
      controls
      preload="none"
      controlsList="nodownload"
      onError={() => setFailed(true)}
      className={`${shown ? "block" : "hidden"} w-full`}
    />
  );

  if (failed) {
    return (
      <p className="rounded-xl bg-white/90 px-3 py-2 text-center text-sm font-semibold text-error-color">
        {t.mediaFailed(lang)}
      </p>
    );
  }

  return (
    <div className="flex w-full flex-col items-center gap-2">
      {media}
      {!shown &&
        (compact ? (
          <button
            type="button"
            onClick={start}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/30 bg-white/15 px-3 py-2 text-sm font-bold text-white active:translate-y-0.5"
          >
            <LuPlay aria-hidden className="shrink-0" />
            {t.playClip(lang)}
          </button>
        ) : (
          <button
            type="button"
            onClick={start}
            className="flex flex-col items-center gap-2 text-sm font-bold text-white"
          >
            <span className="flex h-20 w-20 items-center justify-center rounded-full bg-white/20 active:scale-95">
              <LuPlay aria-hidden className="ml-1 text-3xl" />
            </span>
            {t.playClip(lang)}
          </button>
        ))}
    </div>
  );
}

/** A clip question before answering opens: eyes on the teacher's screen. */
export function PlayWatch({
  attachment,
  lang,
}: {
  attachment: LiveAttachment | null;
  lang: Language;
}) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 px-4 pb-6 text-center text-white">
      <b className="text-xl">{t.watchBigScreen(lang)}</b>
      <p className="max-w-xs text-sm text-white/85">{t.answersAfterClip(lang)}</p>
      {attachment &&
        (attachment.kind === "VIDEO" || attachment.kind === "AUDIO") &&
        attachment.url && <ClipButton attachment={attachment} lang={lang} />}
    </div>
  );
}
