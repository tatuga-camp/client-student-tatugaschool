import { LuArrowLeftRight, LuHand, LuSmile } from "react-icons/lu";
import type { IconType } from "react-icons";
import type { LiveItemKind } from "../../interfaces/LiveQuiz";

/** Item colours and icons: the same on the teacher's screen and on phones
 *  (teacher app components/quiz-live/itemStyle.tsx): keep them in step. */
export const ITEM_STYLE: Record<LiveItemKind, { color: string; bg: string; Icon: IconType }> = {
  meme: { color: "#27AE60", bg: "#E5F6EC", Icon: LuSmile },
  swap: { color: "#2C7CD1", bg: "#E3EEFB", Icon: LuArrowLeftRight },
  steal: { color: "#F04438", bg: "#FDE4E1", Icon: LuHand },
};
