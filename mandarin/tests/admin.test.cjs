const { test } = require("node:test"),
  assert = require("node:assert/strict"),
  fs = require("node:fs/promises"),
  os = require("node:os"),
  path = require("node:path");
const A = require("../admin/core.js"),
  { createAdminServer, startAdminServer } = require("../admin/server.cjs");
const { IDBFactory } = require("fake-indexeddb"),
  { create } = require("../progress-store.js");
const { lessonApi } = require("../admin/lessons.cjs");
const { fetchSharedDictionary, mergeSharedDictionary } = require("../admin/dictionary-sync.cjs");
const fixture = () => ({
  format: "myCello-admin",
  version: 1,
  entries: [
    { id: "apple", hanzi: "苹果", pinyin: "píngguǒ", meaning_en: "apple" },
    { id: "rest", hanzi: "休", pinyin: "xiū", meaning_en: "rest" },
  ],
  research: [],
  components: [],
  cards: [
    {
      id: "card",
      entry_id: "apple",
      subject_text: "苹果",
      storage_bucket: "man_vocabularyCard",
      vocabulary_card_path: "apple_ping2-guo3.png",
      review_status: "approved",
    },
  ],
  buckets: [],
  objects: [
    { bucket_id: "man_vocabularyCard", name: "apple_ping2guo3.png" },
    { bucket_id: "man_vocabularyCard", name: "rest_xiu1.png" },
    { bucket_id: "man_vocabularyCard", name: ".emptyFolderPlaceholder" },
    { bucket_id: "man_vocabularyCard", name: "mystery_xiang1.png" },
  ],
});
test("dictionary refresh paginates and preserves local edits, drafts, and pronunciation settings", async () => {
  const snapshot = fixture();
  const word = snapshot.entries[0];
  word.admin_notes = "Local notes";
  word.pronunciation_hint = "Custom hint";
  snapshot.pronunciation_profile = "fr";
  snapshot.cards.push({ id: "draft", entry_id: word.id, review_status: "pending" });
  const shared = [
    { id: word.id, hanzi: "苹果", pinyin: "píngguǒ", meaning_en: "apple", admin_notes: "Shared notes", hsk_level: 1 },
    ...Array.from({ length: 100 }, (_, n) => ({ id: "shared-" + n, hanzi: "手机", meaning_en: "mobile phone" })),
  ];
  const offsets = [];
  const fetched = await fetchSharedDictionary(async address => {
    const offset = Number(new URL(address).searchParams.get("offset"));
    offsets.push(offset);
    return Response.json(shared.slice(offset, offset + 100));
  }, "https://example.test/rest/v1/");
  assert.deepEqual(offsets, [0, 100]);
  const first = mergeSharedDictionary(snapshot, fetched);
  assert.equal(first.added, 100);
  assert.equal(first.retained, 1);
  assert.equal(first.next.entries[0].admin_notes, "Local notes");
  assert.equal(first.next.entries[0].pronunciation_hint, "Custom hint");
  assert.equal(first.next.entries[0].hsk_level, 1);
  assert.deepEqual(first.next.cards, snapshot.cards);
  assert.equal(first.next.pronunciation_profile, "fr");
  assert.equal(first.next.entries[1].id, "rest");
  fetched[0] = { ...fetched[0], hsk_level: 2, admin_notes: "Updated shared notes" };
  const second = mergeSharedDictionary(first.next, fetched);
  assert.equal(second.added, 0);
  assert.equal(second.next.entries[0].hsk_level, 2);
  assert.equal(second.next.entries[0].admin_notes, "Local notes");
});

test("included lesson endpoints scope membership changes and send ordered saves as one RPC", async () => {
  const lessonId = "00000000-0000-4000-8000-000000000001";
  const first = "00000000-0000-4000-8000-000000000002";
  const second = "00000000-0000-4000-8000-000000000003";
  const lesson = { id: lessonId, title: "Lesson 5", source_label: null, sort_order: 5, published_at: null, lesson_cover_image_path: null };
  const members = [{ entry_id: first, position: 1 }, { entry_id: second, position: 2 }];
  const writes = [];
  let conflict = false;
  async function request(address, options) {
    const url = new URL(address);
    if (options.method === "POST") {
      assert.equal(url.pathname, "/rest/v1/rpc/save_man_included_lesson");
      writes.push(JSON.parse(options.body));
      return conflict ? Response.json({ code: "40001" }, { status: 500 }) : Response.json({ id: lessonId });
    }
    if (url.pathname.endsWith("/man_included_lessons"))
      return Response.json([{ ...lesson, man_included_lesson_words: [{ count: 2 }] }]);
    if (url.pathname.endsWith("/man_included_lesson_words")) {
      if (url.searchParams.has("entry_id")) {
        assert.equal(url.searchParams.get("entry_id"), "eq." + first);
        return Response.json([{ lesson_id: lessonId, position: 1, lesson }]);
      }
      assert.equal(url.searchParams.get("lesson_id"), "eq." + lessonId);
      return Response.json(members);
    }
    assert.equal(url.pathname, "/rest/v1/man_entries");
    return Response.json([{ id: first }]);
  }
  const api = (method, suffix, body) => lessonApi(
    { method, async *[Symbol.asyncIterator]() { if (body) yield Buffer.from(JSON.stringify(body)); } },
    new URL("/api/included-lesson" + suffix, "http://localhost"),
    "https://example.test/rest/v1/", request,
  );
  assert.equal((await api("GET", "s"))[0].word_count, 2);
  assert.deepEqual(await api("GET", "-memberships?entryId=" + first), {
    shared: true, memberships: [{ lesson_id: lessonId, position: 1, lesson }],
  });
  const link = "-memberships?lessonId=" + lessonId + "&entryId=" + first;
  await api("POST", link);
  assert.equal(writes.length, 0);
  await api("DELETE", link);
  assert.deepEqual(writes[0].p_entry_ids, [second]);
  assert.deepEqual(writes[0].p_original.members, members);
  const body = { id: lessonId, title: lesson.title, sort_order: 5, published: false, entryIds: [second, first], original: { ...lesson, members } };
  await api("PUT", "", body);
  assert.deepEqual(writes[1].p_entry_ids, [second, first]);
  await assert.rejects(api("PUT", "", { ...body, entryIds: [first, first] }), { status: 400 });
  assert.equal(writes.length, 2);
  conflict = true;
  await assert.rejects(api("PUT", "", body), { status: 409 });
});
test("learner catalog requires explicit preview authority and filters normal reads by publication", async () => {
  const queries = [];
  const request = async address => {
    const url = new URL(address);
    queries.push(url.searchParams);
    return Response.json([]);
  };
  const run = (preview, allowLessonPreview) => lessonApi(
    { method: "GET", allowLessonPreview },
    new URL("/api/learner-included-lessons" + (preview ? "?preview=1" : ""), "http://localhost"),
    "https://example.test/rest/v1/", request,
  );
  await assert.rejects(run(true, false), { status: 403 });
  assert.equal(queries.length, 0);
  assert.deepEqual(await run(false, false), { lessons: [] });
  assert(queries.some(params => params.get("published_at")?.startsWith("lte.")));
  assert(queries.some(params => params.get("lesson.published_at")?.startsWith("lte.")));
  assert(queries.every(params => !params.get("select").includes("admin_notes")));
  queries.length = 0;
  assert.deepEqual(await run(true, true), { lessons: [] });
  assert(queries.every(params => !params.has("published_at") && !params.has("lesson.published_at")));
});
test("search matches marked, numbered, spaced and compact pinyin plus Hanzi and English", () => {
  for (const q of [
    "苹果",
    "apple",
    "píngguǒ",
    "ping2-guo3",
    "ping guo",
    "ping2guo3",
  ])
    assert.equal(A.search(fixture().entries, q)[0].id, "apple");
  assert.equal(A.numbered("píngguǒ"), "ping2-guo3");
  assert.equal(A.filename("strawberry", "cǎoméi"), "strawberry_cao3-mei2.png");
  assert.equal(A.filename("green", "lǜ"), "green_lv4.png");
  assert.equal(A.filename("to be", "shì"), "to-be_shi4.png");
  assert.equal(A.filename("mouth", "zuǐba"), "mouth_zui3-ba5.png");
  assert.equal(A.filename("possessive particle", "de5"), "possessive-particle_de5.png");
  assert.equal(A.filename("drink", "hē", 2), "drink_he1_v2.png");
  assert.equal(A.displayPinyin("zui3-ba5"), "zuǐba");
  assert.equal(A.displayPinyin("de5"), "de");
  assert.throws(() => A.filename("an/alias", "shì"));
  assert.equal(A.nextCardFilename(fixture(), "apple", "píngguǒ"), "apple_ping2-guo3_v2.png");
});
test("reconciliation repairs compact path, links exact sense, preserves approval and leaves unknowns alone", () => {
  const s = fixture(),
    { next, changed } = A.applyMatches(s, () => "new-card");
  assert.equal(changed, 2);
  assert.equal(next.cards[0].review_status, "approved");
  assert.equal(next.cards[0].vocabulary_card_path, "apple_ping2guo3.png");
  assert.equal(next.cards[1].review_status, "pending");
  assert.equal(next.cards[1].entry_id, "rest");
  assert.equal(s.cards.length, 1);
  assert.equal(A.applyMatches(next).changed, 0);
  assert.equal(
    A.reconcile(next).find((r) => r.path.startsWith("mystery")).status,
    "needs review",
  );
});
test("ambiguous reading and sense never link automatically", () => {
  const s = fixture();
  s.entries.push({ ...s.entries[1], id: "other" });
  assert.equal(
    A.reconcile(s).find((r) => r.path === "rest_xiu1.png").status,
    "ambiguous",
  );
  assert.equal(
    A.applyMatches(s).next.cards.filter((c) => c.entry_id === "rest").length,
    0,
  );
});
test("authorized naming reconciliation preserves source objects and statuses and is retryable", async () => {
  const { reconcile, plan } = require("../admin/reconcile-card-names.cjs");
  const png = Buffer.from("89504e470d0a1a0a", "hex");
  const objects = new Map(plan.map(([source]) => [source, source.endsWith(".webp") ? Buffer.from("WEBP fixture") : png]));
  const local = fixture();
  local.entries.push(
    { id: "front", hanzi: "前", pinyin: "qián", meaning_en: "front; before" },
    { id: "two", hanzi: "二", pinyin: "èr", meaning_en: "two" },
  );
  const green = {
    id: "green", entry_id: null, storage_bucket: A.CARD_BUCKET, vocabulary_card_path: "green_lu4.png",
    review_status: "approved", is_shared: true,
  };
  local.cards.push(green);
  const cards = [structuredClone(green)];
  let stored = structuredClone(local);
  const cloud = async (route, options) => {
    const url = new URL(route, "https://example.test");
    if (url.pathname.startsWith("/storage/")) {
      const name = decodeURIComponent(url.pathname.split("/").at(-1));
      if (options?.method === "POST") {
        assert.equal(options.headers["x-upsert"], "false");
        assert(!objects.has(name));
        objects.set(name, options.body);
        return new Response(null, { status: 201 });
      }
      return objects.has(name) ? new Response(objects.get(name)) : new Response(null, { status: 404 });
    }
    if (url.pathname.endsWith("/man_entries"))
      return Response.json(local.entries.filter((entry) => "eq." + entry.hanzi === url.searchParams.get("hanzi")));
    if (options?.method === "PATCH") {
      const card = cards.find((row) => "eq." + row.id === url.searchParams.get("id"));
      return Response.json([Object.assign(card, JSON.parse(options.body))]);
    }
    if (options?.method === "POST") {
      const card = { id: "new-" + cards.length, ...JSON.parse(options.body) };
      cards.push(card);
      return Response.json([card]);
    }
    const paths = url.searchParams.get("vocabulary_card_path").slice(4, -1).split(",");
    return Response.json(cards.filter((card) => paths.includes(card.vocabulary_card_path)));
  };
  const run = () => reconcile({
    cloud, convert: () => png, log: () => {},
    readLocal: async () => ({ snapshot: structuredClone(stored), tag: "original" }),
    saveLocal: async (snapshot, tag) => { assert.equal(tag, "original"); stored = snapshot; },
  });
  const first = await run();
  assert.equal(first.created, plan.length);
  assert.equal(first.updated, 1);
  assert.equal(first.linked, 2);
  assert.equal(cards[0].vocabulary_card_path, "green_lv4.png");
  assert.equal(cards[0].review_status, "approved");
  assert.equal(cards[0].is_shared, true);
  assert.deepEqual(stored.entries, local.entries);
  for (const [source, destination] of plan) {
    assert(objects.has(source));
    assert(objects.has(destination));
  }
  assert.equal(A.reconcile(stored).find((row) => row.path === "green_lu4.png"), undefined);
  const second = await run();
  assert.equal(second.created + second.updated + second.linked + second.localChanges, 0);
});
test("reconciliation keeps competing paths and conflicting card metadata for review", () => {
  const s = fixture();
  s.objects.push(
    { bucket_id: A.CARD_BUCKET, name: "apple+ping2-guo3.png" },
    { bucket_id: A.CARD_BUCKET, name: "to-be-at_zai4.jpg" },
    { bucket_id: A.LEGACY_CARD_BUCKET, name: "rest_xiu1.png" },
  );
  s.entries.push({ id: "at", hanzi: "在", pinyin: "zài", meaning_en: "to be at" });
  s.cards.push({
    id: "unlinked",
    entry_id: null,
    subject_text: "木",
    storage_bucket: A.CARD_BUCKET,
    vocabulary_card_path: "rest_xiu1.png",
    review_status: "pending",
  });
  const { next, changed } = A.applyMatches(s, () => "new-card");
  assert.equal(changed, 1);
  assert.equal(next.cards[0].vocabulary_card_path, "apple_ping2-guo3.png");
  assert.equal(next.cards[1].entry_id, null);
  assert.equal(next.cards[2].entry_id, "at");
  assert.equal(next.cards[2].sense, "to be at");
  assert.equal(next.cards[2].review_status, "pending");
  assert.equal(next.cards[2].is_shared, false);
  assert.equal(A.applyMatches(next).changed, 0);
});
test("card generation refuses missing verification, sources, component roles or illustration; renders complete escaped card", () => {
  const s = fixture();
  assert.throws(() => A.renderCard(s, "apple"), /Verified history/);
  s.research.push({
    entry_id: "apple",
    verification_status: "verified",
    verified_origin_en: "A sourced account <test>",
    sources: ["Reference"],
  });
  s.entries[0].mnemonic = "Invented apple scene";
  s.entries[0].illustration = "data:image/png;base64,aGVsbG8=";
  s.components.push({
    id: "component",
    entry_id: "apple",
    component_entry_id: "rest",
    position: 1,
  });
  assert.throws(() => A.renderCard(s, "apple"), /component/);
  Object.assign(s.components[0], {
    role: "visual_mnemonic",
    verification_status: "verified",
  });
  s.entries[0].meaning_fr = "pomme";
  const svg = A.renderCard(s, "apple");
  assert.doesNotMatch(svg, /pomme/);
  assert.match(svg, /History — verified/);
  assert.match(svg, /Mnemonic — invented/);
  assert.match(svg, /&lt;test&gt;/);
  assert.match(svg, /píngguǒ/);
});
test("local server persists complete transactions, refuses stale edits and cross-origin writes, retains original backup", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "mycello-admin-")),
    file = path.join(dir, "dictionary.json");
  const original = JSON.stringify(fixture());
  await fs.writeFile(file, original);
  const server = createAdminServer(dir);
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const read = await fetch(base + "/api/data"),
      tag = read.headers.get("etag"),
      next = fixture();
    next.entries[0].meaning_en = "changed";
    const write = await fetch(base + "/api/data", {
      method: "PUT",
      headers: { "If-Match": tag },
      body: JSON.stringify(next),
    });
    assert.equal(write.status, 200);
    assert.equal(
      JSON.parse(await fs.readFile(file, "utf8")).entries[0].meaning_en,
      "changed",
    );
    assert.equal(
      await fs.readFile(path.join(dir, "original-backup.json"), "utf8"),
      original,
    );
    assert.equal(
      (
        await fetch(base + "/api/data", {
          method: "PUT",
          headers: { "If-Match": tag },
          body: JSON.stringify(fixture()),
        })
      ).status,
      409,
    );
    assert.equal(
      (
        await fetch(base + "/api/data", {
          method: "PUT",
          headers: { Origin: "https://evil.test" },
          body: original,
        })
      ).status,
      403,
    );
    assert.equal(
      (await fetch(base + "/admin/.data/dictionary.json")).status,
      404,
    );
    const bad = fixture();
    bad.components.push({ entry_id: "apple", component_entry_id: "missing" });
    const latest = await fetch(base + "/api/data");
    assert.equal(
      (
        await fetch(base + "/api/data", {
          method: "PUT",
          headers: { "If-Match": latest.headers.get("etag") },
          body: JSON.stringify(bad),
        })
      ).status,
      400,
    );
  } finally {
    await new Promise((r) => server.close(r));
    await fs.rm(dir, { recursive: true, force: true });
  }
});
test("private card preview and inventory sync use both buckets without cloud writes", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "mycello-card-read-"));
  const file = path.join(dir, "dictionary.json");
  const s = fixture();
  s.cards.push(
    {
      id: "legacy", entry_id: "apple", storage_bucket: A.LEGACY_CARD_BUCKET,
      vocabulary_card_path: "old apple #1.png", review_status: "approved", is_shared: true,
    },
    { id: "bundled", entry_id: "rest", storage_bucket: null, vocabulary_card_path: A.BUNDLED_CARD, review_status: "approved" },
    { id: "missing", entry_id: "rest", storage_bucket: A.CARD_BUCKET, vocabulary_card_path: "missing_xiu1.png" },
  );
  const original = JSON.stringify(s);
  await fs.writeFile(file, original);
  let denyLegacyList = true;
  const requests = [];
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jWfQAAAAASUVORK5CYII=", "base64");
  const server = createAdminServer(dir, async (url, options) => {
    const route = new URL(url).pathname;
    requests.push([route, options.method || "GET"]);
    if (route.endsWith("/list/" + A.CARD_BUCKET))
      return Response.json(s.objects.map((object) => ({ id: object.name, name: object.name })));
    if (route.endsWith("/list/" + A.LEGACY_CARD_BUCKET))
      return denyLegacyList ? new Response(null, { status: 403 }) : Response.json([
        { id: "legacy", name: "old apple #1.png" }, { id: "other", name: "rest_xiu1.png" },
      ]);
    if (route.endsWith("/" + A.LEGACY_CARD_BUCKET + "/old%20apple%20%231.png"))
      return new Response(png, { headers: { "Content-Type": "image/png" } });
    if (route.endsWith("/missing_xiu1.png")) return new Response(null, { status: 404 });
    throw Error("Unexpected Storage request " + route);
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const image = await fetch(base + "/api/card-image?id=legacy");
    assert.equal(image.status, 200);
    assert.deepEqual(Buffer.from(await image.arrayBuffer()), png);
    assert.equal((await fetch(base + "/api/card-image?id=bundled")).headers.get("content-type"), "image/svg+xml");
    assert.equal((await fetch(base + "/api/card-image?id=missing")).status, 404);
    assert.equal((await fetch(base + "/api/sync-cards", { method: "POST" })).status, 502);
    assert.equal(await fs.readFile(file, "utf8"), original);

    denyLegacyList = false;
    const response = await fetch(base + "/api/sync-cards", { method: "POST" });
    assert.equal(response.status, 200);
    const result = await response.json();
    assert.equal(result.changed, 2);
    assert.deepEqual(result.data.cards.find((card) => card.id === "legacy"), s.cards[1]);
    assert.equal(result.data.cards.filter((card) => card.storage_bucket === A.LEGACY_CARD_BUCKET).length, 1);
    assert.equal(result.report.find((row) => row.cardId === "legacy").status, "linked");
    assert.equal(result.report.find((row) => row.cardId === "missing").status, "file missing");
    assert.equal((await (await fetch(base + "/api/sync-cards", { method: "POST" })).json()).changed, 0);
    assert(requests.every(([route, method]) => method === "GET" || route.includes("/object/list/")));
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test("configured startup validates both private buckets before listening and keeps the key server-side", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "mycello-admin-config-"));
  const key = "sb_secret_" + require("node:crypto").randomUUID();
  const config = path.join(dir, ".env.local");
  const secretError = new RegExp(key);
  const png = Buffer.from("89504e470d0a1a0a", "hex");
  const calls = [];
  let denyLegacy = true;
  const start = () => startAdminServer({
    dataDir: dir, port: 0, env: {},
    request: async (url, options) => {
      assert.equal(options.headers.apikey, key);
      calls.push({ url, range: options.headers.Range });
      if (denyLegacy && url.includes("/mandarin-assets/"))
        return new Response(key, { status: 403 });
      return new Response(png, { status: 200, headers: { "Content-Type": "image/png" } });
    },
  });
  let server;
  try {
    await assert.rejects(start, /Set MYCELLO_SUPABASE_KEY/);
    assert.equal(calls.length, 0);
    await fs.writeFile(config, "MYCELLO_SUPABASE_KEY=" + key + "\n");
    await assert.rejects(start, (error) => {
      assert.match(error.message, /mandarin-assets.*403/);
      assert.doesNotMatch(error.message, secretError);
      return true;
    });
    denyLegacy = false;
    await fs.writeFile(path.join(dir, "dictionary.json"), JSON.stringify(fixture()));
    server = await start();
    assert.deepEqual(calls.slice(-2).map(({ url }) => url.split("/").slice(-2)), [
      ["man_vocabularyCard", "drink_he1.png"], ["mandarin-assets", "drink_he.png"],
    ]);
    assert(calls.slice(-2).every((call) => call.range === "bytes=0-7"));
    const base = "http://127.0.0.1:" + server.address().port;
    const html = await fetch(base + "/");
    assert.equal(html.status, 200);
    assert.doesNotMatch(await html.text(), secretError);
    assert.doesNotMatch(await (await fetch(base + "/api/data")).text(), secretError);
    assert.equal((await fetch(base + "/admin/.data/.env.local")).status, 404);
    const card = await fetch(base + "/api/card-image?id=card");
    assert.equal(card.status, 200);
    assert.equal(card.headers.get("apikey"), null);
    assert.deepEqual(Buffer.from(await card.arrayBuffer()), png);
  } finally {
    if (server) await new Promise((resolve) => server.close(resolve));
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test("IndexedDB retains SRS and lesson passes across store instances and serializes writes", async () => {
  const indexedDB = new IDBFactory(),
    a = create(indexedDB),
    state = {
      entries: [{ id: "a" }],
      reviews: { a: { streak: 2, next: 123 } },
      lessonPractice: { a: { passes: 2 } },
    };
  const first = a.write(state);
  state.reviews.a.streak = 3;
  state.lessonPractice.a.passes = 3;
  const second = a.write(state);
  await Promise.all([first, second]);
  const restored = await create(indexedDB).read();
  assert.equal(restored.database.reviews.a.streak, 3);
  assert.equal(restored.database.lessonPractice.a.passes, 3);
});
test("administration UI searches, blocks incomplete cards, persists drafts and requires an explicit approval click", async () => {
  const { JSDOM } = require("jsdom"),
    vm = require("node:vm");
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "mycello-studio-")),
    s = fixture();
  s.pronunciation_profile = "fr";
  s.entries[0].pronunciation_hint = "Existing private clue";
  s.entries.push({ id: "mountain", hanzi: "山", pinyin: "shān", meaning_en: "mountain" });
  Object.assign(s.entries[0], {
    mnemonic: "Invented scene",
    filenameMeaning: "apple",
    illustration:
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==",
  });
  s.research.push({
    entry_id: "apple",
    verification_status: "verified",
    verified_origin_en: "Test-only verified-history fixture",
    sources: ["Test-only reference"],
  });
  await fs.writeFile(path.join(dir, "dictionary.json"), JSON.stringify(s));
  const server = createAdminServer(dir);
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const url = `http://127.0.0.1:${server.address().port}`;
  let dom;
  try {
    dom = new JSDOM(
      await fs.readFile(path.join(__dirname, "../admin/index.html"), "utf8"),
      { url, runScripts: "outside-only" },
    );
    const w = dom.window;
    w.structuredClone = structuredClone;
    w.fetch = (u, o) => fetch(new URL(u, url), o);
    w.URL.createObjectURL = () => "blob:preview";
    w.URL.revokeObjectURL = () => {};
    w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
    w.HTMLDialogElement.prototype.close = function () {
      this.open = false;
      this.dispatchEvent(new w.Event("close"));
    };
    w.HTMLImageElement.prototype.decode = async () => {};
    const run = (c) => vm.runInContext(c, dom.getInternalVMContext());
    run(await fs.readFile(path.join(__dirname, "../admin/core.js"), "utf8"));
    run(await fs.readFile(path.join(__dirname, "../capture-core.js"), "utf8"));
    run(await fs.readFile(path.join(__dirname, "../admin/lessons.js"), "utf8"));
    run(await fs.readFile(path.join(__dirname, "../admin/app.js"), "utf8"));
    const until = async (check) => {
      for (let i = 0; i < 100; i++) {
        if (await check()) return;
        await new Promise((r) => setTimeout(r, 10));
      }
      throw Error("UI update timed out");
    };
    await until(() => w.document.getElementById("search"));
    const spoken = [], mandarinVoice = { lang: "zh-CN" };
    w.SpeechSynthesisUtterance = class {
      constructor(text) { this.text = text; }
    };
    w.speechSynthesis = {
      getVoices: () => [{ lang: "en-US" }, mandarinVoice],
      cancel() {},
      speak: utterance => spoken.push(utterance),
    };
    const doc = w.document;
    assert.deepEqual([...doc.querySelectorAll("[data-detail]")].map(button => button.textContent), [
      "Details", "Components", "Examples", "Lessons",
    ]);
    for (const [word, hanzi] of [["apple", "苹果"], ["rest", "休"], ["mountain", "山"]]) {
      doc.querySelector(`[data-word="${word}"]`).click();
      for (const tab of ["details", "components", "examples", "lessons"]) {
        doc.querySelector(`[data-detail="${tab}"]`).click();
        const speaker = doc.querySelector(".reading + [data-play]");
        assert.equal(speaker.getAttribute("aria-label"), "Hear Mandarin");
        assert.equal(speaker.title, "Hear Mandarin");
        const previousCalls = spoken.length;
        speaker.click();
        assert.equal(spoken.length, previousCalls + 1);
        assert.equal(spoken.at(-1).text, hanzi);
        assert.equal(spoken.at(-1).lang, "zh-CN");
        assert.equal(spoken.at(-1).voice, mandarinVoice);
      }
    }
    doc.querySelector('[data-word="apple"]').click();
    const q = w.document.getElementById("search");
    q.value = "ping2guo3";
    q.dispatchEvent(new w.Event("input"));
    assert.equal(w.document.querySelectorAll("tbody tr").length, 1);
    assert.equal(w.document.querySelector('[name="pronunciationProfile"]'), null);
    assert.equal(w.document.querySelector("#hintForm"), null);
    const persisted = async () => JSON.parse(await fs.readFile(path.join(dir, "dictionary.json"), "utf8"));
    w.document.querySelector("#openStudio").click();
    const imagePrompt = await vm.runInContext('completeCardRequest("apple")', dom.getInternalVMContext());
    assert.match(imagePrompt, /Simplified Hanzi: 苹果/);
    assert.match(imagePrompt, /Portrait 2:3/);
    assert.match(imagePrompt, /Generate ONE finished, standalone illustrated vocabulary-card image/);
    assert.doesNotMatch(imagePrompt, /\{\{\w+\}\}/);
    assert.match(imagePrompt, /only Chinese characters, official pinyin and English explanations/);
    assert.doesNotMatch(imagePrompt, /respell|pronunciation|phonetic|French|naître|élève|Camarade|aujourd|\bcru\b/i);
    assert.match(imagePrompt, /one block per constituent/);
    assert.doesNotMatch(imagePrompt, /Existing private clue|Test-only verified-history fixture|Invented scene|Unspecified/);
    w.document.querySelector("#generate").click();
    await until(() => !w.document.querySelector("#approve").disabled);
    let saved = JSON.parse(
      await fs.readFile(path.join(dir, "dictionary.json"), "utf8"),
    );
    assert.equal(saved.cards.at(-1).review_status, "pending");
    w.document.querySelector("#approve").click();
    await until(() =>
      w.document
        .querySelector("#cardErrors")
        .textContent.includes("Approved by you"),
    );
    saved = JSON.parse(
      await fs.readFile(path.join(dir, "dictionary.json"), "utf8"),
    );
    assert.equal(saved.cards.at(-1).review_status, "approved");
    assert.equal(saved.pronunciation_profile, "fr");
    assert.equal(saved.entries[0].pronunciation_hint, "Existing private clue");
    w.document.querySelector("#closeStudio").click();
    const reset = w.document.querySelector("#search");
    reset.value = "";
    reset.dispatchEvent(new w.Event("input"));
    w.document.querySelector('[data-word="rest"]').click();
    w.document.querySelector("#openStudio").click();
    w.document.querySelector("#generate").click();
    await until(() =>
      w.document
        .querySelector("#cardErrors")
        .textContent.includes("Verified history"),
    );
    assert.equal(w.document.querySelector("#approve").disabled, true);
    w.document.querySelector("#closeStudio").click();
    w.document.querySelector('[data-word="apple"]').click();
    const next = await persisted();
    next.cards.push({ ...saved.cards.at(-1), id: "review-draft", review_status: "pending" });
    await vm.runInContext("commit", dom.getInternalVMContext())(next);
    w.document.querySelector('[data-view="queue"]').click();
    assert.equal(w.document.querySelector('[data-view="queue"]').textContent, "Review Queue (1)");
    w.prompt = () => "Correct the example sentence.";
    w.document.querySelector("#requestChanges").click();
    await until(() => w.document.querySelector('[data-view="queue"]').textContent === "Review Queue (0)");
    assert.equal((await persisted()).cards.at(-1).local_review_note, "Correct the example sentence.");
    w.document.querySelector('[data-view="catalog"]').click();
    w.document.querySelector('[data-word="apple"]').click();
    const select = w.document.querySelector("#linkedSelect");
    select.value = [...select.options].find(option => option.textContent.startsWith("pending")).value;
    select.dispatchEvent(new w.Event("change"));
    w.document.querySelector("#requestChanges").click();
    await until(() => w.document.querySelector('[data-view="queue"]').textContent === "Review Queue (1)");
    w.document.querySelector('[data-view="queue"]').click();
    await until(() => !w.document.querySelector("#approveLinked").hidden);
    w.document.querySelector("#approveLinked").click();
    await until(() => w.document.querySelector('[data-view="queue"]').textContent === "Review Queue (0)");
    assert.equal((await persisted()).cards.at(-1).review_status, "approved");
    assert.equal((await persisted()).cards.at(-1).is_shared, false);
  } finally {
    dom?.window.close();
    await new Promise((r) => server.close(r));
    await fs.rm(dir, { recursive: true, force: true });
  }
});
test("actual learning app restores IndexedDB when compatibility JSON is absent and persists grading", async () => {
  const { JSDOM } = require("jsdom"),
    vm = require("node:vm");
  const indexedDB = new IDBFactory();
  const state = {
    entries: [
      {
        id: "saved",
        simplified: "木",
        pinyin: "mù",
        meaning: "wood",
        srsEligible: true,
      },
    ],
    lessons: [],
    examples: [],
    palace: {},
    reviews: { saved: { next: 1, streak: 2, interval: 1, strength: 2.5 } },
  };
  await create(indexedDB).write(state);
  const html = (
    await fs.readFile(path.join(__dirname, "../index.html"), "utf8")
  ).replace(/<script[^>]*src=[^>]*><\/script>/g, "");
  const dom = new JSDOM(html, {
      url: "https://learning.test/",
      runScripts: "outside-only",
    }),
    w = dom.window;
  w.indexedDB = indexedDB;
  w.fetch = async () => ({ ok: false });
  w.HTMLElement.prototype.scrollIntoView = () => {};
  const run = (c) => vm.runInContext(c, dom.getInternalVMContext());
  try {
    for (const f of ["capture-core.js", "admin/core.js", "progress-store.js", "learning-stats.js", "dictionary-submission.js", "dictionary-settings.js"])
      run(await fs.readFile(path.join(__dirname, "..", f), "utf8"));
    run(html.match(/<script>([\s\S]*?)<\/script>/)[1]);
    run(await fs.readFile(path.join(__dirname, "../capture.js"), "utf8"));
    await run("learningReady");
    assert.equal(run("db.entries[0].id"), "saved");
    run("grade('saved',true)");
    await run("learningStore.flush()");
    assert.equal(
      (await create(indexedDB).read()).database.reviews.saved.streak,
      3,
    );
    const before = run("JSON.stringify(db.reviews)");
    run(
      "captureImportBundle({format:'myCello-vocabulary-bundle',version:1,entries:[{id:'new',simplified:'林',pinyin:'lín',meaning:'woods'}],lessons:[{id:'book',title:'Test',items:['new']}]})",
    );
    assert.equal(run("JSON.stringify(db.reviews)"), before);
    assert.equal(run("entry('new').srsEligible"), false);
    run(
      "captureImportBundle({format:'myCello-vocabulary-bundle',version:1,entries:[{id:'new',simplified:'林',pinyin:'lín',meaning:'woods'}],lessons:[{id:'book',title:'Test',items:['new']}]})",
    );
    assert.equal(run("db.entries.filter(e=>e.id==='new').length"), 1);
  } finally {
    await run("learningStore.flush()");
    dom.window.close();
  }
});
test("matching preserves tones even when search ignores them", () => {
  const s = fixture();
  s.objects = [{ bucket_id: "man_vocabularyCard", name: "rest_xiu4.png" }];
  assert.equal(A.reconcile(s)[0].status, "needs review");
});

test("local Home endpoint reads exactly the private palace photo and rejects cross-site requests", async () => {
  const requests = [];
  const server = createAdminServer(undefined, async (url, options) => {
    requests.push({url, method:options.method});
    return new Response("home photo", {headers:{"content-type":"image/webp"}});
  });
  await new Promise(resolve => server.listen(0,"127.0.0.1",resolve));
  try{
    const url = "http://127.0.0.1:" + server.address().port + "/api/learner-palace-home";
    const rejected = await fetch(url,{headers:{origin:"https://example.com"}});
    assert.equal(rejected.status,403);
    assert.equal(requests.length,0);
    const response = await fetch(url+"?path=other.webp");
    assert.equal(response.status,200);
    assert.equal(response.headers.get("content-type"),"image/webp");
    assert.equal(response.headers.get("cross-origin-resource-policy"),"same-origin");
    assert.equal(await response.text(),"home photo");
    assert.deepEqual(requests,[{url:"https://dbqrenlvinqheyjppxby.supabase.co/storage/v1/object/authenticated/memory_palaces/home.webp",method:undefined}]);
  }finally{await new Promise(resolve => server.close(resolve))}
});

test("local palace gallery lists private photos and templates, and proxies only valid image paths", async () => {
  const server=createAdminServer(undefined,async (url,options)=>{
    if(options.method==="POST"){
      const prefix=JSON.parse(options.body).prefix;
      return Response.json([{id:"photo",name:prefix?"bedroom.webp":"home.webp"},{name:"templates"}]);
    }
    assert.match(url,/\/memory_palaces\/home\.webp$/);
    return new Response("home photo",{headers:{"content-type":"image/webp"}});
  });
  await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
  try{
    const url="http://127.0.0.1:"+server.address().port+"/api/learner-palace-gallery";
    assert.deepEqual(await (await fetch(url)).json(),["home.webp","templates/bedroom.webp"]);
    assert.equal((await fetch(url+"?image=other%2Fhome.webp")).status,400);
    assert.equal((await fetch(url,{headers:{"sec-fetch-site":"cross-site"}})).status,403);
    assert.equal(await (await fetch(url+"?image=home.webp")).text(),"home photo");
  }finally{await new Promise(resolve=>server.close(resolve))}
});
