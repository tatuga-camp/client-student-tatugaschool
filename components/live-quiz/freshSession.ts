// A signed-in student's session checked with the server before a live join.
// Pure: the token calls come in as arguments, so tests need no services.

/** The join's error code when the session on this phone is no longer good. */
export const LIVE_SIGNED_OUT = "LIVE_SIGNED_OUT";

export type FreshSessionDeps = {
  /** The refresh token in the cookie, if any. */
  refreshToken: string | null;
  /** The server's refresh call: a new access token, or it throws. */
  refresh: (refreshToken: string) => Promise<{ accessToken: string }>;
  saveAccessToken: (accessToken: string) => void;
  /** Forget the session on this phone (both cookies). */
  signOut: () => void;
  isRateLimit: (error: unknown) => boolean;
};

/**
 * Gets a fresh access token before the join. The cookie's refresh token is
 * only read locally to decide the student is signed in; the server may have
 * refused it since (a removed student, a revoked session). Left to the
 * shared axios instance, that refusal would send the page to /welcome; here
 * it clears the cookies and throws `{ message: LIVE_SIGNED_OUT }`, so the
 * live page can offer the name list or the nickname form instead.
 * A rate-limited refresh is not a signed-out student: that error is passed on.
 */
export async function freshSession(deps: FreshSessionDeps): Promise<void> {
  const signedOut = () => {
    deps.signOut();
    return { message: LIVE_SIGNED_OUT, statusCode: 401 };
  };
  if (!deps.refreshToken) throw signedOut();
  let accessToken: string;
  try {
    ({ accessToken } = await deps.refresh(deps.refreshToken));
  } catch (error) {
    if (deps.isRateLimit(error)) throw error;
    throw signedOut();
  }
  deps.saveAccessToken(accessToken);
}
