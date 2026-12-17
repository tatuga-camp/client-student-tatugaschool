import { PhotoOrFallback } from "../app/PhotoOrFallback";
import MascotAvatar from "../student/MascotAvatar";
import { mascotForPhoto, type MascotMood } from "../../utils/mascot";

type Props = {
  /** The player's `photo`: a mascot poster, a real photo, or empty. */
  photo: string;
  name: string;
  /** Rendered width and height, in px. */
  size: number;
  /** Mascots only: play this clip once when shown. Photos stay still. */
  mood?: MascotMood;
  /** Ties `reactMascot(id, mood)` calls to this avatar (the player id). */
  id: string;
  className?: string;
};

type MatchMedia = (query: string) => { matches: boolean };

/**
 * The clip a mascot may play: none when the device asks for reduced motion
 * (spec 13, "both respect reduce motion"). Read at render, not in an effect,
 * because MascotAvatar starts `reactOnMount` in its own mount effect, which
 * runs before any parent effect could update a reduced-motion state.
 */
export function liveAvatarMood(
  mood: MascotMood | undefined,
  matchMedia: MatchMedia | undefined = typeof window !== "undefined" &&
  typeof window.matchMedia === "function"
    ? (query) => window.matchMedia(query)
    : undefined,
): MascotMood | undefined {
  if (!mood) return undefined;
  if (matchMedia?.("(prefers-reduced-motion: reduce)").matches) return undefined;
  return mood;
}

/**
 * A player's picture in a live game. A mascot can play its happy or sad
 * clip; a photo student (no mascot for the photo) shows a still picture,
 * and with no picture at all the first letter of the name.
 */
export function LiveAvatar({ photo, name, size, mood, id, className = "" }: Props) {
  const clips = mascotForPhoto(photo);
  const clip = liveAvatarMood(mood);
  const initial = (
    <span
      aria-hidden
      className="absolute inset-0 flex items-center justify-center rounded-full bg-primary-color/15 font-bold text-primary-color"
      style={{ fontSize: Math.round(size * 0.42) }}
    >
      {Array.from(name.trim())[0]?.toUpperCase() ?? "?"}
    </span>
  );
  return (
    <span
      className={`relative block shrink-0 overflow-hidden rounded-full bg-primary-color/10 ${className}`}
      style={{ width: size, height: size }}
    >
      {clips ? (
        <MascotAvatar
          key={clip ?? "still"}
          clips={clips}
          alt=""
          id={id}
          idle={false}
          reactOnMount={clip}
          sizes={`${size}px`}
        />
      ) : (
        <PhotoOrFallback
          src={photo || null}
          sizes={`${size}px`}
          className="rounded-full object-cover"
          fallback={initial}
        />
      )}
    </span>
  );
}
