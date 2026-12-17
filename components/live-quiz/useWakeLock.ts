import { useEffect } from "react";

/**
 * Keeps the screen awake while `active`, where the browser has the Screen
 * Wake Lock API (Safari 16.4+, Chrome 84+). The browser drops the lock when
 * the page is hidden, so it is asked for again each time the page shows.
 * Without the API this does nothing.
 */
export function useWakeLock(active: boolean = true): void {
  useEffect(() => {
    if (!active || typeof navigator === "undefined") return;
    const wakeLock = navigator.wakeLock;
    if (!wakeLock) return;

    let sentinel: WakeLockSentinel | null = null;
    let stopped = false;
    // A request is in flight: a show event now must not send a second one,
    // or the first lock would be overwritten and never released.
    let pending = false;

    const request = () => {
      if (document.visibilityState !== "visible") return;
      if (pending) return;
      if (sentinel && !sentinel.released) return;
      pending = true;
      wakeLock
        .request("screen")
        .then((next) => {
          pending = false;
          if (stopped) {
            next.release().catch(() => {});
            return;
          }
          sentinel = next;
        })
        // Refused (battery saver, no user gesture yet): try again on the
        // next visibility change.
        .catch(() => {
          pending = false;
        });
    };

    const onVisibility = () => request();
    request();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stopped = true;
      document.removeEventListener("visibilitychange", onVisibility);
      sentinel?.release().catch(() => {});
      sentinel = null;
    };
  }, [active]);
}
