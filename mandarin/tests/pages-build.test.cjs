"use strict";

const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const fs = require("node:fs");
const { createServer } = require("node:http");
const os = require("node:os");
const path = require("node:path");
const { test } = require("node:test");
const { IDBFactory } = require("fake-indexeddb");
const { JSDOM, ResourceLoader, VirtualConsole } = require("jsdom");
const { buildPages } = require("../../scripts/build-pages.cjs");

const learnerFiles = [
  "capture-core.js", "capture.css", "capture.js", "design-references/mylexigo-logo.png", "design-references/google-sign-in.png",
  "dictionary-auth.js", "dictionary-settings.js", "dictionary-submission.js", "docs/design/vocabulary_card_image_prompt.md", "index.html",
  "learning-stats.js", "stats-dashboard.js", "help-guide.js", "lesson-dictionary-worker.js", "lessons.css", "memory-palace/hui.svg", "palaces.css",
  "palaces.js", "progress-store.js", "pronunciation/index.html", "shared-lessons.js",
];
const published = [...learnerFiles, "learner-vocabulary.js", "404.html"].sort();

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "mandarin-pages-test-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  function write(relative, content) {
    const target = path.join(root, relative);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, content);
  }
  for (const file of [...learnerFiles, "admin/core.js"])
    write(path.join("mandarin", file), fs.readFileSync(path.join(__dirname, "..", file)));
  return { root, write };
}

test("Pages build is reproducible, removes stale generated files and copies only allowlisted assets", t => {
  const { root, write } = fixture(t);
  for (const name of [".env", "mandarin/admin/.data/private.json", "mandarin/docs/draft.md",
    "mandarin/tests/fixture.json", "mandarin/supabase/migrations/local.sql", "mandarin/schema.sql"])
    write(name, "Private fixture sentinel");
  const output = buildPages(root);
  const snapshot = () => {
    const files = fs.readdirSync(output, { recursive: true })
      .filter(file => fs.statSync(path.join(output, file)).isFile()).map(file => file.split(path.sep).join("/")).sort();
    assert.deepEqual(files, published);
    return files.map(file => createHash("sha256").update(fs.readFileSync(path.join(output, file))).digest("hex"));
  };
  const first = snapshot();
  write("out/old-build-only.txt", "Stale generated file");
  buildPages(root);
  assert.deepEqual(snapshot(), first);
  assert.match(fs.readFileSync(path.join(root, "mandarin/index.html"), "utf8"), /src="\.\/admin\/core\.js/);
  const html = fs.readFileSync(path.join(output, "index.html"), "utf8");
  assert.match(html, /const localAdminServer=false;/);
  assert.match(html, /const dictionaryAccountCallback="https:\/\/mylexigomandarin\.mamielemonde\.com\/";/);
  assert.match(html, /const dictionaryGoogleEnabled=true;/);
  assert.match(html, /const dictionaryRegistrationEnabled=false;/);
  assert.match(html, /const dictionaryHostedQueueEnabled=false;/);
  assert.doesNotMatch(html, /sb_secret_|SUPABASE_SERVICE_ROLE_KEY|MYCELLO_VOCABULARY_RECEIPT_KEY/);
  assert.doesNotMatch(fs.readFileSync(path.join(output, "learner-vocabulary.js"), "utf8"),
    /researchPrompt|renderCard|cardInventory|myCello-admin/);
});

test("Pages build rejects a privileged browser key and preserves an unrelated output directory", t => {
  const { root, write } = fixture(t);
  write("out/index.html", "Unrelated local file");
  assert.throws(() => buildPages(root), /not recognized/);
  assert.equal(fs.readFileSync(path.join(root, "out/index.html"), "utf8"), "Unrelated local file");

  const clean = fixture(t);
  const index = path.join(clean.root, "mandarin/index.html");
  fs.writeFileSync(index, fs.readFileSync(index, "utf8").replace(/const SUPABASE_KEY="[^"]+"/, 'const SUPABASE_KEY="sb_secret_fixture"'));
  assert.throws(() => buildPages(clean.root), /publishable or legacy anon key/);
  assert.equal(fs.existsSync(path.join(clean.root, "out")), false);
});

test("the static app starts at the domain root and uses hosted learner services on loopback preview", async t => {
  const { root } = fixture(t);
  const output = buildPages(root);
  const assetRequests = [];
  const contentTypes = { ".html":"text/html; charset=utf-8", ".js":"text/javascript; charset=utf-8", ".css":"text/css; charset=utf-8" };
  const server = createServer((request, response) => {
    const { pathname } = new URL(request.url, "http://localhost");
    assetRequests.push(pathname);
    const route = pathname.endsWith("/") ? pathname + "index.html" : pathname;
    const asset = route.slice(1);
    const found = published.includes(asset);
    response.writeHead(found ? 200 : 404, { "Content-Type": contentTypes[path.extname(asset)] || "application/octet-stream" });
    response.end(fs.readFileSync(path.join(output, found ? asset : "404.html")));
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const apiRequests = [];
  const errors = [];
  const virtualConsole = new VirtualConsole();
  virtualConsole.on("jsdomError", error => errors.push(error.message));
  class StaticResources extends ResourceLoader {
    fetch(url, options) {
      return new URL(url).origin === origin ? super.fetch(url, options) : null;
    }
  }
  const dom = await JSDOM.fromURL(origin + "/", {
    resources: new StaticResources(),
    virtualConsole,
    runScripts: "dangerously",
    beforeParse(window) {
      window.indexedDB = new IDBFactory();
      window.fetch = async url => {
        const pathname = new URL(url, origin).pathname;
        apiRequests.push(pathname);
        if (pathname === "/docs/design/vocabulary_card_image_prompt.md") return fetch(url);
        return Response.json({ lessons: [] });
      };
    },
  });
  try {
    if (dom.window.document.readyState !== "complete")
      await new Promise(resolve => dom.window.addEventListener("load", resolve, { once: true }));
    const document = dom.window.document;
    const lessons = document.querySelector('[data-tab="lessons"]');
    for (let i = 0; lessons.disabled && i < 50; i++)
      await new Promise(resolve => setTimeout(resolve, 20));
    assert.equal(lessons.disabled, false);
    assert.equal(dom.window.AdminCore.pinyinKey("nǐ hǎo"), "ni3hao3");
    assert.equal(dom.window.AdminCore.renderCard, undefined);
    lessons.click();
    document.getElementById("includedLessons").click();
    assert.deepEqual(apiRequests, ["/rest/v1/rpc/get_man_published_lesson_catalog"]);
    assert.ok(assetRequests.includes("/capture.js") && assetRequests.includes("/learner-vocabulary.js"));
    const prompt = await dom.window.palaceImagePrompt({ simplified: "山", pinyin: "shān", meaning: "mountain" });
    assert.match(prompt, /Generate ONE finished, standalone illustrated vocabulary-card image/);
    assert.match(prompt, /Simplified Hanzi: 山/);
    assert.match(prompt, /Portrait 2:3/);
    assert.match(prompt, /single character/);
    assert.match(prompt, /Print text only/);
    const compound = await dom.window.palaceImagePrompt({ simplified: "今天", pinyin: "jin1tian1", meaning: "today" });
    assert.match(compound, /今天\njīntiān\nToday\nAujourd’hui/);
    assert.doesNotMatch(compound, /single character|Unspecified/);
    assert.ok(assetRequests.includes("/docs/design/vocabulary_card_image_prompt.md"));
    assert.deepEqual(errors, []);

    for (const route of ["/pronunciation/?word=%E7%AB%B9", "/lesson-dictionary-worker.js",
      "/design-references/mylexigo-logo.png", "/memory-palace/hui.svg"])
      assert.equal((await fetch(origin + route)).status, 200, route);
    for (const route of ["/admin/", "/admin/core.js", "/docs/", "/docs/vocabulary_card_prompts.md", "/docs/draft.md", "/tests/", "/supabase/", "/.env", "/schema.sql"])
      assert.equal((await fetch(origin + route)).status, 404, route);
  } finally {
    dom.window.close();
  }
});
