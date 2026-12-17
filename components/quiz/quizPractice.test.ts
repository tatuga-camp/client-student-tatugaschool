import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { StudentQuizView } from "../../interfaces";
import QuizPracticeResult from "./QuizPracticeResult";
import QuizStartScreen from "./QuizStartScreen";

const option = (id: string, text: string) => ({ id, text, imageUrl: null });
const view = (
  practice: Partial<NonNullable<StudentQuizView["practice"]>> = {},
): StudentQuizView => ({
  assignment: {
    id: "a1",
    title: "Planets",
    description: null,
    dueDate: null,
    maxScore: 2,
    allowStudentViewScore: false,
    quizSettings: {
      scoringMode: "ALL_OR_NOTHING",
      timeLimitMinutes: null,
      shuffleQuestions: true,
      shuffleOptions: true,
      testMode: false,
      showAnswersAfterSubmit: false,
      passPercent: 80,
    },
  },
  serverNow: "2026-12-17T00:00:00.000Z",
  questionCount: 2,
  attempt: {
    startedAt: "2026-12-17T00:00:00.000Z",
    deadlineAt: null,
    submittedAt: null,
  },
  questions: [
    {
      id: "q2",
      order: 1,
      type: "FILL_BLANK",
      prompt: "The Sun is a {{b1}}.",
      attachment: null,
      points: 1,
      options: [],
      blanks: [{ id: "b1" }],
    },
    {
      id: "q1",
      order: 0,
      type: "SINGLE",
      prompt: "The Red Planet?",
      attachment: null,
      points: 1,
      options: [option("o1", "Venus"), option("o2", "Mars")],
      blanks: [],
    },
  ],
  answers: [
    { questionId: "q2", selectedOptionIds: [], blankAnswers: [{ blankId: "b1", value: "star" }] },
    { questionId: "q1", selectedOptionIds: ["o1"], blankAnswers: [] },
  ],
  result: null,
  practice: {
    passPercent: 80,
    tryCount: 1,
    bestPercent: 50,
    passed: false,
    checked: {
      percent: 50,
      correctCount: 1,
      items: [
        { questionId: "q2", correct: true },
        { questionId: "q1", correct: false },
      ],
    },
    ...practice,
  },
});
const render = (v: StudentQuizView) =>
  renderToStaticMarkup(
    h(QuizPracticeResult, {
      view: v,
      language: "en",
      busy: false,
      onRetry: () => undefined,
      onHandIn: () => undefined,
    }),
  );

test("below the pass mark: only Try again, and only the wrong question is listed", () => {
  const html = render(view());
  assert.match(html, />50%</);
  assert.match(html, /80% to pass/);
  assert.match(html, /Try again/);
  assert.doesNotMatch(html, /Hand in/);
  // Numbered by its place in this try, with the student's own answer.
  assert.match(html, /2\. The Red Planet\?/);
  assert.match(html, /Venus/);
  assert.doesNotMatch(html, /Mars|The Sun/);
});

test("passed: hand in the best score, or try for more", () => {
  const html = render(view({ passed: true, bestPercent: 90, tryCount: 3 }));
  assert.match(html, /Hand in 90%/);
  assert.match(html, /Try again for a better score/);
});

test("a full score has nothing left to try", () => {
  const html = render(view({ passed: true, bestPercent: 100 }));
  assert.match(html, /Hand in 100%/);
  assert.doesNotMatch(html, /Try again/);
});

test("the start screen says what is needed to hand in", () => {
  const html = renderToStaticMarkup(
    h(QuizStartScreen, {
      view: view(),
      language: "en",
      starting: false,
      onStart: () => undefined,
    }),
  );
  assert.match(html, /Get 80% to hand in/);
});
