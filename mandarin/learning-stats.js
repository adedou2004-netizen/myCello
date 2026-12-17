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
    if (database.vocabularyHistory !== undefined && !validHistory(database.vocabularyHistory))
      throw Error("Invalid or unsupported vocabulary history.");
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

  function learnedWord(database, word) {
    return word.srsEligible !== false && (["review", "known"].includes(word.status) ||
      word.practicePasses >= 3 || database.lessonPractice?.[word.id]?.passes >= 3);
  }

  function validHistory(history) {
    return history?.version === 1 && Array.isArray(history.points) && history.points.every(point =>
      Number.isSafeInteger(point?.at) && point.at > 0 && Number.isFinite(new Date(point.at).getTime()) &&
      Number.isSafeInteger(point.saved) && Number.isSafeInteger(point.learned) &&
      point.saved >= point.learned && point.learned >= 0);
  }

  // Different time zones can place two observations on the same local day.
  function dailyPoints(points) {
    const days = new Map();
    for (const point of points) {
      const day = dayStart(point.at);
      if (!days.has(day) || days.get(day).at < point.at) days.set(day, point);
    }
    return [...days.values()].sort((a, b) => a.at - b.at);
  }

  function observeVocabulary(database, words, at = Date.now()) {
    const history = database.vocabularyHistory;
    if (history !== undefined && !validHistory(history)) return database;
    const points = history?.points || [];
    const saved = words.length, learned = words.filter(word => learnedWord(database, word)).length;
    const today = dayStart(at);
    const current = points.find(point => dayStart(point.at) === today);
    if (current && (current.at > at || (current.saved === saved && current.learned === learned))) return database;
    const next = points.filter(point => dayStart(point.at) !== today);
    next.push({ at, saved, learned });
    return { ...database, vocabularyHistory: { version: 1, points: next } };
  }

  const periods = { today: 1, week: 7, month: 30, quarter: 90 };
  function dayNumber(at) {
    const d = new Date(at);
    return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000;
  }

  // Count calendar days, even across 23- or 25-hour days. Bound the number of bars.
  function series(events, from, today) {
    if (!events.length) return { bins: [], daysPerBar: 1, total: 0, review: tally([]) };
    const first = Number.isFinite(from) ? from : dayStart(events[0].at);
    const days = dayNumber(today) - dayNumber(first) + 1;
    const daysPerBar = days <= 31 ? 1 : Math.ceil(days / 210) * 7;
    const bins = Array.from({ length: Math.ceil(days / daysPerBar) }, (_, i) => ({
      start: dayStart(first, i * daysPerBar), end: Math.min(today, dayStart(first, (i + 1) * daysPerBar - 1)),
      quiz: 0, lesson: 0, review: 0, total: 0, correct: 0, graded: 0, accuracy: null,
    }));
    const reviews = [];
    for (const event of events) {
      const bin = bins[Math.floor((dayNumber(event.at) - dayNumber(first)) / daysPerBar)];
      bin.total++;
      bin[event.context]++;
      if (event.context === "review" && isGraded(event)) {
        reviews.push(event);
        bin.graded++;
        if (event.outcome === "correct") bin.correct++;
        bin.accuracy = bin.correct / bin.graded;
      }
    }
    return { bins, daysPerBar, total: events.length, review: tally(reviews) };
  }

  function tally(events) {
    const correct = events.filter(event => event.outcome === "correct").length;
    const incorrect = events.filter(event => event.outcome === "incorrect").length;
    const graded = correct + incorrect;
    return { graded, correct, incorrect, accuracy: graded ? correct / graded : null,
      ungraded: events.filter(event => event.outcome === "ungraded").length,
      skipped: events.filter(event => event.outcome === "skipped").length };
  }

  function summarize({ database, words, learned = word => learnedWord(database, word), dictionaryStatus, due, period, now = Date.now() }) {
    const activity = database.learningActivity;
    const events = distinctEvents(activity?.version === 1 ? activity.events : undefined)
      .filter(event => event.at <= now).sort((a, b) => a.at - b.at);
    const today = dayStart(now);
    const from = Object.hasOwn(periods, period) ? dayStart(now, 1 - periods[period]) : -Infinity;
    const selected = events.filter(event => event.at >= from);
    const quiz = selected.filter(event => event.context === "quiz");
    const points = validHistory(database.vocabularyHistory) ?
      dailyPoints(database.vocabularyHistory.points.filter(point => point.at <= now)) : [];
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
    const goal = validGoal(activity?.hanziGoal) ? activity.hanziGoal : 200;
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
      growth: points, firstEvent: events[0]?.at ?? null, activity: series(selected, from, today),
      remaining: Math.max(0, goal - firstRecognition.size),
      recognized: firstRecognition.size, goal, history,
      review: { ...tally(reviewsToday), due, streak, observed: tally(delayed), hasHistory: reviewDays.size > 0 },
      mistakes: [...mistakes.values()].filter(item => item.total >= 2)
        .sort((a, b) => b.total - a.total || b.recent - a.recent),
    };
  }

  const api = { restore, record, setGoal, summarize, dayStart, observeVocabulary };
  if (typeof module === "undefined") root.LearningStats = api;
  else module.exports = api;
})(typeof globalThis === "undefined" ? this : globalThis);
