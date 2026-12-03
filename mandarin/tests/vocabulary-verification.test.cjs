const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { once } = require("node:events");
const { JSDOM } = require("jsdom");
const { createAdminServer } = require("../admin/server.cjs");
const { verifyVocabulary, vocabularyVerification } = require("../admin/vocabulary-verification.cjs");

const owner = "00000000-0000-4000-8000-000000000001";
const submission = "00000000-0000-4000-8000-000000000002";
const canonical = "00000000-0000-4000-8000-000000000003";
const second = "00000000-0000-4000-8000-000000000004";
const server = "https://project.test/rest/v1/";
const bamboo = { hanzi: "竹", pinyin: "zhú", meaning_en: "bamboo", entry_type: "character" };
const existing = { ...bamboo, id: canonical, user_id: owner, traditional_hanzi: null };
const tomorrow = { hanzi: "明天", pinyin: "ming2tian1", meaning_en: "tomorrow", entry_type: "expression" };

test("programmatic verification detects formatting, exact senses, and unconfirmed distinct senses", () => {
  assert.equal(verifyVocabulary(tomorrow, [existing]).valid, true);
  assert.match(verifyVocabulary({ ...tomorrow, hanzi: "abc", pinyin: "mingtian" }, []).issues.join(" "), /Hanzi.*tone marks/u);
  assert.equal(verifyVocabulary({ ...bamboo, pinyin: "zhu2" }, [existing, { ...existing, id: second }], true).valid, false);
  const distinct = { ...bamboo, meaning_en: "a bamboo part of a musical instrument" };
  assert.equal(verifyVocabulary(distinct, [existing]).distinctCandidate, true);
  assert.equal(verifyVocabulary(distinct, [existing]).valid, false);
  assert.equal(verifyVocabulary(distinct, [existing], true).valid, true);
});

test("incomplete dictionary matches and ambiguous traditional forms require manual resolution", () => {
  const incomplete = verifyVocabulary(bamboo, [{ ...existing, meaning_en: "   " }], true);
  assert.equal(incomplete.valid, false);
  assert.equal(incomplete.distinctCandidate, false);
  assert.match(incomplete.issues.join(" "), /missing pinyin or meaning/u);

  const traditional = { hanzi: "髮", pinyin: "fà", meaning_en: "hair", entry_type: "character" };
  const multiple = verifyVocabulary(traditional, [
    { ...traditional, id: canonical, hanzi: "发", traditional_hanzi: "髮" },
    { ...traditional, id: second, meaning_en: "head hair" },
  ]);
  assert.equal(multiple.valid, false);
  assert.equal(multiple.equivalentId, null);
  assert.match(multiple.issues.join(" "), /more than one simplified form/u);
});

test("approval requires linguistic confirmation and rechecks live duplicates, corrections, and revision", async () => {
  const writes = [];
  const dictionary = [existing];
  let row = { id: submission, status: "pending", revision: 1, original_vocabulary: tomorrow, proposed_vocabulary: tomorrow };
  const api = vocabularyVerification(async (address, options) => {
    const { pathname } = new URL(address);
    if (pathname.endsWith("/man_vocabulary_submissions")) return Response.json([row]);
    if (pathname.endsWith("/man_entries")) return Response.json(dictionary);
    assert.equal(pathname, "/rest/v1/rpc/review_man_vocabulary_submission");
    const call = JSON.parse(options.body);
    writes.push(call);
    if (call.p_action === "verify") row = { ...row, revision: 2 };
    if (call.p_action === "correct") row = { ...row, status: "approved", revision: 3, corrected_at: "2026-12-03T00:00:00Z", central_entry_id: second };
    return Response.json(row);
  }, server, owner);
  const input = { id: submission, revision: 1, vocabulary: tomorrow, linguisticEvidence: { notes: "", sources: [] } };
  await assert.rejects(api.act({ ...input, action: "approve" }), { status: 422 });
  assert.equal(writes.length, 0);
  await api.act({ ...input, action: "verify" });
  assert.equal(writes[0].p_action, "verify");
  await assert.rejects(api.act({ ...input, action: "verify" }), { status: 409 });
  const corrected = { ...input, revision: 2, vocabulary: { ...tomorrow, meaning_en: "the next day" },
    linguisticEvidence: { confirmed: true, notes: "Reviewed", sources: ["https://dictionary.example/word"] } };
  await assert.rejects(api.act({ ...corrected, action: "approve" }), { status: 422 });
  dictionary.push({ ...corrected.vocabulary, meaning_en: "the following morning", id: second, user_id: owner });
  await assert.rejects(api.act({ ...corrected, action: "correct" }), { status: 422 });
  dictionary.pop();
  const approved = await api.act({ ...corrected, action: "correct" });
  assert.equal(approved.central_entry_id, second);
  assert.equal(writes[1].p_admin_id, owner);
  assert.equal(writes[1].p_word.pinyin, "míngtiān");
  assert.equal(writes[1].p_linguistic_evidence.sources.length, 1);
  assert.deepEqual(await api.act({ ...corrected, action: "correct" }), approved);
  assert.equal(writes.length, 2);
});

test("bulk approval links equivalent vocabulary, rejects non-ready rows, and reports each outcome", async () => {
  const proof = { confirmed: true, notes: "Checked", sources: [] };
  const ready = { id: submission, status: "ready", revision: 1, linguistic_evidence: proof,
    original_vocabulary: bamboo, proposed_vocabulary: bamboo };
  const attention = { ...ready, id: second, status: "attention" };
  const writes = [];
  const api = vocabularyVerification(async (address, options) => {
    const url = new URL(address);
    if (url.pathname.endsWith("/man_vocabulary_submissions")) return Response.json([url.searchParams.get("id") === "eq."+second ? attention : ready]);
    if (url.pathname.endsWith("/man_entries")) return Response.json([existing]);
    const call = JSON.parse(options.body);
    writes.push(call);
    return Response.json({ ...ready, status: "merged", central_entry_id: canonical });
  }, server, owner);
  const result = await api.act({ action: "bulk", items: [{ id: submission, revision: 1 }, { id: second, revision: 1 }] });
  assert.equal(result.results[0].submission.status, "merged");
  assert.match(result.results[1].error, /ready for approval/u);
  assert.equal(writes.length, 1);
  assert.equal(writes[0].p_action, "merge");
  assert.equal(writes[0].p_target_id, canonical);
  assert.equal(writes[0].p_resolution.enrich, false);
});

test("administrator review HTTP endpoint checks origin and requires the server's configured owner", async () => {
  let upstream = 0;
  const app = createAdminServer(undefined, async () => { upstream++; return Response.json([]); });
  app.listen(0,"127.0.0.1");
  await once(app,"listening");
  const origin = `http://127.0.0.1:${app.address().port}`;
  const url = origin+"/api/vocabulary-verification";
  try {
    assert.equal((await fetch(url,{headers:{Origin:"https://external.test"}})).status,403);
    assert.deepEqual(await (await fetch(url)).json(),{submissions:[],canReview:false});
    assert.equal((await fetch(url,{method:"POST",headers:{"Content-Type":"application/json",Origin:origin},body:JSON.stringify({id:submission,action:"approve",revision:1,administratorId:owner})})).status,503);
    assert.equal(upstream,1);
  } finally { await new Promise(resolve=>app.close(resolve)); }
});

test("admin shows real counters, searches pinyin, and refreshes the dictionary after approval", async () => {
  const dom = new JSDOM("<main id='content'></main>", { url: "http://localhost:8765/", runScripts: "outside-only" });
  const window = dom.window;
  try {
    const ctx = dom.getInternalVMContext();
    const load = name => vm.runInContext(fs.readFileSync(path.join(__dirname, "../admin", name), "utf8"), ctx);
    load("core.js"); load("vocabulary-verification.js");
    const row = { id: submission, status: "pending", revision: 1, original_vocabulary: tomorrow,
      proposed_vocabulary: tomorrow, verification: {}, linguistic_evidence: {}, submitted_at: "2026-12-03T12:00:00Z" };
    const calls = [];
    window.fetch = async (_url, options) => {
      if (!options) return Response.json({ submissions: [row], canReview: true });
      const data = JSON.parse(options.body);
      calls.push(data);
      return Response.json({ ...row, status: "approved", central_entry_id: canonical, revision: 2 });
    };
    window.refreshDictionary = async () => calls.push("refresh dictionary");
    window.report = () => {};
    vm.runInContext('VocabularyVerification.render({content:document.getElementById("content"),escape:String,message:report,refreshDictionary})', ctx);
    const tick = () => new Promise(resolve => setTimeout(resolve, 20));
    await tick();
    const doc = window.document;
    assert.match(doc.querySelector('[data-filter="pending"]').textContent, /\(1\)/u);
    const search = doc.querySelector("[data-search]");
    search.value = "míngtiān";
    search.dispatchEvent(new window.Event("input"));
    doc.querySelector("[data-select]").click();
    assert.equal(doc.querySelector(".hanzi").textContent, "明天");
    doc.querySelector('[name="confirmed"]').checked = true;
    doc.querySelector('[data-action="approve"]').click();
    await tick();
    assert.equal(calls[0].action, "approve");
    assert.equal(calls[0].linguisticEvidence.confirmed, true);
    assert.equal(calls[1], "refresh dictionary");
    assert.match(doc.querySelector('[data-filter="approved"]').textContent, /\(1\)/u);
  } finally { window.close(); }
});
