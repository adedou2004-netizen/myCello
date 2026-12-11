const { test } = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");
const { createAdminServer } = require("../admin/server.cjs");
const { learnerDictionary } = require("../admin/learner-dictionary.cjs");
const { candidate, create, enqueue, verificationState } = require("../dictionary-submission.js");

const rest = "https://project.test/rest/v1/";
const owner = "00000000-0000-4000-8000-000000000001";
const first = "00000000-0000-4000-8000-000000000002";
const second = "00000000-0000-4000-8000-000000000003";
const present = { id: first, user_id: owner, hanzi: "长", traditional_hanzi: "長", pinyin: "cháng", meaning_en: "long; lengthy", entry_type: "character" };

test("verified automatic links fill missing shared fields while incomplete or conflicting senses stay on hold", async () => {
  const verified = { ...present, verification_status: "verified", audio_path: "mandarin-audio/long.mp3" };
  const server = learnerDictionary(async (_url, options) => {
    assert.equal(options.method, undefined);
    return Response.json([verified]);
  }, rest, false);
  const word = { id: "anchored", simplified: "长", pinyin: "chang2", meaning: "", entry_id: first, pronunciationHint: "personal" };
  const unknown = { ...word, id: "unknown", entry_id: undefined };
  const conflicting = { ...word, id: "conflicting", pinyin: "zhǎng" };
  const complete = { ...word, id: "complete", meaning: "long", entry_id: undefined };
  let db = { entries: [word, unknown, conflicting, complete], reviews: { anchored: { next: 99 } }, examples: [{ entryId: "anchored", note: "private" }] };
  for (const entry of db.entries) enqueue(db, entry, "new");
  assert.deepEqual(db.entries.map((entry, index) => verificationState(entry, db.dictionarySubmissions[index])),
    ["waiting","clarification","waiting","waiting"]);
  const transitioned = new Promise(resolve => {
    const worker = create({ getDatabase:()=>db, commit:next=>{db=next;}, available:()=>true,
      readingKey:require("../admin/core.js").pinyinKey,
      send:async (mode, words)=>Response.json(await server({mode,words})),
      changed(){ if(db.dictionarySubmissions.length===2&&db.dictionarySubmissions.every(job=>job.hold))resolve(); } });
    worker.wake();
  });
  let timeout;
  try {
    await Promise.race([transitioned,new Promise((_,reject)=>{timeout=setTimeout(()=>reject(Error("Queue did not finish")),1500);})]);
  } finally { clearTimeout(timeout); }
  const [linked,,held,exact] = db.entries;
  assert.equal(linked.centralDictionaryId,first);
  assert.equal(linked.traditional,"長");
  assert.equal(linked.pinyin,"chang2");
  assert.equal(linked.meaning,"long; lengthy");
  assert.equal(linked.centralAudioPath,verified.audio_path);
  assert.equal(linked.pronunciationHint,"personal");
  assert.equal(exact.meaning,"long");
  assert.equal(exact.centralDictionaryId,first);
  assert.equal(held.centralDictionaryId,undefined);
  assert.deepEqual(db.reviews,{anchored:{next:99}});
  assert.deepEqual(db.examples,[{entryId:"anchored",note:"private"}]);
});

test("recovery dry run resolves existing senses, finds missing ones, and holds ambiguous or incomplete vocabulary", async () => {
  const requests = [];
  const sync = learnerDictionary(async (url, options) => {
    requests.push({ url, method: options.method });
    return Response.json([present]);
  }, rest, false);
  const word = { hanzi: "長", pinyin: "chang2", meaning_en: "long", entry_type: "character" };
  const result = await sync({ mode: "scan", words: [word,
    { ...word, pinyin: "zhǎng", meaning_en: "to grow" },
    { ...word, meaning_en: "forever" },
    { ...word, pinyin: "" },
  ] });
  assert.deepEqual(result.results.map(row => row.status), ["existing", "missing", "ambiguous", "incomplete"]);
  assert.equal(result.results[0].id, first);
  assert.equal(result.historicalEnabled, false);
  assert.equal(requests.length, 1);
  assert.equal(requests[0].method, undefined);
  await assert.rejects(sync({ mode: "historical", words: [word] }), { status: 403 });
  assert.equal(requests.length, 1);
});

test("learner intake stages only permitted fields, keeps the dictionary unchanged, and returns a separate receipt", async () => {
  const rows = [present];
  const writes = [];
  const sync = learnerDictionary(async (url, options) => {
    if (!options.method) return Response.json(rows);
    assert.equal(new URL(url).pathname, "/rest/v1/rpc/stage_man_learner_vocabulary");
    const body = JSON.parse(options.body);
    writes.push(body);
    return Response.json(second);
  }, rest, true);
  const word = { hanzi: "长", pinyin: "zhǎng", meaning_en: "to grow", entry_type: "character",
    pronunciationHint: "private", pronunciation_hint: "private", sound: "private", source: "private", examples: ["private"] };
  const submitted = await sync({ mode: "new", words: [word] });
  const reused = await sync({ mode: "new", words: [{ ...word, hanzi: "長", pinyin: "chang2", meaning_en: "long" }] });
  assert.deepEqual(submitted.results, [{ status: "submitted", submissionId: second }]);
  assert.deepEqual(reused.results, [{ status: "existing", id: first }]);
  assert.equal(writes.length, 1);
  assert.equal(writes[0].p_owner_id, owner);
  assert.equal(writes[0].p_reading, "zhang3");
  assert.deepEqual(writes[0].p_word, { hanzi: "长", traditional_hanzi: null, pinyin: "zhǎng", meaning_en: "to grow", entry_type: "character" });
  assert.equal(rows.length, 1);
  await assert.rejects(sync({ mode: "new", words: [{ ...word, entry_type: "sentence" }] }), { status: 400 });
});

test("a network failure is retryable through the authorized server", async () => {
  const sync = learnerDictionary(async () => { throw new TypeError("fetch failed"); }, rest, false);
  await assert.rejects(sync({ mode: "new", words: [{ hanzi: "长", pinyin: "cháng", meaning_en: "long", entry_type: "character" }] }), { status: 502 });
});

test("learner decisions require a signed receipt and omit private reviewer and submission information", async () => {
  let queried = 0;
  const sync = learnerDictionary(async (address, options) => {
    queried++;
    const url = new URL(address);
    if (url.pathname.endsWith("/stage_man_learner_vocabulary")) return Response.json(second);
    if (url.pathname.endsWith("/man_vocabulary_submissions")) return Response.json([{id:second,status:"rejected",
      resolution:{reason:"invalid_hanzi",explanation:"Use the standard form."}, decision_note:"private", original_vocabulary:{note:"private"}}]);
    return Response.json([present]);
  }, rest, false, "test key");
  const created = await sync({ mode:"new", words:[{hanzi:"竹",pinyin:"zhu2",meaning_en:"bamboo",entry_type:"character"}] });
  const receipt = created.results[0].receipt;
  const before = queried;
  await assert.rejects(sync({ mode:"status", receipts:[receipt.replace(second, first)] }), {status:403});
  assert.equal(queried,before);
  const result = await sync({ mode:"status", receipts:[receipt] });
  assert.equal(result.results[0].reason,"invalid_hanzi");
  assert.doesNotMatch(JSON.stringify(result),/private/);
});

test("synchronized resolutions preserve local history, hints and IDs", async () => {
  const submitted = {id:"draft",simplified:"长",pinyin:"chang2",meaning:"long",pronunciationHint:"private hint",
    dictionaryReceipt:"opaque",dictionaryResolution:{status:"pending"}};
  const rejected = {id:"rejected",simplified:"海",dictionaryReceipt:"other",dictionaryResolution:{status:"pending"}};
  let db = {entries:[submitted,rejected],lessons:[{items:["draft","rejected"]}],reviews:{draft:{next:22},rejected:{next:99}},palace:{pin:"draft"}};
  const preserved = structuredClone(db);
  const sync = create({getDatabase:()=>db,commit:next=>{db=next},available:()=>true,changed(){},send:async(mode,receipts)=>{
    assert.equal(mode,"status");
    assert.deepEqual(receipts,["opaque","other"]);
    return Response.json({results:[{status:"corrected",word:{...present,pinyin:"zhǎng",meaning_en:"grow"}},{status:"rejected",reason:"invalid_hanzi"}]});
  }});
  assert.equal(await sync.refreshStatuses(),2);
  assert.equal(db.entries[0].id,"draft");
  assert.equal(db.entries[0].centralDictionaryId,first);
  const {applyCanonical,suspended} = require("../dictionary-submission.js");
  applyCanonical(db.entries[0],db.entries[0].dictionaryResolution.word,value=>value);
  assert.equal(db.entries[0].pronunciationHint,"private hint");
  assert.equal(db.entries[0].dictionaryNeedsPractice,true);
  assert.equal(suspended(db.entries[1]),true);
  for (const key of ["reviews","lessons","palace"])assert.deepEqual(db[key],preserved[key]);
});

test("the loopback API permits a read-only same-origin scan and refuses historical submissions by default", async () => {
  let reads = 0;
  const server = createAdminServer(undefined, async (url, options) => {
    assert.equal(new URL(url).pathname, "/rest/v1/man_entries");
    assert.equal(options.method, undefined);
    reads++;
    return Response.json([present]);
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const origin = `http://127.0.0.1:${server.address().port}`;
  const submit = (mode, requestOrigin = origin) => fetch(`${origin}/api/learner-dictionary-sync`, {
    method: "POST", headers: { "Content-Type": "application/json", Origin: requestOrigin },
    body: JSON.stringify({ mode, words: [{ hanzi: "长", pinyin: "chang2", meaning_en: "long", entry_type: "character" }] }),
  });
  try {
    assert.equal((await submit("scan", "https://other.test")).status, 403);
    assert.equal((await submit("historical")).status, 403);
    const scan = await submit("scan");
    assert.equal(scan.status, 200);
    assert.deepEqual(await scan.json(), { results: [{ status: "existing", id: first }], historicalEnabled: false });
    assert.equal(reads, 1);
  } finally { await new Promise(resolve => server.close(resolve)); }
});

test("a queued word survives a failure and restart without replacing progress or local pronunciation", async () => {
  const entry = { id: "local", simplified: "长", pinyin: "cháng", meaning: "long", pronunciationHint: "private" };
  let stored = { entries: [entry], reviews: { local: { next: 55 } }, lessons: [{ items: ["local"] }], palace: { local: "pin" },
    examples: [{ surface: "private" }] };
  enqueue(stored, entry, "new");
  assert.deepEqual(candidate(entry), { hanzi: "长", traditional_hanzi: null, pinyin: "cháng", meaning_en: "long", entry_type: "character", centralId: null });
  assert.equal(candidate({ ...entry, type: "sentence" }), null);
  assert.equal(candidate({ ...entry, centralDictionaryId:["fixture private data"] }).centralId, null);
  assert.equal(candidate({ ...entry, simplified: "这是私人的。" }), null);
  const original = JSON.parse(JSON.stringify(stored));

  async function attempt(send) {
    let active = true;
    const complete = new Promise(resolve => {
      const queue = create({ getDatabase: () => stored, available: () => active, send,
        commit: next => { stored = next; }, changed: () => { active = false; resolve(); } });
      queue.wake();
    });
    await complete;
  }
  await attempt(async () => new Response("offline", { status: 502 }));
  assert.equal(stored.dictionarySubmissions[0].attempts, 1);
  assert.ok(stored.dictionarySubmissions[0].nextAt > Date.now());
  stored = JSON.parse(JSON.stringify(stored));
  stored.dictionarySubmissions[0].nextAt = 0;
  await attempt(async (mode, words) => {
    assert.equal(mode, "new");
    assert.deepEqual(words, [candidate(entry)]);
    return Response.json({ results: [{ status: "existing", id: first }] });
  });
  assert.deepEqual(stored, { ...original, entries: [{ ...entry, centralDictionaryId: first }], dictionarySubmissions: [] });
});

async function waitForQueue(condition) {
  for (let attempt = 0; attempt < 50; attempt++) {
    if (condition()) return;
    await new Promise(resolve => setTimeout(resolve, 20));
  }
  assert.fail("Expected queue state was not reached");
}

test("retry rechecks current eligibility and releases only the selected access hold", async t => {
  let database = {entries:[
    {id:"access",simplified:"竹",pinyin:"zhú",meaning:"bamboo"},
    {id:"incomplete",simplified:"山",pinyin:"",meaning:"mountain"},
    {id:"private",simplified:"海",pinyin:"hǎi",meaning:"sea"},
    {id:"historical",simplified:"茶",pinyin:"chá",meaning:"tea"},
    {id:"ambiguous",simplified:"长",pinyin:"cháng",meaning:"long"},
    {id:"legacy",simplified:"石",pinyin:"shí",meaning:"stone"},
  ]};
  for (const entry of database.entries) enqueue(database,entry,entry.id === "historical" ? "historical" : entry.id === "ambiguous" ? "lookup" : "new");
  database.entries.find(entry => entry.id === "private").type = "sentence";
  database.dictionarySubmissions.find(job => job.localId === "legacy").hold = "fixture private upstream detail";
  const called = [];
  let accessAllowed = false, active = true;
  const queue = create({getDatabase:() => database,commit:next => { database = next; },changed(){},available:() => active,
    send:async (mode,[word]) => {
      called.push([mode,word.hanzi]);
      if (mode === "scan") return Response.json({results:[{status:"ambiguous"}]});
      return accessAllowed ? Response.json({results:[{status:"existing",id:first}]}) :
        Response.json({error:"fixture private upstream detail"},{status:403});
    }});
  t.after(() => { active = false; queue.wake(); });
  queue.wake();
  await waitForQueue(() => queue.state().jobs.every(job => job.state === "held"));
  assert.deepEqual(called,[["new","竹"],["historical","茶"],["scan","长"]]);
  const details = queue.state().jobs;
  assert.deepEqual(details.filter(job => job.canRetry).map(job => job.localId),["access"]);
  assert.match(details.find(job => job.localId === "incomplete").reason,/pinyin and an English meaning/);
  assert.match(details.find(job => job.localId === "private").reason,/Private captures stay/);
  assert.match(details.find(job => job.localId === "ambiguous").reason,/intended central meaning/);
  assert.doesNotMatch(JSON.stringify(details),/fixture private upstream detail/);
  for (const id of ["incomplete","private","historical","ambiguous","legacy"]) assert.throws(() => queue.retry(id),/Review and save/);
  const entry = database.entries[0];
  entry.meaning = "edited without a save";
  assert.throws(() => queue.retry("access"),/Review and save/);
  entry.meaning = "bamboo";
  accessAllowed = true;
  queue.retry("access");
  await waitForQueue(() => database.entries[0].centralDictionaryId === first);
  assert.deepEqual(called.at(-1),["new","竹"]);
  assert.equal(queue.state().jobs.length,5);
});

test("failed local commit pauses acknowledgement and retains the exact queue for explicit retry", async t => {
  let database = {entries:[{id:"local",simplified:"竹",pinyin:"zhú",meaning:"bamboo"}],reviews:{local:{next:321}}};
  enqueue(database,database.entries[0],"new");
  const original = structuredClone(database);
  let writable = false, requests = 0, active = true;
  const sync = create({getDatabase:() => database,available:() => active,changed(){},
    commit:next => {
      if (!writable) throw Error("fixture storage failure");
      database = next;
    },
    send:async () => {
      requests++;
      return Response.json({results:[{status:"submitted",submissionId:second}]});
    }});
  t.after(() => { active = false; sync.wake(); });
  sync.wake();
  await waitForQueue(() => sync.state().saveFailed);
  sync.wake();
  await new Promise(resolve => setTimeout(resolve,20));
  assert.equal(requests,1);
  assert.deepEqual(database,original);
  assert.throws(() => sync.retry("local"),/fixture storage failure/);
  assert.deepEqual(database,original);
  writable = true;
  sync.retry("local");
  await waitForQueue(() => database.dictionarySubmissions.length === 0);
  assert.deepEqual(database.reviews,original.reviews);
  assert.equal(database.entries[0].dictionarySubmissionId,second);
  assert.equal(requests,2);
});

test("a one-time fixture claim rejects a different receipt owner or a failed local commit", () => {
  const database = {entries:[{id:"local",simplified:"竹",dictionaryReceiptOwner:second}]};
  const sync = create({getDatabase:() => database,account:() => first,available:() => true,
    requireOwner:true,allowClaim:true,commit() { throw Error("fixture storage failure"); },changed(){}});
  assert.throws(() => sync.claim(), /cannot be linked/);
  delete database.entries[0].dictionaryReceiptOwner;
  assert.throws(() => sync.claim(), /fixture storage failure/);
  assert.equal(sync.access(),"unclaimed");
  assert.equal(database.dictionarySyncOwner,undefined);
});

test("manual batches stop on pause, changed signatures, stale browser snapshots, and account replacement", async t => {
  let database = { dictionarySyncOwner:first, entries:[
    {id:"a",simplified:"竹",pinyin:"zhú",meaning:"bamboo"},
    {id:"b",simplified:"茶",pinyin:"chá",meaning:"tea"},
    {id:"c",simplified:"猫",pinyin:"māo",meaning:"cat"},
  ]};
  for (const entry of database.entries) enqueue(database,entry,"lookup");
  let online=true, current=true, account=first, finish;
  const sent=[];
  const sync=create({getDatabase:()=>database,commit:next=>{database=next;},
    available:()=>online,snapshotCurrent:()=>current,account:()=>account,requireOwner:true,manual:true,
    changed(){},send:async (_mode,words,maySend)=>{
      assert.equal(maySend(),true);
      sent.push(words[0].hanzi);
      return new Promise(resolve=>{finish=()=>resolve(Response.json({results:[{status:"missing"}]}));});
    }});
  t.after(()=>sync.reset());
  const select=(...ids)=>sync.state().jobs.filter(job=>ids.includes(job.localId)).map(job=>({localId:job.localId,key:job.selectionKey}));
  sync.wake();
  await new Promise(resolve=>setTimeout(resolve,20));
  assert.deepEqual(sent,[]);
  sync.approveSelection(select("a","b"));
  await waitForQueue(()=>sent.length===1);
  sync.pause();
  finish();
  await waitForQueue(()=>!sync.state().running);
  assert.deepEqual(sent,["竹"]);
  assert.deepEqual(database.dictionarySubmissions.map(job=>job.localId),["b","c"]);

  const stale=select("b");
  database.entries[1].meaning="green tea";
  enqueue(database,database.entries[1],"lookup");
  assert.throws(()=>sync.approveSelection(stale),/changed/);
  sync.approveSelection(select("b"));
  online=false;
  sync.wake();
  assert.equal(sync.state().selected,1);
  account=second;
  sync.wake();
  account=first;
  online=true;
  sync.wake();
  assert.equal(sync.state().selected,0);

  sync.approveSelection(select("b"));
  current=false;
  sync.wake();
  assert.equal(sync.state().selected,0);
  current=true;
  sync.approveSelection(select("b"));
  await waitForQueue(()=>sent.length===2);
  sync.reset();
  const before=structuredClone(database);
  finish();
  await waitForQueue(()=>!sync.state().running);
  assert.deepEqual(database,before);
  assert.deepEqual(sent,["竹","茶"]);
});
