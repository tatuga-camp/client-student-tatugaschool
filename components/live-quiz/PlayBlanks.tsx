import { useEffect, useRef, useState } from "react";
import type { Language } from "../../interfaces";
import type { LiveQuestion } from "../../interfaces/LiveQuiz";
import { quizLiveLanguage as t } from "../../data/languages";
import { keyboardFit } from "../../utils/keyboardFit";

/**
 * How far the on-screen keyboard reaches up over the page, in px (0 when it
 * is down). The keyboard shrinks only the visual viewport, so room this tall
 * below the content lets the Send button scroll above it.
 */
function useKeyboardLift(): number {
  const [lift, setLift] = useState(0);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const update = () => {
      const next = keyboardFit({
        rootTop: 0,
        rootBottom: document.documentElement.clientHeight,
        viewTop: vv.offsetTop,
        viewHeight: vv.height,
      }).lift;
      setLift((prev) => (prev === next ? prev : next));
    };
    update();
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    return () => {
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
    };
  }, []);
  return lift;
}

type Props = {
  question: LiveQuestion;
  blanks: string[];
  onChange: (blanks: string[]) => void;
  onSend: () => void;
  ready: boolean;
  /** Sending, or sent. */
  locked: boolean;
  sending: boolean;
  lang: Language;
};

/**
 * A fill-in question: one box per blank, then Send. Shown in both "question
 * on phones" modes. Boxes are 16 px so iPhone does not zoom in on focus.
 */
export function PlayBlanks({
  question,
  blanks,
  onChange,
  onSend,
  ready,
  locked,
  sending,
  lang,
}: Props) {
  const lift = useKeyboardLift();
  const inputs = useRef<(HTMLInputElement | null)[]>([]);
  const sendRef = useRef<HTMLButtonElement>(null);
  // No blanks: no box, and Send is ready (same rule as readyToSend).
  const count = Math.max(0, question.blankCount);

  // With the keyboard up, keep the focused box and the Send button in view.
  useEffect(() => {
    if (lift === 0) return;
    sendRef.current?.scrollIntoView({ block: "nearest" });
  }, [lift]);

  return (
    <div className="flex flex-col gap-2.5" style={{ paddingBottom: lift }}>
      {Array.from({ length: count }, (_, i) => (
        <label key={i} className="flex flex-col gap-1">
          <span className="text-xs font-bold text-white/85">
            {t.blankLabel(lang, i + 1)}
          </span>
          <input
            ref={(el) => {
              inputs.current[i] = el;
            }}
            type="text"
            value={blanks[i] ?? ""}
            disabled={locked}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            enterKeyHint={i === count - 1 ? "send" : "next"}
            onChange={(e) => {
              const next = Array.from({ length: count }, (_, j) => blanks[j] ?? "");
              next[i] = e.target.value;
              onChange(next);
            }}
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              e.preventDefault();
              if (i < count - 1) inputs.current[i + 1]?.focus();
              else if (ready && !locked) onSend();
            }}
            className="chunky h-12 w-full px-3 text-base font-semibold text-icon-color outline-none focus:border-primary-color disabled:opacity-70"
          />
        </label>
      ))}
      <button
        ref={sendRef}
        type="button"
        onClick={onSend}
        disabled={!ready || locked}
        className="chunky-btn chunky-btn-secondary mt-1 h-12 w-full text-base disabled:opacity-50"
      >
        {sending ? t.sending(lang) : t.send(lang)}
      </button>
    </div>
  );
}
