const { test } = require("node:test");
const assert = require("node:assert/strict");
const Stats = require("../learning-stats.js");
const Capture = require("../capture-core.js");

const now = new Date(2026, 2, 11, 12).getTime();
const event = (id, values = {}) => ({
  id, at: now, entryId: "student", hanzi: "学生", context: "quiz", skill: "hear",
  outcome: "correct", method: "choice", hint: false, ...values,
});
const input = (events, values = {}) => ({
  database: { learningActivity: { version: 1, events } }, words: [],
  learned: () => false, dictionaryStatus: () => "local", due: 0, now, ...values,
});

test("quiz counts only graded answers and uses local Today and seven-day boundaries", () => {
  const today = Stats.dayStart(now);
  const week = Stats.dayStart(now, -6);
  const events = [today, today - 1, week, week - 1, now, now, now, now].map((at, i) => event("good" + i, { at }));
  events.push(event("miss1", { outcome: "incorrect" }), event("miss2", { outcome: "incorrect", at: week - 1 }),
    event("skip", { outcome: "skipped" }), event("future", { at: now + 1 }),
    event("voice", { skill: "speak", outcome: "ungraded", method: "recording", hint: null }), events[0]);
  const all = Stats.summarize(input(events)).performance;
  assert.deepEqual(all.hear, { graded: 10, correct: 8, incorrect: 2, accuracy: 0.8, skipped: 1, ungraded: 0 });
  assert.deepEqual(all.speak, { graded: 0, correct: 0, incorrect: 0, accuracy: null, skipped: 0, ungraded: 1 });
  assert.equal(Stats.summarize(input(events, { period: "today" })).performance.hear.graded, 6);
  assert.equal(Stats.summarize(input(events, { period: "week" })).performance.hear.graded, 8);
});

test("Hanzi progress counts compounds only as encounters and charts dated unaided single-character successes", () => {
  const words = ["学生", "学校", "同学 · ABC"].map((simplified, i) => ({ id: String(i), simplified }));
  const base = [event("compound"), event("hinted", { hanzi: "生", hint: true }),
    event("unknown", { hanzi: "同", hint: null }), event("drawing", { hanzi: "校", skill: "draw", method: "stroke-order" })];
  const empty = Stats.summarize(input(base, { words }));
  assert.equal(empty.encountered, 4);
  assert.equal(empty.recognized, 0);
  assert.deepEqual(empty.history, []);
  assert.equal(empty.goal, 200);
  const yesterday = Stats.dayStart(now, -1);
  const events = [...base, event("a", { hanzi: "学", at: yesterday }), event("repeat", { hanzi: "学" }),
    event("nonBmp", { hanzi: "𠀀" })];
  const progress = Stats.summarize(input(events, { words }));
  assert.equal(progress.recognized, 2);
  assert.deepEqual(progress.history, [{ day: yesterday, count: 1 }, { day: Stats.dayStart(now), count: 2 }]);
});

test("graduation, verification, delayed review and repeated mistakes remain independent", () => {
  const word = { id: "student", simplified: "学生", pinyin: "xuésheng", meaning: "student", srsEligible: false };
  const database = { entries: [word], reviews: {} };
  Capture.practice(database, word.id, true);
  Capture.practice(database, word.id, true);
  const review = (id, at, outcome, hint = false) => event(id, { at, outcome, hint, context: "review", skill: "recall", method: "self" });
  const events = [review("old", now - 2 * 86400000, "incorrect"), review("yesterday", now - 86400000, "correct", true),
    review("today", now, "incorrect"), event("quiz-miss", { outcome: "incorrect" })];
  database.learningActivity = { version: 1, events };
  const options = input(events, { database, words: [word], due: 1, learned: entry => entry.status === "review",
    dictionaryStatus: () => "pending" });
  assert.deepEqual(Stats.summarize(options).vocabulary, { saved: 1, learned: 0, learning: 1, unclassified: 0, pending: 1 });
  Capture.practice(database, word.id, true);
  const preceding = JSON.stringify(database);
  const result = Stats.summarize(options);
  assert.deepEqual(result.vocabulary, { saved: 1, learned: 1, learning: 0, unclassified: 0, pending: 1 });
  assert.equal(result.review.due, 1);
  assert.equal(result.review.streak, 3);
  assert.equal(result.review.observed.graded, 1);
  assert.equal(result.review.observed.accuracy, 0);
  assert.deepEqual(result.mistakes[0].byActivity, { review: 2, hear: 1 });
  assert.equal(JSON.stringify(database), preceding);
});

test("versioned activity and goals round-trip with deduplication; legacy data is untouched", () => {
  const original = { palace: { pin: 1 }, reviews: { student: { next: 8 } }, dictionarySubmissions: [{ localId: "student" }] };
  assert.equal(Stats.restore(original), original);
  const result = Stats.record(Stats.setGoal(original, 240), event("attempt"));
  assert.equal(Stats.record(result, event("attempt")), result);
  const copy = JSON.parse(JSON.stringify(result));
  copy.learningActivity.events.push(event("attempt"));
  assert.deepEqual(Stats.restore(copy), result);
  assert.throws(() => Stats.restore({ ...original, learningActivity: { version: 2, events: [] } }), /unsupported/);
});
