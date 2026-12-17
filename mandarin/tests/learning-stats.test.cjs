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

test("V1 chart totals reconcile without adding overlapping pending verification or estimating past totals",()=>{
  const words=Array.from({length:316},(_,i)=>({id:String(i),simplified:"字",pinyin:"zì",
    meaning:i<312?"character":"",status:i<118?"known":"learning"}));
  const events=Array.from({length:7},(_,i)=>event("answer"+i,{outcome:i<5?"correct":"incorrect"}));
  const request=input(events,{words,learned:undefined,dictionaryStatus:w=>w.id==="0"?"pending":"local"});
  const result=Stats.summarize(request);
  assert.deepEqual(result.vocabulary,{saved:316,learned:118,learning:194,unclassified:4,pending:1});
  assert.equal(result.performance.hear.accuracy,5/7);
  assert.deepEqual(result.growth,[]);
  assert.equal(result.review.observed.accuracy,null);
  assert.equal(result.activity.review.accuracy,null);
  assert.equal(result.review.hasHistory,false);
});

test("Daily and weekly bins use local dates, bound long histories, and count distinct recorded attempts",()=>{
  const start30=Stats.dayStart(now,-29), start90=Stats.dayStart(now,-89);
  const events=[start90-1,start90,start30-1,start30,Stats.dayStart(now,-6),Stats.dayStart(now)-1,now,now+1]
    .map((at,i)=>event("attempt-"+i,{at}));
  events.push(events[4],event("month-miss",{at:start30,context:"review",skill:"recall",method:"self",outcome:"incorrect"}),
    event("lesson",{at:now,context:"lesson",skill:"recognition",method:"self"}));
  for(const [period,count] of [["today",2],["week",4],["month",6],["quarter",8],["all",9]]){
    const result=Stats.summarize(input(events,{period}));
    assert.equal(result.activity.total,count);
    assert.equal(result.activity.bins.reduce((n,b)=>n+b.total,0),count);
    assert.equal(result.activity.bins.at(-1).end,Stats.dayStart(now));
    assert.equal(result.activity.bins.at(-1).lesson,1);
  }
  const month=Stats.summarize(input(events,{period:"month"}));
  assert.equal(month.activity.bins.length,30);
  assert.equal(month.activity.bins[0].accuracy,0);
  assert.equal(month.activity.bins[1].accuracy,null);
  assert.equal(month.activity.bins[0].start,start30);
  assert.equal(month.performance.hear.graded,4);
  const quarter=Stats.summarize(input(events,{period:"quarter"}));
  assert.equal(quarter.activity.daysPerBar,7);
  assert.equal(quarter.activity.bins[0].start,start90);
  const old=Stats.summarize(input([event("old",{at:1})]));
  assert.ok(old.activity.bins.length<=31);
  assert.equal(Stats.summarize(input([])).firstEvent,null);
});

test("Listening goal ignores unknown hints, visual self-reports and compounds, and preserves over-goal counts",()=>{
  const events=[event("unknown",{hanzi:"茶",hint:undefined}),event("a",{hanzi:" 竹 "}),
    event("again",{hanzi:"竹"}),event("other",{hanzi:"山"}),event("compound",{hanzi:"山茶"}),
    event("visual",{context:"review",skill:"recall",method:"self",hanzi:"茶"}),
    event("lesson",{context:"lesson",skill:"recognition",method:"self",hanzi:"茶"})];
  const request=input(events);
  request.database=Stats.setGoal(request.database,1);
  const result=Stats.summarize(request);
  assert.deepEqual([result.recognized,result.goal,result.remaining],[2,1,0]);
  request.database=Stats.setGoal(request.database,10);
  assert.equal(Stats.summarize(request).remaining,8);
  assert.throws(()=>Stats.setGoal(request.database,0),/goal/);
});

test("Growth records actual totals once per day, survives backup, and does not alter prior events",()=>{
  const words=[{id:"a",simplified:"竹",status:"review"}];
  const original={entries:words,reviews:{a:{next:42}},learningActivity:{version:1,events:[event("old")]}};
  const before=JSON.stringify(original);
  const first=Stats.observeVocabulary(original,words,now);
  assert.equal(Stats.observeVocabulary(first,words,now+1),first);
  const changed=Stats.observeVocabulary(first,[...words,{id:"b",status:"known",srsEligible:false}],now+2);
  const next=Stats.observeVocabulary(changed,[],Stats.dayStart(now,4));
  assert.deepEqual(next.vocabularyHistory.points,[
    {at:now+2,saved:2,learned:1},{at:Stats.dayStart(now,4),saved:0,learned:0}]);
  assert.equal(JSON.stringify(original),before);
  assert.deepEqual(next.learningActivity,original.learningActivity);
  assert.deepEqual(Stats.restore(JSON.parse(JSON.stringify(next))),next);
  assert.equal(Stats.summarize(input([],{database:next,now:now+3})).growth.length,1);
  assert.throws(()=>Stats.restore({...original,vocabularyHistory:{version:1,points:[{at:now,saved:1,learned:2}]}}),/history/);
  assert.throws(()=>Stats.restore({...original,vocabularyHistory:{version:2,points:[]}}),/history/);
});

test("Delayed recall uses elapsed 24 hours, even when local midnights are closer",()=>{
  const review=(id,at,hint)=>event(id,{at,hint,context:"review",skill:"recall",method:"self"});
  for(const [duration,hint,expected] of [[86399999,false,0],[86400000,false,1],[86400000,null,0],[86400000,true,0]]){
    const result=Stats.summarize(input([review("a",now-duration,true),review("b",now,hint)],{period:"today"}));
    assert.equal(result.review.observed.graded,expected);
    assert.equal(result.activity.total,1);
  }
});
