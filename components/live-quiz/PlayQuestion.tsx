import dynamic from "next/dynamic";
import { useState } from "react";
import { LuFileText, LuZoomIn } from "react-icons/lu";
import { Sheet } from "../app/Sheet";
import type { Language } from "../../interfaces";
import type {
  LiveAttachment,
  LivePlayTurn,
  LiveQuestion,
  LiveState,
} from "../../interfaces/LiveQuiz";
import { quizLiveLanguage as t } from "../../data/languages";
import { promptSegments } from "../../utils/quizTake";
import { PlayBlanks } from "./PlayBlanks";
import { PlayChoices } from "./PlayChoices";
import { memeByFor } from "./playPrank";
import { ClipButton } from "./PlayWatch";

const PdfViewerSheet = dynamic(() => import("../quiz/PdfViewerSheet"), {
  ssr: false,
});

/** The question's picture, PDF or clip, on the phone. */
function Attachment({
  attachment,
  lang,
}: {
  attachment: LiveAttachment;
  lang: Language;
}) {
  const [zoom, setZoom] = useState(false);
  const [pdfOpen, setPdfOpen] = useState(false);
  const [failed, setFailed] = useState(false);

  if (!attachment.url) return null;
  if (failed) {
    return (
      <p className="rounded-xl bg-white/90 px-3 py-2 text-center text-sm font-semibold text-error-color">
        {t.mediaFailed(lang)}
      </p>
    );
  }

  switch (attachment.kind) {
    case "IMAGE":
      return (
        <>
          <button
            type="button"
            onClick={() => setZoom(true)}
            aria-label={`${t.pictureAlt(lang)} · ${t.tapToZoom(lang)}`}
            className="relative flex max-h-[30dvh] w-full items-center justify-center overflow-hidden rounded-2xl border-[3px] border-white bg-white"
          >
            <img
              src={attachment.url}
              alt={t.pictureAlt(lang)}
              onError={() => setFailed(true)}
              className="max-h-[30dvh] w-full object-contain"
            />
            <span
              aria-hidden
              className="absolute bottom-1.5 right-1.5 flex h-7 w-7 items-center justify-center rounded-full bg-icon-color/60 text-white"
            >
              <LuZoomIn />
            </span>
          </button>
          <Sheet
            open={zoom}
            onClose={() => setZoom(false)}
            size="full"
            ariaLabel={t.pictureAlt(lang)}
          >
            <div className="flex min-h-full items-center justify-center p-2">
              <img
                src={attachment.url}
                alt={t.pictureAlt(lang)}
                className="max-h-[80dvh] w-full object-contain"
              />
            </div>
          </Sheet>
        </>
      );
    case "PDF":
      return (
        <>
          <button
            type="button"
            onClick={() => setPdfOpen(true)}
            className="flex w-full items-center gap-2 rounded-xl border border-white/30 bg-white/15 px-3 py-2 text-left text-sm font-bold text-white active:translate-y-0.5"
          >
            <LuFileText aria-hidden className="shrink-0 text-lg" />
            <span className="min-w-0 flex-1 truncate">{attachment.name}</span>
            <span className="shrink-0 underline">{t.openPdf(lang)}</span>
          </button>
          {pdfOpen && (
            <PdfViewerSheet
              url={attachment.url}
              name={attachment.name}
              language={lang}
              onClose={() => setPdfOpen(false)}
            />
          )}
        </>
      );
    case "VIDEO":
    case "AUDIO":
      return <ClipButton attachment={attachment} lang={lang} compact />;
  }
}

/** The bar that drains to the deadline; red for the last 3 seconds. */
function TimerBar({
  openedAt,
  deadlineAt,
  now,
  offset,
}: {
  openedAt: number | null;
  deadlineAt: number | null;
  now: number;
  offset: number;
}) {
  if (openedAt === null || deadlineAt === null) return null;
  const total = Math.max(1, deadlineAt - openedAt);
  const left = Math.max(0, deadlineAt - offset - now);
  const share = Math.min(1, left / total);
  return (
    <div className="h-2 w-full shrink-0 overflow-hidden rounded-full bg-white/25">
      <div
        className={`h-full origin-left rounded-full transition-transform duration-300 ease-linear ${
          left <= 3000 ? "bg-error-color" : "bg-warning-color"
        }`}
        style={{ transform: `scaleX(${share})` }}
      />
    </div>
  );
}

/**
 * A fill-in prompt with each `{{blankId}}` drawn as a numbered gap, numbered
 * by first appearance in the prompt: gap n is the box labelled "Blank n"
 * (the server keeps the blanks in prompt order).
 */
function FillBlankPrompt({ prompt }: { prompt: string }) {
  const numbers = new Map<string, number>();
  return (
    <>
      {promptSegments(prompt).map((segment, i) => {
        if (segment.kind === "text") return <span key={i}>{segment.text}</span>;
        let n = numbers.get(segment.blankId);
        if (n === undefined) {
          n = numbers.size + 1;
          numbers.set(segment.blankId, n);
        }
        return (
          <span
            key={i}
            className="mx-0.5 inline-flex items-baseline gap-1 rounded-md bg-primary-color/10 px-1.5 text-primary-color"
          >
            <span className="text-xs">({n})</span>
            <span aria-hidden>____</span>
          </span>
        );
      })}
    </>
  );
}

export type DraftView = {
  picked: number[];
  blanks: string[];
  sending: boolean;
  failed: boolean;
};

type Props = {
  state: LiveState;
  question: LiveQuestion;
  now: number;
  offset: number;
  draft: DraftView;
  ready: boolean;
  onTap: (index: number) => void;
  onBlanks: (blanks: string[]) => void;
  onSend: () => void;
  /**
   * Play style: this player's own question. Its clock drives the timer, its
   * meme turns the choices into faces, and the question is always on the
   * phone. Absent in Classic.
   */
  turn?: LivePlayTurn;
  lang: Language;
};

/**
 * An open question: the prompt (or "Read the question on the big screen"),
 * its attachment, the timer, then choices or blanks. SINGLE sends on tap;
 * MULTIPLE and FILL_BLANK send with a button.
 */
export function PlayQuestion({
  state,
  question,
  now,
  offset,
  draft,
  ready,
  onTap,
  onBlanks,
  onSend,
  turn,
  lang,
}: Props) {
  // The setting decides, not an empty prompt: a picture-only question with
  // the question on phones still shows its choice texts. A Play turn is
  // always on the phone (no big screen shows it).
  const onPhone = turn ? true : state.settings.questionOnPhones;
  const memeBy = memeByFor(turn ?? null);
  const openedAt = turn ? turn.openedAt : state.openedAt;
  const deadlineAt = turn ? turn.deadlineAt : state.deadlineAt;
  const locked = draft.sending;
  return (
    <div className="flex flex-1 flex-col gap-3 px-4 pb-6 pt-1">
      {onPhone ? (
        question.prompt !== "" && (
          <div className="lq-drop max-h-[35dvh] shrink-0 overflow-y-auto overscroll-contain rounded-2xl bg-white px-4 py-3 text-center text-base font-bold text-icon-color">
            <p className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
              {question.type === "FILL_BLANK" ? (
                <FillBlankPrompt prompt={question.prompt} />
              ) : (
                question.prompt
              )}
            </p>
          </div>
        )
      ) : (
        <p className="text-center text-sm font-semibold text-white/90">
          {t.readOnBigScreen(lang)}
        </p>
      )}
      {question.attachment && (
        <Attachment attachment={question.attachment} lang={lang} />
      )}
      <TimerBar openedAt={openedAt} deadlineAt={deadlineAt} now={now} offset={offset} />
      {question.type === "MULTIPLE" && (
        <p className="text-center text-xs font-semibold text-white/85">
          {t.pickAllThatApply(lang)}
        </p>
      )}
      {question.type === "FILL_BLANK" ? (
        <>
          <p className="text-center text-xs font-semibold text-white/85">
            {t.typeYourAnswer(lang)}
          </p>
          <PlayBlanks
            question={question}
            blanks={draft.blanks}
            onChange={onBlanks}
            onSend={onSend}
            ready={ready}
            locked={locked}
            sending={draft.sending}
            lang={lang}
          />
        </>
      ) : (
        <>
          {memeBy !== null && (
            <p className="rounded-xl bg-white/90 px-3 py-2 text-center text-sm font-bold text-icon-color">
              {t.memeBy(lang, memeBy)}
            </p>
          )}
          {onPhone && <div className="flex-1" />}
          <PlayChoices
            question={question}
            picked={draft.picked}
            onTap={onTap}
            locked={locked}
            lettersOnly={!onPhone}
            meme={memeBy !== null}
            round={turn?.round ?? 0}
            lang={lang}
          />
          {question.type === "MULTIPLE" && (
            <button
              type="button"
              onClick={onSend}
              disabled={!ready || locked}
              className="chunky-btn chunky-btn-secondary h-12 w-full shrink-0 text-base disabled:opacity-50"
            >
              {draft.sending ? t.sending(lang) : t.send(lang)}
            </button>
          )}
        </>
      )}
      {draft.failed && (
        <p
          role="alert"
          className="rounded-xl bg-white px-3 py-2 text-center text-sm font-semibold text-error-color"
        >
          {t.sendFailed(lang)}
        </p>
      )}
    </div>
  );
}
