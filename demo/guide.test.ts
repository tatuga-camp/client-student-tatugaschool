import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DemoStep,
  DemoTopic,
  dataStepsDone,
  guideProgress,
  hasSeenGuide,
  markGuideSeen,
  pendingSeenGuides,
  queryValue,
  stepTarget,
  stepTargets,
} from "./guide";
import { seedSampleSubject, signInSample } from "./seeds/sampleSubject";
import type { DemoStore } from "./store";

const text = () => "x";

function topicOf(steps: DemoStep[]): DemoTopic {
  return {
    id: "hand-in-work",
    title: text,
    steps,
    startUrl: () => "/welcome",
    finishTitle: text,
    finishBody: text,
  };
}

const base = { title: text, body: text, target: null };

const signedIn: DemoStep = {
  ...base,
  id: "signed-in",
  kind: "data",
  isDone: (store) => store.signedInStudentId !== null,
};
const onSubject: DemoStep = {
  ...base,
  id: "on-subject",
  kind: "route",
  isDone: (_store, route) => route.pathname === "/subject/[subjectId]",
};
const sawClasswork: DemoStep = {
  ...base,
  id: "saw-classwork",
  kind: "seen",
  seen: "classwork-list",
};

const welcome = { pathname: "/welcome", query: {} };
const subject = {
  pathname: "/subject/[subjectId]",
  query: { subjectId: "abc", tab: "classwork" },
};

const fresh = (): DemoStore => seedSampleSubject("hand-in-work", "en");

test("nothing done on a fresh sample: the first step is current", () => {
  const topic = topicOf([signedIn, onSubject, sawClasswork]);
  const progress = guideProgress(topic, fresh(), welcome);
  assert.deepEqual(progress.doneIds, []);
  assert.equal(progress.currentStep?.id, "signed-in");
  assert.equal(progress.finished, false);
  assert.equal(progress.doneCount, 0);
  assert.equal(progress.total, 3);
});

test("a data step is done whenever its condition holds; a route step only after the ones before it", () => {
  const topic = topicOf([signedIn, onSubject]);
  // On the subject page but not signed in: the route step does not count yet.
  assert.deepEqual(guideProgress(topic, fresh(), subject).doneIds, []);
  const store = fresh();
  signInSample(store, 1);
  assert.deepEqual(guideProgress(topic, store, welcome).doneIds, ["signed-in"]);
  const done = guideProgress(topic, store, subject);
  assert.deepEqual(done.doneIds, ["signed-in", "on-subject"]);
  assert.equal(done.finished, true);
  assert.equal(done.currentStep, null);
});

test("a seen step is done once its name is recorded, in any order", () => {
  const topic = topicOf([signedIn, sawClasswork]);
  const store = fresh();
  assert.deepEqual(pendingSeenGuides(topic, store), ["classwork-list"]);
  assert.equal(markGuideSeen(store, "classwork-list"), true);
  assert.equal(markGuideSeen(store, "classwork-list"), false);
  assert.equal(hasSeenGuide(store, "classwork-list"), true);
  assert.deepEqual(pendingSeenGuides(topic, store), []);
  const progress = guideProgress(topic, store, welcome);
  assert.deepEqual(progress.doneIds, ["saw-classwork"]);
  assert.equal(progress.currentStep?.id, "signed-in");
});

test("dataStepsDone ignores route steps: walking away is not starting over", () => {
  const topic = topicOf([signedIn, onSubject]);
  const store = fresh();
  signInSample(store, 1);
  const away = guideProgress(topic, store, welcome);
  assert.equal(away.finished, false);
  assert.equal(dataStepsDone(topic, away), true);
  assert.equal(
    dataStepsDone(topic, guideProgress(topic, fresh(), welcome)),
    false,
  );
});

test("a step whose check throws counts as not done", () => {
  const broken: DemoStep = {
    ...base,
    id: "broken",
    kind: "data",
    isDone: () => {
      throw new Error("damaged store");
    },
  };
  const progress = guideProgress(topicOf([broken, signedIn]), fresh(), welcome);
  assert.deepEqual(progress.doneIds, []);
  assert.equal(progress.currentStep?.id, "broken");
});

test("a topic with no steps is never finished", () => {
  assert.equal(guideProgress(topicOf([]), fresh(), welcome).finished, false);
});

test("stepTargets: a name, a list best first, a function of the route, or none", () => {
  const step = (target: DemoStep["target"]): DemoStep => ({
    ...signedIn,
    target,
  });
  assert.deepEqual(stepTargets(step(null), welcome), []);
  assert.equal(stepTarget(step(null), welcome), null);
  assert.deepEqual(stepTargets(step("tab-classwork"), welcome), [
    "tab-classwork",
  ]);
  assert.deepEqual(stepTargets(step(["a", "b"]), welcome), ["a", "b"]);
  assert.equal(stepTarget(step(["a", "b"]), welcome), "a");
  const byRoute = step((route) =>
    queryValue(route, "tab") === "classwork"
      ? "classwork-card"
      : "tab-classwork",
  );
  assert.deepEqual(stepTargets(byRoute, welcome), ["tab-classwork"]);
  assert.deepEqual(stepTargets(byRoute, subject), ["classwork-card"]);
});

test("queryValue: a single string, else empty", () => {
  assert.equal(queryValue(subject, "tab"), "classwork");
  assert.equal(queryValue(subject, "missing"), "");
  assert.equal(
    queryValue({ pathname: "/", query: { tab: ["a", "b"] } }, "tab"),
    "",
  );
});

test("a step's panel action builds plain requests from the store", () => {
  const withAction: DemoStep = {
    ...signedIn,
    action: {
      label: text,
      requests: (store) => [
        {
          method: "POST",
          path: "/demo/example",
          body: { studentId: store.signedInStudentId },
        },
      ],
    },
  };
  const store = fresh();
  signInSample(store, 2);
  const requests = withAction.action?.requests(store) ?? [];
  assert.deepEqual(requests, [
    {
      method: "POST",
      path: "/demo/example",
      body: { studentId: store.signedInStudentId },
    },
  ]);
  // Plain data: it survives the trip from the page into the framed app.
  assert.deepEqual(JSON.parse(JSON.stringify(requests)), requests);
});
