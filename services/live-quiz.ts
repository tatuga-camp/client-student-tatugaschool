import axios from "axios";
import { LiveGameInfo } from "../interfaces/LiveQuiz";
import createAxiosInstance from "./apiService";
import { demoAxiosConfig } from "../demo/adapter";

const axiosInstance = createAxiosInstance();

export type LiveKey = { code: string } | { token: string };

const keyBody = (key: LiveKey) =>
  "code" in key ? { code: key.code } : { token: key.token };

/**
 * A game's title, access and whether it is open. By token a class game also
 * carries its name list (unless the subject hides it); by code, never.
 */
export async function GetLiveInfoService(key: LiveKey): Promise<LiveGameInfo> {
  const path =
    "code" in key
      ? `code/${encodeURIComponent(key.code)}`
      : `token/${encodeURIComponent(key.token)}`;
  try {
    const response = await axios({
      method: "GET",
      url: `${process.env.NEXT_PUBLIC_SERVER_URL}/v1/live-quiz/${path}`,
      headers: { "Content-Type": "application/json" },
      // Bypasses the shared instance, so it needs its own demo guard.
      ...demoAxiosConfig(),
    });
    return response.data;
  } catch (error: any) {
    console.error("Get live quiz failed:", error?.response?.data);
    throw error?.response?.data;
  }
}

/** A signed-in student joins a class game, or a public one as themselves. */
export async function JoinLiveStudentService(
  key: LiveKey,
): Promise<{ playerTicket: string }> {
  try {
    const response = await axiosInstance({
      method: "POST",
      url: "v1/live-quiz/join",
      data: keyBody(key),
    });
    return response.data;
  } catch (error: any) {
    console.error("Join live quiz failed:", error?.response?.data);
    throw error?.response?.data;
  }
}

/** A guest joins a public game with a nickname. */
export async function JoinLivePublicService(
  key: LiveKey,
  nickname: string,
  browserToken: string,
): Promise<{ playerTicket: string }> {
  try {
    const response = await axios({
      method: "POST",
      url: `${process.env.NEXT_PUBLIC_SERVER_URL}/v1/live-quiz/join/public`,
      headers: { "Content-Type": "application/json" },
      data: { ...keyBody(key), nickname, browserToken },
      // Bypasses the shared instance, so it needs its own demo guard.
      ...demoAxiosConfig(),
    });
    return response.data;
  } catch (error: any) {
    console.error("Join live quiz as a guest failed:", error?.response?.data);
    throw error?.response?.data;
  }
}
