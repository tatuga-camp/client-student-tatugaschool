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

/**
 * A player's picture in a live game. A mascot can play its happy or sad
 * clip; a photo student (no mascot for the photo) shows a still picture,
 * and with no picture at all the first letter of the name.
 */
export function LiveAvatar({ photo, name, size, mood, id, className = "" }: Props) {
  const clips = mascotForPhoto(photo);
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
          key={mood ?? "still"}
          clips={clips}
          alt=""
          id={id}
          idle={false}
          reactOnMount={mood}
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
