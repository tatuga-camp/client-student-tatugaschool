import { GetServerSidePropsContext } from "next";
import { destroyCookie, parseCookies, setCookie } from "nookies";
import { recordServerClock } from "./serverClock";
import { isDemoMode } from "../demo/mode";

// In demo mode (demo/mode.ts) a real student's sign-in cookies are neither
// read nor written: the getters answer "no token" and the rest do nothing.
// The demo's "signed in" is a field of its own store.

export function getRefetchtoken(ctx?: GetServerSidePropsContext): {
  refresh_token: string | null;
} {
  if (isDemoMode()) return { refresh_token: null };
  const cookies = parseCookies(ctx);
  const refresh_token = cookies.student_refresh_token;
  return { refresh_token };
}

export function getAccessToken(): { access_token: string | null } {
  if (isDemoMode()) return { access_token: null };
  const cookies = parseCookies();
  const access_token = cookies.student_access_token;
  return { access_token };
}

export function setAccessToken({ access_token }: { access_token: string }) {
  if (isDemoMode()) return { access_token };
  // Every caller passes a token the server has just issued.
  recordServerClock(access_token);
  setCookie(null, "student_access_token", access_token, {
    path: "/",
    maxAge: 5 * 24 * 60 * 60,
  });
  return { access_token };
}

export function setRefreshToken({ refresh_token }: { refresh_token: string }) {
  if (isDemoMode()) return { refresh_token };
  setCookie(null, "student_refresh_token", refresh_token, {
    path: "/",
    maxAge: 5 * 24 * 60 * 60,
  });

  return { refresh_token };
}

export function removeAccessToken() {
  if (isDemoMode()) return;
  destroyCookie(null, "student_access_token", { path: "/" });
}

export function removeRefreshToken() {
  if (isDemoMode()) return;
  destroyCookie(null, "student_refresh_token", { path: "/" });
}
