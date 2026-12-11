(function (root) {
  "use strict";

  const outcomes = ["correct", "incorrect", "skipped", "ungraded"];
  const contexts = { quiz: ["hear", "speak", "draw"], lesson: ["recognition"], review: ["recall"] };
  const methods = ["choice", "recording", "stroke-order", "self"];
  const han = /[\p{Unified_Ideograph}〇]/u;
  const normalized = text => String(text || "").normalize("NFC").trim();
  const isGraded = event => event.outcome === "correct" || event.outcome === "incorrect";
  const validGoal = value => Number.isInteger(value) && value >= 1 && value <= 100000;

  function validEvent(event) {
    return typeof event?.id === "string" && Boolean(event.id) && Number.isFinite(event.at) &&
      event.at > 0 && Number.isFinite(new Date(event.at).getTime()) &&
      typeof event.entryId === "string" && Boolean(event.entryId) && typeof event.hanzi === "string" &&
      Object.hasOwn(contexts, event.context) && contexts[event.context].includes(event.skill) &&
      outcomes.includes(event.outcome) && methods.includes(event.method) &&
      (event.hint === true || event.hint === false || event.hint == null);
  }

  function distinctEvents(events) {
    const seen = new Set();
    return (Array.isArray(events) ? events : []).filter(event => {
      if (!validEvent(event) || seen.has(event.id)) return false;
      seen.add(event.id);
      return true;
    });
  }

  function restore(database) {
    const activity = database.learningActivity;
    if (activity === undefined) return database;
    if (activity?.version !== 1 || !Array.isArray(activity.events))
      throw Error("This backup uses an unsupported learning statistics format.");
    return { ...database, learningActivity: { ...activity, events: distinctEvents(activity.events) } };
  }

  function record(database, event) {
    const activity = database.learningActivity ?? { version: 1, events: [] };
    if (activity.version !== 1 || !validEvent(event)) throw Error("Could not save this practice result.");
    if (activity.events.some(previous => previous.id === event.id)) return database;
    return { ...database, learningActivity: { ...activity, events: [...activity.events, event] } };
  }

  function setGoal(database, value) {
    if (!validGoal(value)) throw Error("Enter a Hanzi goal between 1 and 100,000.");
    const activity = database.learningActivity ?? { version: 1, events: [] };
    if (activity.version !== 1) throw Error("Learning statistics use a newer format.");
    return { ...database, learningActivity: { ...activity, hanziGoal: value } };
  }

  function dayStart(at, offset = 0) {
    const date = new Date(at);
    return new Date(date.getFullYear(), date.getMonth(), date.getDate() + offset).getTime();
  }

  function tally(events) {
    const correct = events.filter(event => event.outcome === "correct").length;
    const incorrect = events.filter(event => event.outcome === "incorrect").length;
    const graded = correct + incorrect;
    return { graded, correct, incorrect, accuracy: graded ? correct / graded : null,
      ungraded: events.filter(event => event.outcome === "ungraded").length,
      skipped: events.filter(event => event.outcome === "skipped").length };
  }

  function summarize({ database, words, learned, dictionaryStatus, due, period, now = Date.now() }) {
    const activity = database.learningActivity;
    const events = distinctEvents(activity?.version === 1 ? activity.events : undefined)
      .filter(event => event.at <= now).sort((a, b) => a.at - b.at);
    const today = dayStart(now);
    const from = period === "today" ? today : period === "week" ? dayStart(now, -6) : -Infinity;
    const quiz = events.filter(event => event.context === "quiz" && event.at >= from);
    const performance = Object.fromEntries(contexts.quiz.map(skill => [skill, tally(quiz.filter(event => event.skill === skill))]));
    const vocabulary = { saved: words.length, learned: 0, learning: 0, unclassified: 0, pending: 0 };
    const encountered = new Set();
    const mistakes = new Map(words.map(word => [word.id, { word, total: 0, recent: 0, byActivity: {} }]));
    for (const word of words) {
      for (const ch of normalized(word.simplified) + normalized(word.traditional)) if (han.test(ch)) encountered.add(ch);
      if (dictionaryStatus(word) === "pending") vocabulary.pending++;
      if (learned(word)) vocabulary.learned++;
      else if (normalized(word.pinyin) && normalized(word.meaning)) vocabulary.learning++;
      else vocabulary.unclassified++;
    }
    const firstRecognition = new Map();
    const recentReview = new Map(), reviewDays = new Set(), delayed = [], reviewsToday = [];
    for (const event of events) {
      const target = normalized(event.hanzi);
      if (event.context === "quiz" && event.skill === "hear" && event.method === "choice" &&
          event.outcome === "correct" && event.hint === false && [...target].length === 1 && han.test(target) &&
          !firstRecognition.has(target)) firstRecognition.set(target, event.at);
      if (event.outcome === "incorrect" && mistakes.has(event.entryId)) {
        const item = mistakes.get(event.entryId);
        const label = event.context === "quiz" ? event.skill : event.context;
        item.total++;
        item.recent = event.at;
        item.byActivity[label] = (item.byActivity[label] || 0) + 1;
      }
      if (event.context !== "review" || !isGraded(event)) continue;
      reviewDays.add(dayStart(event.at));
      if (event.at >= today) reviewsToday.push(event);
      const previous = recentReview.get(event.entryId);
      if (event.hint === false && previous && event.at - previous.at >= 86400000) delayed.push(event);
      recentReview.set(event.entryId, event);
    }
    let offset = reviewDays.has(today) ? 0 : -1;
    let streak = 0;
    while (reviewDays.has(dayStart(now, offset--))) streak++;
    const history = [];
    for (const at of firstRecognition.values()) {
      const day = dayStart(at);
      if (history.at(-1)?.day === day) history.at(-1).count++;
      else history.push({ day, count: (history.at(-1)?.count || 0) + 1 });
    }
    return {
      vocabulary, performance, encountered: encountered.size,
      recognized: firstRecognition.size, goal: validGoal(activity?.hanziGoal) ? activity.hanziGoal : 200, history,
      review: { ...tally(reviewsToday), due, streak, observed: tally(delayed), hasHistory: reviewDays.size > 0 },
      mistakes: [...mistakes.values()].filter(item => item.total >= 2)
        .sort((a, b) => b.total - a.total || b.recent - a.recent),
    };
  }

  const api = { restore, record, setGoal, summarize, dayStart };
  if (typeof module === "undefined") root.LearningStats = api;
  else module.exports = api;
})(typeof globalThis === "undefined" ? this : globalThis);
