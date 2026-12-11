"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createAdminServer } = require("../admin/server.cjs");

const lessonId = "10000000-0000-4000-8000-000000000001";
const draftId = "10000000-0000-4000-8000-000000000002";
const wordId = "20000000-0000-4000-8000-000000000001";
const members = [{ entry_id: wordId, position: 1 }];
const publishedAt = "2026-01-01T00:00:00Z";
const bucket = "man_lesson_covers";
const appOrigin = "https://mylexigomandarin.mamielemonde.com";
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aI9kAAAAASUVORK5CYII=", "base64");

test("Included Lesson cover saves clean up only their own rejected upload and preserve published and preview access", async t => {
  const lesson = { id: lessonId, title: "Example", source_label: null, sort_order: 1,
    published_at: publishedAt, lesson_cover_image_path: null };
  const objects = new Map();
  const uploaded = [], removed = [];
  let failure = "";
  async function storage(address, options) {
    const url = new URL(address);
    const prefix = "/storage/v1/object/";
    if (url.pathname.startsWith(prefix)) {
      const path = url.pathname.slice(prefix.length).replace(/^authenticated\//, "").slice(bucket.length + 1);
      if (options.method === "POST") {
        assert.equal(options.headers["x-upsert"], "false");
        assert.ok(!objects.has(path));
        uploaded.push(path);
        objects.set(path, options.body);
        return Response.json({});
      }
      if (options.method === "DELETE") {
        removed.push(path);
        objects.delete(path);
        return Response.json({});
      }
      return objects.has(path) ? new Response(objects.get(path), { headers: { "content-type": "image/png" } }) :
        Response.json({}, { status: 404 });
    }
    if (url.pathname.endsWith("/rpc/save_man_included_lesson")) {
      const saved = JSON.parse(options.body);
      assert.deepEqual(saved.p_entry_ids, [wordId]);
      assert.deepEqual(saved.p_original.members, members);
      if (failure === "rejected") return Response.json({ code: "40001" }, { status: 500 });
      if (failure === "unconfirmed") throw Error("Connection dropped before commit was confirmed");
      lesson.lesson_cover_image_path = saved.p_cover;
      lesson.published_at = saved.p_published ? publishedAt : null;
      if (failure === "committed") throw Error("Connection dropped after commit");
      return Response.json({ id: lessonId });
    }
    if (url.pathname.endsWith("/man_included_lessons"))
      return Response.json(!lesson.published_at && url.searchParams.has("published_at") ? [] : [lesson]);
    throw Error("Unexpected route " + url.pathname);
  }
  const server = createAdminServer(undefined, storage, { lessonPreview: true });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const root = `http://127.0.0.1:${server.address().port}`;
  const save = fields => fetch(root + "/api/included-lesson", {
    method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
      id: lessonId, title: lesson.title, sort_order: lesson.sort_order, published: true, entryIds: [wordId],
      original: { ...lesson, members }, cover: lesson.lesson_cover_image_path, ...fields,
    }),
  });
  const coverUrl = root + "/api/learner-included-lesson-cover?id=" + lessonId;
  const upload = { type: "image/png", data: png.toString("base64") };
  assert.equal((await save({ coverUpload: { ...upload, data: "YmFk" } })).status, 415);
  assert.deepEqual(uploaded, []);

  assert.equal((await save({ coverUpload: upload })).status, 200);
  const first = lesson.lesson_cover_image_path;
  assert.match(first, new RegExp(`^uploads/${lessonId}/[a-f0-9-]+\\.png$`));
  assert.deepEqual(Buffer.from(await (await fetch(coverUrl)).arrayBuffer()), png);

  failure = "rejected";
  assert.equal((await save({ coverUpload: upload })).status, 409);
  assert.deepEqual(removed, [uploaded[1]]);
  assert.equal(lesson.lesson_cover_image_path, first);
  assert.ok(objects.has(first));

  failure = "unconfirmed";
  const unknown = await save({ coverUpload: upload });
  assert.equal(unknown.status, 502);
  assert.match((await unknown.json()).error, /Retained private cover: uploads\//);
  assert.deepEqual(removed, [uploaded[1]]);
  assert.equal((await save({ cover: uploaded[2] })).status, 400);

  failure = "committed";
  assert.equal((await save({ coverUpload: upload, published: false })).status, 200);
  assert.equal(lesson.lesson_cover_image_path, uploaded[3]);
  assert.equal((await fetch(coverUrl)).status, 404);
  assert.deepEqual(Buffer.from(await (await fetch(coverUrl + "&preview=1")).arrayBuffer()), png);

  failure = "";
  assert.equal((await save({ cover: null, published: false })).status, 200);
  assert.equal(lesson.lesson_cover_image_path, null);
  assert.equal((await fetch(coverUrl + "&preview=1")).status, 404);
  assert.deepEqual(removed, [uploaded[1]]);
  assert.ok(objects.has(uploaded[3]));
});

test("the hosted signer uses only published lesson paths and omits missing or invalid signatures", async () => {
  const { lessonCovers } = await import("../supabase/functions/lesson-covers/handler.mjs");
  const projectUrl = "https://project.example.test";
  const missingId = "10000000-0000-4000-8000-000000000003";
  const mismatchId = "10000000-0000-4000-8000-000000000004";
  const options = { projectUrl, secretKey: "fixture-secret", origins: [appOrigin], publicKeys: ["fixture-key"],
    now: () => Date.parse("2026-12-11T00:00:00Z") };
  let calls = 0;
  const handle = lessonCovers({ ...options, request: async (url, request) => {
    calls++;
    assert.equal(url.origin, projectUrl);
    assert.equal(request.headers.apikey, "fixture-secret");
    if (url.pathname.startsWith("/rest/")) {
      assert.equal(url.searchParams.get("published_at"), "lte.2026-12-11T00:00:00.000Z");
      return Response.json([
        { id: lessonId, published_at: publishedAt, lesson_cover_image_path: "room/cover image.png" },
        { id: draftId, published_at: null, lesson_cover_image_path: "draft.png" },
        { id: missingId, published_at: publishedAt, lesson_cover_image_path: "missing.png" },
        { id: mismatchId, published_at: publishedAt, lesson_cover_image_path: "wrong.png" },
      ]);
    }
    assert.equal(url.pathname, "/storage/v1/object/sign/" + bucket);
    assert.deepEqual(JSON.parse(request.body), { paths: ["room/cover image.png", "missing.png", "wrong.png"], expiresIn: 300 });
    return Response.json([
      { path: "room/cover image.png", signedURL: "/object/sign/" + bucket + "/room/cover%20image.png?token=fixture" },
      { path: "missing.png", error: "Object not found" },
      { path: "wrong.png", signedURL: "/object/sign/" + bucket + "/draft.png?token=other" },
    ]);
  } });
  const endpoint = projectUrl + "/functions/v1/lesson-covers";
  const headers = { Origin: appOrigin, apikey: "fixture-key" };
  assert.equal((await handle(new Request(endpoint, { headers: { ...headers, Origin: "https://other.test" } }))).status, 403);
  assert.equal((await handle(new Request(endpoint, { headers: { Origin: appOrigin } }))).status, 401);
  assert.equal((await handle(new Request(endpoint, { headers: { Origin: appOrigin }, method: "OPTIONS" }))).status, 204);
  assert.equal((await handle(new Request(endpoint + "?path=draft.png", { headers }))).status, 400);
  assert.equal(calls, 0);
  const response = await handle(new Request(endpoint, { headers }));
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.equal(response.headers.get("access-control-allow-origin"), appOrigin);
  assert.deepEqual(await response.json(), { covers: [{ lessonId,
    url: projectUrl + "/storage/v1/object/sign/" + bucket + "/room/cover%20image.png?token=fixture" }] });
  assert.equal(calls, 2);
});
