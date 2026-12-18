const {test}=require('node:test');const assert=require('node:assert/strict');const {JSDOM}=require('jsdom');const {IDBFactory}=require('fake-indexeddb');const fs=require('node:fs');const path=require('node:path');
const vm=require('node:vm');
const dir=path.join(__dirname,'..');const tick=()=>new Promise(r=>setTimeout(r,30));
function app(storage,openCapture=true,url="https://capture.test/",configure,accountCallback="",hostedQueue=false){
 const html=fs.readFileSync(path.join(dir,'index.html'),'utf8').replace(/<script[^>]*src=[^>]*><\/script>/g,'')
   .replace('const dictionaryAccountCallback="";','const dictionaryAccountCallback='+JSON.stringify(accountCallback)+';')
   .replace('const dictionaryRegistrationEnabled=false;','const dictionaryRegistrationEnabled='+Boolean(accountCallback)+';')
   .replace('const dictionaryHostedQueueEnabled=false;','const dictionaryHostedQueueEnabled='+hostedQueue+';');
 const dom=new JSDOM(html,{url,runScripts:'outside-only',pretendToBeVisual:true});const w=dom.window;
 w.indexedDB=new IDBFactory();w.confirm=()=>true;w.prompt=()=>null;w.fetch=async()=>({ok:false});w.HTMLElement.prototype.scrollIntoView=()=>{};w.URL.createObjectURL=()=>`blob:test-${Math.random()}`;w.URL.revokeObjectURL=()=>{};
 if(storage)w.localStorage.setItem('mandarinAppV2',JSON.stringify(storage));
 const context=dom.getInternalVMContext();const run=code=>vm.runInContext(code,context);
 for(const file of ['capture-core.js','admin/core.js','learning-stats.js','stats-dashboard.js','help-guide.js','shared-lessons.js','dictionary-auth.js','dictionary-submission.js','dictionary-settings.js'])run(fs.readFileSync(path.join(dir,file),'utf8'));
 configure?.(w,run);
 run(html.match(/<script>([\s\S]*?)<\/script>/)[1]);run(fs.readFileSync(path.join(dir,'capture.js'),'utf8'));run(fs.readFileSync(path.join(dir,'palaces.js'),'utf8'));if(openCapture)run("select('capture')");
 run(`const testUUID=(group,index)=>'00000000-0000-4000-8000-'+group+String(index).padStart(11,'0');
 const testCatalog={lessons:courseLessons.map((lesson,index)=>({
  id:testUUID('1',index+1),title:lesson.title,sort_order:index+1,published_at:'2026-01-01T00:00:00Z',
  members:lesson.items.map((id,i)=>{const e=courseEntries[Number(id.slice(1))];const wordId=testUUID('2',Number(id.slice(1)));return {entry_id:wordId,position:i+1,word:{id:wordId,hanzi:e.simplified,pinyin:e.pinyin,meaning_en:e.meaning,entry_type:e.type}};})
 }))};
 setSharedCatalog(testCatalog); sharedFetchedAt=Date.now();`);
 return {dom,w,$:id=>w.document.getElementById(id),run};
}
const manual=(a,text)=>{a.$('capManual').click();a.$('capText').value=text;a.$('capText').dispatchEvent(new a.w.Event('input'));a.$('capConfirm').click();};

const hostedOrigin = "https://adedou2004-netizen.github.io";
const authStorageKey = "myCelloVocabularyAuthV1";
const learnerA = "10000000-0000-4000-8000-000000000001";
const learnerB = "10000000-0000-4000-8000-000000000002";
const centralWord = "20000000-0000-4000-8000-000000000001";
const receiptId = "30000000-0000-4000-8000-000000000001";

function learnerFixture() {
  return {
    entries:[{id:"known-local",simplified:"竹",pinyin:"zhú",meaning:"bamboo",pronunciationHint:"fixture hint"}],
    lessons:[{id:"private",title:"Fixture lesson",kind:"book",items:["known-local"],draft:true}],
    examples:[{entryId:"known-local",surface:"fixture example"}],
    palace:{pin:{entryId:"known-local",note:"fixture pin"}}, reviews:{"known-local":{next:105}},
    lessonPractice:{"known-local":{passes:2}},
  };
}

test("personal lesson covers can be added, replaced and removed without changing learning history", async () => {
  const base = learnerFixture();
  const configure = w => { w.Image.prototype.decode = async () => {}; w.Blob = Blob; };
  const a = app(base, false, hostedOrigin, configure);
  const windows = [a];
  const requests = [];
  a.w.fetch = async (...args) => { requests.push(args); return { ok: false }; };
  const snapshot = () => JSON.parse(a.w.localStorage.getItem("mandarinAppV2"));
  async function pick(current, data, type = "image/png") {
    const input = current.$("personalCoverFile");
    Object.defineProperty(input, "files", { configurable: true, value: [new current.w.File([data], "cover.png", { type })] });
    await input.onchange({ target: input });
  }
  try {
    a.run('select("lessons")');
    a.w.document.querySelector('[data-edit-cover="private"]').click();
    assert.equal(a.w.document.activeElement.id, "personalCoverFile");
    assert.equal(a.$("saveLessonEditor").disabled, true);
    await pick(a, "first photo");
    const first = "data:image/png;base64," + Buffer.from("first photo").toString("base64");
    assert.equal(a.$("personalCoverPreview").querySelector("img").src, first);
    await pick(a, "bad photo", "image/svg+xml");
    assert.match(a.$("personalCoverError").textContent, /JPEG, PNG, or WebP/);
    assert.equal(a.$("personalCoverPreview").querySelector("img").src, first);
    a.$("saveLessonEditor").click();
    assert.equal(a.w.document.querySelector(".lesson-detail img").src, first);
    assert.equal(snapshot().lessons[0].cover, first);

    let backupFile;
    a.w.URL.createObjectURL = blob => { backupFile = blob; return "blob:backup"; };
    a.w.HTMLAnchorElement.prototype.click = () => {};
    a.run("captureExport()");
    const backup = await backupFile.text();
    const restored = app(base, false, hostedOrigin, configure);
    windows.push(restored);
    restored.w.backupWithCover = { text: async () => backup };
    await restored.run("captureImport(backupWithCover)");
    restored.run('select("lessons")');
    assert.equal(restored.w.document.querySelector(".lesson-open img").src, first);

    a.w.document.querySelector('[data-edit-cover="private"]').click();
    await pick(a, "replacement", "image/jpeg");
    const replacement = "data:image/jpeg;base64," + Buffer.from("replacement").toString("base64");
    a.$("saveLessonEditor").click();
    assert.equal(snapshot().lessons[0].cover, replacement);
    a.w.document.querySelector('[data-edit-cover="private"]').click();
    a.$("removePersonalCover").click();
    a.$("newLessonCancel").click();
    assert.equal(snapshot().lessons[0].cover, replacement);
    a.w.document.querySelector('[data-edit-cover="private"]').click();
    a.$("removePersonalCover").click();
    a.$("saveLessonEditor").click();
    assert.equal(a.w.document.querySelector(".lesson-detail img"), null);
    const saved = snapshot();
    assert.deepEqual(saved.lessons, base.lessons);
    for (const field of ["entries", "examples", "reviews", "lessonPractice", "palace"])
      assert.deepEqual(saved[field], base[field]);

    a.$("backLessons").click();
    a.$("newLesson").click();
    a.$("newLessonName").value = "New cover draft";
    await pick(a, "first photo");
    a.$("saveLessonEditor").click();
    assert.equal(snapshot().lessons.find(lesson => lesson.title === "New cover draft").cover, first);
    assert.deepEqual(requests, []);
  } finally {
    for (const current of windows) current.dom.window.close();
  }
});

test("hosted lessons show only validated signed covers and keep lessons usable if covers fail", async () => {
  const a = app(learnerFixture(), false, hostedOrigin);
  try {
    const catalog = JSON.parse(a.run("JSON.stringify(testCatalog)"));
    const [first, second] = catalog.lessons;
    first.cover_url = "https://invalid.example/rpc-image.png";
    const signed = a.run('SUPABASE_URL + "/storage/v1/object/sign/man_lesson_covers/cover.png?token=fixture"');
    let signerAttempts = 0;
    a.w.fetch = async (url, options) => {
      if (url.endsWith("get_man_published_lesson_catalog")) return Response.json(catalog);
      assert.match(url, /\/functions\/v1\/lesson-covers$/);
      assert.equal(options.cache, "no-store");
      signerAttempts++;
      return signerAttempts === 1 ? Response.json({ covers: [
        { lessonId: first.id, url: signed },
        { lessonId: second.id, url: "https://invalid.example/cover.png?token=foreign" },
        { lessonId: "unknown", url: signed },
      ] }) : Response.json({}, { status: 502 });
    };
    a.run('sharedFetchedAt=0; select("lessons","included")');
    await a.run("refreshSharedLessons(true)");
    await tick();
    const card = id => a.w.document.querySelector(`[data-lesson="${id}"]`);
    assert.equal(card(first.id).querySelector("img").src, signed);
    assert.equal(card(second.id).querySelector("img"), null);
    const cache = a.run("localStorage.getItem(sharedCacheKey)");
    assert.doesNotMatch(cache, /token=|rpc-image/);
    card(first.id).click();
    const image = a.w.document.querySelector(".lesson-detail img");
    assert.equal(image.src, signed);
    image.dispatchEvent(new a.w.Event("error"));
    assert.equal(a.w.document.querySelector(".lesson-detail img"), null);
    assert.ok(a.$("startPractice"));
    a.$("backLessons").click();
    await a.run("refreshSharedLessons(true)");
    await tick();
    assert.equal(signerAttempts, 2);
    assert.ok(card(first.id));
    assert.equal(card(first.id).querySelector("img"), null);
  } finally { a.dom.window.close(); }
});

test("Hear records one result per question, keeps review intact, and Stats and recovery read actual events", async () => {
  const base = learnerFixture();
  base.entries.push({id:"long",simplified:"明天下午一起去图书馆",pinyin:"míngtiān xiàwǔ yìqǐ qù túshūguǎn",meaning:"Go to the library tomorrow afternoon",type:"expression"});
  require("../dictionary-submission.js").enqueue(base,base.entries[0],"lookup");
  base.sharedLessonSessions = { course: { order: ["known-local"], index: 0 } };
  const a = app(base, false);
  let restored;
  try {
    const chooseMode = mode => a.w.document.querySelector(`[data-mode="${mode}"]`).click();
    a.run('Math.random=()=>0; select("quiz")');
    let playbackWorks = false, spoken;
    a.w.SpeechSynthesisUtterance = class { constructor(text) { this.text=text; } };
    a.w.speechSynthesis = { cancel(){},speak(voice){ spoken=voice.text; if(playbackWorks) voice.onstart(); else voice.onerror(); } };
    const tile = text => [...a.w.document.querySelectorAll('[data-choice]')].find(button=>button.textContent===text);
    const correct = tile("竹"), wrong = tile("明天下午一起去图书馆");
    assert.ok(correct && wrong);
    for (const button of [correct, wrong]) {
      assert.match(button.textContent,/^\p{Script=Han}+$/u);
      assert.equal(button.getAttribute("aria-label"),null);
      assert.equal(button.title,"");
    }
    assert.equal(a.$("app").textContent.includes("zhú"),false);
    assert.equal(a.$("app").textContent.includes("bamboo"),false);
    assert.ok(a.$("nextQuiz").disabled);
    a.$("play").click();
    assert.match(a.$("quizMsg").textContent,/Audio could not play/);
    correct.click();
    assert.equal(a.run("db.learningActivity"),undefined);
    playbackWorks = true;
    a.$("play").click();
    assert.equal(spoken,"竹");
    wrong.click();
    assert.match(a.$("quizMsg").textContent,/Incorrect.*竹.*zhú.*bamboo/);
    correct.onclick();
    a.$("play").click();
    assert.equal(a.run("db.learningActivity.events.length"),1);
    a.$("nextQuiz").click();
    a.$("play").click();
    tile("竹").click();
    assert.match(a.$("quizMsg").textContent,/Correct.*zhú/);
    chooseMode("stats");
    assert.equal(a.$("statsDashboard").querySelectorAll("section").length,7);
    assert.equal(a.$("statsDashboard").querySelectorAll("details[open]").length,0);
    assert.match(a.$("stats-performance").textContent,/50%.*1 correct · 1 incorrect · 2 graded/s);
    assert.match(a.$("stats-progress").textContent,/Listening goal.*1 of 200/s);
    a.$("editStatsGoal").click();
    a.$("statsGoal").value="250";
    a.$("statsGoalForm").dispatchEvent(new a.w.Event("submit",{cancelable:true}));
    assert.match(a.$("statsGoalStatus").textContent,/saved/);
    chooseMode("speak");
    assert.ok(a.$("speakCheck"));
    let microphoneDenied=true, stopped=0;
    const stream={getTracks:()=>[{stop:()=>stopped++}]};
    a.w.navigator.mediaDevices={getUserMedia:async()=>{
      if(microphoneDenied)throw new a.w.DOMException("Permission denied","NotAllowedError");
      return stream;
    }};
    a.w.MediaRecorder=class {
      static isTypeSupported(){return true;}
      start(){this.state="recording";}
      stop(){
        this.state="inactive";
        this.ondataavailable({data:new a.w.Blob(["fixture audio"])});
        this.onstop();
      }
    };
    a.w.Audio=class { pause(){} };
    await a.$("speakCheck").onclick();
    assert.match(a.$("quizMsg").textContent,/permission denied/);
    assert.equal(a.run("db.learningActivity.events.length"),2);
    microphoneDenied=false;
    await a.$("speakCheck").onclick();
    a.$("stopSpeak").click();
    assert.match(a.$("quizMsg").textContent,/Recording captured/);
    assert.equal(a.$("playMySpeech").disabled,false);
    assert.equal(stopped,1);
    let writer, animated=0;
    a.w.HanziWriter={create:()=>({quiz: options=>{writer=options;},cancelQuiz(){},animateCharacter(options){animated++;options.onComplete();}})};
    chooseMode("draw");
    a.$("watch").click();
    writer.onComplete();
    writer.onComplete();
    assert.equal(animated,1);
    assert.match(a.$("quizMsg").textContent,/Correct stroke order/);
    const saved = JSON.parse(a.w.localStorage.getItem("mandarinAppV2"));
    assert.deepEqual(saved.learningActivity.events.map(({context, skill, outcome})=>[context,skill,outcome]),
      [["quiz","hear","incorrect"],["quiz","hear","correct"],["quiz","speak","ungraded"],["quiz","draw","correct"]]);
    for (const field of ["entries","reviews","lessonPractice","lessons","examples","palace","sharedLessonSessions","dictionarySubmissions"])
      assert.deepEqual(saved[field],base[field]);

    a.w.Blob=Blob;
    let exported;
    a.w.URL.createObjectURL=blob=>{exported=blob;return "blob:fixture";};
    a.w.HTMLAnchorElement.prototype.click=()=>{};
    a.run("captureExport()");
    const backup=JSON.parse(await exported.text());
    assert.deepEqual(backup.database,saved);
    restored=app(saved,false);
    restored.run('select("quiz");document.querySelector(\'[data-mode="stats"]\').click()');
    assert.match(restored.$("stats-performance").textContent,/1 correct · 1 incorrect · 2 graded/);
    backup.database.learningActivity.events.push(saved.learningActivity.events[0]);
    restored.w.backupFixture={text:async()=>JSON.stringify(backup)};
    await restored.run("captureImport(backupFixture)");
    assert.deepEqual(JSON.parse(restored.w.localStorage.getItem("mandarinAppV2")),saved);
    assert.deepEqual(JSON.parse(restored.w.localStorage.getItem("mandarinAppV2-before-restore")),saved);
  } finally { a.dom.window.close(); restored?.dom.window.close(); }
});

function mockHostedDictionary(appOrigin = hostedOrigin, { readOnly = false } = {}) {
  const { vocabularyIntake } = require("../supabase/functions/vocabulary-intake/handler.mjs");
  const requests = [], stageWrites = [], submissions = new Map();
  const token = id => id === learnerA ? "fixture.access.first" : "fixture.access.second";
  const mock = { requests, stageWrites, submissions, loseNextSubmission:false, rejectRefresh:false };
  const owner = "40000000-0000-4000-8000-000000000001";
  const handler = vocabularyIntake({
    projectUrl:"https://mock.supabase.test",publishableKey:"fixture-public",secretKey:"fixture-secret",
    intakeEnabled:!readOnly,statusEnabled:readOnly,
    hostedOrigins:[appOrigin],accountOrigin:appOrigin,pilotSubject:appOrigin===hostedOrigin?undefined:learnerA,
    request:async (url, options) => {
      const route = new URL(url).pathname;
      if (route === "/auth/v1/user") {
        const id = [learnerA, learnerB].find(user => options.headers.Authorization === "Bearer " + token(user));
        return id ? Response.json({id,role:"authenticated",email_confirmed_at:"2026-12-08"}) : new Response(null,{status:401});
      }
      if (route === "/rest/v1/rpc/get_man_intake_owner")
        return Response.json(JSON.parse(options.body).p_auth_user_id === learnerA ? owner : null);
      if (route === "/rest/v1/rpc/get_man_account_status") return Response.json("enrolled");
      if (route === "/rest/v1/man_entries")
        return Response.json([{id:centralWord,user_id:owner,hanzi:"竹",pinyin:"zhú",meaning_en:"bamboo",entry_type:"character"}]);
      if (route === "/rest/v1/man_vocabulary_submissions") return Response.json([{id:receiptId,status:mock.decided?"rejected":"pending"}]);
      assert.equal(route, "/rest/v1/rpc/stage_man_learner_vocabulary");
      const word = JSON.parse(options.body);
      stageWrites.push(word);
      // Stand in for the deployed RPC's unique submission key and conflict return.
      const signature = JSON.stringify([word.p_owner_id,word.p_identity_hanzi,word.p_reading,word.p_word.meaning_en.toLowerCase()]);
      if (!submissions.has(signature)) submissions.set(signature, receiptId);
      return Response.json(submissions.get(signature));
    },
  });
  mock.fetch = async (url, options) => {
    const path = new URL(url, hostedOrigin).pathname;
    if (path === "/auth/v1/token") {
      const body = JSON.parse(options.body);
      if (body.refresh_token && mock.rejectRefresh) return new Response(null,{status:400});
      const id = body.email === "second@example.test" ? learnerB : learnerA;
      return Response.json({user:{id,email:body.email},access_token:token(id),refresh_token:"fixture-refresh",expires_in:900});
    }
    if (path === "/auth/v1/logout") return new Response(null,{status:204});
    if (path !== "/functions/v1/vocabulary-intake") return new Response(null,{status:404});
    const body = JSON.parse(options.body);
    requests.push(body);
    const response = await handler(new Request(url,{method:"POST",headers:{...options.headers,Origin:appOrigin},body:options.body}));
    if (body.mode === "new" && mock.loseNextSubmission) {
      mock.loseNextSubmission = false;
      throw Error("fixture connection interrupted after staging");
    }
    return response;
  };
  return mock;
}

function hostedApp(data, mock, {allowClaim = false, session} = {}) {
  return app(data,false,hostedOrigin,(w,run) => {
    w.fetch = mock.fetch;
    w.HTMLDialogElement.prototype.showModal=function(){this.open=true};
    w.HTMLDialogElement.prototype.close=function(){this.open=false};
    if (session) w.sessionStorage.setItem(authStorageKey,session);
    if (allowClaim) run(`{
      const create = DictionarySubmission.create;
      DictionarySubmission.create = options => create({...options, allowClaim:true});
    }`);
  },"",allowClaim || Boolean(session));
}

async function signInFixture(a, email = "first@example.test") {
  const form = a.$("dictionarySignIn");
  form.elements.email.value = email;
  form.elements.password.value = "fixture-password";
  await form.onsubmit({preventDefault(){}});
}

async function until(check, description) {
  for (let attempt = 0; attempt < 50; attempt++) {
    if (check()) return;
    await tick();
  }
  assert.fail(description);
}

test("dedicated read-only builds show the queue and refresh only owned receipts without claiming or sending jobs", async () => {
  const origin = "https://mandarin-pilot.test";
  const mock = mockHostedDictionary(origin, {readOnly:true});
  const saved = learnerFixture();
  require("../dictionary-submission.js").enqueue(saved, saved.entries[0], "lookup");
  const receipt = receiptId + "." + require("node:crypto").createHmac("sha256", "fixture-secret")
    .update(`dictionary-submission:${learnerA}:${receiptId}`).digest("hex");
  saved.entries.push({id:"flower",simplified:"花店",pinyin:"huādiàn",meaning:"flower shop",type:"expression",
    dictionarySubmissionId:receiptId,dictionaryReceipt:receipt,dictionaryReceiptOwner:learnerA,dictionaryResolution:{status:"pending"}},
  {id:"old",simplified:"站",dictionarySubmissionId:centralWord,dictionaryReceipt:"legacy-receipt",dictionaryResolution:{status:"pending"}});
  const a = app(saved,false,origin,w=>{w.fetch=mock.fetch;},origin+"/");
  try {
    a.$("appSettings").click();
    a.$("settings-dictionary-button").click();
    assert.match(a.$("dictionaryDeviceJobs").textContent,/bamboo.*Lookup/s);
    assert.match(a.$("dictionarySynchronized").textContent,/2 pending verification/);
    assert.equal(a.$("refreshDictionaryDecisions").disabled,true);
    await signInFixture(a);
    const refresh = a.$("refreshDictionaryDecisions");
    assert.equal(refresh.hidden,false);
    assert.equal(refresh.disabled,false);
    assert.equal(a.$("processDictionarySelection").hidden,true);
    assert.equal(a.$("linkDictionaryDevice").hidden,true);
    assert.equal(a.$("dictionaryDeviceJobs").querySelectorAll("input").length,0);
    await refresh.onclick();
    assert.match(a.$("dictionaryQueueFeedback").textContent,/No new decisions/);
    assert.deepEqual(mock.requests.filter(body=>body.mode!=="account"),[{mode:"status",receipts:[receipt]}]);
    assert.deepEqual(JSON.parse(a.w.localStorage.getItem("mandarinAppV2")),saved);
    for (const [mode, options] of [["scan",{words:[]}],["new",{words:[]}],["enroll",{confirm:true}]]) {
      const response = await mock.fetch(origin+"/functions/v1/vocabulary-intake",{
        headers:{Authorization:"Bearer fixture.access.first","Content-Type":"application/json"},
        body:JSON.stringify({mode,...options}),
      });
      assert.equal(response.status,403);
    }
    assert.equal(mock.stageWrites.length,0);
  } finally { a.dom.window.close(); }
});

test("dedicated pilot previews and links locally and processes only explicitly selected words", async () => {
  const origin = "https://mandarin-pilot.test";
  const mock = mockHostedDictionary(origin);
  const saved = learnerFixture();
  saved.lessons[0].draft=false;
  saved.entries.push({id:"new-word",simplified:"纸伞",pinyin:"zhǐsǎn",meaning:"paper umbrella"},
    {id:"old-job",simplified:"猫",pinyin:"māo",meaning:"cat"},
    {id:"legacy-receipt",simplified:"字",dictionaryReceipt:"private-legacy-receipt",dictionaryResolution:{status:"pending"}});
  const worker = require("../dictionary-submission.js");
  worker.enqueue(saved,saved.entries[0],"lookup");
  worker.enqueue(saved,saved.entries[1],"new");
  worker.enqueue(saved,saved.entries[2],"historical");
  const open = (data,session) => app(data,false,origin,w=>{
    w.fetch=mock.fetch;
    if(session)w.sessionStorage.setItem(authStorageKey,session);
  },origin+"/",true);
  const a = open(saved);
  let reloaded;
  const vocabRequests = () => mock.requests.filter(body => body.mode !== "account");
  try {
    const signedOut = a.w.localStorage.getItem("mandarinAppV2");
    a.run('select("today")');
    a.$("startReview").click();
    assert.match(a.$("app").querySelector(".glyph").textContent,/竹/);
    a.run('select("lessons");openLesson("private")');
    a.$("startPractice").click();
    assert.match(a.$("app").querySelector(".glyph").textContent,/竹/);
    a.run('select("library")');
    assert.match(a.$("app").textContent,/bamboo/);
    a.run('select("quiz");document.querySelector(\'[data-mode="stats"]\').click()');
    assert.ok(a.$("stats-vocabulary"));
    a.$("appSettings").click();
    assert.equal(a.w.document.querySelector(".dictionary-google"),null);
    a.$("settings-dictionary-button").click();
    assert.match(a.$("dictionaryDeviceJobs").textContent,/bamboo.*paper umbrella.*Older bulk job/s);
    assert.match(a.$("dictionaryQueueCounts").textContent,/New submissions: 1 waiting.*Older bulk jobs: 1 waiting/);
    assert.match(a.$("dictionaryDeviceReceiptList").textContent,/original source/);
    assert.deepEqual(vocabRequests(),[]);
    assert.equal(a.w.localStorage.getItem("mandarinAppV2"),signedOut);

    await signInFixture(a);
    assert.equal(a.$("linkDictionaryDevice").hidden,false);
    const confirm = a.w.confirm;
    a.w.confirm=()=>false;
    await a.$("linkDictionaryDevice").onclick();
    assert.equal(a.w.localStorage.getItem("mandarinAppV2"),signedOut);
    a.w.confirm=confirm;
    await a.$("linkDictionaryDevice").onclick();
    assert.deepEqual(JSON.parse(a.w.localStorage.getItem("mandarinAppV2")),{...saved,dictionarySyncOwner:learnerA});
    a.w.dispatchEvent(new a.w.Event("online"));
    a.w.dispatchEvent(new a.w.Event("focus"));
    assert.deepEqual(vocabRequests(),[]);
    assert.equal(a.$("dictionaryDeviceJobs").querySelectorAll("input").length,2);

    const selectWord=(view,id)=>view.$("dictionaryDeviceJobs").querySelector(`input[value="${id}"]`).click();
    selectWord(a,"known-local");
    await a.$("processDictionarySelection").onclick();
    await until(()=>a.run("entry('known-local').centralDictionaryId")===centralWord,"lookup was not linked");
    assert.deepEqual(vocabRequests().map(body=>body.mode),["scan"]);
    assert.equal(mock.stageWrites.length,0);
    const savedAfterLookup=JSON.parse(a.w.localStorage.getItem("mandarinAppV2"));
    assert.equal(savedAfterLookup.dictionarySubmissions.length,2);

    reloaded=open(savedAfterLookup,a.w.sessionStorage.getItem(authStorageKey));
    reloaded.$("appSettings").click();
    reloaded.$("settings-dictionary-button").click();
    await tick();
    assert.equal(reloaded.$("processDictionarySelection").disabled,true);
    assert.deepEqual(vocabRequests().map(body=>body.mode),["scan"]);
    selectWord(reloaded,"new-word");
    await reloaded.$("processDictionarySelection").onclick();
    await until(()=>reloaded.run("entry('new-word').dictionaryResolution?.status")==="pending","submission was not staged");
    assert.deepEqual(vocabRequests().map(body=>body.mode),["scan","new"]);
    assert.equal(mock.submissions.size,1);
    const snapshot=JSON.parse(reloaded.w.localStorage.getItem("mandarinAppV2"));
    for (const key of ["reviews","lessonPractice","examples","lessons","palace"]) assert.deepEqual(snapshot[key],saved[key]);
    assert.equal(snapshot.entries.find(entry=>entry.id==="known-local").pronunciationHint,"fixture hint");
    assert.equal(snapshot.dictionarySubmissions[0].mode,"historical");

    reloaded.run(`const testingReceipt=JSON.parse(JSON.stringify(db));
      testingReceipt.entries.push({id:"incompatible",simplified:"门",dictionaryReceiptOwner:${JSON.stringify(learnerA)},
        dictionaryReceipt:"invalid-legacy-receipt",dictionaryResolution:{status:"pending"}});
      captureCommit(testingReceipt);`);
    mock.decided=true;
    await reloaded.$("refreshDictionaryDecisions").onclick();
    assert.equal(reloaded.run("entry('new-word').dictionaryResolution.status"),"rejected");
    assert.equal(reloaded.run("entry('incompatible').dictionaryReceiptHold"),"invalid-receipt");
    assert.equal(reloaded.run("entry('incompatible').dictionaryReceipt"),"invalid-legacy-receipt");
    assert.doesNotMatch(JSON.stringify(vocabRequests()),/private-legacy-receipt|fixture hint|fixture pin|fixture example/);
  } finally {a.dom.window.close();reloaded?.dom.window.close();}
});

test("hosted sign-in never claims or drains unlinked browser data", async () => {
  const mock = mockHostedDictionary();
  const a = hostedApp(learnerFixture(), mock);
  try {
    a.run(`DictionarySubmission.enqueue(db,db.entries[0],"lookup"); captureCommit(db)`);
    const snapshot = a.w.localStorage.getItem("mandarinAppV2");
    a.$("appSettings").click();
    assert.match(a.$("dictionaryQueueStatus").textContent,/disabled on this hosted build/);
    await signInFixture(a);
    assert.match(a.$("dictionaryQueueStatus").textContent,/Pending jobs stay in this browser/);
    assert.match(a.$("dictionaryBuild").textContent,/settings-read-only-receipts.*queue-stage2.*auth-recovery/);
    assert.throws(() => a.run("dictionarySubmission.claim()"), /cannot be linked/);
    await tick();
    assert.deepEqual(mock.requests,[]);
    assert.equal(a.w.localStorage.getItem("mandarinAppV2"),snapshot);
  } finally { a.dom.window.close(); }
});

test("Settings preserves the current learning view and resets its accordion on each entry", () => {
  const a = app(learnerFixture(), false);
  try {
    a.run('select("lessons"); openLesson("private")');
    const lessonContent = a.$("app").firstElementChild;
    const panels = ["account", "backup", "dictionary", "pronunciation"];
    const toggle = key => a.$(`settings-${key}-button`).click();
    const assertOpen = key => {
      for (const panel of panels) {
        const button = a.$(`settings-${panel}-button`);
        const content = a.$(button.getAttribute("aria-controls"));
        assert.equal(button.getAttribute("aria-expanded"), String(panel === key));
        assert.equal(content.hidden, panel !== key);
      }
    };
    a.$("appSettings").click();
    assert.equal(a.$("settingsTitle").textContent, "Settings");
    assert.equal(a.$("appInfo").open, false);
    assert.equal(a.$("app").hidden, true);
    assert.equal(a.$("appSettings").disabled, true);
    assert.equal(a.w.document.activeElement, a.$("settingsTitle"));
    assertOpen("account");
    for (const first of panels) for (const second of panels) {
      if (first === second) continue;
      if (a.$(`settings-${first}-button`).getAttribute("aria-expanded") === "false") toggle(first);
      toggle(second);
      assertOpen(second);
    }
    toggle("dictionary");
    assertOpen(null);
    a.$("settingsBack").click();
    assert.equal(a.$("settingsPage").hidden, true);
    assert.equal(a.$("app").firstElementChild, lessonContent);
    assert.equal(a.run("activeLesson.id"), "private");
    assert.equal(a.w.document.activeElement, a.$("appSettings"));
    a.$("appSettings").click();
    assertOpen("account");
    a.w.document.querySelector('nav [data-tab="library"]').click();
    assert.equal(a.$("settingsPage").hidden, true);
    assert.equal(a.run("tab"), "library");
  } finally { a.dom.window.close(); }
});

test("Settings keeps unsaved pronunciation edits local and owns the backup controls", () => {
  const a = app(learnerFixture(), false);
  try {
    const original = a.w.localStorage.getItem("mandarinAppV2");
    a.$("appSettings").click();
    a.$("settings-pronunciation-button").click();
    a.$("personalRules").value = "zhú = synthetic clue";
    a.$("settings-dictionary-button").click();
    assert.equal(a.$("settingsDictionaryPending").textContent, "0 pending");
    a.$("settings-pronunciation-button").click();
    assert.equal(a.$("personalRules").value, "zhú = synthetic clue");
    assert.equal(a.w.localStorage.getItem("mandarinAppV2"), original);
    a.$("savePersonalRules").click();
    assert.equal(a.run('personalGeneratedHint({pinyin:"zhù"})'), "synthetic clue");
    assert.equal(a.run('displaySound(entry("known-local"))'), "fixture hint");
    a.$("resetPersonalRules").click();
    assert.equal(a.run("db.personalPronunciationRules"), undefined);
    a.$("settings-backup-button").click();
    assert.equal(a.$("settingsPage").hidden, false);
    assert.equal(a.$("settings-backup-panel").hidden, false);
    assert.ok(a.$("settingsBackupExport"));
    assert.ok(a.$("settingsBackupRestore"));
    assert.equal(a.$("settingsBackupLink"), null);
    a.w.document.querySelector('nav [data-tab="capture"]').click();
    assert.ok(a.$("capOpen"));
    assert.ok(a.$("capManual"));
    assert.ok(a.$("capFile"));
    assert.ok(a.$("capDiagnostics").classList.contains("hidden"));
    assert.doesNotMatch(a.$("app").textContent,/Backup and recovery|Restore From Backup/);
  } finally { a.dom.window.close(); }
});

test("Settings backup round-trips the snapshot, keeps recovery feedback in place, and excludes session tokens", async () => {
  const saved = learnerFixture();
  saved.examples[0].source="Fictional book, page 3";
  saved.examples[0].note="Private test note";
  saved.vocabularyHistory={version:1,points:[{at:1700000000000,saved:1,learned:0}]};
  saved.lessons[0].cover="data:image/png;base64,YQ==";
  saved.learningActivity={version:1,hanziGoal:100,events:[{
    id:"saved-event",at:1700000000000,entryId:"known-local",hanzi:"竹",
    context:"review",skill:"recall",outcome:"correct",method:"self",hint:false
  }]};
  saved.personalPronunciationRules = [{key:"zhu",hint:"fixture rule"}];
  saved.memoryPalaces = [{id:"home",name:"Home",image:"data:image/png;base64,YQ==",pins:[{id:"pin",wordId:"known-local",x:.4,y:.3}]}];
  saved.dictionarySyncOwner = learnerA;
  saved.entries[0].dictionaryReceipt = "fixture-receipt";
  saved.entries[0].dictionaryReceiptOwner = learnerA;
  require("../dictionary-submission.js").enqueue(saved,saved.entries[0],"lookup");
  const a = app(saved, false);
  try {
    a.run('select("lessons"); openLesson("private")');
    a.w.sessionStorage.setItem(authStorageKey, "synthetic-session-token");
    let downloads = 0, exported, prompts = 0, confirmed = false, pickerOpens = 0;
    a.w.Blob = Blob;
    a.w.URL.createObjectURL = blob => { exported = blob; return "blob:fixture"; };
    a.w.HTMLAnchorElement.prototype.click = () => downloads++;
    a.w.confirm = () => { prompts++; return confirmed; };
    const openBackup = () => { a.$("appSettings").click(); a.$("settings-backup-button").click(); };
    openBackup();
    a.$("settingsBack").click();
    openBackup();
    a.$("settings-backup-button").click();
    a.$("settings-backup-button").click();
    a.$("settingsBackupExport").click();
    assert.equal(downloads, 1);
    assert.match(a.$("settingsBackupStatus").textContent,/download started/);
    const exportedText = await exported.text();
    assert.doesNotMatch(exportedText, /synthetic-session-token/);
    const backup = JSON.parse(exportedText);
    assert.equal(backup.format, "myCello-backup");
    assert.equal(backup.version, 1);
    assert.deepEqual(backup.database, saved);

    const picker = a.$("settingsBackupFile");
    picker.click = () => pickerOpens++;
    a.$("settingsBackupRestore").click();
    assert.equal(pickerOpens, 1);
    const current = structuredClone(saved);
    current.lessons[0].title = "Before restore";
    current.personalPronunciationRules = [{key:"zhu",hint:"pre-restore rule"}];
    a.run(`captureCommit(${JSON.stringify(current)})`);
    const choose = async text => {
      Object.defineProperty(picker, "files", { configurable:true, value:text === undefined ? [] : [{text:async () => text}] });
      await picker.onchange();
      assert.equal(a.$("settingsPage").hidden, false);
      assert.equal(a.$("settings-backup-panel").hidden, false);
    };
    await choose(undefined);
    await choose("{ broken");
    assert.match(a.$("settingsBackupStatus").textContent, /was not restored/);
    await choose(JSON.stringify({format:"myCello-backup",version:1,database:{}}));
    assert.match(a.$("settingsBackupStatus").textContent, /was not restored/);
    assert.equal(prompts, 0);
    await choose(exportedText);
    assert.match(a.$("settingsBackupStatus").textContent, /Restore canceled/);
    assert.deepEqual(JSON.parse(a.w.localStorage.getItem("mandarinAppV2")), current);
    assert.equal(a.w.localStorage.getItem("mandarinAppV2-before-restore"), null);
    confirmed = true;
    await choose(exportedText);
    assert.equal(prompts, 2);
    assert.match(a.$("settingsBackupStatus").textContent, /Backup restored/);
    assert.deepEqual(JSON.parse(a.w.localStorage.getItem("mandarinAppV2")), saved);
    assert.deepEqual(JSON.parse(a.w.localStorage.getItem("mandarinAppV2-before-restore")), current);
    assert.equal(a.w.sessionStorage.getItem(authStorageKey), "synthetic-session-token");
    a.$("settingsBack").click();
    assert.equal(a.run("activeLesson.id"), "private");
    assert.equal(a.$("title").textContent, "Fixture lesson");
    assert.equal(a.run("activeLesson === db.lessons[0]"), true);
  } finally { a.dom.window.close(); }
});

test("Settings keeps stable disclosure state and inputs during ordinary account refresh", async () => {
  const a = hostedApp(learnerFixture(), mockHostedDictionary());
  try {
    a.$("appSettings").click();
    const form = a.$("dictionarySignIn");
    form.elements.email.value = "typed@example.test";
    form.elements.password.value = "synthetic draft";
    a.run("dictionaryAccountChanged()");
    assert.equal(a.$("dictionarySignIn"), form);
    assert.equal(form.elements.password.value, "synthetic draft");
    a.$("settings-dictionary-button").click();
    assert.equal(form.elements.password.value, "");
    a.run("dictionaryAccountChanged()");
    assert.equal(a.$("settings-dictionary-button").getAttribute("aria-expanded"), "true");
    await a.run('dictionaryAuth.signIn("first@example.test","fixture-password")');
    assert.equal(a.$("settings-account-label").textContent, "My account");
    assert.equal(a.$("settings-dictionary-button").getAttribute("aria-expanded"), "true");
  } finally { a.dom.window.close(); }
});

test("dedicated account Settings confirms registration and joins without claiming saved vocabulary", async () => {
 const data = learnerFixture();
 require("../dictionary-submission.js").enqueue(data,data.entries[0],"lookup");
 const origin = "https://mycello.example.test/";
 const paths = [];
 const a = app(data,false,origin,(w) => {
   Object.defineProperty(w,"crypto",{value:crypto});
   w.TextEncoder = TextEncoder;
   Object.defineProperty(w.navigator,"locks",{value:{request:(_name,run)=>Promise.resolve().then(run)}});
   w.HTMLDialogElement.prototype.showModal=function(){this.open=true};
   w.fetch=async (address, options) => {
     const path = new URL(address,origin).pathname;
     if (path === "/auth/v1/signup") {
       paths.push("signup");
       return Response.json({});
     }
     if (path === "/auth/v1/token") {
       paths.push("confirm");
       return Response.json({user:{id:learnerA},access_token:"fixture.access.first",refresh_token:"fixture-refresh",expires_in:900});
     }
     if (path === "/functions/v1/vocabulary-intake") {
       const body = JSON.parse(options.body);
       paths.push(body.mode);
       return Response.json(body.mode === "account" ? {membership:"invited",canEnroll:true} : {enrolled:true});
     }
     return new Response(null,{status:404});
   };
 },origin);
 try {
   a.$("appSettings").click();
   assert.ok(a.$("dictionaryRemember"));
   const form = a.$("dictionaryAccount").querySelector("details form");
   form.elements.email.value = "learner@example.test";
   form.elements.newPassword.value = "fixture-password";
   await form.onsubmit({preventDefault(){},submitter:form.querySelector('[value="confirm"]')});
   assert.deepEqual(paths,["signup"]);
   assert.equal(form.elements.newPassword.value,"");
   await a.run('dictionaryAuth.completeEmailFlow("confirm","fixture-code")');
   await tick();
   assert.deepEqual(paths,["signup","confirm","account"]);
   const join = [...a.$("dictionaryAccount").querySelectorAll("button")].find(button => button.textContent === "Accept invitation");
   assert.equal(join.hidden,false);
   await join.onclick();
   assert.deepEqual(paths,["signup","confirm","account","enroll"]);
   assert.equal(a.run("dictionarySubmission.access()"),"unclaimed");
   assert.deepEqual(JSON.parse(a.w.localStorage.getItem("mandarinAppV2")),data);
 } finally { a.dom.window.close(); }
});

test("restored profile keeps 14 linked jobs, receipts, pronunciation and learning data through account lifecycle", async () => {
 const origin = "https://mandarin.example.test/";
 const data = learnerFixture();
 data.personalPronunciationRules = [{key:"zhu",hint:"synthetic pronunciation"}];
 data.memoryPalaces = [{id:"home",name:"Fixture",image:"data:image/png;base64,YQ==",pins:[{id:"pin",wordId:"known-local",x:.4,y:.3}]}];
 data.dictionarySyncOwner = learnerA;
 data.dictionaryReceiptMarker = "fixture";
 for (let index = 0; index < 14; index++) {
   const entry = {id:"pending-"+index,simplified:String.fromCodePoint(0x4e00+index),pinyin:"zhú",meaning:"synthetic "+index,type:"character"};
   data.entries.push(entry);
   require("../dictionary-submission.js").enqueue(data,entry,"new");
 }
 data.entries[0].dictionaryReceipt = "synthetic-receipt";
 data.entries[0].dictionaryReceiptOwner = learnerA;
 data.entries[0].dictionaryResolution = {status:"pending"};
 const requests = [];
 const setup = w => {
   w.HTMLDialogElement.prototype.showModal=function(){this.open=true};
   w.fetch = async (address, options) => {
     const url = new URL(address);
     if (url.pathname.endsWith("/logout")) return new Response(null,{status:204});
     if (url.pathname.endsWith("/token")) {
       const first = JSON.parse(options.body).email.startsWith("first");
       return Response.json({user:{id:first?learnerA:learnerB}, access_token:"synthetic.access",refresh_token:"synthetic-refresh",expires_in:900});
     }
     if (url.pathname.includes("/functions/")) {
       const {mode} = JSON.parse(options.body);
       requests.push(mode);
       assert.ok(["account","enroll"].includes(mode));
       return Response.json(mode === "account" ? {membership:"invited",canEnroll:true} : {enrolled:true});
     }
     return new Response(null,{status:404});
   };
 };
 const init = () => app(data,false,origin,setup,origin);
 const a = init();
 let reload;
 try {
   a.$("appSettings").click();
   assert.equal(a.$("personalRules").value,"zhu = synthetic pronunciation");
   assert.equal(a.run('personalGeneratedHint({pinyin:"zhú"})'),"synthetic pronunciation");
   assert.equal(a.run('displaySound(entry("known-local"))'),"fixture hint");
   await a.run('dictionaryAuth.signIn("first@example.test","synthetic")');
   await tick();
   const accept = [...a.$("dictionaryAccount").querySelectorAll("button")].find(button => button.textContent === "Accept invitation");
   await accept.onclick();
   assert.deepEqual(JSON.parse(a.w.localStorage.getItem("mandarinAppV2")),data);
   reload = app(data,false,origin,w => { setup(w); w.sessionStorage.setItem(authStorageKey,a.w.sessionStorage.getItem(authStorageKey)); },origin);
   assert.equal(reload.run("dictionaryAuth.account().id"),learnerA);
   await a.run("dictionaryAuth.signOut()");
   await a.run('dictionaryAuth.signIn("second@example.test","synthetic")');
   await tick();
   assert.deepEqual(requests,["account","enroll","account"]);
   assert.deepEqual(JSON.parse(a.w.localStorage.getItem("mandarinAppV2")),data);
   assert.deepEqual(JSON.parse(reload.w.localStorage.getItem("mandarinAppV2")),data);
   let backupFile;
   a.w.Blob = Blob;
   a.w.URL.createObjectURL = blob => { backupFile = blob; return "blob:fixture"; };
   a.w.HTMLAnchorElement.prototype.click = () => {};
   a.run("captureExport()");
   const backupText = await backupFile.text();
   assert.equal(JSON.parse(backupText).version,1);
   assert.doesNotMatch(backupText,/synthetic\.access|synthetic-refresh|myCelloVocabularyAuthV1/);
   await reload.run("captureImport({text:async()=>"+JSON.stringify(backupText)+"})");
   assert.deepEqual(JSON.parse(reload.w.localStorage.getItem("mandarinAppV2")),data);
 } finally { a.dom.window.close(); reload?.dom.window.close(); }
});

test("isolated hosted queue preserves offline saves across account changes and retries without duplicate staging", async () => {
  const mock = mockHostedDictionary();
  mock.loseNextSubmission = true;
  const a = hostedApp(learnerFixture(), mock, {allowClaim:true});
  let reloaded;
  try {
    a.run("select('lessons');openLesson('private')");
    a.$("addLessonWords").click();
    manual(a,"竹");
    a.run("captureSetSelection(0,1)");
    a.$("capSave").click();
    await tick();
    manual(a,"紙傘");
    a.run("captureSetSelection(0,2)");
    a.$("capPinyin").value = "zhǐ sǎn";
    a.$("capMeaning").value = "paper umbrella";
    a.$("capTranslation").value = "fixture translation";
    a.$("capNote").value = "fixture note";
    a.$("capSave").click();
    await tick();
    const saved = JSON.parse(a.w.localStorage.getItem("mandarinAppV2"));
    assert.deepEqual(saved.dictionarySubmissions.map(job => job.mode),["lookup","new"]);
    assert.deepEqual(mock.requests,[]);

    a.$("appSettings").click();
    assert.match(a.$("dictionaryQueueCounts").textContent,/Lookups: 1 waiting.*Submissions: 1 waiting/);
    await signInFixture(a);
    assert.deepEqual(mock.requests,[]);
    a.run("dictionarySubmission.claim()");
    await until(() => a.$("dictionaryQueueCounts").textContent.includes("Submissions: 0 waiting · 1 retrying"), "new job should be retrying");
    assert.match(a.$("dictionaryQueueDetails").textContent,/Check the connection or retry/);
    assert.equal(mock.submissions.size,1);
    assert.equal(a.run("entry('known-local').centralDictionaryId"),centralWord);
    assert.equal(mock.requests.filter(body => body.mode === "scan").length,1);

    Object.defineProperty(a.w.navigator,"onLine",{configurable:true,value:false});
    a.w.dispatchEvent(new a.w.Event("offline"));
    assert.match(a.$("dictionaryQueueStatus").textContent,/Offline/);
    a.$("dictionaryAccount").querySelector("button").click();
    assert.match(a.$("dictionaryQueueStatus").textContent,/Signed out/);
    await signInFixture(a,"second@example.test");
    assert.match(a.$("dictionaryQueueStatus").textContent,/paused for this account/);
    assert.throws(() => a.run("dictionarySubmission.claim()"),/cannot be linked/);
    assert.equal(a.run("db.dictionarySubmissions.length"),1);
    Object.defineProperty(a.w.navigator,"onLine",{configurable:true,value:true});
    a.w.dispatchEvent(new a.w.Event("online"));
    await tick();
    assert.equal(mock.requests.filter(body => body.mode === "new").length,1);

    a.$("dictionaryAccount").querySelector("button").click();
    await signInFixture(a);
    a.$("dictionaryQueueDetails").querySelector("button").click();
    await until(() => a.run("db.dictionarySubmissions.length") === 0,"retry should acknowledge the staged word");
    const synchronized = JSON.parse(a.w.localStorage.getItem("mandarinAppV2"));
    assert.match(a.$("dictionarySynchronized").textContent,/1 linked · 1 pending verification/);
    assert.equal(mock.stageWrites.length,2);
    assert.equal(mock.submissions.size,1);
    assert.deepEqual(mock.stageWrites[0],mock.stageWrites[1]);
    assert.deepEqual(Object.keys(mock.stageWrites[0].p_word).sort(),["entry_type","hanzi","meaning_en","pinyin","traditional_hanzi"]);
    assert.doesNotMatch(JSON.stringify(mock.requests),/fixture (hint|example|pin|translation|note|lesson)/i);
    for (const key of ["lessons","reviews","palace","examples","lessonPractice"]) assert.deepEqual(synchronized[key],saved[key]);
    assert.deepEqual(synchronized.entries.map(entry => entry.id),saved.entries.map(entry => entry.id));
    assert.equal(synchronized.entries.find(entry => entry.id === "known-local").pronunciationHint,"fixture hint");
    assert.equal(synchronized.entries.find(entry => entry.dictionaryReceipt).dictionaryReceiptOwner,learnerA);

    const session = a.w.sessionStorage.getItem(authStorageKey);
    a.dom.window.close();
    reloaded = hostedApp(synchronized,mock,{session});
    reloaded.$("appSettings").click();
    assert.match(reloaded.$("dictionaryAccount").textContent,/Signed in/);
    assert.equal(reloaded.run("dictionarySubmission.access()"),"ready");
    assert.equal(reloaded.run("db.dictionarySubmissions.length"),0);
  } finally { reloaded?.dom.window.close(); a.dom.window.close(); }
});

test("refresh rejection updates open Settings and preserves jobs even when session storage is unavailable", async () => {
  const mock = mockHostedDictionary();
  mock.rejectRefresh = true;
  const data = {...learnerFixture(),dictionarySyncOwner:learnerA};
  require("../dictionary-submission.js").enqueue(data,data.entries[0],"lookup");
  const session = JSON.stringify({id:learnerA,email:"first@example.test",access:"fixture.access.first",refresh:"fixture-refresh",expiresAt:0});
  const a = hostedApp(data,mock,{session});
  try {
    a.$("appSettings").click();
    await until(() => a.$("dictionarySignIn"),"refresh rejection should show sign-in");
    assert.match(a.$("dictionaryAccount").textContent,/Sign in again/);
    assert.equal(a.w.sessionStorage.getItem(authStorageKey),null);
    assert.deepEqual(JSON.parse(a.w.localStorage.getItem("mandarinAppV2")),data);
    assert.deepEqual(mock.requests,[]);

    const setItem = a.w.Storage.prototype.setItem;
    a.w.Storage.prototype.setItem = function(key, value) {
      if (key === authStorageKey) throw Error("fixture session storage write failure");
      return setItem.call(this,key,value);
    };
    Object.defineProperty(a.w.navigator,"onLine",{configurable:true,value:false});
    await signInFixture(a);
    assert.match(a.$("dictionaryAccount").textContent,/Session storage is unavailable/);
    a.$("dictionaryAccount").querySelector("button").click();
    assert.ok(a.$("dictionarySignIn"));
    assert.deepEqual(JSON.parse(a.w.localStorage.getItem("mandarinAppV2")),data);
  } finally { a.dom.window.close(); }
});

test('both lesson save paths queue vocabulary locally and Settings previews recovery without submitting', async ()=>{
 const a=app({entries:[],lessons:[{id:'private',title:'Private Lesson',kind:'book',items:[]}],examples:[],palace:{},reviews:{}},false,'http://127.0.0.1:8765/');
 const requests=[];
 Object.defineProperty(a.w.navigator,'onLine',{configurable:true,value:false});
 a.w.HTMLDialogElement.prototype.showModal=function(){this.open=true};
 a.w.HTMLDialogElement.prototype.close=function(){this.open=false};
 a.w.fetch=async (url,options)=>{
  assert.equal(url,'/api/learner-dictionary-sync');
  const request=JSON.parse(options.body);requests.push(request);
  return Response.json({results:request.words.map(word=>({status:word.hanzi==='竹'?'existing':'missing',id:'00000000-0000-4000-8000-000000000002'})),historicalEnabled:false});
 };
 try{
  a.run("select('lessons');openLesson('private')");
  a.$('addWord').click();a.$('addWordQuery').value='竹';a.$('addWordQuery').dispatchEvent(new a.w.Event('input'));
  a.$('addWordForm').dispatchEvent(new a.w.Event('submit',{cancelable:true}));
  assert.equal(a.run('db.lessons[0].items.length'),1);
  a.$('addLessonWords').click();
  manual(a,'讚頌。這是私人的。');a.run('captureSetSelection(0,2)');
  a.$('capPinyin').value='zàn sòng';a.$('capMeaning').value='to praise';a.$('capSave').click();await tick();
  a.run('captureSetSelection(3,9)');a.$('capKind').value='sentence';a.$('capSave').click();await tick();
  const saved=a.w.localStorage.getItem('mandarinAppV2');
  const state=JSON.parse(saved);
  assert.equal(state.lessons[0].items.length,3);
  assert.equal(state.dictionarySubmissions.length,2);
  assert.deepEqual(state.dictionarySubmissions.map(job=>job.mode),['new','new']);
  assert.equal(requests.length,0);
  a.$('appSettings').click();await a.$('scanDictionary').onclick();
  assert.deepEqual(requests.map(request=>request.mode),['scan']);
  assert.deepEqual(requests[0].words.map(word=>word.hanzi).sort(),['竹','讚頌']);
  assert.doesNotMatch(JSON.stringify(requests),/Private Lesson|私人的/);
  assert.match(a.$('dictionaryScanStatus').textContent,/2 checked · 1 kept local/u);
  assert.match(a.$('dictionaryScanResults').textContent,/Already in Supabase \(1\).*Missing vocabulary \(1\)/su);
  assert.equal(a.w.localStorage.getItem('mandarinAppV2'),saved);
 }finally{a.dom.window.close();}
});

test('rejected and merged vocabulary preserve history while showing only one active canonical SRS record',()=>{
 const central='00000000-0000-4000-8000-000000000030';
 const saved={entries:[
  {id:'canonical',simplified:'竹',pinyin:'zhú',entry_id:central,srsEligible:true},
  {id:'merged',simplified:'竹',pinyin:'zhu2',centralDictionaryId:central,srsEligible:true,dictionaryResolution:{status:'merged'}},
  {id:'rejected',simplified:'木',pinyin:'mù',srsEligible:true,dictionaryResolution:{status:'rejected',reason:'other',explanation:'Use a different word.'}},
 ],lessons:[{id:'mine',title:'My vocabulary',kind:'book',items:['canonical','merged','rejected']}],examples:[],
 palace:{pin:'rejected'},reviews:{canonical:{next:1},merged:{next:1},rejected:{next:1}}};
 const a=app(saved,false);
 try {
  assert.deepEqual(Array.from(a.run('dueIds()')),['canonical']);
  a.run("grade('merged',true);grade('rejected',true)");
  assert.equal(a.run('JSON.stringify(db.reviews)'),JSON.stringify(saved.reviews));
  assert.equal(a.run('JSON.stringify(db.palace)'),JSON.stringify(saved.palace));
  a.run("select('lessons');openLesson('mine')");
  a.$('startPractice').click();
  assert.deepEqual(Array.from(a.run('lessonPracticeOrder')),['canonical','merged']);
  assert.deepEqual(Array.from(a.run('db.lessons[0].items')),saved.lessons[0].items);
 } finally{a.dom.window.close()}
});

test('startup shows the real review landing for overdue words and leaves navigation available',()=>{
 const entries=[{id:'overdue',simplified:'学',pinyin:'xué'},{id:'future',simplified:'字',pinyin:'zì'},{id:'draft',simplified:'笔',srsEligible:false}];
 const a=app({entries,lessons:[],examples:[],palace:{},reviews:{overdue:{next:Date.now()-86400000},future:{next:Date.now()+86400000}}},false);
 try{
  assert.equal(a.w.document.querySelector('nav [aria-current]').textContent,'Review');
  assert.equal(a.w.document.querySelector('.review-summary').textContent,'1 due today');
  assert.equal(a.w.document.querySelector('.calday.today .calcount').textContent,'1');
  assert.equal(a.w.document.querySelector('#app .glyph'),null);
  a.$('startReview').click();
  assert.equal(a.w.document.querySelector('.glyph').textContent,'学');
  a.w.document.querySelector('[data-tab="lessons"]').click();
  assert.equal(a.w.document.querySelector('nav [aria-current]').textContent,'Lessons');
 }finally{a.dom.window.close()}
});

test('Review uses practice hints and navigation while grading the displayed due word',()=>{
 const entries=[
  {id:'one',simplified:'上',pinyin:'shàng',meaning:'up',pronunciationHint:'chang (tone falls)'},
  {id:'two',simplified:'二',pinyin:'èr'},
  {id:'three',simplified:'三',pinyin:'sān'}
 ];
 const a=app({entries,lessons:[],examples:[],palace:{},reviews:{}},false);
 const button=name=>a.$('app').querySelector(`[data-act="${name}"]`);
 try{
  a.$('startReview').click();
  assert.equal(a.$('cardReading').hidden,true);
  assert.equal(a.$('cardSoundHint').closest('[hidden]'),a.$('cardReading'));
  assert.deepEqual(Array.from(a.$('app').querySelectorAll('.tools button'),button=>button.textContent),[
   'English','Pinyin','Vocabulary Card','Hear','Record','Examples'
  ]);
  button('pinyin').click();
  assert.equal(a.$('cardReading').hidden,false);
  assert.equal(a.$('cardPinyin').textContent,'shàng');
  assert.equal(a.$('cardSoundHint').textContent,'chang (tone falls)');
  assert.equal(a.$('cardSoundHint').closest('[hidden]'),null);
  assert.equal(button('pinyin').getAttribute('aria-expanded'),'true');
  button('pinyin').click();
  assert.equal(a.$('cardReading').hidden,true);
  assert.equal(button('pinyin').getAttribute('aria-expanded'),'false');
  a.$('reviewNext').click();
  assert.equal(a.$('cardReading').hidden,true);
  assert.equal(a.run('study'),'two');
  button('pinyin').click();
  assert.equal(a.$('cardSoundHint').textContent,'er');
  a.$('reviewPrevious').click();
  assert.equal(a.run('study'),'one');
  a.$('reviewPinyinPractice').click();
  assert.equal(a.$('cardPinyin').textContent,'shàng');
  assert.equal(a.$('cardCharacter').hidden,true);
  assert.equal(a.$('cardSoundHint').closest('[hidden]'),a.$('cardCharacter'));
  button('character').click();
  assert.equal(a.$('cardSoundHint').closest('[hidden]'),null);
  a.w.Math.random=()=>0;
  a.$('shuffleReview').click();
  assert.equal(a.run('study'),'two');
  assert.equal(a.$('cardCharacter').hidden,true);
  a.$('reviewNext').click();
  assert.equal(a.run('study'),'three');
  button('good').click();
  assert.ok(a.run('db.reviews.three.next>Date.now()'));
  assert.equal(a.run('db.reviews.one'),undefined);
  assert.match(a.$('app').querySelector('.lesson-progress').textContent,/1 of 3 reviewed/);
  assert.equal(a.run('study'),'one');
  assert.equal(a.$('cardCharacter').hidden,true);
  button('again').click();
  button('good').click();
  assert.deepEqual(JSON.parse(a.run('JSON.stringify(db.learningActivity.events.map(e=>[e.entryId,e.context,e.outcome,e.hint]))')),
    [['three','review','correct',false],['one','review','incorrect',true],['two','review','correct',true]]);
  assert.match(a.$('app').textContent,/caught up/);
  assert.match(a.$('app').querySelector('.lesson-progress').textContent,/3 of 3 reviewed/);
  a.$('reviewBack').click();
  assert.ok(a.$('dueCalendar'));
 }finally{a.dom.window.close()}
});

test('shared lesson audio resolves full and relative public bucket paths and rejects other storage',()=>{
 const {audioUrl}=require('../shared-lessons.js');
 const base='https://project.supabase.co', prefix=base+'/storage/v1/object/public/man_audio/';
 assert.equal(audioUrl('dictionary/voice clip.ogg',base),prefix+'dictionary/voice%20clip.ogg');
 assert.equal(audioUrl(prefix+'dictionary/voice%20clip.ogg',base),prefix+'dictionary/voice%20clip.ogg');
 for(const path of ['https://example.com/voice.ogg',prefix+'file%2Fclip.ogg',prefix+'clip.ogg?query=yes',
  base+'/storage/v1/object/authenticated/man_audio/voice.ogg','../other/voice.ogg',null]) assert.equal(audioUrl(path,base),null);
});

test('shared catalog sync preserves old backup progress and resumes after membership edits',async()=>{
 const state={entries:[{id:'s0',simplified:'一',pinyin:'yī',meaning:'one',type:'character',source:'course',srsEligible:true,pronunciationHint:'custom'}],
  lessons:[{id:'mine',kind:'book',title:'Private',items:['s0']}],examples:[{entryId:'s0',surface:'一个',meaning:'one item'}],
  palace:{kept:['s0']},reviews:{s0:{next:9999999999999,strength:3,streak:4,fsrs:{due:'keep'}}},
  lessonPractice:{s0:{passes:2,failures:1}}};
 const a=app(state,false);
 const runtime=()=>JSON.parse(a.w.localStorage.getItem('mandarinAppV2'));
 const catalog=JSON.parse(a.run('JSON.stringify({lessons:testCatalog.lessons.slice(0,1)})'));
 const first=catalog.lessons[0], firstIds=first.members.map(row=>row.entry_id);
 try{
  a.w.fetch=async()=>({ok:true,json:async()=>catalog});
  a.run("select('lessons','included')");
  await a.run('refreshSharedLessons(true)');
  assert.deepEqual(runtime(),state);
  assert.equal(a.w.document.querySelector('[data-lesson]').dataset.lesson,first.id);
  a.w.document.querySelector('[data-lesson]').click();
  a.$('startPractice').click();
  a.$('lessonPinyinPractice').click();
  a.w.document.querySelector('[data-act="lessonAgain"]').click();
  assert.deepEqual(runtime().reviews,state.reviews);
  assert.deepEqual(runtime().lessons,state.lessons);
  assert.deepEqual(runtime().examples,state.examples);
  assert.deepEqual(runtime().palace,state.palace);
  assert.equal(runtime().entries[0].pronunciationHint,'custom');
  assert.equal(runtime().lessonPractice.s0.failures,2);
  assert.equal(runtime().sharedLessonSessions[first.id].order.at(-1),firstIds[0]);
  a.$('backLessons').click();
  const cache=a.w.localStorage.getItem('mandarinPublishedLessonCatalogV1');
  a.w.fetch=async()=>({ok:false});
  await a.run('refreshSharedLessons(true)');
  assert.equal(a.w.localStorage.getItem('mandarinPublishedLessonCatalogV1'),cache);
  assert.match(a.$('app').textContent,/Showing the last loaded catalog/);
  first.members=first.members.filter(row=>row.entry_id!==firstIds[1]);
  first.members.push({...first.members[0],entry_id:'00000000-0000-4000-8000-300000000001',position:11,
   word:{id:'00000000-0000-4000-8000-300000000001',hanzi:'手机',pinyin:'shǒujī',meaning_en:'mobile phone',entry_type:'expression'}});
  a.w.fetch=async()=>({ok:true,json:async()=>catalog});
  await a.run('refreshSharedLessons(true)');
  a.w.document.querySelector('[data-lesson]').click();
  a.$('startPractice').click();
  assert.equal(a.$('lessonPinyinPractice').getAttribute('aria-pressed'),'true');
  const session=runtime().sharedLessonSessions[first.id];
  assert(!session.order.includes(firstIds[1]));
  assert(session.order.includes(first.members.at(-1).entry_id));
  assert.equal(runtime().lessonPractice[first.members.at(-1).entry_id],undefined);
  const checkpoint=runtime();
  a.$('backLessons').click();
  a.w.fetch=async()=>({ok:true,json:async()=>({lessons:[]})});
  await a.run('refreshSharedLessons(true)');
  assert.match(a.$('app').textContent,/No published included lessons/);
  assert.doesNotMatch(a.$('app').textContent,/Could not refresh/);
  a.run("select('capture')");
  for(const database of [state,checkpoint]){
   const file=JSON.stringify({format:'myCello-backup',version:1,database});
   await a.run(`captureImport({text:async()=>${JSON.stringify(file)}})`);
   assert.deepEqual(runtime(),database);
  }
 }finally{a.dom.window.close()}
});

test('a preexisting personal library cannot hide or reorder the included course',()=>{
 const state={entries:[{id:'existing-one',simplified:'一',pinyin:'yī',srsEligible:false}],lessons:[{id:'personal',title:'Saved notes',kind:'book',items:['existing-one']}],examples:[],palace:{},reviews:{}};
 const a=app(state,false);
 try{
  assert.equal(a.w.document.querySelector('nav [aria-current]').textContent,'Lessons');
  assert.equal(a.$('myLessons').getAttribute('aria-pressed'),'true');
  assert.equal(a.w.document.querySelector('[data-lesson]').dataset.lesson,'personal');
  a.$('includedLessons').click();
  const lessonIds=Array.from(a.w.document.querySelectorAll('[data-lesson]'),button=>button.dataset.lesson);
  assert.equal(lessonIds.length,Math.ceil(a.run('SEED.length')/10));
  const originalOrder=JSON.parse(a.run('JSON.stringify(SEED.map(item=>item[0]))'));
  const displayed=[];
  for(const id of lessonIds){
   a.w.document.querySelector(`[data-lesson="${id}"]`).click();
   assert.ok(a.$('startPractice'));
   assert.equal(a.$('app').querySelector('.glyph'),null);
   displayed.push(...Array.from(a.w.document.querySelectorAll('.lesson-word-list li strong'),item=>item.textContent));
   assert.equal(a.w.document.querySelector('.lesson-progress span').textContent,`0 of ${a.w.document.querySelectorAll('.lesson-word-list li').length} words in SRS`);
   a.$('backLessons').click();
  }
  assert.deepEqual(displayed,originalOrder);
  assert.deepEqual(JSON.parse(a.w.localStorage.getItem('mandarinAppV2')),state);
 }finally{a.dom.window.close()}
});

test('Lessons always opens the landing from Quiz and practice, while Back keeps the originating list',()=>{
 const state={entries:[{id:'one',simplified:'一',pinyin:'yī',srsEligible:false}],lessons:[{id:'personal',title:'Saved lesson',kind:'book',items:['one']}],examples:[],palace:{},reviews:{}};
 const a=app(state,false);
 const go=tab=>a.w.document.querySelector(`nav [data-tab="${tab}"]`).click();
 const assertLanding=()=>{
  assert.equal(a.$('title').textContent,'Lessons');
  assert.equal(a.$('myLessons').getAttribute('aria-pressed'),'true');
  assert.ok(a.$('includedLessons'));
  assert.ok(a.$('newLesson'));
  assert.equal(a.$('app').querySelector('[data-mode], [data-choice], .glyph'),null);
 };
 try{
  assertLanding();
  go('quiz');
  assert.ok(a.$('app').querySelector('[data-mode="listen"]'));
  go('lessons');
  assertLanding();
  a.w.document.querySelector('[data-lesson="personal"]').click();
  a.$('backLessons').click();
  assertLanding();
  a.$('includedLessons').click();
  a.w.document.querySelector('[data-lesson="00000000-0000-4000-8000-100000000001"]').click();
  a.$('startPractice').click();
  assert.equal(a.$('app').querySelector('.glyph').textContent,'一');
  a.$('backLessons').click();
  assert.equal(a.$('includedLessons').getAttribute('aria-pressed'),'true');
  a.w.document.querySelector('[data-lesson="00000000-0000-4000-8000-100000000001"]').click();
  a.$('startPractice').click();
  go('lessons');
  assertLanding();
 }finally{a.dom.window.close()}
});

for(const pinyinMode of [false,true]) test(`lesson Again defers failed words in ${pinyinMode?'Pinyin':'Hanzi'} practice`,()=>{
 const entries=[
  {id:'one',simplified:'一',pinyin:'yī',meaning:'one',srsEligible:false,practicePasses:2},
  {id:'two',simplified:'二',pinyin:'èr',meaning:'two',srsEligible:false},
  {id:'three',simplified:'三',pinyin:'sān',meaning:'three',srsEligible:false}
 ];
 const lesson={id:'personal',title:'Saved lesson',kind:'book',items:['one','two','three','one']};
 const state={entries,lessons:[lesson],examples:[{entryId:'one',surface:'一个',meaning:'one item'}],palace:{},reviews:{},lessonPractice:{one:{passes:2}}};
 const a=app(state,false);
 const action=name=>a.$('app').querySelector(`[data-act="${name}"]`);
 const word=()=>a.$('app').querySelector('.glyph')?.textContent;
 const reveal=pinyinMode?'character':'pinyin';
 const answer=pinyinMode?'cardCharacter':'cardReading';
 const saved=()=>JSON.parse(a.w.localStorage.getItem('mandarinAppV2'));
 try{
  a.w.document.querySelector('[data-lesson="personal"]').click();
  a.$('startPractice').click();
  if(pinyinMode) a.$('lessonPinyinPractice').click();
  action('english').click();
  action(reveal).click();
  action('examples').click();
  assert.equal(a.$(answer).hidden,false);
  assert.match(a.$('hint').textContent,/one item/);
  action('lessonAgain').click();
  assert.equal(word(),'二');
  assert.equal(a.$(answer).hidden,true);
  assert.equal(action(reveal).getAttribute('aria-expanded'),'false');
  assert.equal(a.$('englishAnswer').classList.contains('hidden'),true);
  assert.equal(a.$('hint').textContent,'');
  assert.deepEqual(saved().lessonPractice.one,{passes:0,failures:1});
  assert.equal(saved().entries[0].srsEligible,false);
  assert.deepEqual(saved().reviews,{});
  assert.deepEqual(saved().lessons,[lesson]);
  action('lessonAgain').click();
  assert.equal(word(),'三');
  action('next').click();
  assert.equal(word(),'一');
  action('next').click();
  assert.equal(word(),'二');
  action('lessonAgain').click();
  assert.match(a.$('app').textContent,/Lesson finished/);
  assert.deepEqual(saved().lessonPractice.two,{passes:0,failures:2});
  const reopened=app(saved(),false);
  try{
   reopened.w.document.querySelector('[data-lesson="personal"]').click();
   reopened.$('startPractice').click();
   reopened.$('lessonNext').click();
   assert.equal(reopened.$('app').querySelector('.glyph').textContent,'二');
   assert.deepEqual(JSON.parse(reopened.w.localStorage.getItem('mandarinAppV2')).lessonPractice.two,{passes:0,failures:2});
  }finally{reopened.dom.window.close()}
 }finally{a.dom.window.close()}
});

test('lesson Shuffle changes practice order without reordering saved words or grading a different card',()=>{
 const entries=[
  {id:'one',simplified:'一',pinyin:'yī',srsEligible:false},
  {id:'two',simplified:'二',pinyin:'èr',srsEligible:false},
  {id:'three',simplified:'三',pinyin:'sān',srsEligible:false}
 ];
 const state={entries,lessons:[
  {id:'personal',title:'Saved lesson',kind:'book',items:['one','two','three']},
  {id:'single',title:'One word lesson',kind:'book',items:['one']}
 ],examples:[],palace:{},reviews:{}};
 const a=app(state,false);
 const word=()=>a.$('app').querySelector('.glyph')?.textContent;
 const position=()=>a.$('lessonNext').previousElementSibling.textContent;
 try{
  const personal=a.w.document.querySelector('[data-lesson="personal"]');
  personal.click();
  a.$('startPractice').click();
  assert.equal(word(),'一');
  a.w.Math.random=()=>0;
  a.$('shuffleLesson').click();
  assert.equal(word(),'二');
  assert.equal(position(),'1 of 3');
  a.$('lessonNext').click();
  assert.equal(word(),'三');
  a.$('lessonPrevious').click();
  assert.equal(word(),'二');
  a.$('app').querySelector('[data-act="next"]').click();
  assert.equal(word(),'三');
  a.$('lessonNext').click();
  assert.equal(word(),'一');
  a.$('app').querySelector('[data-act="next"]').click();
  assert.match(a.$('app').textContent,/Lesson finished/);
  a.$('shuffleLesson').click();
  assert.equal(position(),'1 of 3');
  const saved=JSON.parse(a.w.localStorage.getItem('mandarinAppV2'));
  assert.deepEqual(saved.lessons,state.lessons);
  assert.equal(saved.lessonPractice.two.passes,1);
  a.$('backLessons').click();
  a.w.document.querySelector('[data-lesson="personal"]').click();
  a.$('startPractice').click();
  assert.equal(word(),'一');
  a.$('backLessons').click();
  a.w.document.querySelector('[data-lesson="single"]').click();
  a.$('startPractice').click();
  assert.equal(a.$('shuffleLesson').disabled,true);
  a.$('backLessons').click();
  a.$('includedLessons').click();
  a.w.document.querySelector('[data-lesson="00000000-0000-4000-8000-100000000001"]').click();
  a.$('startPractice').click();
  assert.equal(word(),'一');
  a.$('shuffleLesson').click();
  assert.notEqual(word(),'一');
  assert.equal(position(),'1 of 10');
 }finally{a.dom.window.close()}
});

test('lesson practice hides the answer until its hint and keeps the mode when moving cards',()=>{
 const a=app(undefined,false);
 const action=name=>a.$('app').querySelector(`[data-act="${name}"]`);
 try{
  a.$('includedLessons').click();
  a.w.document.querySelector('[data-lesson="00000000-0000-4000-8000-100000000001"]').click();
  a.$('startPractice').click();
  assert.equal(a.$('app').querySelector('.glyph').textContent,'一');
  assert.equal(a.$('cardReading').hidden,true);
  assert.equal(a.$('cardSoundHint').closest('[hidden]'),a.$('cardReading'));
  assert.deepEqual(Array.from(a.$('app').querySelectorAll('.tools button'),button=>button.textContent),[
   'English','Pinyin','Vocabulary Card','Hear','Record','Examples'
  ]);
  action('pinyin').click();
  assert.equal(a.$('cardReading').hidden,false);
  assert.equal(a.$('cardPinyin').textContent,'yī');
  a.$('lessonNext').click();
  assert.equal(a.$('cardReading').hidden,true);
  a.$('lessonPinyinPractice').click();
  assert.equal(a.$('lessonPinyinPractice').getAttribute('aria-pressed'),'true');
  assert.equal(a.$('cardReading'),null);
  assert.equal(a.$('cardPinyin').textContent,'èr');
  assert.equal(a.$('cardCharacter').hidden,true);
  action('character').click();
  assert.equal(a.$('cardCharacter').hidden,false);
  a.$('lessonPrevious').click();
  assert.equal(a.$('cardCharacter').hidden,true);
  assert.equal(a.$('cardPinyin').textContent,'yī');
  assert.equal(a.run('lessonHints.has(entry(lessonPracticeOrder[lessonAt]).id)'),true);
  a.$('shuffleLesson').click();
  assert.equal(a.$('cardCharacter').hidden,true);
  assert.equal(a.$('lessonPinyinPractice').getAttribute('aria-pressed'),'true');
  a.$('lessonPinyinPractice').click();
  assert.equal(a.$('cardReading').hidden,true);
  assert.equal(a.$('cardCharacter'),null);
  action('next').click();
  assert.equal(a.run('db.learningActivity.events[0].context'), 'lesson');
  assert.equal(a.run('db.learningActivity.events[0].method'), 'self');
 }finally{a.dom.window.close()}
});

test('verified legacy card images open as vocabulary cards without rewriting palace data',async()=>{
 const a=app(undefined,false,"http://localhost:8080/mandarin/");
 try{
  a.w.HTMLDialogElement.prototype.showModal=function(){this.open=true};
  a.w.HTMLDialogElement.prototype.close=function(){this.open=false};
  const matches=a.run('Object.entries(legacyVocabularyCards).filter(([hanzi,[reading]])=>courseEntries.some(e=>e.simplified===hanzi&&e.pinyin===reading)).length');
  assert.equal(matches,30);
  const urls=[];
  a.w.fetch=async url=>{urls.push(url);return url.startsWith('/api/learner-card?')?{status:204}:{ok:true,blob:async()=>new a.w.Blob(['card'],{type:'image/png'})}};
  a.run('db.palace.s48={url:"room.png",pins:[{x:0.2,y:0.7}]}');
  const before=a.run('JSON.stringify(db.palace)');
  await a.run('openVocabularyCard(entry("s48"))');
  assert.match(urls[0],/^\/api\/learner-card\?/);
  assert.match(urls[1],/\/mandarin-assets\/study_xue\.png$/);
  assert.equal(a.$('memoryAidTitle').textContent,'Vocabulary Card · 学');
  assert.equal(a.run('JSON.stringify(db.palace)'),before);
 }finally{a.dom.window.close()}
});

test('a failed card lookup offers an error and a confirmed absence offers creation',async()=>{
 const a=app(undefined,false,"http://localhost:8080/mandarin/");
 try{
  a.w.HTMLDialogElement.prototype.showModal=function(){this.open=true};
  a.w.HTMLDialogElement.prototype.close=function(){this.open=false};
  a.w.fetch=async()=>({status:403,ok:false});
  await a.run('openVocabularyCard(entry("s10"))');
  assert.match(a.$('memoryAidStatus').textContent,/Could not check/);
  assert.equal(a.$('palacePromptDlg').open,false);
  a.w.fetch=async url=>String(url).endsWith('/docs/design/vocabulary_card_image_prompt.md?v=print4')
    ? {ok:true,text:async()=>fs.readFileSync(path.join(dir,'docs/design/vocabulary_card_image_prompt.md'),'utf8')}
    : {status:204,ok:true};
  await a.run('openVocabularyCard(entry("s10"))');
  assert.equal(a.$('memoryAidDlg').open,false);
  assert.equal(a.$('palacePromptDlg').open,true);
  assert.equal(a.$('palacePromptWord').textContent,'山');
  assert.match(a.$('palacePromptText').value,/Generate ONE finished, standalone illustrated vocabulary-card image/);
  assert.match(a.$('palacePromptText').value,/Simplified Hanzi: 山/);
  assert.doesNotMatch(a.$('palacePromptText').value,/\{\{\w+\}\}/);
  assert.equal(a.$('palacePromptCopy').disabled,false);
 }finally{a.dom.window.close()}
});
test("Card prompts restrict print text to Chinese, official pinyin and English",async()=>{
  const a=app(undefined,false);
  try{
    const template=fs.readFileSync(path.join(dir,"docs/design/vocabulary_card_image_prompt.md"),"utf8");
    a.w.fetch=async()=>({ok:true,text:async()=>template});
    for(const word of [
      {simplified:"生",pinyin:"sheng1",meaning:"raw",meaning_fr:"cru"},
      {simplified:"同学",pinyin:"tong2xue2",meaning:"classmate"},
      {simplified:"今天",pinyin:"jin1tian1",meaning:"today"},
      {simplified:"书",pinyin:"shu1",meaning:"book"},
      {simplified:"A·生",meaning:"mixed"}
    ]){
      const text=await a.w.palaceImagePrompt(word);
      assert.match(text,/only Chinese characters, official pinyin and English explanations/);
      assert.match(text,/official tone-marked Hanyu Pinyin/);
      assert.doesNotMatch(text,/respell|pronunciation|phonetic|French|naître|élève|Camarade|aujourd|\bcru\b/i);
      if(word.meaning_fr)assert.match(text,/生\nshēng\nraw/);
    }
  }finally{a.dom.window.close()}
});

test("Stored translations cannot change worked examples or custom print lists",async()=>{
  const a=app(undefined,false);
  try{
    const template=fs.readFileSync(path.join(dir,"docs/design/vocabulary_card_image_prompt.md"),"utf8");
    a.w.fetch=async()=>({ok:true,text:async()=>template});
    for(const word of [
      {simplified:"生",pinyin:"sheng1",meaning:"to be born · life · to grow"},
      {simplified:"同学",pinyin:"tong2xue2",meaning:"classmate"},
      {simplified:"书",pinyin:"shu1",meaning:"book"}
    ]){
      const clean=await a.w.palaceImagePrompt(word);
      assert.equal(await a.w.palaceImagePrompt({...word,meaning_fr:"texte interdit"}),clean);
      assert.doesNotMatch(clean,/French|naître|croître|élève|Camarade|aujourd/i);
    }
  }finally{a.dom.window.close()}
});

test("Card prompt dialog copies only the selected format and exact reviewed print lines",async()=>{
  const a=app(undefined,false);
  try{
    const template=fs.readFileSync(path.join(dir,"docs/design/vocabulary_card_image_prompt.md"),"utf8");
    a.w.HTMLDialogElement.prototype.showModal=function(){this.open=true};
    a.w.HTMLDialogElement.prototype.close=function(){this.open=false};
    let copied="",calls=0,finish;
    Object.defineProperty(a.w.navigator,"clipboard",{value:{writeText:async text=>{copied=text}}});
    a.w.fetch=async (url,options)=>{
      calls++;
      assert.equal(new URL(url).pathname,"/docs/design/vocabulary_card_image_prompt.md");
      assert.equal(options.cache,"no-store");
      if(calls===1)throw Error("offline");
      if(calls===2)return {ok:true,text:async()=>"outdated template"};
      return new Promise(resolve=>{finish=()=>resolve({ok:true,text:async()=>template})});
    };
    const open=word=>a.w.openPalacePrompt(word);
    const copy=async()=>{
      await a.$("palacePromptCopy").onclick();
      assert.equal(copied,a.$("palacePromptText").value);
      assert.doesNotMatch(copied,/ChatGPT|Gemini|Unspecified|[{}]|private clue|private sentence|## /i);
      return copied.split("Print text only:\n")[1]?.split("\n\n")[0];
    };
    const single={simplified:" 生 ",pinyin:"sheng1",meaning:"to be born · life · to grow",
      pronunciationHint:"private clue",example:{hanzi:"private sentence"}};
    for(let i=0;i<2;i++){
      await open(single);
      assert.match(a.$("palacePromptStatus").textContent,/retry/);
      assert.equal(a.$("palacePromptCopy").disabled,true);
      a.$("palacePromptClose").click();
    }
    const old=open({simplified:"无",meaning:"other"}),current=open(single);
    assert.equal(a.$("palacePromptCopy").disabled,true);
    finish();await Promise.all([old,current]);
    assert.equal(a.$("palacePromptCopy").disabled,false);
    assert.match(a.$("palacePromptStatus").textContent,/image-capable AI/);
    assert.equal(await copy(),"生\nshēng\nto be born · life · to grow\nHistory: A sprout emerging from the ground.\n学生\nxuésheng — student");
    assert.match(copied,/whole form/);
    assert.doesNotMatch(copied,/side by side|other word|同学|今天/);
    await open({simplified:"同 学",pinyin:"tong2xue2",meaning:"classmate"});
    assert.equal(await copy(),"同学\ntóngxué\nClassmate\n同\ntóng\nSame\n学\nxué\nTo study\nSAME + STUDY = CLASSMATE");
    assert.match(copied,/side by side/);
    assert.doesNotMatch(copied,/History:|sprout|今天|Memory \(invented\)/);
    await open({simplified:"今天",pinyin:"jīntiān",meaning:"Today"});
    assert.equal(await copy(),"今天\njīntiān\nToday\n今\njīn\nNow\n天\ntiān\nDay\nNOW + DAY = TODAY");
    assert.match(copied,/wordless calendar/);
    assert.equal(calls,3);
    a.w.navigator.clipboard.writeText=async()=>{throw Error("blocked")};
    await a.$("palacePromptCopy").onclick();
    const field=a.$("palacePromptText");
    assert.equal(field.selectionStart,0);
    assert.equal(field.selectionEnd,field.value.length);
    assert.match(a.$("palacePromptStatus").textContent,/Ctrl\+C/);
  }finally{a.dom.window.close()}
});

test("Card prompt preserves sense, handles supplementary and mixed text and excludes private fields",async()=>{
  const a=app(undefined,false);
  try{
    const template=fs.readFileSync(path.join(dir,"docs/design/vocabulary_card_image_prompt.md"),"utf8");
    let calls=0;
    a.w.fetch=async()=>{calls++;return {ok:true,text:async()=>template}};
    const prompt=word=>a.w.palaceImagePrompt(word);
    await assert.rejects(prompt({simplified:"   "}),/term/);
    assert.equal(calls,0);
    const term=await prompt({simplified:"𠮷",meaning:"lucky",traditional:"吉",pronunciationHint:"personal",
      note:"private",example:"private",etymology:"unverified origin",meaning_fr:"Unspecified"});
    assert.match(term,/single character/);
    assert.match(term,/Traditional form: 吉/);
    assert.match(term,/only Chinese characters, official pinyin and English explanations/);
    assert.match(term,/Add missing lines only when reliable/);
    assert.doesNotMatch(term,/unspecified|private|personal|unverified origin|[{}]/i);
    const mixed=await prompt({simplified:" A·生 2 ",meaning:"mixed"});
    assert.match(mixed,/A·生 2/);
    assert.match(mixed,/Do not split/);
    assert.doesNotMatch(mixed,/sprout|side by side/);
    const sense=await prompt({simplified:"生",pinyin:"sheng1",meaning:"raw",meaning_fr:"cru"});
    assert.match(sense,/生\nshēng\nraw/);
    assert.doesNotMatch(sense,/naître|学生|History: A sprout/);
    const wrongReading=await prompt({simplified:"同学",pinyin:"tong4xue2",meaning:"classmate"});
    assert.match(wrongReading,/tòngxué/);
    assert.doesNotMatch(wrongReading,/SAME \+ STUDY/);
    assert.equal(calls,1);
  }finally{a.dom.window.close()}
});

test('hosted vocabulary cards look up approved shared Supabase images and report missing cards',async()=>{
 const a=app(undefined,false);
 try{
  a.w.HTMLDialogElement.prototype.showModal=function(){this.open=true};
  a.w.HTMLDialogElement.prototype.close=function(){this.open=false};
  const requests=[];
  a.w.fetch=async (url,options)=>{
   requests.push({url:new URL(url),options});
   if(url.endsWith('/docs/design/vocabulary_card_image_prompt.md?v=print4'))return {ok:true,text:async()=>fs.readFileSync(path.join(dir,'docs/design/vocabulary_card_image_prompt.md'),'utf8')};
   if(url.includes('/rest/v1/')){
    const character=requests.at(-1).url.searchParams.get('subject_text');
    return {ok:true,json:async()=>character==='eq.学'?[{
     subject_type:'character',pinyin:'xue2',sense:null,storage_bucket:'man_vocabularyCard',
     vocabulary_card_path:'study_xue2.png'
    }]:[]};
   }
   return {ok:true,blob:async()=>new a.w.Blob(['card'],{type:'image/png'})};
  };
  await a.run('openVocabularyCard(entry("s48"))');
  assert.equal(requests[0].url.pathname,'/rest/v1/vocabulary_cards');
  assert.equal(requests[0].url.searchParams.get('is_shared'),'eq.true');
  assert.equal(requests[0].url.searchParams.get('review_status'),'eq.approved');
  assert.equal(requests[1].url.pathname,'/storage/v1/object/authenticated/man_vocabularyCard/study_xue2.png');
  assert.equal(requests[1].options.cache,'no-store');
  a.$('memoryAidImg').dispatchEvent(new a.w.Event('load'));
  assert.equal(a.$('memoryAidImg').classList.contains('hidden'),false);
  await a.run('openVocabularyCard(entry("s10"))');
  assert.match(a.$('memoryAidStatus').textContent,/No approved, shared.*山/);
  assert.equal(requests.length,3);
  assert.equal(a.$('memoryAidImg').classList.contains('hidden'),true);
  a.$('memoryAidNote').querySelector('button').click();
  assert.equal(a.$('palacePromptWord').textContent,'山');
  await tick();
  assert.match(a.$('palacePromptText').value,/Simplified Hanzi: 山/);
  assert.equal(a.$('palacePromptCopy').disabled,false);
  assert.equal(requests[3].url.pathname,'/docs/design/vocabulary_card_image_prompt.md');

  Object.defineProperty(a.w.navigator,'onLine',{value:false});
  await a.run('openVocabularyCard(entry("s48"))');
  assert.match(a.$('memoryAidStatus').textContent,/Connect to Wi-Fi/);
  assert.equal(requests.length,4);
 }finally{a.dom.window.close()}
});

test('manual correction → confirmation → existing entry → save → reload preserves source and prevents duplicates',async()=>{
 const a=app();manual(a,'她今天非常高兴。');assert.equal(a.$('capSave').disabled,false);assert.equal(a.$('capKind').value,'sentence');a.$('capTokens').querySelector('button').click();assert.equal(a.$('capKind').value,'character');assert.equal(a.$('capExisting').selectedOptions[0].textContent.includes('她'),true);a.$('capTranslation').value='She is very happy today.';a.$('capNote').value='Book page 3';a.$('capSave').click();await tick();a.$('capSave').click();await tick();
 const saved=JSON.parse(a.w.localStorage.getItem('mandarinAppV2'));assert.equal(saved.entries.filter(e=>e.simplified==='她').length,1);assert.equal(saved.examples.filter(e=>e.surface==='她今天非常高兴。').length,1);assert.equal(saved.examples.find(e=>e.surface==='她今天非常高兴。').note,'Book page 3');assert.equal(saved.entries.find(e=>e.simplified==='她').meaning,'she; her');
 const b=app(saved);assert.equal(b.run('db.examples.some(e=>e.surface==="她今天非常高兴。")'),true);a.dom.window.close();b.dom.window.close();
});
test('new expression stays out of Today SRS until third lesson practice pass',async()=>{const a=app();manual(a,'她今天非常高兴。');a.run('captureSetSelection(3,5)');a.$('capLesson').value='L1';a.$('capSave').click();await tick();const id=a.run('db.entries.find(e=>e.simplified==="非常").id');assert.equal(a.run(`dueIds().includes('${id}')`),false);a.run(`CaptureCore.practice(db,'${id}',true);CaptureCore.practice(db,'${id}',true)`);assert.equal(a.run(`dueIds().includes('${id}')`),false);a.run(`CaptureCore.practice(db,'${id}',true)`);assert.equal(a.run(`db.entries.find(e=>e.id==='${id}').srsEligible`),true);a.dom.window.close();});
function lessonEditorFixture(){
  const entries=[..."甲乙丙丁戊己庚辛壬癸"].map((simplified,index)=>({
    id:"lesson-word-"+index,simplified,pinyin:["jiǎ","yǐ","bǐng","dīng","wù","jǐ","gēng","xīn","rén","guǐ"][index],
    meaning:["first","second","third","fourth","fifth","sixth","seventh","eighth","ninth","tenth"][index],
    srsEligible:index<4
  }));
  const lesson={id:"personal-editor",title:"My vocabulary",kind:"book",draft:false,items:entries.map(word=>word.id)};
  const extra={id:"saved-fir",simplified:"杉",pinyin:"shān",meaning:"fir",srsEligible:true};
  const reviews=Object.fromEntries([...entries.slice(0,4),extra].map(word=>[word.id,{next:Date.now()+86400000,streak:3}]));
  return {entries:[...entries,extra],lessons:[lesson],reviews,examples:[],palace:{},lessonPractice:{"lesson-word-4":{passes:2,failures:1}}};
}
function pasteLessonRows(a,rows){
  a.w.document.querySelector('[data-lesson-mode="paste"]').click();
  a.$("lessonPasteInput").value=rows;
  a.$("stageLessonPaste").click();
}
function enterLessonRow(a,hanzi,pinyin,meaning){
  a.w.document.querySelector('[data-lesson-mode="manual"]').click();
  a.$("lessonEditorHanzi").value=hanzi;
  a.$("lessonEditorPinyin").value=pinyin;
  a.$("lessonEditorMeaning").value=meaning;
  a.$("stageLessonManual").click();
}
test("both lesson menus open the shared editor and a mixed batch preserves the lesson and global review history",()=>{
  const fixture=lessonEditorFixture(), a=app(fixture,false);
  const saved=()=>JSON.parse(a.w.localStorage.getItem("mandarinAppV2"));
  try{
    a.run("select('lessons')");
    a.w.document.querySelector('[data-add-words="personal-editor"]').click();
    assert.equal(a.$("title").textContent,"Add Words");
    assert.equal(a.$("newLessonName").value,fixture.lessons[0].title);
    assert.equal(a.$("newLessonName").readOnly,true);
    assert.equal(a.w.document.querySelector('nav [aria-current="page"]').dataset.tab,"lessons");
    assert.match(a.$("lessonEditorWords").textContent,/10 words/);
    a.$("newLessonCancel").click();
    a.run("openLesson('personal-editor')");
    a.w.document.querySelector('[data-add-words="personal-editor"]').click();
    assert.equal(a.$("newLessonName").value,fixture.lessons[0].title);
    pasteLessonRows(a,"甲 | jia3 | first\n行 | xíng | to walk\n行 | xing2 | to walk\n茶 | chá | tea");
    assert.match(a.$("lessonInputStatus").textContent,/2 already/);
    assert.match(a.$("lessonEditorWords").textContent,/12 words · 2 pending/);
    a.w.document.querySelector('[data-remove-lesson-word="1"]').click();
    enterLessonRow(a,"行","xing2","all right");
    a.w.document.querySelector('[data-edit-lesson-word="1"]').click();
    a.$("lessonEditorMeaning").value="okay";
    a.$("stageLessonManual").click();
    pasteLessonRows(a,"店 | diàn | shop");
    assert.match(a.$("lessonEditorWords").textContent,/13 words · 3 pending/);
    assert.deepEqual(saved(),fixture);
    a.$("saveLessonEditor").click();
    const result=saved(), updated=result.lessons[0];
    assert.equal(updated.id,fixture.lessons[0].id);
    assert.deepEqual(updated.items.slice(0,10),fixture.lessons[0].items);
    const additions=updated.items.slice(10).map(id=>result.entries.find(word=>word.id===id));
    assert.deepEqual(additions.map(word=>[word.simplified,word.meaning,word.srsEligible]),
      [["行","to walk",false],["行","okay",false],["店","shop",false]]);
    assert.deepEqual(result.reviews,fixture.reviews);
    assert.deepEqual(result.lessonPractice,fixture.lessonPractice);
    assert.match(a.w.document.querySelector(".lesson-progress").textContent,/4 of 13 words in SRS/);
    a.run("select('library')");
    for(const word of additions)assert.ok(a.w.document.querySelector('[data-open="'+word.id+'"]'));
    a.run("select('lessons','included')");
    assert.equal(a.w.document.querySelector("[data-add-words]"),null);
    a.w.document.querySelector("[data-lesson]").click();
    assert.equal(a.w.document.querySelector("[data-add-words]"),null);
  }finally{a.dom.window.close()}
});
test("batch search reuses an enrolled word and a failed save can be retried without partial additions",()=>{
  const fixture=lessonEditorFixture(), a=app(fixture,false);
  try{
    a.$("addWordDialog").showModal=function(){this.open=true;};
    a.$("addWordDialog").close=function(){this.open=false;this.dispatchEvent(new a.w.Event("close"));};
    a.run("select('lessons');openLesson('personal-editor')");
    a.w.document.querySelector("[data-add-words]").click();
    pasteLessonRows(a,"狗 | gǒu | dog\n猫 | māo | cat");
    a.w.document.querySelector('[data-lesson-mode="find"]').click();
    a.$("addWordQuery").value="fir";
    a.$("addWordQuery").dispatchEvent(new a.w.Event("input"));
    a.w.document.querySelector('#addWordChoices input[value="saved-fir"]').click();
    a.$("addWordSubmit").click();
    assert.equal(a.$("addWordDialog").open,false);
    assert.match(a.$("lessonEditorWords").textContent,/13 words · 3 pending/);
    const original=a.w.Storage.prototype.setItem;
    a.w.Storage.prototype.setItem=function(){throw new a.w.DOMException("Storage full","QuotaExceededError");};
    a.$("saveLessonEditor").click();
    assert.match(a.$("newLessonError").textContent,/Not saved/);
    assert.match(a.$("lessonEditorWords").textContent,/13 words · 3 pending/);
    assert.deepEqual(JSON.parse(a.w.localStorage.getItem("mandarinAppV2")),fixture);
    a.w.Storage.prototype.setItem=original;
    a.$("saveLessonEditor").click();
    const saved=JSON.parse(a.w.localStorage.getItem("mandarinAppV2"));
    assert.equal(saved.lessons[0].items.at(-1),"saved-fir");
    assert.equal(new Set(saved.lessons[0].items).size,13);
    assert.equal(saved.entries.length,fixture.entries.length+2);
    assert.deepEqual(saved.reviews,fixture.reviews);
    assert.match(a.w.document.querySelector(".lesson-progress").textContent,/5 of 13 words in SRS/);
  }finally{a.dom.window.close()}
});
test("New Lesson and Add Words share draft creation, cancellation and the practice minimum",()=>{
  const a=app(lessonEditorFixture(),false);
  try{
    a.run("select('lessons')");
    a.$("newLesson").click();
    assert.equal(a.$("title").textContent,"New Lesson");
    a.$("newLessonName").value="Short draft";
    enterLessonRow(a,"水","shuǐ","water");
    a.$("saveLessonEditor").click();
    const draft=a.run("activeLesson.id");
    assert.equal(a.$("startPractice"),null);
    a.w.document.querySelector("[data-add-words]").click();
    pasteLessonRows(a,"花 | huā | flower");
    a.w.confirm=()=>false;
    a.w.document.querySelector('[data-tab="library"]').click();
    assert.equal(a.$("title").textContent,"Add Words");
    assert.match(a.$("lessonEditorWords").textContent,/2 words · 1 pending/);
    a.w.confirm=()=>true;
    a.$("newLessonCancel").click();
    assert.equal(a.run("activeLesson.id"),draft);
    assert.equal(a.run("activeLesson.items.length"),1);
    a.w.document.querySelector("[data-add-words]").click();
    pasteLessonRows(a,"花 | huā | flower");
    a.$("saveLessonEditor").click();
    assert.equal(a.run("activeLesson.id"),draft);
    assert.equal(a.run("activeLesson.items.length"),2);
    assert.equal(a.$("startPractice"),null);
    assert.match(a.w.document.querySelector(".lesson-progress").textContent,/0 of 2 words in SRS/);
  }finally{a.dom.window.close()}
});
test('Add Word searches both dictionaries by pinyin and English and links the chosen entry once',()=>{
 const state={entries:[{id:'bank',simplified:'行',pinyin:'háng',meaning:'line'},{id:'walk',simplified:'行',pinyin:'xíng',meaning:'walk'}],lessons:[{id:'personal',title:'My lesson',kind:'book',items:[]}],examples:[],palace:{},reviews:{}};
 const a=app(state,false);
 try{
  a.w.HTMLDialogElement.prototype.showModal=function(){this.open=true};
  a.w.HTMLDialogElement.prototype.close=function(){this.open=false};
  const search=query=>{
   a.$('addWordQuery').value=query;
   a.$('addWordQuery').dispatchEvent(new a.w.Event('input'));
   return Array.from(a.$('addWordChoices').querySelectorAll('label'),label=>label.textContent);
  };
  a.w.document.querySelector('nav [data-tab="lessons"]').click();
  a.w.document.querySelector('[data-lesson="personal"]').click();
  a.$('addWord').click();
  assert.match(search('xing2')[0],/行xíng · walk/);
  assert.ok(search('xíng').every(label=>!label.includes('háng')));
  assert.ok(search('shan').some(label=>label.includes('山')));
  assert.match(search('walk')[0],/行xíng · walk/);
  a.$('addWordChoices').querySelector('[value="walk"]').click();
  a.$('addWordSubmit').click();

  a.$('addWord').click();
  const homographs=search('行');
  assert.equal(a.$('addWordSubmit').disabled,true);
  assert.ok(homographs.some(label=>label.includes('háng')));
  assert.ok(homographs.some(label=>label.includes('xíng')));
  a.$('addWordChoices').querySelector('[value="walk"]').click();
  a.$('addWordSubmit').click();

  a.$('addWord').click();
  assert.deepEqual(search('zzqyy'),[]);
  assert.equal(a.$('addWordSubmit').disabled,true);
  assert.match(a.$('addWordStatus').textContent,/No dictionary matches/);
  const results=search('mountain');
  assert.match(results[0],/山shān · mountain/);
  a.$('addWordChoices').querySelector('input').click();
  a.$('addWordSubmit').click();

  a.$('addWord').click();
  assert.match(search('Gao1 xing4')[0],/高兴gāoxìng · happy/);
  assert.match(search('Happy')[0],/高兴gāoxìng · happy/);
  a.$('addWordSubmit').click();
  assert.equal(a.run("byText('高兴').sound"),'gaoxing');

  a.$('addWord').click();
  assert.match(search('tomorrow')[0],/明天míngtiān · tomorrow/);
  assert.equal(a.$('addWordSubmit').disabled,false);
  a.$('addWordSubmit').click();

  a.$('addWord').click();
  assert.deepEqual(search('蟹'),[]);
  a.$('addWordPinyin').value='xiè';
  a.$('addWordMeaning').value='crab';
  a.$('addWordSubmit').click();

  const saved=JSON.parse(a.w.localStorage.getItem('mandarinAppV2'));
  const mountain=saved.entries.find(word=>word.simplified==='山');
  const crab=saved.entries.find(word=>word.simplified==='蟹');
  assert.deepEqual(saved.lessons[0].items,['walk',mountain.id,'lookup-gaoxing','lookup-mingtian',crab.id]);
  assert.equal(mountain.srsEligible,false);
  assert.equal(crab.pinyin,'xiè');
  assert.deepEqual(saved.examples,[]);
  assert.ok(a.$('startPractice'));
  assert.ok(a.$('addLessonWords'));
  assert.match(a.$('app').textContent,/Words in this lesson \(5\)/);
 }finally{a.dom.window.close()}
});

test('unmatched numbered pinyin can be added manually to a lesson and queued for review',()=>{
 const state={entries:[],lessons:[{id:'personal',title:'My lesson',kind:'book',items:[]}],examples:[],palace:{},reviews:{}};
 const a=app(state,false,'http://127.0.0.1:8765/');
 try{
  Object.defineProperty(a.w.navigator,'onLine',{value:false});
  a.w.HTMLDialogElement.prototype.showModal=function(){this.open=true};
  a.w.HTMLDialogElement.prototype.close=function(){this.open=false};
  let lookup;
  a.w.Worker=class {postMessage(message){lookup={worker:this,request:message.request}}};
  a.run("select('lessons');openLesson('personal')");
  a.$('addWord').click();
  a.$('addWordQuery').value='zhi3san3';
  a.$('addWordQuery').dispatchEvent(new a.w.Event('input'));
  a.run('clearTimeout(addWordTimer);searchFullLessonDictionary("zhi3san3",addWordRequest)');
  lookup.worker.onmessage({data:{request:lookup.request,words:[]}});
  assert.match(a.$('addWordStatus').textContent,/No dictionary matches/);
  assert.equal(a.$('addWordSubmit').disabled,true);
  assert.equal(a.$('addWordManual').classList.contains('hidden'),false);
  a.$('addWordManual').click();
  lookup.worker.onmessage({data:{request:lookup.request,unavailable:true}});
  assert.equal(a.$('addWordSearchFields').classList.contains('hidden'),true);
  assert.equal(a.w.document.activeElement,a.$('addWordHanzi'));
  assert.equal(a.$('addWordPinyin').value,'zhǐsǎn');
  assert.equal(a.$('addWordSubmit').disabled,true);
  a.$('addWordHanzi').value='纸伞';
  a.$('addWordHanzi').dispatchEvent(new a.w.Event('input'));
  a.$('addWordMeaning').value='paper umbrella';
  a.$('addWordSubmit').click();
  const saved=JSON.parse(a.w.localStorage.getItem('mandarinAppV2'));
  const entry=saved.entries.find(word=>word.simplified==='纸伞');
  assert.equal(entry.pinyin,'zhǐsǎn');
  assert.equal(entry.meaning,'paper umbrella');
  assert.deepEqual(saved.lessons[0].items,[entry.id]);
  assert.equal(saved.dictionarySubmissions[0].localId,entry.id);
  assert.equal(saved.dictionarySubmissions[0].mode,'new');
 }finally{a.dom.window.close();}
});

test('Add Word uses the full dictionary to fill missing Hanzi, pinyin and meaning',async()=>{
 const state={entries:[],lessons:[{id:'personal',title:'My lesson',kind:'book',items:[]}],examples:[],palace:{},reviews:{}};
 const a=app(state,false);
 try{
  a.w.HTMLDialogElement.prototype.showModal=function(){this.open=true};
  a.w.HTMLDialogElement.prototype.close=function(){this.open=false};
  const testDictionary=[
   '# CC-CEDICT',
   '下課 下课 [xia4 ke4] /to finish class/to get out of class/',
   '俠客 侠客 [xia2 ke4] /knight-errant/',
   '下班 下班 [xia4 ban1] /to finish work/',
   '餃子 饺子 [jiao3 zi5] /dumpling/',
   '個人 个人 [ge4 ren2] /individual/personal/',
   '各人 各人 [ge4 ren2] /each person/',
   '沒有 没有 [mei2 you3] /haven’t/doesn’t exist/to not have/',
   '哪兒 哪儿 [na3 r5] /where?/wherever/anywhere/'
  ].join('\n');
  let searchFinished;
  a.w.Worker=class {
   constructor(){
    this.scope={postMessage:data=>this.onmessage({data})};
    vm.runInNewContext(fs.readFileSync(path.join(dir,'lesson-dictionary-worker.js'),'utf8'),{
     self:this.scope,AbortSignal,fetch:async()=>({ok:true,text:async()=>testDictionary})
    });
   }
   postMessage(data){searchFinished=this.scope.onmessage({data});}
  };
  a.w.document.querySelector('[data-lesson="personal"]').click();
  const search=async query=>{
   a.$('addWord').click();
   a.$('addWordQuery').value=query;
   a.$('addWordQuery').dispatchEvent(new a.w.Event('input'));
   assert.match(a.$('addWordStatus').textContent,/Searching/);
   a.run('clearTimeout(addWordTimer);searchFullLessonDictionary(document.getElementById("addWordQuery").value,addWordRequest)');
   await searchFinished;
  };
  await search('xia2 ke2');
  assert.match(a.$('addWordStatus').textContent,/No exact tone match/);
  assert.equal(a.$('addWordSubmit').disabled,true);
  a.$('addWordChoices').querySelector('[value="cedict:下課:下课:xia4ke4"]').click();
  assert.ok(a.$('addWordNeutralOption').classList.contains('hidden'));
  a.$('addWordSubmit').click();

  await search('下班');
  assert.match(a.$('addWordChoices').textContent,/下班xiàbān · to finish work/);
  a.$('addWordSubmit').click();

  await search('dumpling');
  assert.match(a.$('addWordChoices').textContent,/饺子jiǎozi · dumpling/);
  a.$('addWordSubmit').click();

  await search('ge5 ren2');
  assert.match(a.$('addWordStatus').textContent,/No exact tone match/);
  a.$('addWordChoices').querySelector('[value="cedict:個人:个人:ge4ren2"]').click();
  assert.equal(a.$('addWordNeutralReading').textContent,'ge rén');
  assert.ok(!a.$('addWordNeutralOption').classList.contains('hidden'));
  a.$('addWordNeutral').click();
  a.$('addWordSubmit').click();
  assert.match(a.$('app').textContent,/个人 ge rén/);

  await search('méi yǒu');
  assert.match(a.$('addWordChoices').textContent,/没有méiyǒu · haven’t/);
  a.$('addWordSubmit').click();

  await search('nǎ er');
  assert.match(a.$('addWordChoices').textContent,/哪儿nǎr · where/);
  a.$('addWordSubmit').click();

  a.$('addWord').click();
  a.$('addWordQuery').value='nǎr';
  a.$('addWordQuery').dispatchEvent(new a.w.Event('input'));
  assert.match(a.$('addWordChoices').textContent,/哪儿nǎr · where/);
  a.$('addWordCancel').click();

  const saved=JSON.parse(a.w.localStorage.getItem('mandarinAppV2'));
  assert.deepEqual(saved.entries.map(({simplified,pinyin})=>[simplified,pinyin]),[
   ['下课','xiàkè'],['下班','xiàbān'],['饺子','jiǎozi'],['个人','gèrén'],['没有','méiyǒu'],['哪儿','nǎr']
  ]);
  assert.equal(saved.lessons[0].items.length,6);
  const noHave=saved.entries.find(item=>item.simplified==='没有');
  assert.equal(noHave.srsEligible,false);
  assert.equal(noHave.dictionaryReview,'pending');
  assert.equal(saved.reviews[noHave.id],undefined);
  assert.equal(saved.lessons[0].pinyinByWord['cedict:個人:个人:ge4ren2'],'ge rén');
  a.$('startPractice').click();
  for(let i=0;i<3;i++)a.$('lessonNext').click();
  assert.equal(a.w.document.querySelector('.py').textContent,'ge rén');
  a.w.document.querySelector('nav [data-tab="library"]').click();
  a.$('dictFilter').value='waiting';
  a.$('dictFilter').dispatchEvent(new a.w.Event('change'));
  assert.match(a.$('app').textContent,/没有/);
 }finally{a.dom.window.close()}
});

test('each new Capture defaults to paragraph OCR and keeps the advanced single-line option',async()=>{
 const a=app();
 try{
  const layout=a.$('capLayout');
  const advanced=layout.closest('details');
  assert.equal(advanced.querySelector('summary').textContent,'Advanced recognition options');
  assert.equal(advanced.open,false);
  assert.equal(layout.value,'6');
  assert.equal(layout.selectedOptions[0].textContent,'Paragraph / multiple lines');
  advanced.open=true;
  layout.value='7';
  assert.equal(layout.selectedOptions[0].textContent,'Single line');
  const modes=[];
  a.w.photo=new a.w.Blob(['photo']);
  a.w.Tesseract={createWorker:async()=>({
   setParameters:async options=>modes.push(options.tessedit_pageseg_mode),
   recognize:async()=>({data:{text:'公司',confidence:95}}),terminate:async()=>{}
  })};
  a.run('captureCropBlob=photo');
  await a.run('captureRecognize()');
  await a.run('captureAcceptPhoto(photo)');
  assert.equal(layout.value,'6');
  a.run('captureCropBlob=photo');
  await a.run('captureRecognize()');
  assert.deepEqual(modes,['7','6']);
  layout.value='7';
  a.run('captureReset()');
  assert.equal(layout.value,'6');
 }finally{await a.run('captureDraftWrites');a.dom.window.close();}
});

test('Capture reviews 公司, saves it once to hsk1, and remembers the successful lesson',async()=>{
 const state=learnerFixture();
 state.lessons.push({id:'hsk1',title:'hsk1',kind:'book',items:[]});
 const a=app(state);
 try{
  a.w.Worker=class {
   postMessage({query}){
    queueMicrotask(()=>this.onmessage({data:{words:query==='公司'?
     [{simplified:'公司',pinyin:'gong1 si1',meaning:'company'}]:[]}}));
   }
   terminate(){}
  };
  const photo=new a.w.Blob(['company photo']);
  a.w.photo=photo;await a.run('captureAcceptPhoto(photo)');
  a.run('captureCropBlob=photo');
  a.w.Tesseract={createWorker:async()=>({
   setParameters:async()=>{},recognize:async blob=>{
    assert.equal(blob,photo);return {data:{text:'公司',confidence:96}};
   },terminate:async()=>{}
  })};
  assert.equal(a.$('capStep').textContent,'Step 1 of 3');
  await a.run('captureRecognize()');
  await a.run('captureLookup?.done');
  assert.equal(a.$('capStep').textContent,'Step 2 of 3');
  assert.equal(a.$('capSelected').textContent,'Selected: 公司');
  assert.match(a.$('capReviewMetadata').textContent,/gōngsī · company/);
  a.$('capConfirm').click();
  assert.equal(a.$('capStep').textContent,'Step 3 of 3');
  assert.equal(a.$('capWordEditor').open,false);
  a.$('capLesson').value='hsk1';
  a.$('capLesson').dispatchEvent(new a.w.Event('input'));
  assert.equal(a.$('capSave').textContent,'Save to lesson');
  await Promise.all([a.run('captureSave()'),a.run('captureSave()')]);
  const first=JSON.parse(a.w.localStorage.getItem('mandarinAppV2'));
  const word=first.entries.find(entry=>entry.simplified==='公司');
  assert.equal(word.pinyin,'gōngsī');
  assert.equal(word.meaning,'company');
  assert.equal(word.srsEligible,false);
  assert.deepEqual(first.lessons[1].items,[word.id]);
  assert.match(a.$('capStatus').textContent,/saved to lesson: hsk1.*Waiting to sync/);
  [...a.$('capSaved').children].find(button=>button.textContent==='Capture another word').click();
  assert.equal(a.$('capStep').textContent,'Step 1 of 3');
  assert.equal(a.$('capText').value,'');
  manual(a,'公司');await a.run('captureSave()');
  const second=JSON.parse(a.w.localStorage.getItem('mandarinAppV2'));
  assert.equal(second.entries.filter(entry=>entry.simplified==='公司').length,1);
  assert.deepEqual(second.lessons[1].items,[word.id]);
  assert.deepEqual(second.reviews,state.reviews);
  a.run('captureReset(); select("library"); select("capture")');
  assert.equal(a.$('capLesson').value,'hsk1');
  a.run('select("capture","personal","private")');
  assert.equal(a.$('capLesson').value,'private');
  assert.equal(a.$('capLesson').disabled,true);
 }finally{await a.run('captureDraftWrites');a.dom.window.close();}
});

test('Capture Back retains optional fields and pinyin correction reconfirms the complete source and subset',async()=>{
 const a=app(learnerFixture());
 try{
  manual(a,'他去上班。\n她也去。');
  a.$('capTranslation').value='He goes to work.';
  a.$('capNote').value='Personal context';
  a.$('capSource').value='Book p. 3';
  a.$('capBack').click();
  assert.equal(a.$('capStep').textContent,'Step 2 of 3');
  const source=a.$('capText');
  source.setSelectionRange(0,1);
  source.dispatchEvent(new a.w.Event('select'));
  a.$('capCorrection').open=true;
  a.$('capPinyinCorrect').value='ta';
  a.$('capPinyinCorrect').dispatchEvent(new a.w.Event('input'));
  [...a.$('capPinyinChoices').children].find(button=>button.textContent==='她').click();
  assert.equal(source.value,'她去上班。\n她也去。');
  assert.equal(a.$('capSave').disabled,true);
  a.$('capPart').open=true;
  source.setSelectionRange(2,4);
  a.$('capUseHighlight').click();
  assert.equal(a.$('capSelected').textContent,'Selected: 上班');
  a.$('capConfirm').click();
  assert.equal(a.$('capSaveSelected').textContent,'上班');
  assert.equal(a.$('capAdditional').open,false);
  a.$('capPinyin').value='shàngbān';a.$('capMeaning').value='go to work';
  await a.run('captureSave()');
  const saved=JSON.parse(a.w.localStorage.getItem('mandarinAppV2'));
  assert.ok(saved.entries.some(entry=>entry.simplified==='上班'&&entry.pinyin==='shàngbān'));
  assert.ok(saved.examples.some(example=>example.surface==='她去上班。\n她也去。'&&
   example.selectedText==='上班'&&example.note==='Personal context'&&
   example.meaning==='He goes to work.'&&example.source==='Book p. 3'));
 }finally{await a.run('captureDraftWrites');a.dom.window.close();}
});

test('Capture asks for an ambiguous sense and retries an unavailable lesson without a partial save',async()=>{
 const state=learnerFixture();
 state.entries.push({id:'go',simplified:'行',pinyin:'xíng',meaning:'to go'},
  {id:'row',simplified:'行',pinyin:'háng',meaning:'row'});
 const a=app(state);
 try{
  a.w.localStorage.setItem('myCelloCaptureLastLesson','removed');
  a.run('captureRender()');manual(a,'行');
  assert.equal(a.$('capStep').textContent,'Step 2 of 3');
  assert.match(a.$('capStatus').textContent,/Choose the reading/);
  a.$('capExisting').value='row';a.$('capExisting').dispatchEvent(new a.w.Event('change'));
  a.$('capConfirm').click();
  assert.equal(a.$('capLesson').value,'removed');
  assert.match(a.$('capLessonWarning').textContent,/unavailable/);
  assert.equal(a.$('capSave').disabled,true);
  await a.run('captureSave()');
  assert.match(a.$('capStatus').textContent,/Not saved.*lesson no longer exists/);
  assert.deepEqual(JSON.parse(a.w.localStorage.getItem('mandarinAppV2')),state);
  a.w.prompt=()=> 'New lesson';
  a.$('capNewLesson').click();
  await a.run('captureSave()');
  const saved=JSON.parse(a.w.localStorage.getItem('mandarinAppV2'));
  assert.equal(saved.entries.filter(entry=>entry.simplified==='行').length,2);
  assert.deepEqual(saved.lessons.find(lesson=>lesson.title==='New lesson').items,['row']);
  assert.equal(saved.entries.find(entry=>entry.id==='row').meaning,'row');
 }finally{await a.run('captureDraftWrites');a.dom.window.close();}
});

test('lesson Capture keeps its destination through camera reset and reopening a saved draft',async()=>{
 const state={entries:[],lessons:[{id:'personal',title:'My lesson',kind:'book',items:[]},{id:'other',title:'Other lesson',kind:'book',items:[]}],examples:[],palace:{},reviews:{}};
 const a=app(state,false);
 try{
  a.w.document.querySelector('[data-lesson="personal"]').click();
  a.$('addLessonWords').click();
  a.$('capOpen').click();
  assert.equal(a.$('capLesson').value,'personal');
  a.w.previousDraft={text:'山',verified:true,selection:{start:0,end:1,text:'山'},form:{capLesson:'other'}};
  await a.run('captureResume=previousDraft;captureRestore()');
  assert.equal(a.$('capLesson').value,'personal');
  await a.run('captureSave()');
  assert.match(a.$('capStatus').textContent,/saved to lesson: My lesson/);
  a.$('capBackToLesson').click();
  assert.equal(a.$('title').textContent,'My lesson');
  assert.match(a.$('app').textContent,/Words in this lesson \(1\)/);
  const saved=JSON.parse(a.w.localStorage.getItem('mandarinAppV2'));
  assert.equal(saved.lessons[1].items.length,0);
 }finally{a.dom.window.close()}
});

test('editing verified text disables save and stores corrected draft',async()=>{const a=app();manual(a,'她今天非常');a.run('captureSetSelection(0,1)');a.$('capText').value='她今天很好';a.$('capText').dispatchEvent(new a.w.Event('input'));assert.equal(a.$('capSave').disabled,true);await a.run('capturePersistDraft()');const draft=await a.run("captureDraftStore('get')");assert.equal(draft.text,'她今天很好');assert.equal(draft.verified,false);a.dom.window.close();});
test('storage quota failure does not publish a partial vocabulary transaction or claim success',async()=>{const a=app();manual(a,'她今天非常');a.run('captureSetSelection(3,5)');a.w.Storage.prototype.setItem=function(){throw new a.w.DOMException('Full','QuotaExceededError');};a.$('capSave').click();await tick();assert.equal(a.run('db.entries.some(e=>e.simplified==="非常")'),false);assert.match(a.$('capStatus').textContent,/Not saved/);assert.equal(a.$('capText').value,'她今天非常');a.dom.window.close();});
test('second-tab changes are detected before vocabulary save',async()=>{const a=app();manual(a,'她今天非常');a.run('captureSetSelection(3,5)');a.w.localStorage.setItem('mandarinAppV2','{"otherTab":true}');a.$('capSave').click();await tick();assert.match(a.$('capStatus').textContent,/another tab/);assert.equal(a.w.localStorage.getItem('mandarinAppV2'),'{"otherTab":true}');a.dom.window.close();});
test('camera permission resolving after leaving stops every track',async()=>{const a=app();let resolve;let stopped=0;a.w.navigator.mediaDevices={getUserMedia:()=>new Promise(r=>resolve=r)};a.$('capOpen').click();a.run("select('library')");resolve({getTracks:()=>[{stop:()=>stopped++}]});await tick();assert.equal(stopped,1);a.dom.window.close();});
test('diagnostics and displayed crop are the same blob submitted to OCR; raw lines preserved',async()=>{const a=app();let received;const blob=new a.w.Blob(['real-crop'],{type:'image/png'});a.w.testCrop=blob;a.run('captureCropBlob=testCrop');a.w.Tesseract={createWorker:async()=>({setParameters:async()=>{},recognize:async b=>{received=b;return {data:{text:'她今天非常。\n人人都好。',confidence:90,lines:[]}};},terminate:async()=>{}})};
 await a.run('captureRecognize()');assert.equal(received,blob);assert.equal(a.$('capText').value,'她今天非常。\n人人都好。');assert.equal(a.$('capSave').disabled,true);assert.match(a.run('captureDiagnostic.raw'),/人人/);a.dom.window.close();});
test('late OCR after cancel cannot replace manually corrected text',async()=>{const a=app();let finish;a.w.testCrop=new a.w.Blob(['crop']);a.run('captureCropBlob=testCrop');a.w.Tesseract={createWorker:async()=>({setParameters:async()=>{},recognize:()=>new Promise(r=>finish=r),terminate:async()=>{}})};const promise=a.run('captureRecognize()');await tick();a.$('capCancel').click();manual(a,'她今天很好');finish({data:{text:'错误',confidence:90}});await promise;assert.equal(a.$('capText').value,'她今天很好');a.dom.window.close();});
test('OCR engine failure preserves corrected input and requires review before saving',async()=>{
 const a=app();
 try{
  manual(a,'她今天非常');
  a.$('capBack').click();a.$('capBack').click();
  a.w.testCrop=new a.w.Blob(['crop']);a.run('captureCropBlob=testCrop');
  a.w.Tesseract={createWorker:async()=>{throw Error('model download unavailable');}};
  await a.run('captureRecognize()');
  assert.equal(a.$('capText').value,'她今天非常');
  assert.match(a.$('capStatus').textContent,/Recognition failed/);
  assert.equal(a.$('capSave').disabled,true);
  a.$('capManual').click();a.$('capConfirm').click();
  assert.equal(a.$('capSave').disabled,false);
 }finally{await a.run('capturePersistDraft()');a.dom.window.close();}
});
test('Capture keeps the selected lesson across photo reset and restore and queues 司机 with reference metadata', async () => {
 const state=learnerFixture();
 const a=app(state);
 const restored=app(state);
 try{
  a.$('capLesson').value='private';
  a.$('capLesson').dispatchEvent(new a.w.Event('input'));
  a.w.photo=new a.w.Blob(['photo']);
  await a.run('captureReset();captureAcceptPhoto(photo)');
  assert.equal(a.$('capLesson').value,'private');
  manual(a,'司机');
  await a.run('capturePersistDraft()');
  restored.w.draft=await a.run("captureDraftStore('get')");
  const queries=[];
  restored.w.Worker=class {
   postMessage({query}){
    queries.push(query);
    queueMicrotask(()=>this.onmessage({data:{words:[{simplified:'司机',traditional:'司機',pinyin:'si1 ji1',meaning:'driver; chauffeur; CL:個|个[ge4]'}]}}));
   }
   terminate(){}
  };
  await restored.run('captureResume=draft;captureRestore()');
  assert.equal(restored.$('capLesson').value,'private');
  assert.equal(restored.$('capSelected').textContent,'Selected: 司机');
  await restored.run('captureSave()');
  const saved=JSON.parse(restored.w.localStorage.getItem('mandarinAppV2'));
  const word=saved.entries.find(entry=>entry.simplified==='司机');
  assert.equal(word.pinyin,'sījī');
  assert.equal(word.meaning,'driver; chauffeur');
  assert.ok(saved.lessons[0].items.includes(word.id));
  assert.equal(saved.dictionarySubmissions.find(job=>job.localId===word.id).mode,'new');
  assert.deepEqual(queries,['司机']);
  assert.match(restored.$('capStatus').textContent,/saved to lesson: Fixture lesson.*Waiting to sync/);
 }finally{a.dom.window.close();restored.dom.window.close();}
});

test('Capture matches shared metadata by exact Hanzi and keeps an unmatched word and private multi-line text distinct', async () => {
 const origin='https://mylexigomandarin.mamielemonde.com';
 const a=app(learnerFixture(),true,origin,undefined,origin+'/');
 try{
  const calls=[];
  a.w.captureSend=async (init)=>{
   const body=JSON.parse(init.body);
   calls.push(body);
   const word=body.hanzi==='司机'?{id:centralWord,hanzi:'司机',pinyin:'sījī',meaning_en:'driver'}:null;
   return {ok:true,json:async()=>({word,ambiguous:false})};
  };
  a.run('dictionaryAuth.account=()=>({id:"pilot"});dictionaryAuth.send=captureSend');
  manual(a,'司机');
  a.$('capNote').value='private context';
  await a.run('captureSave()');
  manual(a,'旯旮');
  await a.run('captureSave()');
  assert.match(a.$('capStatus').textContent,/Needs clarification.*Add pinyin and an English meaning/);
  manual(a,'司机\n她');
  assert.equal(a.$('capKind').selectedOptions[0].textContent,'More than one line');
  await a.run('captureSave()');
  const saved=JSON.parse(a.w.localStorage.getItem('mandarinAppV2'));
  const driver=saved.entries.find(word=>word.simplified==='司机');
  assert.equal(driver.centralDictionaryId,centralWord);
  assert.equal(driver.meaning,'driver');
  assert.equal(saved.dictionarySubmissions.find(job=>job.localId===driver.id).mode,'lookup');
  const unknown=saved.entries.find(word=>word.simplified==='旯旮');
  assert.equal(saved.dictionarySubmissions.find(job=>job.localId===unknown.id).mode,'new');
  const multiline=saved.entries.find(word=>word.simplified==='司机\n她');
  assert.equal(multiline.type,'sentence');
  assert.ok(!saved.dictionarySubmissions.some(job=>job.localId===multiline.id));
  assert.deepEqual(calls,[{mode:'capture-lookup',hanzi:'司机'},{mode:'capture-lookup',hanzi:'旯旮'}]);
 }finally{a.dom.window.close();}
});

for (const interruption of ['', 'visibilitychange', 'pagehide']) {
 test(`recognized 司机 saves to My Words and IndexedDB with hosted intake paused${interruption ? ` after ${interruption}` : ''}`, async () => {
  const origin = 'https://mylexigomandarin.mamielemonde.com';
  const a = app(learnerFixture(), true, origin, (w, run) => {
   run(fs.readFileSync(path.join(dir, 'progress-store.js'), 'utf8'));
  }, origin + '/');
  try {
   const requests = [];
   a.w.fetch = async (url) => { requests.push(String(url)); return { ok: false }; };
   a.w.testCrop = new a.w.Blob(['crop']);
   a.run('captureCropBlob=testCrop');
   a.w.Tesseract = { createWorker: async () => ({
    setParameters: async () => {},
    recognize: async () => ({ data: { text: '司机', confidence: 95 } }),
    terminate: async () => {},
   }) };
   await a.run('captureRecognize()');
   a.$('capConfirm').click();
   assert.equal(a.$('capSelected').textContent, 'Selected: 司机');
   assert.equal(a.$('capKind').value, 'expression');
   assert.match(a.$('capLookup').textContent, /New entry/);
   a.$('capPinyin').value = 'sījī';
   a.$('capMeaning').value = 'driver';

   if (interruption === 'visibilitychange') {
    for (const hidden of [true, false]) {
     Object.defineProperty(a.w.document, 'hidden', { configurable: true, value: hidden });
     a.w.document.dispatchEvent(new a.w.Event('visibilitychange'));
    }
   } else if (interruption === 'pagehide') {
    a.w.dispatchEvent(new a.w.PageTransitionEvent('pagehide', { persisted: true }));
    a.w.dispatchEvent(new a.w.PageTransitionEvent('pageshow', { persisted: true }));
   }

   assert.equal(a.$('capSave').disabled, false);
   a.$('capSave').click();
   await a.run('learningStore.flush()');
   const checkpoint = await a.run('learningStore.read()');
   const saved = checkpoint.database.entries.find(word => word.simplified === '司机');
   assert.ok(saved);
   assert.equal(saved.meaning, 'driver');
   assert.equal(checkpoint.database.dictionarySubmissions.filter(job => job.localId === saved.id && job.mode === 'new').length, 1);
   assert.equal(checkpoint.database.reviews['known-local'].next, 105);
   assert.match(a.$('capStatus').textContent, /Saved new entry.*司机.*Saved on this device/);
   await a.run('captureDraftWrites');
   a.$('capSelectAll').click();
   assert.equal(a.$('capExisting').value, saved.id);
   assert.equal(a.$('capMeaning').value, 'driver');
   a.$('capSave').click();
   await a.run('learningStore.flush()');
   const afterReuse = await a.run('learningStore.read()');
   assert.equal(afterReuse.database.entries.filter(word => word.simplified === '司机').length, 1);
   assert.equal(afterReuse.database.dictionarySubmissions.filter(job => job.localId === saved.id).length, 1);
   assert.match(a.$('capStatus').textContent, /Updated existing entry.*司机/);
   [...a.$('capSaved').querySelectorAll('button')].find(button=>button.textContent==='Open My Words').click();
   assert.match(a.$('app').textContent, /司机/);
   assert.equal(requests.some(url => url.includes('vocabulary-intake')), false);
  } finally {
   await a.run('captureDraftWrites');
   a.dom.window.close();
  }
 });
}
test('crop preview draws only selected source pixels and exposes that exact blob to recognition',async()=>{const a=app();let draw;const crop=new a.w.Blob(['selected-pixels'],{type:'image/png'});Object.defineProperty(a.$('capPhoto'),'naturalWidth',{value:3000});Object.defineProperty(a.$('capPhoto'),'naturalHeight',{value:2000});a.$('capOptimize').checked=false;a.w.HTMLCanvasElement.prototype.getContext=()=>({drawImage:(...args)=>{draw=args;}});a.w.HTMLCanvasElement.prototype.toBlob=function(fn){fn(crop);};a.run('captureCrop={x:.25,y:.5,w:.5,h:.25}');await a.run('capturePreviewCrop()');assert.deepEqual(draw.slice(1),[750,1000,1500,500,0,0,1500,500]);assert.equal(a.run('captureCropBlob'),crop);assert.match(a.$('capCropPreview').src,/blob:test/);a.dom.window.close();});
test('oversized print keeps the original crop for review and sends the optimized crop to OCR at any preview zoom',async()=>{
 const a=app();
 try{
  a.w.photo=new a.w.Blob(['camera photo'],{type:'image/png'});
  await a.run('captureAcceptPhoto(photo)');
  const source=a.$('capPhoto');
  Object.defineProperties(source,{naturalWidth:{value:1080},naturalHeight:{value:1920}});
  const pixels=[],ocrInput=new a.w.Blob(['optimized crop'],{type:'image/png'});
  a.w.HTMLCanvasElement.prototype.getContext=()=>({
   drawImage:(...args)=>pixels.push(args),
   getImageData:(_x,_y,width,height)=>({data:new Uint8Array(width*height*4)})
  });
  a.w.HTMLCanvasElement.prototype.toBlob=function(callback){callback(ocrInput);};
  a.run('captureCrop={x:250/1080,y:390/1920,w:650/1080,h:320/1920}');
  await a.run('capturePreviewCrop()');
  assert.deepEqual(pixels[0].slice(1),[250,390,650,320,0,0,650,320]);
  assert.deepEqual(pixels[1].slice(1),[0,0,163,80]);
  assert.equal(a.$('capReviewCrop').style.aspectRatio,'650 / 320');
  assert.equal(a.$('capReviewPhoto').src,source.src);
  assert.notEqual(a.$('capCropPreview').src,source.src);
  assert.match(a.$('capOcrSize').textContent,/163 × 80.*25%/);
  const crop=a.run('JSON.stringify(captureCrop)');
  a.$('capZoom').value='200%';
  a.$('capZoom').dispatchEvent(new a.w.Event('change'));
  assert.equal(a.$('capStage').style.getPropertyValue('--crop-zoom'),'200%');
  assert.equal(a.run('JSON.stringify(captureCrop)'),crop);
  assert.equal(pixels.length,2);
  let recognized;
  a.w.Tesseract={createWorker:async()=>({
   setParameters:async()=>{},recognize:async blob=>{recognized=blob;return {data:{text:'医院',confidence:96}};},
   terminate:async()=>{}
  })};
  await a.run('captureRecognize()');
  assert.equal(recognized,ocrInput);
  assert.equal(a.$('capText').value,'医院');
  assert.equal(a.$('capReviewPhoto').src,source.src);
 }finally{await a.run('capturePersistDraft()');a.dom.window.close();}
});

test('touch chooses the nearest crop corner when hit areas overlap and leaves the crop body scrollable',()=>{
 const a=app();
 try{
  const photo=a.$('capPhoto'),box=a.$('capBox'),handles=[...box.querySelectorAll('.crop-handle')];
  assert.deepEqual(handles.map(button=>button.dataset.handle),['nw','ne','sw','se']);
  Object.defineProperty(photo,'naturalWidth',{value:1080});
  photo.getBoundingClientRect=()=>({left:0,top:0,width:200,height:200});
  let captures=0;
  box.setPointerCapture=()=>{captures++;};
  handles.forEach((button,index)=>{
   const x=index%2===0?60:80,y=index<2?60:80;
   button.getBoundingClientRect=()=>({left:x-24,right:x+24,top:y-24,bottom:y+24});
  });
  a.run('captureCrop={x:.3,y:.3,w:.1,h:.1}');
  const before=a.run('JSON.stringify(captureCrop)');
  box.onpointerdown({button:0,pointerType:'touch',target:box,preventDefault:()=>assert.fail('touch scroll prevented')});
  assert.equal(captures,0);
  // The browser can report the last painted handle even though the finger is nearest top left.
  box.onpointerdown({button:0,pointerType:'touch',pointerId:1,target:handles[3],clientX:61,clientY:62,preventDefault(){}});
  box.onpointermove({pointerId:1,clientX:51,clientY:52});
  assert.equal(captures,1);
  const after=JSON.parse(a.run('JSON.stringify(captureCrop)'));
  assert.notEqual(JSON.stringify(after),before);
  for(const [actual,expected] of [[after.x,.25],[after.y,.25],[after.w,.15],[after.h,.15]]){
   assert.ok(Math.abs(actual-expected)<1e-6);
  }
 }finally{a.dom.window.close();}
});
test('restoring a draft retains manual pinyin, translation and selected expression',async()=>{const a=app();manual(a,'她今天非常');a.run('captureSetSelection(3,5)');a.$('capPinyin').value='fēicháng';a.$('capMeaning').value='very';a.$('capTranslation').value='She is very…';await a.run('capturePersistDraft()');const draft=await a.run("captureDraftStore('get')");a.w.savedDraft=draft;a.run('captureResume=savedDraft;captureSession.clear();captureForm={};captureRestore()');assert.equal(a.$('capPinyin').value,'fēicháng');assert.equal(a.$('capMeaning').value,'very');assert.equal(a.$('capTranslation').value,'She is very…');assert.equal(a.run('captureSelection.text'),'非常');a.dom.window.close();});
test('captured source text is rendered as text, never as injected HTML',async()=>{const a=app();manual(a,'她<script>alert(1)</script>');a.run('captureSetSelection(0,captureSession.text.length)');a.$('capKind').value='sentence';a.$('capSave').click();await tick();a.run("select('library')");assert.equal(a.w.document.querySelectorAll('#app script').length,0);assert.match(a.$('app').textContent,/<script>/);a.dom.window.close();});
test('changing the crop preserves corrected text as an unverified draft',()=>{const a=app();manual(a,'她今天很好');a.run('captureChangeCrop({x:.1,y:.1,w:.8,h:.8})');assert.equal(a.$('capText').value,'她今天很好');assert.equal(a.run('captureSession.verified'),false);assert.match(a.$('capStatus').textContent,/kept as a draft/);a.dom.window.close();});

test('camera failure keeps the draft and a successfully acquired replacement clears it without changing vocabulary',async()=>{
 const a=app();manual(a,'她今天非常');a.run('captureSetSelection(0,1)');a.$('capSource').value='Old book';a.$('capPinyinCorrect').value='wu';a.run('captureOfferPinyin();capturePhoto=new Blob(["old-photo"]);captureCropBlob=new Blob(["old-crop"]);capturePhotoURL="blob:old-photo";captureCropURL="blob:old-crop"');
 await a.run('capturePersistDraft()');const before=a.run('JSON.stringify(db)');
 a.$('capBack').click();a.$('capBack').click();
 a.w.navigator.mediaDevices={getUserMedia:async()=>{throw new a.w.DOMException('Denied','NotAllowedError');}};
 a.$('capOpen').click();await tick();
 assert.match(a.$('capCameraStatus').textContent,/denied/);
 assert.equal((await a.run("captureDraftStore('get')")).text,'她今天非常');
 assert.equal(a.$('capSource').value,'Old book');
 a.w.photo=new a.w.Blob(['new-photo']);await a.run('captureAcceptPhoto(photo)');
 assert.equal(a.$('capCropPanel').classList.contains('hidden'),false);
 for(const id of ['capReview','capSavePanel','capRecover'])assert.equal(a.$(id).classList.contains('hidden'),true,id);
 for(const id of ['capText','capPinyinCorrect','capSource','capPinyin','capMeaning'])assert.equal(a.$(id).value,'',id);
 assert.equal(a.$('capPinyinChoices').children.length,0);assert.notEqual(a.$('capPhoto').getAttribute('src'),'blob:old-photo');
 assert.equal(a.run('capturePhoto'),a.w.photo);assert.equal(a.run('captureCropBlob'),null);assert.equal(a.run('captureSelection'),null);assert.equal(a.$('capSave').disabled,true);
 await a.run('captureDraftWrites');assert.equal(await a.run("captureDraftStore('get')"),undefined);assert.equal(a.run('JSON.stringify(db)'),before);
 await a.run('capturePersistDraft()');a.dom.window.close();
});
test('new photo shows crop step while review remains hidden until recognition',async()=>{
 const a=app();manual(a,'她今天非常');a.w.photo=new a.w.Blob(['new-photo']);await a.run('captureAcceptPhoto(photo)');
 assert.equal(a.$('capCropPanel').classList.contains('hidden'),false);assert.equal(a.$('capReview').classList.contains('hidden'),true);assert.equal(a.$('capText').value,'');a.dom.window.close();
});
test('reset invalidates late recognition results',async()=>{
 const a=app();let finish;a.w.testCrop=new a.w.Blob(['crop']);a.run('captureCropBlob=testCrop');a.w.Tesseract={createWorker:async()=>({setParameters:async()=>{},recognize:()=>new Promise(r=>finish=r),terminate:async()=>{}})};
 const pending=a.run('captureRecognize()');await tick();a.run('captureReset()');finish({data:{text:'旧照片',confidence:90}});await pending;
 assert.equal(a.$('capText').value,'');assert.equal(a.$('capReview').classList.contains('hidden'),true);assert.equal(a.$('capSave').disabled,true);a.dom.window.close();
});

test('complete existing September entry, link HSK, reload and keep English hidden',async()=>{
 const a=app();a.run("db.entries.push({id:'september',simplified:'九月',pinyin:'',meaning:'',type:'expression'});db.lessons.push({id:'hsk',title:'HSK',items:[]});captureRender()");
 manual(a,'九月');a.run('captureSetSelection(0,2)');
 assert.equal(a.$('capPinyin').readOnly,false);assert.equal(a.$('capMeaning').readOnly,false);
 a.$('capPinyin').value='jiǔyuè';a.$('capMeaning').value='September';a.$('capLesson').value='hsk';a.$('capSave').click();await tick();
 assert.match(a.$('capStatus').textContent,/saved to lesson: HSK/);
 const saved=JSON.parse(a.w.localStorage.getItem('mandarinAppV2'));
 assert.equal(saved.entries.filter(e=>e.simplified==='九月').length,1);assert.equal(saved.entries.find(e=>e.id==='september').pinyin,'jiǔyuè');assert.equal(saved.entries.find(e=>e.id==='september').meaning,'September');
 const b=app(saved);b.run("openLesson('hsk')");b.$('startPractice').click();assert.equal(b.w.document.querySelector('.py').textContent,'jiǔyuè');assert.equal(b.$('englishAnswer').textContent,'September');assert.equal(b.$('englishAnswer').classList.contains('hidden'),true);
 b.w.document.querySelector('[data-act="english"]').click();assert.equal(b.$('englishAnswer').classList.contains('hidden'),false);
 a.dom.window.close();b.dom.window.close();
});
test('existing pinyin and meaning remain protected while missing French can be completed',async()=>{
 const a=app();manual(a,'她');a.run('captureSetSelection(0,1)');assert.equal(a.$('capPinyin').readOnly,true);assert.equal(a.$('capMeaning').readOnly,true);assert.equal(a.$('capMeaningFr').readOnly,false);
 a.$('capMeaningFr').value='elle';a.$('capSave').click();await tick();assert.equal(a.run("db.entries.find(e=>e.simplified==='她').meaning_fr"),'elle');assert.match(a.$('capStatus').textContent,/Dictionary only/);a.dom.window.close();
});


test('capture saves personal entry, opens exact word, and persists dictionary review independently of SRS',async()=>{
 const a=app();manual(a,'九月');a.run('captureSetSelection(0,2)');a.$('capPinyin').value='jiǔyuè';a.$('capMeaning').value='September';a.$('capMeaningFr').value='septembre';a.$('capSave').click();await tick();
 assert.match(a.$('capStatus').textContent,/Saved on this device/);
 const saved=JSON.parse(a.w.localStorage.getItem('mandarinAppV2'));const e=saved.entries.find(x=>x.simplified==='九月');assert.equal(e.dictionaryReview,'pending');assert.equal(e.sound,'dtsiuyue');
 a.w.document.querySelector('#capSaved button').click();assert.equal(a.$('dictPinyin').value,'jiǔyuè');assert.match(a.$('app').textContent,/九月/);assert.equal(a.run('currentEntry().id'),e.id);
 assert.equal(a.$('dictPronunciationHint').placeholder,a.run('displaySound(currentEntry())'));
 a.$('dictPronunciationHint').value='djiou-yué';a.$('dictForm').dispatchEvent(new a.w.Event('submit',{cancelable:true}));
 assert.match(a.$('dictStatus').textContent,/Saved on this device. Waiting to sync/);
 const after=JSON.parse(a.w.localStorage.getItem('mandarinAppV2'));assert.equal(after.entries.find(x=>x.id===e.id).meaning_fr,'septembre');assert.equal(after.entries.find(x=>x.id===e.id).srsEligible,false);assert.deepEqual(after.reviews,saved.reviews);
 const b=app(after);b.run("dictionaryFilter='pending';select('library')");assert.equal([...b.w.document.querySelectorAll('[data-open]')].some(x=>x.dataset.open===e.id),false);
 b.run(`openDictionaryEntry('${e.id}')`);assert.equal(b.$('dictMeaning').value,'September');assert.equal(b.$('dictPronunciationHint').value,'djiou-yué');assert.equal(b.$('cardSoundHint').textContent,'djiou-yué');
 b.$('dictPronunciationHint').value='';b.$('dictSave').click();assert.equal(b.run('currentEntry().pronunciationHint'),undefined);assert.notEqual(b.$('dictPronunciationHint').value,'djiou-yué');
 a.dom.window.close();b.dom.window.close();
});
test('an edited pronunciation hint overrides the built-in hint in lesson practice',()=>{
 const a=app(undefined,false);
 try{
  a.run("openDictionaryEntry('s0')");
  assert.equal(a.$('dictPronunciationHint').placeholder,'ii');
  a.$('dictPronunciationHint').value='ee (high and steady)';
  a.$('dictSave').click();
  a.run("openLesson('L1')");
  a.$('startPractice').click();
  assert.equal(a.$('cardSoundHint').closest('[hidden]'),a.$('cardReading'));
  a.$('app').querySelector('[data-act="pinyin"]').click();
  assert.equal(a.$('cardSoundHint').closest('[hidden]'),null);
  assert.equal(a.$('cardSoundHint').textContent,'ee (high and steady)');
  assert.equal(a.$('cardPinyin').textContent,'yī');
 }finally{a.dom.window.close()}
});

test('pinyin corrections preserve the original pronunciation hint and personal edits after reload',()=>{
 const state={entries:[{id:'word',simplified:'行',pinyin:'xíng',meaning:'line'}],lessons:[],examples:[],palace:{},reviews:{}};
 const a=app(state,false);
 let b;
 try{
  a.run("openDictionaryEntry('word')");
  assert.equal(a.$('dictPronunciationHint').placeholder,'sing');
  a.$('dictPinyin').value='háng';
  a.$('dictSave').click();
  assert.equal(a.$('cardPinyin').textContent,'háng');
  assert.equal(a.$('cardSoundHint').textContent,'sing');
  assert.equal(a.run("entry('word').sound"),'sing');

  a.$('dictPronunciationHint').value='HAng';
  a.$('dictSave').click();
  assert.equal(a.$('cardPinyin').textContent,'háng');
  a.$('dictPinyin').value='háng háng';
  a.$('dictSave').click();
  const saved=JSON.parse(a.w.localStorage.getItem('mandarinAppV2'));
  assert.equal(saved.entries.length,1);
  b=app(saved,false);
  b.run("openDictionaryEntry('word')");
  assert.equal(b.$('dictPinyin').value,'háng háng');
  assert.equal(b.$('dictPronunciationHint').value,'HAng');
  b.$('dictPronunciationHint').value='';
  b.$('dictSave').click();
  assert.equal(b.$('dictPronunciationHint').placeholder,'sing');
  assert.equal(b.$('dictPinyin').value,'háng háng');
 }finally{a.dom.window.close();b?.dom.window.close()}
});

test('dictionary classifies legacy and incomplete captures separately and requires fields to mark checked',()=>{
 const a=app();a.run("db.entries.push({id:'legacy',simplified:'九月',pinyin:'jiǔyuè',meaning:'September',srsEligible:false},{id:'missing',simplified:'工作',pinyin:'',meaning:''});db.examples.push({entryId:'legacy',surface:'九月',sourceType:'manual'});dictionaryFilter='pending';select('library')");
 assert.equal(a.w.document.querySelectorAll('[data-open]').length,0);
 a.run("dictionaryFilter='unverified';renderLibrary()");
 assert.equal(a.w.document.querySelector('[data-open]').dataset.open,'legacy');
 a.run("dictionaryFilter='clarification';renderLibrary()");
 assert.equal(a.w.document.querySelector('[data-open]').dataset.open,'missing');
 a.run("openDictionaryEntry('missing')");a.$('dictForm').dispatchEvent(new a.w.Event('submit',{cancelable:true}));assert.match(a.$('dictStatus').textContent,/Not saved/);assert.notEqual(a.run("entry('missing').dictionaryReview"),'reviewed');a.dom.window.close();
});
test('correcting Chinese text updates lesson practice while preserving its saved record and source',()=>{
 const state={
  entries:[{id:'phrase',simplified:'星期五下午 Source: https://example.com',pinyin:'',meaning:'',type:'expression',srsEligible:true}],
  lessons:[{id:'easy',title:'My Easy Lesson',items:['phrase']}],
  reviews:{phrase:{next:123,strength:4,interval:5,streak:7}},
  lessonPractice:{phrase:{passes:3}},
  examples:[{entryId:'phrase',surface:'星期五下午',source:'https://example.com'}],
  palace:{}
 };
 const a=app(state,false);
 try{
  a.w.document.querySelector('nav [data-tab="library"]').click();
  a.w.document.querySelector('[data-open="phrase"]').click();
  assert.match(a.$('dictHanzi').value,/Source:/);
  assert.ok(a.$('dictPreview').querySelector('.card-glyph > .glyph'));
  a.$('dictHanzi').value='Source: https://example.com';
  a.$('dictSave').click();
  assert.match(a.$('dictStatus').textContent,/Enter the Chinese/);
  a.$('dictHanzi').value='星期五下午';
  a.$('dictPinyin').value='xīngqīwǔ xiàwǔ';
  a.$('dictMeaning').value='Friday afternoon';
  a.$('dictSave').click();
  const saved=JSON.parse(a.w.localStorage.getItem('mandarinAppV2'));
  assert.equal(saved.entries[0].id,'phrase');
  assert.equal(saved.entries[0].simplified,'星期五下午');
  const preview=a.$('dictPreview').querySelector('.card-glyph > .glyph');
  assert.equal(preview.textContent,'星期五下午');
  assert.equal(preview.parentElement.style.getPropertyValue('--glyph-length'),'5');
  for(const key of ['lessons','reviews','lessonPractice','examples'])assert.deepEqual(saved[key],state[key]);
  a.w.document.querySelector('nav [data-tab="lessons"]').click();
  a.w.document.querySelector('[data-lesson="easy"]').click();
  a.$('startPractice').click();
  const glyph=a.$('app').querySelector('.card-glyph > .glyph');
  assert.equal(glyph.textContent,'星期五下午');
  assert.equal(glyph.parentElement.style.getPropertyValue('--glyph-length'),'5');
 }finally{a.dom.window.close()}
});

test('failed dictionary review save preserves stored and in-memory entry',()=>{
 const a=app();a.run("openDictionaryEntry('s0')");const before=a.run('JSON.stringify(db)');const stored=a.w.localStorage.getItem('mandarinAppV2');
 a.$('dictMeaning').value='changed';a.w.Storage.prototype.setItem=function(){throw Error('Storage full');};a.$('dictSave').click();assert.match(a.$('dictStatus').textContent,/Not saved/);assert.equal(a.run('JSON.stringify(db)'),before);assert.equal(a.w.localStorage.getItem('mandarinAppV2'),stored);a.dom.window.close();
});
test('review editing preserves lesson links, examples and existing SRS history; recapture requeues same entry',async()=>{
 const a=app();a.run("db.entries.find(e=>e.simplified==='她').dictionaryReview='reviewed';db.reviews.s23={next:123,strength:4,interval:5,streak:7};");
 const before=a.run('JSON.stringify(db.reviews)');manual(a,'她');a.run('captureSetSelection(0,1)');a.$('capSave').click();await tick();assert.equal(a.run("db.entries.filter(e=>e.simplified==='她').length"),1);assert.equal(a.run("db.entries.find(e=>e.simplified==='她').dictionaryReview"),'pending');
 const state=a.run('JSON.stringify([db.lessons,db.examples])');a.run("openDictionaryEntry(db.entries.find(e=>e.simplified==='她').id)");a.$('dictForm').dispatchEvent(new a.w.Event('submit',{cancelable:true}));assert.equal(a.run('JSON.stringify(db.reviews)'),before);assert.equal(a.run('JSON.stringify([db.lessons,db.examples])'),state);a.dom.window.close();
});
test('dictionary review detects other-tab saves and navigation keeps lesson grading on lesson word',()=>{
 const a=app();a.run("openDictionaryEntry('s0')");a.w.localStorage.setItem('mandarinAppV2','{"newTab":true}');a.$('dictMeaning').value='changed';a.$('dictSave').click();assert.match(a.$('dictStatus').textContent,/another tab/);assert.equal(a.run("entry('s0').meaning"),'one');
 a.w.localStorage.removeItem('mandarinAppV2');a.run("storageBaseline=null;select('lessons');openLesson('L2')");a.$('startPractice').click();const id=a.run('entry(activeLesson.items[0]).id');a.w.document.querySelector('[data-act="next"]').click();assert.equal(a.run(`db.lessonPractice['${id}'].passes`),1);assert.equal(a.run('db.lessonPractice.s0'),undefined);a.dom.window.close();
});

test('Palaces create a photo-backed room, link the chosen reading, and persist moved pins and removal',async()=>{
 const state={entries:[{id:'walk',simplified:'行',pinyin:'xíng',meaning:'walk'},{id:'line',simplified:'行',pinyin:'háng',meaning:'line'}],lessons:[],examples:[],palace:{},reviews:{}};
 const a=app(state,false);
 let b;
 try{
  a.w.HTMLDialogElement.prototype.showModal=function(){this.open=true};
  a.w.HTMLDialogElement.prototype.close=function(){this.open=false};
  a.w.HTMLImageElement.prototype.decode=async()=>{};
  a.w.document.querySelector('[data-tab="palaces"]').click();
  assert.equal(a.$('palacePicker').value,'home');
  assert.equal(a.$('palaceLoadHome'),null);
  a.$('palaceNew').click();
  a.$('palaceName').value='Living Room';
  Object.defineProperty(a.$('palaceFile'),'files',{value:[new a.w.File(['photo'],'room.webp',{type:'image/webp'})]});
  a.$('palacePhotoForm').dispatchEvent(new a.w.Event('submit',{cancelable:true}));
  await tick();
  const roomId=a.$('palacePicker').value;
  assert.notEqual(roomId,'home');
  assert.equal(a.$('palacePhoto').alt,'Living Room');

  a.$('palaceAdd').click();
  const available=a.$('palaceWordResults').querySelectorAll('button').length;
  assert.ok(available>30);
  assert.equal(a.$('palaceWordCount').textContent,`${available} words available`);
  a.$('palaceWordSearch').value='hang2';
  a.$('palaceWordSearch').dispatchEvent(new a.w.Event('input'));
  const matched=a.$('palaceWordResults').querySelectorAll('button').length;
  assert.ok(matched>0&&matched<available);
  assert.equal(a.$('palaceWordCount').textContent,`${matched} ${matched===1?'match':'matches'} · ${available} words available`);
  assert.match(a.$('palaceWordResults').textContent,/háng/);
  assert.doesNotMatch(a.$('palaceWordResults').textContent,/xíng/);
  a.$('palaceWordResults').querySelector('button').click();
  a.$('palaceScene').getBoundingClientRect=()=>({left:10,top:20,width:200,height:100});
  a.$('palaceScene').dispatchEvent(new a.w.MouseEvent('click',{bubbles:true,clientX:60,clientY:80}));
  assert.equal(a.$('palaceScene').querySelector('[data-pin]').style.getPropertyValue('--x'),'25cqw');
  a.$('palaceSave').click();
  const first=JSON.parse(a.w.localStorage.getItem('mandarinAppV2')).memoryPalaces[0].pins[0];
  assert.deepEqual([first.wordId,first.x,first.y],['line',.25,.6]);

  a.w.fetch=async url=>{
   if(url.endsWith('/man_vocabularyCard/line_hang2.png'))return {ok:true,blob:async()=>new a.w.Blob(['card'],{type:'image/png'})};
   assert.match(url,/subject_text=eq\./);
   return {ok:true,json:async()=>[{subject_type:'character',pinyin:'hang2',sense:'line',storage_bucket:'man_vocabularyCard',vocabulary_card_path:'line_hang2.png'}]};
  };
  a.$('palaceScene').querySelector('[data-pin]').click();
  assert.match(a.$('palaceCard').textContent,/háng/);
  await tick();
  assert.equal(a.$('memoryAidDlg').open,false);
  const cardImage=a.$('palaceCard').querySelector('img');
  assert.match(cardImage.getAttribute('src'),/^blob:/);
  cardImage.dispatchEvent(new a.w.Event('load'));
  assert.equal(cardImage.classList.contains('hidden'),false);
  const sceneBeforeMove=a.$('palaceScene');
  const photoBeforeMove=a.$('palacePhoto');
  const focusArgs=[];
  sceneBeforeMove.focus=options=>focusArgs.push(options);
  assert.ok(a.$('palaceMove').compareDocumentPosition(photoBeforeMove)&a.w.Node.DOCUMENT_POSITION_FOLLOWING);
  a.$('palaceMove').click();
  assert.equal(focusArgs[0].preventScroll,true);
  assert.equal(a.$('palaceMove').getAttribute('aria-pressed'),'true');
  assert.equal(a.$('palaceCard').querySelector('img'),cardImage);
  a.$('palaceScene').dispatchEvent(new a.w.KeyboardEvent('keydown',{key:'ArrowRight'}));
  a.$('palaceScene').dispatchEvent(new a.w.KeyboardEvent('keydown',{key:'Enter'}));
  assert.equal(a.$('palaceScene'),sceneBeforeMove);
  assert.equal(a.$('palacePhoto'),photoBeforeMove);
  assert.equal(a.$('palaceCard').querySelector('img'),cardImage);
  a.$('palaceSave').click();
  assert.equal(a.$('palaceScene'),sceneBeforeMove);
  const saved=JSON.parse(a.w.localStorage.getItem('mandarinAppV2'));
  assert.deepEqual(saved.memoryPalaces[0].pins[0],{...first,x:.275});
  assert.deepEqual(saved.reviews,state.reviews);

  b=app(saved,false);
  b.w.document.querySelector('[data-tab="palaces"]').click();
  b.$('palacePicker').value=roomId;
  b.$('palacePicker').dispatchEvent(new b.w.Event('change'));
  const pin=b.$('palaceScene').querySelector('[data-pin]');
  assert.ok(Math.abs(parseFloat(pin.style.getPropertyValue('--x'))-27.5)<1e-9);
  pin.click();
  b.$('palaceMove').click();
  const scene=b.$('palaceScene');
  scene.getBoundingClientRect=()=>({left:0,top:0,width:100,height:200});
  scene.setPointerCapture=id=>assert.equal(id,1);
  const pointer={target:pin,pointerId:1,isPrimary:true,button:0,clientX:28,clientY:120};
  scene.onpointerdown(pointer);
  scene.onpointerup(pointer);
  scene.dispatchEvent(new b.w.MouseEvent('click',{bubbles:true,clientX:28,clientY:120}));
  assert.equal(b.$('palaceMove').getAttribute('aria-pressed'),'true');
  b.$('palaceMove').click();
  assert.equal(b.$('palaceMove').getAttribute('aria-pressed'),'false');
  b.$('palaceMove').click();
  scene.onpointerdown(pointer);
  scene.onpointermove({pointerId:1,clientX:70,clientY:110});
  assert.equal(scene.querySelector('.palace-position').style.getPropertyValue('--x'),'70cqw');
  scene.onpointerup({pointerId:1,clientX:70,clientY:110});
  assert.equal(b.$('palaceScene'),scene);
  assert.equal(b.$('palaceScene').querySelector('[data-pin]').style.getPropertyValue('--x'),'70cqw');
  b.$('palaceRemove').click();
  b.$('palaceSave').click();
  assert.deepEqual(JSON.parse(b.w.localStorage.getItem('mandarinAppV2')).memoryPalaces[0].pins,[]);
 }finally{a.dom.window.close();b?.dom.window.close()}
});

test('local Palaces loads the private Home image through the admin server endpoint',async()=>{
 const a=app(undefined,false,'http://localhost:8080/mandarin/');
 try{
  a.w.HTMLImageElement.prototype.decode=async()=>{};
  a.w.fetch=async path=>{
   assert.equal(path,'/api/learner-palace-home');
   return {ok:true,blob:async()=>new a.w.Blob(['house'],{type:'image/webp'})};
  };
  a.w.document.querySelector('[data-tab="palaces"]').click();
  a.$('palaceLoadHome').click();
  await tick();
  assert.equal(a.$('palacePhoto').alt,'Home');
  a.$('palaceSave').click();
  assert.equal(JSON.parse(a.w.localStorage.getItem('mandarinAppV2')).memoryPalaces[0].id,'home');
 }finally{a.dom.window.close()}
});

test('hosted Palaces lists shared Supabase templates, previews the selected photo, and saves it',async()=>{
 const a=app(undefined,false);
 try{
  a.w.HTMLDialogElement.prototype.showModal=function(){this.open=true};
  a.w.HTMLDialogElement.prototype.close=function(){this.open=false};
  a.w.HTMLImageElement.prototype.decode=async()=>{};
  const calls=[];
  let finishFirstPhoto;
  a.w.fetch=async (url,options)=>{
   calls.push(url);
   if(options.method==='POST'){
    assert.equal(JSON.parse(options.body).prefix,'templates');
    return {ok:true,json:async()=>[{id:'bedroom',name:'bedroom.webp'},{name:'nested'}]};
   }
   assert.match(url,/\/memory_palaces\/templates\/bedroom\.webp$/);
   if(calls.length===2)await new Promise(resolve=>finishFirstPhoto=resolve);
   return {ok:true,blob:async()=>new a.w.Blob(['photo'],{type:'image/webp'})};
  };
  a.w.document.querySelector('[data-tab="palaces"]').click();
  a.$('palaceNew').click();
  const source=a.$('palacePhotoSource');
  source.value='gallery';
  source.dispatchEvent(new a.w.Event('change'));
  await tick();
  const choices=a.$('palaceGalleryPhoto');
  assert.deepEqual([...choices.options].map(option=>option.value),['','templates/bedroom.webp']);
  assert.equal(a.$('palacePhotoSubmit').disabled,true);
  choices.value='templates/bedroom.webp';
  choices.dispatchEvent(new a.w.Event('change'));
  source.value='device';
  source.dispatchEvent(new a.w.Event('change'));
  source.value='gallery';
  source.dispatchEvent(new a.w.Event('change'));
  await tick();
  finishFirstPhoto();
  await tick();
  assert.equal(choices.value,'');
  assert.equal(a.$('palaceGalleryPreview').hasAttribute('src'),false);
  assert.equal(a.$('palacePhotoSubmit').disabled,true);
  choices.value='templates/bedroom.webp';
  choices.dispatchEvent(new a.w.Event('change'));
  await tick();
  assert.equal(a.$('palaceGalleryPreview').classList.contains('hidden'),false);
  a.$('palaceName').value='Bedroom';
  a.$('palacePhotoForm').dispatchEvent(new a.w.Event('submit',{cancelable:true}));
  await tick();
  assert.equal(a.$('palacePhoto').alt,'Bedroom');
  a.$('palaceSave').click();
  assert.equal(JSON.parse(a.w.localStorage.getItem('mandarinAppV2')).memoryPalaces[0].name,'Bedroom');
  assert.equal(calls.length,3);
  assert.throws(()=>a.run('palaceSignedURL("https://example.com/storage/v1/object/sign/memory_palaces/home.webp?token=x")'),/Paste a signed link/);
  assert.match(a.run('palaceSignedURL(SUPABASE_URL+"/storage/v1/object/sign/memory_palaces/home.webp?token=abc")'),/home\.webp\?token=abc$/);
 }finally{a.dom.window.close()}
});

test('an empty hosted template gallery keeps device photos and signed links available',async()=>{
 const a=app(undefined,false);
 try{
  a.w.HTMLDialogElement.prototype.showModal=function(){this.open=true};
  const calls=[];
  a.w.fetch=async (url,options)=>{
   calls.push(JSON.parse(options.body).prefix);
   return {ok:true,json:async()=>[]};
  };
  a.w.document.querySelector('[data-tab="palaces"]').click();
  a.$('palaceNew').click();
  const source=a.$('palacePhotoSource');
  source.value='gallery';
  source.dispatchEvent(new a.w.Event('change'));
  await tick();
  assert.equal(a.$('palaceGalleryPhoto').disabled,true);
  assert.equal(a.$('palacePhotoSubmit').disabled,true);
  assert.match(a.$('palaceGalleryStatus').textContent,/No shared templates/);
  source.value='device';
  source.dispatchEvent(new a.w.Event('change'));
  assert.equal(a.$('palaceFile').disabled,false);
  assert.equal(a.$('palacePhotoSubmit').disabled,false);
  source.value='signed';
  source.dispatchEvent(new a.w.Event('change'));
  assert.equal(a.$('palaceSignedURL').disabled,false);
  assert.deepEqual(calls,['templates']);
 }finally{a.dom.window.close()}
});

test('hosted Home can import a private Supabase signed URL without persisting the URL',async()=>{
 const a=app(undefined,false);
 try{
  a.w.HTMLDialogElement.prototype.showModal=function(){this.open=true};
  a.w.HTMLDialogElement.prototype.close=function(){this.open=false};
  a.w.HTMLImageElement.prototype.decode=async()=>{};
  a.w.fetch=async (url,options)=>{
   assert.match(url,/\/object\/sign\/memory_palaces\/home\.webp\?token=private-test$/);
   assert.equal(options.referrerPolicy,'no-referrer');
   return {ok:true,blob:async()=>new a.w.Blob(['photo'],{type:'image/webp'})};
  };
  a.w.document.querySelector('[data-tab="palaces"]').click();
  a.$('palaceChoose').click();
  const source=a.$('palacePhotoSource');
  source.value='signed';
  source.dispatchEvent(new a.w.Event('change'));
  assert.equal(a.$('palaceFile').disabled,true);
  a.$('palaceSignedURL').value=a.run('SUPABASE_URL')+'/storage/v1/object/sign/memory_palaces/home.webp?token=private-test';
  a.$('palacePhotoForm').dispatchEvent(new a.w.Event('submit',{cancelable:true}));
  await tick();
  assert.equal(a.$('palacePhoto').alt,'Home');
  a.$('palaceSave').click();
  const saved=a.w.localStorage.getItem('mandarinAppV2');
  assert.doesNotMatch(saved,/private-test/);
  assert.match(JSON.parse(saved).memoryPalaces[0].image,/^data:image\/webp;base64,/);
 }finally{a.dom.window.close()}
});

const openStats=a=>a.run('select("quiz");document.querySelector("[data-mode=stats]").click()');
const panelPref="myCelloStatsPanelsV1";
test("Stats disclosure choices survive navigation and reload independently without touching learning data",()=>{
  const data=learnerFixture(),a=app(data,false);
  let reload;
  try{
    openStats(a);
    const before=a.w.localStorage.getItem("mandarinAppV2");
    const buttons=()=>[...a.$("statsDashboard").querySelectorAll(".stat-toggle")];
    assert.equal(buttons().length,6);
    assert.equal(a.$("stats-vocabulary").querySelector("button"),null);
    assert.ok(a.$("editStatsGoal").closest("[hidden]"));
    let requests=0;
    a.w.fetch=()=>{requests++};
    for(const button of buttons()){
      const panel=a.$(button.getAttribute("aria-controls"));
      assert.equal(button.getAttribute("aria-expanded"),"false");
      assert.ok(panel.hidden);
      button.querySelector(".stat-value").click();
      assert.equal(a.w.document.activeElement,button);
      assert.equal(button.getAttribute("aria-expanded"),"true");
      assert.ok(!panel.hidden);
    }
    a.$("stats-performance").querySelector("summary").click();
    assert.equal(a.$("statsDashboard").querySelectorAll(".stat-body[hidden]").length,0);
    buttons()[1].click();
    assert.equal(requests,0);
    assert.equal(a.w.localStorage.getItem("mandarinAppV2"),before);
    const saved=a.w.localStorage.getItem(panelPref);
    assert.deepEqual(JSON.parse(saved),{progress:true,growth:false,activity:true,performance:true,review:true,practice:true});
    a.run('select("today")');
    openStats(a);
    assert.deepEqual(buttons().map(b=>b.getAttribute("aria-expanded")),["true","false","true","true","true","true"]);
    reload=app(data,false,undefined,w=>w.localStorage.setItem(panelPref,saved));
    openStats(reload);
    assert.equal(reload.$("statsDashboard").querySelector(".stat-body[hidden]").id,"stat-body-growth");
    assert.equal(reload.$("statsDashboard").querySelectorAll(".stat-body[hidden]").length,1);
  }finally{a.dom.window.close();reload?.dom.window.close()}
});

test("Stats ignores corrupt preferences and uses session state if preference storage fails",()=>{
  for(const value of ["{", '{"activity":"true","progress":1,"review":{}}',null]){
    const a=app(learnerFixture(),false,undefined,w=>{
      if(value)w.localStorage.setItem(panelPref,value);
      for(const method of ["getItem","setItem"]){
        const original=w.Storage.prototype[method];
        w.Storage.prototype[method]=function(key,...args){
          if(key===panelPref&&(!value||method==="setItem"))throw Error("Unavailable");
          return original.call(this,key,...args);
        };
      }
    });
    try{
      openStats(a);
      assert.equal(a.$("statsDashboard").querySelectorAll(".stat-body[hidden]").length,6);
      a.$("stats-progress").querySelector("button").click();
      openStats(a);
      assert.equal(a.$("stat-body-progress").hidden,false);
    }finally{a.dom.window.close()}
  }
});

test("Stats dashboard shows measured counts and percent rounding, filters attempts and preserves goal history",()=>{
  const entries=Array.from({length:316},(_,i)=>({id:"w"+i,simplified:i===0?"竹":"茶",pinyin:"chá",
    meaning:i<312?"tea":"",status:i<118?"known":"learning"}));
  const events=Array.from({length:7},(_,i)=>({id:"e"+i,at:Date.now()-(i+1)*86400000,
    entryId:"w1",hanzi:i===0?"竹":"茶",context:"quiz",skill:"hear",method:"choice",outcome:i<5?"correct":"incorrect",hint:false}));
  const data={entries,lessons:[],examples:[],palace:{},reviews:{},learningActivity:{version:1,events}};
  const a=app(data,false);
  try{
    a.run('select("quiz");document.querySelector(\'[data-mode="stats"]\').click()');
    assert.match(a.$("stats-vocabulary").textContent,/37.3% learned/);
    assert.match(a.$("stats-performance").textContent,/71.4%/);
    assert.match(a.$("stats-practice").textContent,/2 mistakes/);
    assert.equal(a.$("stats-growth").querySelector("svg"),null);
    assert.equal(a.$("stats-vocabulary").querySelector(".stat-ring b").textContent,"316");
    const summary=id=>a.$("stats-"+id).querySelector(".stat-value").textContent;
    assert.equal(summary("performance"),"Hear 71.4% · All time");
    assert.equal(summary("growth"),"316 saved · 118 learned");
    assert.equal(summary("practice"),"1 word");
    a.$("stats-activity").querySelector("button").click();
    const period=a.$("statsPeriod");
    period.value="today";period.dispatchEvent(new a.w.Event("change"));
    assert.match(a.$("stats-activity").textContent,/No recorded practice in this period/);
    assert.equal(summary("activity"),"0 attempts · Today");
    assert.equal(summary("performance"),"No graded results · Today");
    assert.equal(a.$("stat-body-activity").hidden,false);
    assert.equal(a.$("stat-body-performance").hidden,true);
    assert.doesNotMatch(a.$("stats-performance").textContent,/0%|NaN/);
    assert.deepEqual(JSON.parse(a.w.localStorage.getItem("mandarinAppV2")),data);
    a.$("stats-progress").querySelector("button").click();
    a.$("editStatsGoal").click();a.$("statsGoal").value="1";
    a.$("statsGoalForm").dispatchEvent(new a.w.Event("submit",{cancelable:true}));
    assert.match(a.$("stats-progress").textContent,/2 of 1.*Goal reached/s);
    assert.equal(summary("progress"),"2 / 1 Hanzi");
    assert.deepEqual(JSON.parse(a.w.localStorage.getItem("mandarinAppV2")),{...data,learningActivity:{...data.learningActivity,hanziGoal:1}});
  }finally{a.dom.window.close()}
});

test("Legacy bundle import, repeat, reload and backup retain one new daily observation and all private data",async()=>{
  const data=learnerFixture();
  const a=app(data,false);
  let b;
  try{
    const bundle={format:"myCello-vocabulary-bundle",version:1,entries:[{id:"tea",simplified:"茶",pinyin:"chá",meaning:"tea"}],
      lessons:[{id:"test",title:"Book",kind:"book",items:["tea"]}]};
    a.w.bundle=bundle;
    a.run("captureImportBundle(bundle);captureImportBundle(bundle)");
    const saved=JSON.parse(a.w.localStorage.getItem("mandarinAppV2"));
    assert.equal(saved.vocabularyHistory.points.length,1);
    assert.equal(saved.vocabularyHistory.points[0].saved,2);
    assert.deepEqual(saved.examples,data.examples);
    assert.deepEqual(saved.reviews,data.reviews);
    a.w.Blob=Blob;
    let download;
    a.w.URL.createObjectURL=blob=>{download=blob;return "blob:isolated"};
    a.w.HTMLAnchorElement.prototype.click=()=>{};
    a.run("captureExport()");
    b=app(saved,false,"https://isolated.test/",(w,run)=>run(fs.readFileSync(path.join(dir,"progress-store.js"),"utf8")));
    assert.deepEqual(JSON.parse(b.run('JSON.stringify(db.vocabularyHistory)')),saved.vocabularyHistory);
    b.run("captureCommit({...db,vocabularyHistory:undefined})");
    b.w.file={text:()=>download.text()};
    await b.run("captureImport(file)");
    assert.deepEqual(JSON.parse(b.w.localStorage.getItem("mandarinAppV2")),saved);
    await b.run("learningStore.flush()");
    const checkpoint=await b.run("learningStore.read()");
    assert.deepEqual(JSON.parse(JSON.stringify(checkpoint.database.vocabularyHistory)),saved.vocabularyHistory);
    b.w.bundle=bundle;
    b.run("captureImportBundle(bundle)");
    assert.deepEqual(JSON.parse(b.w.localStorage.getItem("mandarinAppV2")),saved);
    const corrupt=JSON.parse(await download.text());
    corrupt.database.vocabularyHistory.points[0].learned=-1;
    b.w.file={text:async()=>JSON.stringify(corrupt)};
    await assert.rejects(b.run("captureImport(file)"),/history/);
    assert.deepEqual(JSON.parse(b.w.localStorage.getItem("mandarinAppV2")),saved);
  }finally{a.dom.window.close();b?.dom.window.close()}
});

test("Standalone fictional Stats demo covers three profiles without learner storage or network dependencies",()=>{
  const html=require("./stats-demo.cjs").createDemo();
  assert.doesNotMatch(html,/mandarinAppV2|indexedDB|localStorage|sessionStorage|fetch\(|SUPABASE_KEY|<script src=/);
  const dom=new JSDOM(html,{runScripts:"dangerously",url:"https://offline.test/"});
  try{
    const doc=dom.window.document;
    assert.ok(doc.querySelector("#stats-growth svg"));
    assert.ok(doc.querySelector("#stats-review svg"));
    assert.ok(doc.querySelector("#stats-activity rect"));
    assert.ok(doc.querySelectorAll("#stats-growth tbody tr").length>60);
    doc.querySelector("#stats-growth button").click();
    const select=doc.querySelector("#scenario");
    for(const kind of ["sparse","empty"]){
      select.value=kind;select.dispatchEvent(new dom.window.Event("change"));
      assert.equal(doc.querySelectorAll(".stat-body[hidden]").length,6);
      assert.equal(doc.querySelector("#stats-growth svg"),null);
      assert.equal(Boolean(doc.querySelector("#stats-activity svg")),kind==="sparse");
      assert.doesNotMatch(doc.querySelector("#dashboard").textContent,/NaN|Infinity/);
    }
    assert.match(doc.querySelector("#stats-vocabulary").textContent,/No saved words yet/);
    select.value="populated";select.dispatchEvent(new dom.window.Event("change"));
    assert.equal(doc.querySelector("#stat-body-growth").hidden,false);
    assert.equal(dom.window.localStorage.length,0);
  }finally{dom.window.close()}
});

test("Review and saved palace pins use the same approved image without editorial notes",async()=>{
  const entries=[{id:"two",simplified:"二",pinyin:"èr",meaning:"two"},
    {id:"come",simplified:"来",pinyin:"lái",meaning:"come"},
    {id:"none",simplified:"山",pinyin:"shān",meaning:"mountain"}];
  const pins=["course:48","come","two","none"].map((wordId,i)=>({id:"pin"+i,wordId,x:.2+i*.1,y:.4}));
  const state={entries,lessons:[],examples:[],reviews:{},palace:{},
    memoryPalaces:[{id:"home",name:"Home",image:"data:image/png;base64,AA==",pins}]};
  const a=app(state,false);
  try{
    a.w.HTMLDialogElement.prototype.showModal=function(){this.open=true};
    a.w.HTMLDialogElement.prototype.close=function(){this.open=false};
    const before=a.run("JSON.stringify(db.memoryPalaces)");
    const paths=[],queries=[];
    let finish;
    const rows={
      "学":{pinyin:"xue2",vocabulary_card_path:"study.png"},
      "来":{pinyin:"lai2",vocabulary_card_path:"cards/come new.png"},
      "二":{pinyin:"er4",vocabulary_card_path:"two_er4_v2.png"}
    };
    for(const row of Object.values(rows))Object.assign(row,{subject_type:"character",storage_bucket:"man_vocabularyCard",note:"Editorial description"});
    const image=()=>({ok:true,blob:async()=>new a.w.Blob(["fixture"],{type:"image/png"})});
    a.w.fetch=async url=>{
      const u=new URL(url);
      if(u.pathname==="/rest/v1/vocabulary_cards"){
        queries.push(u.searchParams);
        const row=rows[u.searchParams.get("subject_text").slice(3)];
        return {ok:true,json:async()=>row?[row]:[]};
      }
      paths.push(u.pathname);
      if(u.pathname.endsWith("study.png"))return new Promise(resolve=>finish=resolve);
      if(u.pathname.endsWith("two_er4_v2.png"))return {ok:false,status:404};
      return image();
    };
    await a.run('openVocabularyCard(entry("come"))');
    a.$("memoryAidImg").dispatchEvent(new a.w.Event("load"));
    assert.equal(a.$("memoryAidNote").textContent,"");
    assert.equal(a.$("memoryAidImg").alt,"Vocabulary card for 来");
    a.$("memoryAidDlg").close();
    a.run('select("palaces")');
    const choose=async i=>{a.run("showPalaceCard(db.memoryPalaces[0].pins["+i+"])");await tick()};
    await choose(0);
    assert.match(paths[1],/study\.png$/);
    await choose(1);
    const panel=a.$("palaceCard"),img=panel.querySelector("img");
    img.dispatchEvent(new a.w.Event("load"));
    assert.equal(paths[0],"/storage/v1/object/authenticated/man_vocabularyCard/cards/come%20new.png");
    assert.equal(paths[2],paths[0]);
    assert.equal(img.classList.contains("hidden"),false);
    assert.equal(panel.querySelector(".palace-card-note").textContent,"");
    assert.equal(rows["来"].note,"Editorial description");
    finish(image());await tick();
    assert.equal(panel.querySelector("img"),img);
    assert.equal(img.alt,"Vocabulary card for 来");
    await choose(2);
    assert.match(panel.textContent,/approved card for 二.*unavailable/);
    assert.equal(panel.querySelector("img").hasAttribute("src"),false);
    assert.equal(paths.length,4);
    await choose(3);
    assert.match(panel.textContent,/No approved, shared/);
    assert.ok(panel.querySelector(".palace-card-note button"));
    assert.ok(queries.every(q=>q.get("review_status")==="eq.approved"&&q.get("is_shared")==="eq.true"&&!q.get("select").includes("note")));
    assert.equal(a.run("JSON.stringify(db.memoryPalaces)"),before);
  }finally{a.dom.window.close()}
});

function helpFixture(){
  const a=app();
  a.w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
  a.w.HTMLDialogElement.prototype.close=function(){if(!this.open)return;this.open=false;this.dispatchEvent(new a.w.Event("close"));};
  return a;
}

for(const target of ["included-lessons","new-lesson","capture"]){
  test("Help protects unsubmitted paste before "+target,()=>{
    const a=helpFixture();
    try{
      a.run('select("lessons");openLessonEditor()');
      const input=a.$("lessonPasteInput"), draft="学校 | xuéxiào | school";
      input.value=draft;
      let calls=0,allow=false;
      a.w.confirm=()=>{calls++;return allow;};
      const navigate=()=>{
        a.$("appHelp").click();
        a.$("help-btn-getting-started").click();
        a.w.document.querySelector('[data-help-nav="'+target+'"]').click();
      };
      a.$("appHelp").click();
      a.$("appInfo").close();
      assert.equal(a.$("lessonPasteInput").value,draft);
      assert.equal(calls,0);
      navigate();
      assert.equal(calls,1);
      assert.equal(a.run("tab"),"lesson-editor");
      assert.equal(a.$("lessonPasteInput"),input);
      assert.equal(input.value,draft);
      input.value+="\n书 | shū | book";
      allow=true;
      navigate();
      assert.equal(calls,2);
      assert.equal(a.run("tab"),{"included-lessons":"lessons","new-lesson":"lesson-editor",capture:"capture"}[target]);
      if(target==="included-lessons")assert.equal(a.run("lessonTab"),"included");
      if(target==="new-lesson")assert.equal(a.$("lessonPasteInput").value,"");
    }finally{a.dom.window.close();}
  });
}

test("Lesson guard protects title and manual fields but ignores whitespace",()=>{
  const a=helpFixture();
  try{
    a.run('select("lessons");openLessonEditor()');
    let calls=0;
    a.w.confirm=()=>{calls++;return false;};
    for(const id of ["newLessonName","lessonEditorHanzi","lessonEditorPinyin","lessonEditorMeaning"]){
      a.$(id).value="书";
      a.run('select("lessons")');
      assert.equal(a.$(id).value,"书");
      a.$(id).value="  ";
    }
    a.$("lessonPasteInput").value=" \n ";
    a.run('select("lessons")');
    assert.equal(calls,4);
    assert.equal(a.run("tab"),"lessons");
  }finally{a.dom.window.close();}
});

test("Help opens Lessons from list, editor, detail and active practice",()=>{
  const a=helpFixture();
  try{
    const check=()=>{
      const before=a.run("JSON.stringify([tab,lessonAt,lessonPracticeOrder])");
      a.$("appHelp").click();
      assert.equal(a.$("help-btn-lessons").getAttribute("aria-expanded"),"true");
      a.$("appInfo").close();
      assert.equal(a.run("JSON.stringify([tab,lessonAt,lessonPracticeOrder])"),before);
    };
    a.run('select("lessons")');check();
    a.run("openLessonEditor()");check();
    a.run('select("lessons");openLesson(includedLessons()[0].id)');
    assert.equal(a.run("tab"),"lesson");
    check();
    a.$("startPractice").click();
    assert.ok(a.$("shuffleLesson"));
    check();
  }finally{a.dom.window.close();}
});

test("Stage 4 Help guide maps contexts, toggles independently, copies prompts, preserves state and shows Capture attribution",async()=>{
  const a=helpFixture();
  try{
    const expectedIds=[
      "getting-started","review-srs","my-words","lessons","capture","memory-palace",
      "quiz","statistics","ai-tutors","backup-privacy","licenses","troubleshooting"
    ];
    const beforeStorage=a.w.localStorage.getItem("mandarinAppV2");

    // 1. Context mapping check
    const ctxCases=[
      [{tab:"today"},"review-srs"],
      [{tab:"library"},"my-words"],
      [{tab:"lessons"},"lessons"],
      [{tab:"lesson-editor"},"lessons"],
      [{tab:"capture"},"capture"],
      [{tab:"palaces"},"memory-palace"],
      [{tab:"quiz",quizMode:"listen"},"quiz"],
      [{tab:"quiz",quizMode:"speak"},"quiz"],
      [{tab:"quiz",quizMode:"draw"},"quiz"],
      [{tab:"quiz",quizMode:"stats"},"statistics"],
      [{settingsOpen:true,tab:"lessons"},"backup-privacy"],
      [{tab:"other"},"getting-started"],
    ];
    for(const [ctx,expected] of ctxCases){
      assert.equal(a.w.HelpGuide.resolveContextTopic(ctx).topicId,expected);
    }

    // 2. Open Help from Quiz Speak, verify 12 topics, multi-open, focus restore, and no mutations
    a.run('select("quiz");quizMode="speak";renderQuiz();');
    a.$("appHelp").focus();
    a.$("appHelp").click();
    assert.equal(a.$("appInfo").open,true);
    assert.equal(a.$("appInfoTitle").textContent,"Help & learning guide");
    const renderedIds=[...a.w.document.querySelectorAll(".help-topic")].map(el=>el.dataset.helpTopicId);
    assert.deepEqual(renderedIds,expectedIds);
    assert.equal(a.$("help-btn-quiz").getAttribute("aria-expanded"),"true");
    assert.equal(a.$("help-panel-quiz").hidden,false);
    assert.ok(a.w.document.querySelector("#help-panel-quiz .help-subblock.is-active .help-badge"));

    // Multi-open: open ai-tutors while quiz stays open
    a.$("help-btn-ai-tutors").click();
    assert.equal(a.$("help-btn-quiz").getAttribute("aria-expanded"),"true");
    assert.equal(a.$("help-btn-ai-tutors").getAttribute("aria-expanded"),"true");
    assert.equal(a.$("help-panel-ai-tutors").hidden,false);

    // Copy prompt with clipboard and fallback
    let copiedText="";
    Object.defineProperty(a.w.navigator,"clipboard",{configurable:true,value:{writeText:async t=>{copiedText=t;}}});
    a.w.document.querySelector('[data-copy-prompt="discover"]').click();
    await new Promise(r=>setTimeout(r,10));
    assert.match(copiedText,/Hanzi \| pinyin \| English/);
    assert.match(a.w.document.querySelector('[data-copy-status="discover"]').textContent,/Copied/);

    Object.defineProperty(a.w.navigator,"clipboard",{configurable:true,value:{writeText:async()=>{throw Error("blocked");}}});
    a.w.document.querySelector('[data-copy-prompt="story"]').click();
    await new Promise(r=>setTimeout(r,10));
    assert.match(a.w.document.querySelector('[data-copy-status="story"]').textContent,/selected for manual copy/);

    // Close Help restores focus and preserves Quiz Speak + storage
    a.$("appInfo").close();
    assert.equal(a.w.document.activeElement,a.$("appHelp"));
    assert.equal(a.run("tab"),"quiz");
    assert.equal(a.run("quizMode"),"speak");
    assert.equal(a.w.localStorage.getItem("mandarinAppV2"),beforeStorage);

    // 3. Getting started shortcuts respect unsaved-work guards
    a.run('select("lessons");openLessonEditor();');
    a.$("lessonPasteInput").value="山 | shān | mountain";
    a.$("stageLessonPaste").click();
    let confirmCalls=0;
    a.w.confirm=()=>{confirmCalls++;return false;};
    a.$("appHelp").click();
    a.$("help-btn-getting-started").click();
    a.w.document.querySelector('[data-help-nav="capture"]').click();
    assert.equal(confirmCalls,1);
    assert.equal(a.run("tab"),"lesson-editor");

    a.w.confirm=()=>true;
    a.$("appHelp").click();
    a.$("help-btn-getting-started").click();
    a.w.document.querySelector('[data-help-nav="capture"]').click();
    assert.equal(a.run("tab"),"capture");

    // 4. Capture CC-CEDICT attribution visibility on reference match
    a.run('captureLookup={autofilled:{}};captureUseMetadata({pinyin:"xuéxiào",meaning:"school",reference:true})');
    assert.equal(a.$("capAttribution").classList.contains("hidden"),false);
    assert.match(a.$("capAttribution").textContent,/CC-CEDICT.*CC BY-SA 4\.0/);
  }finally{a.dom.window.close()}
});
