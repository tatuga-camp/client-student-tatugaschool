import type { ReactNode } from "react";

/**
 * A round icon button for the phone's game header. The circle you see is
 * 32 px; the button around it is 44 × 44 px (touch-target rule). Its
 * negative vertical margin keeps the header as tall as a 32 px button made
 * it, and the two buttons sit side by side with no gap so their targets do
 * not overlap.
 */
export function HeaderIconButton({
  label,
  pressed,
  title,
  blue,
  onClick,
  children,
}: {
  label: string;
  pressed?: boolean;
  title?: string;
  /** On the blue question background. */
  blue: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-pressed={pressed}
      title={title}
      className="-my-1.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-lg"
    >
      <span
        aria-hidden
        className={`flex h-8 w-8 items-center justify-center rounded-full ${
          blue ? "bg-white/15 text-white" : "bg-primary-color/10 text-primary-color"
        }`}
      >
        {children}
      </span>
    </button>
  );
}
