"use strict";

const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const { createServer } = require("node:http");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { setTimeout: delay } = require("node:timers/promises");

// Run after npm run build. Only the loopback fixture serves the enabled build.
const output = path.resolve("out");
const screenshots = path.resolve(process.argv[3] || "artifacts/settings-redesign");
const backupScreenshotsOnly = process.argv.includes("--backup-only");
const quizOnly = process.argv.includes("--quiz-only");
const dictionaryPilotOnly = process.argv.includes("--dictionary-pilot");
const lessonCoversOnly = process.argv.includes("--lesson-covers");
const chrome = process.argv[2];
const source = fs.readFileSync(path.join(output, "index.html"), "utf8");
const publicFiles = new Set(fs.readdirSync(output, { recursive: true }).map(name => name.replaceAll("\\", "/")));
const media = { ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml" };
const calls = [];
let origin;
let pendingChallenge;
let membership = "not-enrolled";
const session = {
  user: { id: "00000000-0000-4000-8000-000000000123", email: "learner@example.test" },
  access_token: "synthetic.access.fixture", refresh_token: "synthetic-refresh", expires_in: 3600,
};
const fixtureEntries = [
  { id: "preview-tea", simplified: "茶", pinyin: "chá", meaning: "tea", type: "character", srsEligible: false },
  { id: "preview-book", simplified: "书", pinyin: "shū", meaning: "book", type: "character", srsEligible: false },
  { id: "preview-moon", simplified: "月", pinyin: "yuè", meaning: "moon", type: "character", srsEligible: false },
];
if (quizOnly) fixtureEntries.push({id:"preview-long",simplified:"明天下午一起去图书馆",pinyin:"míngtiān xiàwǔ yìqǐ qù túshūguǎn",
  meaning:"Go to the library tomorrow afternoon",type:"expression",srsEligible:false});
const fixtureData = {
  entries: fixtureEntries, lessons: [], examples: [], reviews: {}, palace: {},
  dictionarySubmissions: fixtureEntries.map(({ id }, index) => ({
    localId: id, mode: index === 0 ? "lookup" : "new", attempts: 0, nextAt: 0,
  })),
};
if (dictionaryPilotOnly) {
  fixtureData.dictionarySubmissions = [];
  const { enqueue } = require("../dictionary-submission.js");
  fixtureEntries.forEach((entry, index) => enqueue(fixtureData, entry, index ? "new" : "lookup"));
}

function fixtureHtml() {
  const local = source.replace(/<script src="https:\/\/[^<]+<\/script>/g, "")
    .replace(/<link href="https:\/\/fonts[^>]+>/g, "")
    .replace("<head>", "<head><script>if (!localStorage.getItem('mandarinAppV2')) localStorage.setItem('mandarinAppV2'," +
      JSON.stringify(JSON.stringify(fixtureData)) + ");</script>")
    .replace(/^const SUPABASE_URL="[^"]+";$/m, `const SUPABASE_URL="${origin}";`)
    .replace(/^const SUPABASE_KEY="[^"]+";$/m, 'const SUPABASE_KEY="sb_publishable_fixture";');
  if (lessonCoversOnly) return local;
  return local.replace(/^const dictionaryAccountCallback="[^"]*";$/m, `const dictionaryAccountCallback="${origin}/";`)
    .replace("const dictionaryRegistrationEnabled=false;", `const dictionaryRegistrationEnabled=${!dictionaryPilotOnly};`)
    .replace(/^const dictionaryGoogleEnabled=(?:true|false);$/m, `const dictionaryGoogleEnabled=${!dictionaryPilotOnly};`)
    .replace("const dictionaryHostedQueueEnabled=false;", `const dictionaryHostedQueueEnabled=${dictionaryPilotOnly};`)
    .replace('location.protocol==="https:"', 'location.hostname==="127.0.0.1"');
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, origin);
  const json = (body, status = 200) => res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(body));
  if (url.pathname === "/") {
    res.writeHead(200, {
      "content-type": "text/html; charset=utf-8",
      "content-security-policy": "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'",
    }).end(fixtureHtml());
  } else if (url.pathname === "/auth/v1/authorize") {
    pendingChallenge = url.searchParams.get("code_challenge");
    const callback = url.searchParams.get("redirect_to");
    if (callback !== origin + "/?mycello_auth=google" || url.searchParams.get("provider") !== "google" ||
        !/^[A-Za-z0-9_-]{43}$/.test(pendingChallenge || "") || url.searchParams.get("code_challenge_method") !== "s256") {
      return json({}, 400);
    }
    calls.push("authorize");
    res.writeHead(302, { location: callback + "&code=synthetic-code" }).end();
  } else if (req.method === "POST") {
    let raw = "";
    for await (const chunk of req) raw += chunk;
    const body = raw ? JSON.parse(raw) : {};
    if (url.pathname === "/auth/v1/logout") return res.writeHead(204).end();
    if (url.pathname === "/auth/v1/token") {
      const grant = url.searchParams.get("grant_type");
      calls.push(grant);
      if (grant === "password") return dictionaryPilotOnly &&
        body.email === session.user.email && body.password === "fixture-password" ? json(session) : json({}, 400);
      const { createHash } = require("node:crypto");
      if (grant === "pkce" && body.auth_code === "synthetic-code" &&
          createHash("sha256").update(body.code_verifier).digest("base64url") === pendingChallenge) {
        pendingChallenge = undefined;
        return json(session);
      }
      return json({}, 400);
    }
    if (url.pathname === "/functions/v1/vocabulary-intake") {
      calls.push(body.mode);
      if (body.mode === "account") return json({ membership, canEnroll: membership === "invited" });
      if (dictionaryPilotOnly && body.mode === "scan" && body.words.length === 1 && body.words[0].hanzi === "茶")
        return json({results:[{status:"existing",id:"00000000-0000-4000-8000-000000000456"}]});
      if (body.mode === "enroll" && membership === "invited" && body.confirm === true) {
        membership = "enrolled";
        return json({ enrolled: true });
      }
    }
    return json({}, 404);
  } else if (url.pathname === "/rest/v1/rpc/get_man_published_lesson_catalog") {
    json({ lessons: lessonCoversOnly ? [{ id: session.user.id, title: "Included lesson with a cover", sort_order: 1,
      published_at: "2026-01-01T00:00:00Z", members: [], cover_url: null }] : [] });
  } else if (lessonCoversOnly && url.pathname === "/functions/v1/lesson-covers") {
    json({ covers: [{ lessonId: session.user.id, url: origin + "/storage/v1/object/sign/man_lesson_covers/fixture.png?token=fixture" }] });
  } else if (lessonCoversOnly && url.pathname === "/storage/v1/object/sign/man_lesson_covers/fixture.png") {
    res.writeHead(200, { "content-type": "image/png" }).end(fs.readFileSync(path.join(output, "design-references/mylexigo-logo.png")));
  } else {
    const name = url.pathname.slice(1);
    const file = path.join(output, name);
    if (!publicFiles.has(name) || !fs.statSync(file).isFile()) return json({}, 404);
    res.writeHead(200, { "content-type": media[path.extname(file)] || "application/octet-stream" }).end(fs.readFileSync(file));
  }
});

async function poll(check) {
  for (let attempt = 0; attempt < 100; attempt++) {
    const result = await check();
    if (result) return result;
    await delay(100);
  }
  throw Error("Timed out waiting for the isolated browser.");
}

async function listen() {
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  origin = "http://127.0.0.1:" + server.address().port;
}

async function main() {
  if (chrome === "--serve") {
    membership = "invited";
    await listen();
    console.log(origin + "/");
    return;
  }
  assert.ok(chrome, "Pass the path to a Chromium executable.");
  await listen();
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "mycello-auth-browser-"));
  const browser = spawn(chrome, ["--headless", "--no-first-run", "--disable-background-networking",
    "--remote-debugging-port=0", "--user-data-dir=" + profile, "about:blank"], {
    stdio: "ignore", windowsHide: true,
  });
  let socket;
  try {
    const port = await poll(() => {
      const file = path.join(profile, "DevToolsActivePort");
      return fs.existsSync(file) && Number(fs.readFileSync(file, "utf8").split(/\r?\n/)[0]);
    });
    const page = await poll(async () => (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json())
      .find(target => target.type === "page"));
    socket = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      socket.addEventListener("open", resolve, { once: true });
      socket.addEventListener("error", reject, { once: true });
    });
    let id = 0;
    const waiting = new Map();
    socket.addEventListener("message", event => {
      const message = JSON.parse(event.data);
      const accept = waiting.get(message.id);
      if (!accept) return;
      waiting.delete(message.id);
      accept(message);
    });
    const send = async (method, params = {}) => {
      const current = ++id;
      const message = await new Promise((resolve, reject) => {
        const timeout = setTimeout(() => {
          waiting.delete(current);
          reject(Error(`Chromium did not respond to ${method}.`));
        }, 10000);
        waiting.set(current, response => { clearTimeout(timeout); resolve(response); });
        socket.send(JSON.stringify({ id: current, method, params }));
      });
      if (message.error) throw Error(method + ": " + message.error.message);
      return message.result;
    };
    const evaluate = async fn => {
      const result = await send("Runtime.evaluate", { expression: `(${fn})()`, returnByValue: true });
      if (result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
      return result.result.value;
    };
    const capture = async name => {
      if (backupScreenshotsOnly && !/^(backup|capture)-/.test(name)) return;
      const { data } = await send("Page.captureScreenshot", { format: "png" });
      fs.writeFileSync(path.join(screenshots, name + ".png"), Buffer.from(data, "base64"));
    };
    await send("Page.navigate", { url: origin });
    await poll(() => evaluate(() => document.querySelector("#app")?.getAttribute("aria-busy") === null &&
      typeof renderQuiz === "function" && typeof captureId === "function"));
    if (lessonCoversOnly) {
      fs.mkdirSync(screenshots, { recursive: true });
      await send("Emulation.setDeviceMetricsOverride", { width: 360, height: 900, deviceScaleFactor: 1, mobile: true });
      await evaluate(() => {
        document.querySelector('nav [data-tab="lessons"]').click();
        document.querySelector("#newLesson").click();
        document.querySelector("#newLessonName").value = "Personal lesson with a cover";
        void fetch("/design-references/mylexigo-logo.png").then(response => response.blob()).then(blob => {
          const transfer = new DataTransfer();
          transfer.items.add(new File([blob], "fixture.png", { type: "image/png" }));
          const input = document.querySelector("#personalCoverFile");
          input.files = transfer.files;
          input.dispatchEvent(new Event("change"));
        });
      });
      await poll(() => evaluate(() => document.querySelector("#personalCoverPreview img")?.naturalWidth > 0));
      await capture("personal-cover-editor-360");
      await evaluate(() => document.querySelector("#saveLessonEditor").click());
      await poll(() => evaluate(() => document.querySelector(".lesson-detail img")?.naturalWidth > 0));
      await evaluate(() => document.querySelector("#backLessons").click());
      await evaluate(() => document.querySelector("#includedLessons").click());
      await poll(() => evaluate(() => document.querySelector(".lesson-open img")?.naturalWidth > 0));
      for (const width of [360, 390, 768, 1280]) {
        await send("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: width < 500 });
        assert.equal(await evaluate(() => {
          const documentWidth = document.documentElement.clientWidth;
          const progress = document.querySelector(".lesson-open .lesson-progress span").getBoundingClientRect();
          return document.documentElement.scrollWidth <= documentWidth && progress.right <= documentWidth;
        }), true, `Cover and progress fit at ${width}px`);
        await capture(`included-cover-${width}`);
      }
      await evaluate(() => document.querySelector(".lesson-open").click());
      await poll(() => evaluate(() => document.querySelector(".lesson-detail img")?.naturalWidth > 0));
      console.log("Verified personal image decoding, save and display, hosted cover loading, and layout at four widths.");
      return;
    }
    if (dictionaryPilotOnly) {
      membership = "enrolled";
      fs.mkdirSync(screenshots, { recursive: true });
      await send("Emulation.setDeviceMetricsOverride",{width:360,height:900,deviceScaleFactor:1,mobile:true});
      await evaluate(() => {
        window.confirm=()=>true;
        document.querySelector('nav [data-tab="library"]').click();
        if (!document.querySelector('[data-open="preview-tea"]')) throw Error("Signed-out vocabulary is unavailable.");
        document.querySelector("#appSettings").click();
        document.querySelector("#settings-dictionary-button").click();
        document.querySelector("#dictionaryDeviceQueue summary").click();
      });
      const signedOut=await evaluate(()=>({
        overflow:document.documentElement.scrollWidth>innerWidth,
        words:document.querySelectorAll("#dictionaryDeviceJobs li").length,
        linkHidden:document.querySelector("#linkDictionaryDevice").hidden,
        submissionDisabled:document.querySelector("#processDictionarySelection").disabled,
      }));
      assert.deepEqual(signedOut,{overflow:false,words:3,linkHidden:true,submissionDisabled:true});
      await capture("phone-360-signed-out-preview");
      await evaluate(()=>{
        document.querySelector("#settings-account-button").click();
        const form=document.querySelector("#dictionarySignIn");
        form.elements.email.value="learner@example.test";
        form.elements.password.value="fixture-password";
        form.requestSubmit();
      });
      await poll(()=>evaluate(()=>document.querySelector("#settings-account-label").textContent==="My account"));
      await evaluate(()=>{
        document.querySelector("#settings-dictionary-button").click();
        window.confirm=()=>true;
        document.querySelector("#linkDictionaryDevice").click();
      });
      await poll(()=>evaluate(()=>Boolean(document.querySelector('#dictionaryDeviceJobs input[value="preview-tea"]'))));
      assert.equal(calls.includes("scan"),false);
      assert.equal(calls.includes("new"),false);
      await capture("phone-360-linked-preview");
      await evaluate(()=>{
        window.confirm=()=>true;
        document.querySelector('#dictionaryDeviceJobs input[value="preview-tea"]').click();
        document.querySelector("#processDictionarySelection").click();
      });
      await poll(()=>evaluate(()=>JSON.parse(localStorage.getItem("mandarinAppV2")).entries[0].centralDictionaryId));
      assert.deepEqual(calls.filter(mode=>["scan","new","status"].includes(mode)),["scan"]);
      assert.equal(await evaluate(()=>JSON.parse(localStorage.getItem("mandarinAppV2")).dictionarySubmissions.length),2);
      console.log("Phone-width queue preview, signed-out My Words, linking, and one selected lookup passed.");
      return;
    }
    if (quizOnly) {
      fs.mkdirSync(screenshots, { recursive: true });
      for (const [label, width] of [["phone-320",320],["phone-390",390],["desktop",1280]]) {
        await send("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: width < 500 });
        const layout = await evaluate(() => {
          document.querySelector('nav [data-tab="quiz"]').click();
          document.querySelector('[data-mode="listen"]').click();
          const grid = document.querySelector(".quiz-answer-grid");
          const tiles = [...grid.querySelectorAll(".quiz-answer")];
          const modeButtons = [...document.querySelectorAll(".quiz-modes button")];
          return {
            width: innerWidth,
            noOverflow: document.documentElement.scrollWidth <= innerWidth && tiles.every(tile =>
              tile.scrollWidth <= tile.clientWidth + 1 && tile.getBoundingClientRect().right <= innerWidth),
            columns: getComputedStyle(grid).gridTemplateColumns.split(" ").length,
            longExpression: tiles.some(tile => tile.textContent === "明天下午一起去图书馆"),
            onlyHanzi: tiles.every(tile => /^\p{Script=Han}+$/u.test(tile.textContent) && !tile.title && !tile.getAttribute("aria-label")),
            modesInOneRow: modeButtons.length === 4 && modeButtons.every(button => button.offsetTop === modeButtons[0].offsetTop),
            minimumHeight: Math.min(...tiles.map(tile => tile.getBoundingClientRect().height)),
          };
        });
        assert.deepEqual({ ...layout, minimumHeight: layout.minimumHeight >= 64 },
          { width, noOverflow:true, columns:2, longExpression:true, onlyHanzi:true, modesInOneRow:true, minimumHeight:true });
        await capture(label + "-hear");
        const stats = await evaluate(() => {
          document.querySelector('[data-mode="stats"]').click();
          const sections = [...document.querySelectorAll("#app .settings-section")];
          const buttons = sections.map(section => section.querySelector("button"));
          const titles = buttons.map(button => document.getElementById(button.getAttribute("aria-labelledby")).textContent);
          const collapsed = buttons.every(button => button.getAttribute("aria-expanded") === "false");
          buttons[0].click();
          buttons[2].click();
          return { titles, collapsed, open:buttons.filter(button => button.getAttribute("aria-expanded") === "true").length,
            noOverflow:document.documentElement.scrollWidth <= innerWidth };
        });
        assert.deepEqual(stats,{titles:["Vocabulary overview","Learning progress","Quiz performance","Review & retention","Words needing practice"],
          collapsed:true,open:2,noOverflow:true});
        await capture(label + "-stats");
        console.log(label + " Hear and Stats layout passed");
      }
      return;
    }
    await evaluate(() => document.querySelector("#appSettings").click());
    await poll(() => evaluate(() => document.querySelector(".dictionary-google img")?.naturalWidth > 0));
    const originalData = await evaluate(() => localStorage.getItem("mandarinAppV2"));
    fs.mkdirSync(screenshots, { recursive: true });
    for (const [label, width, height] of [["phone-360", 360, 900], ["phone-390", 390, 980], ["tablet", 768, 1024], ["desktop", 1280, 960]]) {
      await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
      const layout = await evaluate(() => {
        const button = document.querySelector(".dictionary-google");
        const settings = document.querySelector("#settingsPage");
        const controls = [...settings.querySelectorAll("button, input")].filter(el => el.getClientRects().length);
        return {
          width: innerWidth, overflow: document.documentElement.scrollWidth > innerWidth || settings.scrollWidth > settings.clientWidth + 1,
          settings: !settings.hidden && !document.querySelector("#appInfo").open,
          logo: document.querySelector(".brand-logo img").naturalWidth > 0,
          logoCount: document.querySelectorAll('img[alt="myLexiGo"]').length,
          gear: getComputedStyle(document.querySelector("#appSettings")).visibility,
          expanded: settings.querySelectorAll('button[aria-expanded="true"]').length,
          googleHeight: button.getBoundingClientRect().height,
          reachable: controls.every(el => el.getBoundingClientRect().width > 0),
          text: getComputedStyle(button).backgroundColor,
        };
      });
      assert.deepEqual(layout, { width, overflow: false, settings: true, logo: true, logoCount: 1,
        gear: "hidden", expanded: 1, googleHeight: 48, reachable: true, text: "rgb(255, 255, 255)" });
      await capture(label);
      await evaluate(() => { document.querySelector("#settings-backup-button").click(); window.scrollTo(0, 0); });
      const backup = await evaluate(() => {
        const panel = document.querySelector("#settings-backup-panel");
        const buttons = [...panel.querySelectorAll("button")];
        return {
          visible: !panel.hidden,
          labels: buttons.map(button => button.textContent),
          usable: buttons.every(button => {
            const rect = button.getBoundingClientRect();
            return rect.height >= 44 && rect.left >= 0 && rect.right <= innerWidth;
          }),
          noOverflow: panel.scrollWidth <= panel.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth,
        };
      });
      assert.deepEqual(backup, { visible:true, labels:["Back Up My Data","Restore From Backup"], usable:true, noOverflow:true });
      await capture("backup-" + label);
      await evaluate(() => document.querySelector("#settings-account-button").click());
      console.log(`Verified ${label} at ${width} CSS px`);
    }
    await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 980, deviceScaleFactor: 1, mobile: false });
    const screenshotSections = [
      ["backup", "phone-backup"], ["dictionary", "phone-dictionary"],
      ["pronunciation", "phone-pronunciation"], ["pronunciation", "phone-collapsed"],
    ];
    for (const [key, name] of screenshotSections) {
      await evaluate(Function(`document.querySelector('#settings-${key}-button').click(); window.scrollTo(0,0);`));
      const expanded = await evaluate(() => [...document.querySelectorAll(".settings-toggle[aria-expanded=true]")].map(button => button.id));
      assert.deepEqual(expanded, name === "phone-collapsed" ? [] : [`settings-${key}-button`]);
      if (key === "dictionary")
        assert.equal(await evaluate(() => document.querySelector("#settingsDictionaryPending").textContent), "3 pending");
      if (name === "phone-collapsed")
        assert.ok(await evaluate(() => document.querySelector("#settings-pronunciation-button").getBoundingClientRect().bottom <
          document.querySelector("nav").getBoundingClientRect().top));
      await capture(name);
    }
    await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 960, deviceScaleFactor: 1, mobile: false });
    await evaluate(() => document.querySelector("#settings-account-button").focus());
    await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
    await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
    assert.equal(await evaluate(() => document.activeElement.id), "settings-backup-button");
    await evaluate(() => document.querySelector("#settings-account-button").focus());
    await send("Input.dispatchKeyEvent", { type: "keyDown", key: " ", code: "Space", text: " ", windowsVirtualKeyCode: 32 });
    await send("Input.dispatchKeyEvent", { type: "keyUp", key: " ", code: "Space", windowsVirtualKeyCode: 32 });
    assert.equal(await evaluate(() => document.querySelector("#settings-account-button").getAttribute("aria-expanded")), "true");
    await evaluate(() => document.querySelector("#dictionaryRemember").focus());
    await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
    await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
    assert.equal(await evaluate(() => document.activeElement.getAttribute("aria-label")), "Sign in with Google");
    assert.equal(await evaluate(() => getComputedStyle(document.activeElement).outlineWidth), "2px");
    await evaluate(() => {
      const form = document.querySelector("#dictionarySignIn");
      form.elements.email.value = "learner@example.test";
      form.elements.password.value = "synthetic-invalid";
      form.requestSubmit();
    });
    await poll(() => evaluate(() => document.querySelector("#dictionarySignIn [role=status]").textContent.includes("Check your account details")));
    await capture("desktop-validation");
    await evaluate(() => document.querySelector(".dictionary-google").click());
    await poll(() => evaluate(() => document.querySelector("#dictionaryAccount")?.textContent.includes("does not have Mandarin membership")));
    assert.equal(await evaluate(() => location.search + location.hash), "");
    assert.deepEqual(calls, ["password", "authorize", "pkce", "account"]);
    await capture("desktop-unenrolled");
    membership = "invited";
    await evaluate(() => [...document.querySelectorAll("#dictionaryAccount button")].find(button => button.textContent === "Check membership").click());
    await poll(() => evaluate(() => document.querySelector("#dictionaryAccount")?.textContent.includes("You have an invitation")));
    await capture("desktop-invited");
    await evaluate(() => [...document.querySelectorAll("#dictionaryAccount button")].find(button => button.textContent === "Accept invitation").click());
    await poll(() => evaluate(() => document.querySelector("#dictionaryAccount")?.textContent.includes("Mandarin membership is active")));
    await capture("desktop-enrolled");
    assert.deepEqual(calls, ["password", "authorize", "pkce", "account", "account", "enroll"]);
    assert.equal(await evaluate(() => document.querySelector("#settings-account-label").textContent), "My account");
    assert.equal(await evaluate(() => localStorage.getItem("mandarinAppV2")), originalData);
    await evaluate(() => document.querySelector("#settingsBack").click());
    assert.equal(await evaluate(() => document.querySelector("#app").hidden), false);
    assert.equal(await evaluate(() => document.activeElement.id), "appSettings");
    await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 980, deviceScaleFactor: 1, mobile: false });
    await evaluate(() => document.querySelector('nav [data-tab="capture"]').click());
    assert.deepEqual(await evaluate(() => ({
      controls: ["capOpen", "capManual", "capFile"].every(id => Boolean(document.getElementById(id))),
      duplicate: /Backup and recovery|Restore From Backup/.test(document.querySelector("#app").textContent),
      diagnostics: !document.querySelector("#capDiagnostics").classList.contains("hidden"),
    })), { controls:true, duplicate:false, diagnostics:true });
    // Capture the learner presentation after checking loopback diagnostics separately.
    await evaluate(() => document.querySelector("#capDiagnostics").classList.add("hidden"));
    assert.equal(await evaluate(() => document.querySelector(".capture-feedback").getBoundingClientRect().height), 0);
    await capture("capture-phone");
    console.log("Verified keyboard focus, password error, simulated Google PKCE return, callback cleanup, and no queue network operation.");
  } finally {
    socket?.close();
    browser.kill();
    server.closeAllConnections();
    server.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
