// The promise of the demo: nothing it does reaches the network, and a real
// student's sign-in cookies are neither read nor written. Every request path
// of the app is driven here in demo mode against a fetch, an XMLHttpRequest
// and a cookie jar that count every use; axios's own network adapters are
// swapped for one that counts too (in Node axios would use http, which no
// global can intercept).

import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import axios, { AxiosError } from "axios";
// "./auth" and "./apiService" import each other: enter auth first.
import "../services/auth";
import createAxiosInstance from "../services/apiService";
import { sendWorkKeepalive } from "../services/assignment";
import {
  GetAttendanceByQRCodeService,
  UpdateAttendanceService,
} from "../services/attendance";
import { StudentSignInService } from "../services/auth";
import {
  UploadSignURLService,
  UploadSignURLWithProgressService,
} from "../services/google-storage";
import { CreateIssueReportService } from "../services/issue";
import { GetPublicProgressByTokenService } from "../services/public-progress";
import { sendIntegrityKeepalive } from "../services/quiz";
import { GetStudentService } from "../services/student";
import { GetSubjectByCodeService } from "../services/subject";
import {
  GetWordCloudPublicService,
  SubmitWordCloudPublicService,
} from "../services/word-cloud";
import {
  GetWordCloudResultsByTokenService,
  GetWordCloudSetPublicService,
} from "../services/word-cloud-set";
import {
  getAccessToken,
  getRefetchtoken,
  removeAccessToken,
  removeRefreshToken,
  setAccessToken,
  setRefreshToken,
} from "../utils/cookie";
import {
  getPushStatus,
  registerServiceWorker,
  subscribeUserToPush,
} from "../utils/notifications";
import { safeGet, safeSet } from "../utils/safeStorage";
import {
  DEMO_UNAVAILABLE_MESSAGE,
  demoAdapter,
  subscribeDemoUnavailable,
} from "./adapter";
import { DEMO_CLASS_CODE, enterDemo, exitDemo } from "./mode";
import { loadDemoStore } from "./store";
import { TestWindow, installTestWindow, removeTestWindow } from "./testWindow";

// No artificial delay under test.
(process.env as Record<string, string>).NODE_ENV = "test";
// The services build absolute URLs from it; nothing may ever be sent there.
process.env.NEXT_PUBLIC_SERVER_URL = "https://api.invalid";

let win: TestWindow;
let axiosNetworkCalls = 0;
const realAdapter = axios.defaults.adapter;

const networkCalls = () => win.networkCalls() + axiosNetworkCalls;

beforeEach(() => {
  win = installTestWindow();
  axiosNetworkCalls = 0;
  // What axios would send over the network had the demo not answered.
  axios.defaults.adapter = (config) => {
    axiosNetworkCalls += 1;
    return Promise.reject(
      new AxiosError("network reached", "ERR_NETWORK", config as never),
    );
  };
});

afterEach(() => {
  exitDemo();
  axios.defaults.adapter = realAdapter;
  removeTestWindow();
});

// Must run before any test that enters the demo: once this page (module) has
// answered a request from the demo, requests made with the flag off are held.
test("with the flag off the shared instance still takes the token path", async () => {
  await assert.rejects(
    createAxiosInstance()({ method: "GET", url: "/v1/notifications/student" }),
    (error: unknown) => {
      // The missing-refresh-token branch cancels with "Session expired".
      assert.ok(axios.isCancel(error));
      assert.equal((error as { message?: string }).message, "Session expired");
      return true;
    },
  );
  assert.ok(win.cookieUses() > 0, "the token path reads the cookies");
});

test("with the flag off the lookup by class code goes to the real API", async () => {
  await assert.rejects(GetSubjectByCodeService({ code: "a1b2c3" }));
  assert.equal(axiosNetworkCalls, 1, "the real adapter was used");
});

test("with the flag off the cookie helpers and safe storage work as before", () => {
  setAccessToken({ access_token: "x.y.z" });
  getAccessToken();
  assert.ok(win.cookieUses() >= 2);
  safeSet("subject_id", "abc");
  assert.equal(win.localStorage.map.get("subject_id"), "abc");
  assert.equal(safeGet("subject_id"), "abc");
});

test("in demo mode a request is answered by the demo server, not the network", async () => {
  enterDemo("hand-in-work", "en");
  const store = loadDemoStore("hand-in-work");
  const student = await GetStudentService();
  assert.equal(student.id, store.signedInStudentId);
  const response = await createAxiosInstance()({
    method: "GET",
    url: `v1/assignments/student/subject/${store.subjects[0].id}`,
  });
  assert.equal(response.status, 200);
  // The topic's seed: its assignments, each with the student's own work.
  assert.deepEqual(
    (response.data as { id: string }[]).map((row) => row.id),
    store.assignments.map((row) => row.id),
  );
  assert.equal(networkCalls(), 0);
  assert.equal(win.cookieUses(), 0);
});

test("in demo mode the lookup by class code (plain axios) is answered by the demo server", async () => {
  enterDemo("what-students-see", "th");
  const subject = await GetSubjectByCodeService({ code: DEMO_CLASS_CODE });
  assert.equal(subject.code, DEMO_CLASS_CODE);
  assert.equal(subject.studentOnSubjects.length, 10);
  await assert.rejects(
    GetSubjectByCodeService({ code: "a1b2c3" }),
    (error: unknown) => {
      assert.equal((error as { statusCode?: number }).statusCode, 404);
      return true;
    },
  );
  assert.equal(networkCalls(), 0);
  assert.equal(win.cookieUses(), 0);
});

test("in demo mode signing in writes no cookie and reads none", async () => {
  enterDemo("what-students-see", "en");
  const student = loadDemoStore("what-students-see").students[2];
  const tokens = await StudentSignInService({ studentId: student.id });
  assert.equal(typeof tokens.accessToken, "string");
  // What react-query/auth.ts does with the answer.
  setAccessToken({ access_token: tokens.accessToken });
  setRefreshToken({ refresh_token: tokens.refreshToken });
  assert.equal(getAccessToken().access_token, null);
  assert.equal(getRefetchtoken().refresh_token, null);
  removeAccessToken();
  removeRefreshToken();
  assert.equal(win.cookieUses(), 0);
  // "Signed in" is the demo store's own field.
  assert.equal(
    loadDemoStore("what-students-see").signedInStudentId,
    student.id,
  );
  assert.equal((await GetStudentService()).id, student.id);
  assert.equal(networkCalls(), 0);
});

test("a route the demo does not have rejects with the unavailable message, never the network", async () => {
  enterDemo("hand-in-work", "en");
  await assert.rejects(
    createAxiosInstance()({
      method: "POST",
      url: "/v1/push/subscribe/student",
    }),
    (error: unknown) => {
      assert.ok(axios.isAxiosError(error));
      const axiosError = error as AxiosError<{ message: string }>;
      assert.equal(axiosError.response?.status, 501);
      assert.equal(axiosError.response?.data.message, DEMO_UNAVAILABLE_MESSAGE);
      return true;
    },
  );
  assert.equal(networkCalls(), 0);
  assert.equal(win.cookieUses(), 0);
});

test("the unavailable message is handed over in the demo's language", async () => {
  enterDemo("hand-in-work", "th");
  await assert.rejects(
    createAxiosInstance()({ method: "GET", url: "v1/student/quiz/abc" }),
    (error: unknown) => {
      const axiosError = error as AxiosError<{
        message: string;
        statusCode: number;
      }>;
      assert.equal(axiosError.response?.status, 501);
      assert.equal(axiosError.response?.data.message, "ใช้ในโหมดทดลองไม่ได้");
      return true;
    },
  );
});

test("the adapter itself answers 501 when the tab is not in demo mode", async () => {
  await assert.rejects(
    demoAdapter({
      method: "get",
      url: "/v1/students/student/get-as-user",
      headers: {},
    } as never),
    (error: unknown) => {
      assert.equal((error as AxiosError).response?.status, 501);
      return true;
    },
  );
  assert.equal(networkCalls(), 0);
});

test("every call that bypasses the shared instance stays off the network in demo mode", async () => {
  enterDemo("hand-in-work", "en");
  const is501 = (error: unknown) => {
    assert.equal((error as { statusCode?: number }).statusCode, 501);
    return true;
  };
  // Plain axios: the QR page, issue reports, public progress, word clouds.
  await assert.rejects(
    GetAttendanceByQRCodeService({ attendanceRowId: "x" }),
    is501,
  );
  await assert.rejects(
    UpdateAttendanceService({ query: { attendanceId: "x" }, body: {} }),
    is501,
  );
  await assert.rejects(
    CreateIssueReportService({
      errorName: "Error",
      message: "boom",
      stack: "",
      componentStack: "",
      pageUrl: "/",
      userAgent: "test",
      capturedAt: new Date().toISOString(),
    }),
    is501,
  );
  await assert.rejects(GetPublicProgressByTokenService({ token: "x" }), is501);
  await assert.rejects(GetWordCloudPublicService({ wordCloudId: "x" }), is501);
  await assert.rejects(
    SubmitWordCloudPublicService({
      wordCloudId: "x",
      text: "a",
      browserToken: "t",
    }),
    is501,
  );
  await assert.rejects(GetWordCloudSetPublicService({ setId: "x" }), is501);
  await assert.rejects(
    GetWordCloudResultsByTokenService({ token: "x" }),
    is501,
  );
  // Raw fetch and XMLHttpRequest: uploads to storage, the page-hide saves.
  const upload = {
    contentType: "image/png",
    file: new Blob(["x"]),
    signURL: "https://storage.invalid/upload",
  };
  await assert.rejects(UploadSignURLService(upload), is501);
  await assert.rejects(UploadSignURLWithProgressService(upload), is501);
  assert.equal(
    await sendWorkKeepalive({
      query: { studentOnAssignmentId: "x" },
      body: {},
    }),
    false,
  );
  assert.equal(
    await sendIntegrityKeepalive("x", {
      events: [{ type: "blur" } as never],
      heartbeat: false,
    }),
    true,
  );
  assert.equal(networkCalls(), 0);
  assert.equal(win.cookieUses(), 0);
});

test("push is switched off in demo mode", async () => {
  enterDemo("hand-in-work", "en");
  assert.equal(getPushStatus(), "unsupported");
  assert.equal(await registerServiceWorker(), null);
  assert.equal(await subscribeUserToPush(), null);
  assert.equal(networkCalls(), 0);
});

test("in demo mode what the app remembers is kept apart from a real student's", () => {
  win.localStorage.setItem("subject_id", "real-subject");
  enterDemo("hand-in-work", "en");
  assert.equal(safeGet("subject_id"), null);
  safeSet("subject_id", "demo-subject");
  assert.equal(safeGet("subject_id"), "demo-subject");
  assert.equal(win.localStorage.map.get("subject_id"), "real-subject");
  exitDemo();
  assert.equal(safeGet("subject_id"), "real-subject");
});

test("a page that has shown the demo and lost the flag leaves requests unanswered", async () => {
  enterDemo("hand-in-work", "en");
  await GetStudentService();
  // What a back/forward-cache restore after Exit looks like: demo data on
  // screen, flag gone.
  exitDemo();
  const held = async (request: Promise<unknown>) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const outcome = await Promise.race([
      request.then(
        () => "answered",
        () => "rejected",
      ),
      new Promise<string>((resolve) => {
        timer = setTimeout(() => resolve("held"), 50);
      }),
    ]);
    clearTimeout(timer);
    return outcome;
  };
  assert.equal(await held(GetStudentService()), "held");
  assert.equal(
    await held(GetSubjectByCodeService({ code: DEMO_CLASS_CODE })),
    "held",
  );
  assert.equal(
    await held(
      UploadSignURLService({
        contentType: "image/png",
        file: new Blob(["x"]),
        signURL: "https://storage.invalid/upload",
      }),
    ),
    "held",
  );
  assert.equal(
    await sendWorkKeepalive({
      query: { studentOnAssignmentId: "x" },
      body: {},
    }),
    false,
  );
  assert.equal(networkCalls(), 0);
  assert.equal(win.cookieUses(), 0, "no token logic, no sign-in redirect");
});

test("a refused write (or upload) tells the guide; a refused read does not", async () => {
  enterDemo("hand-in-work", "en");
  let told = 0;
  const unsubscribe = subscribeDemoUnavailable(() => {
    told += 1;
  });
  const api = createAxiosInstance();
  await assert.rejects(api({ method: "GET", url: "v1/student/quiz/abc" }));
  assert.equal(told, 0);
  // A write no topic answers (quizzes stay unavailable in the demo).
  await assert.rejects(api({ method: "POST", url: "v1/student/quiz/abc" }));
  assert.equal(told, 1);
  await assert.rejects(
    UploadSignURLService({
      contentType: "image/png",
      file: new Blob(["x"]),
      signURL: "https://storage.invalid/upload",
    }),
  );
  assert.equal(told, 2);
  // A write the demo has is not a refusal.
  const student = loadDemoStore("hand-in-work").students[1];
  await StudentSignInService({ studentId: student.id });
  assert.equal(told, 2);
  unsubscribe();
  await assert.rejects(api({ method: "PATCH", url: "v1/students/student" }));
  assert.equal(told, 2);
  assert.equal(networkCalls(), 0);
});
