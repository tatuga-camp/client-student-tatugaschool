import type { ReactNode } from "react";
import { FACE_COUNT } from "./playPrank";

const INK = "#1F2937";

/** Six silly faces on a yellow round, drawn as inline SVG (no picture files). */
const FACES: ReactNode[] = [
  // 0: tongue out
  <g key="0">
    <circle cx="16" cy="19" r="2.2" fill={INK} />
    <circle cx="32" cy="19" r="2.2" fill={INK} />
    <path d="M13 29 Q24 38 35 29" stroke={INK} strokeWidth="2.6" fill="none" strokeLinecap="round" />
    <path d="M20 32.5 v6 a4 4 0 0 0 8 0 v-6" fill="#F04438" stroke={INK} strokeWidth="1.6" />
  </g>,
  // 1: crossed eyes
  <g key="1">
    <path d="M12 15 l8 8 M20 15 l-8 8 M28 15 l8 8 M36 15 l-8 8" stroke={INK} strokeWidth="2.6" strokeLinecap="round" />
    <path d="M15 33 Q24 28 33 33" stroke={INK} strokeWidth="2.6" fill="none" strokeLinecap="round" />
  </g>,
  // 2: big wink
  <g key="2">
    <circle cx="16" cy="19" r="4.5" fill="#fff" stroke={INK} strokeWidth="1.8" />
    <circle cx="17" cy="19" r="2" fill={INK} />
    <path d="M28 20 Q32 16 36 20" stroke={INK} strokeWidth="2.6" fill="none" strokeLinecap="round" />
    <path d="M12 30 Q24 42 36 30 Z" fill="#fff" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
  </g>,
  // 3: surprised
  <g key="3">
    <circle cx="15" cy="18" r="4.5" fill="#fff" stroke={INK} strokeWidth="1.8" />
    <circle cx="33" cy="18" r="4.5" fill="#fff" stroke={INK} strokeWidth="1.8" />
    <circle cx="15" cy="18" r="1.8" fill={INK} />
    <circle cx="33" cy="18" r="1.8" fill={INK} />
    <ellipse cx="24" cy="33" rx="4.5" ry="6" fill={INK} />
  </g>,
  // 4: dizzy swirl
  <g key="4">
    <path d="M16 19 m-1 0 a1 1 0 1 1 2 0 a3 3 0 1 1 -5 0 a5 5 0 1 1 8 0" stroke={INK} strokeWidth="1.8" fill="none" strokeLinecap="round" />
    <path d="M32 19 m-1 0 a1 1 0 1 1 2 0 a3 3 0 1 1 -5 0 a5 5 0 1 1 8 0" stroke={INK} strokeWidth="1.8" fill="none" strokeLinecap="round" />
    <path d="M14 34 q4 -4 7 0 t7 0 t6 0" stroke={INK} strokeWidth="2.4" fill="none" strokeLinecap="round" />
  </g>,
  // 5: buck teeth grin
  <g key="5">
    <circle cx="16" cy="19" r="2.2" fill={INK} />
    <circle cx="32" cy="19" r="2.2" fill={INK} />
    <path d="M12 29 Q24 37 36 29" stroke={INK} strokeWidth="2.6" fill="none" strokeLinecap="round" />
    <rect x="20" y="31" width="4" height="6" rx="1" fill="#fff" stroke={INK} strokeWidth="1.4" />
    <rect x="24" y="31" width="4" height="6" rx="1" fill="#fff" stroke={INK} strokeWidth="1.4" />
  </g>,
];

/** One silly face (0 to 5, see `memeFaceIndex`). Decorative: hidden from readers. */
export function MemeFace({ index, size = 40 }: { index: number; size?: number }) {
  const face = FACES[((index % FACE_COUNT) + FACE_COUNT) % FACE_COUNT];
  return (
    <svg
      aria-hidden
      focusable="false"
      width={size}
      height={size}
      viewBox="0 0 48 48"
      className="shrink-0"
    >
      <circle cx="24" cy="24" r="22" fill="#FFCD1B" stroke={INK} strokeWidth="2" />
      {face}
    </svg>
  );
}
