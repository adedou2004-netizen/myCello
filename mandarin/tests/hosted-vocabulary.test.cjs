const test = require("node:test");
const assert = require("node:assert/strict");
const { vocabularyIntake } = require("../supabase/functions/vocabulary-intake/handler.mjs");
const { create } = require("../dictionary-auth.js");

const origin = "https://adedou2004-netizen.github.io";
const base = "https://example.supabase.test";
const first = "22222222-2222-4222-8222-222222222222";
const second = "33333333-3333-4333-8333-333333333333";
const receiptId = "44444444-4444-4444-8444-444444444444";
const owner = "55555555-5555-4555-8555-555555555555";
const words = [{ hanzi:"纸伞",pinyin:"zhǐsǎn",meaning_en:"paper umbrella",entry_type:"expression",personalExample:"PRIVATE" }];

test("Capture exact lookup is read-only for the dedicated pilot while queue intake is paused", async () => {
  const dedicated="https://learner.example";
  const word={id:receiptId,hanzi:"司机",traditional_hanzi:"司機",pinyin:"sījī",meaning_en:"driver",entry_type:"expression",verification_status:"verified"};
  let matches=[word], membership=owner;
  const reads=[];
  const handler=vocabularyIntake({projectUrl:base,publishableKey:"public",secretKey:"private",pilotSubject:first,
    hostedOrigins:[dedicated,origin],accountOrigin:dedicated,request:async (url,options)=>{
      const route=new URL(url);
      if(route.pathname==="/auth/v1/user")return Response.json({id:options.headers.Authorization.includes("other")?second:first,role:"authenticated",email_confirmed_at:"2026-12-08"});
      if(route.pathname==="/rest/v1/rpc/get_man_intake_owner")return Response.json(membership);
      assert.equal(route.pathname,"/rest/v1/man_entries");
      assert.equal(options.method,undefined);
      assert.equal(route.searchParams.get("user_id"),"eq."+owner);
      assert.equal(route.searchParams.get("or"),"(hanzi.eq.司机,traditional_hanzi.eq.司机)");
      reads.push(route.pathname);
      return Response.json(matches);
    }});
  const send=(body,from=dedicated,auth="fixture.jwt.user")=>handler(new Request(base,{
    method:"POST",headers:{Origin:from,Authorization:"Bearer "+auth,"Content-Type":"application/json"},body:JSON.stringify(body),
  }));
  const lookup={mode:"capture-lookup",hanzi:"司机"};
  assert.deepEqual(await (await send(lookup)).json(),{word,ambiguous:false});
  matches=[word,{...word,pinyin:"sī jǐ"}];
  assert.deepEqual(await (await send(lookup)).json(),{word:null,ambiguous:true});
  assert.equal((await send({...lookup,hanzi:"司机\n她"})).status,400);
  assert.equal((await send(lookup,origin)).status,403);
  assert.equal((await send(lookup,dedicated,"other.jwt.user")).status,403);
  assert.equal((await send({mode:"new",words})).status,403);
  membership=null;
  assert.equal((await send(lookup)).status,403);
  assert.equal(reads.length,2);
});

test("hosted intake requires verified Auth, keeps historical off, stages allowed fields and scopes receipts", async () => {
  const writes = [];
  const called = [];
  const handler = vocabularyIntake({ projectUrl:base,publishableKey:"public",secretKey:"private",intakeEnabled:true,request:async (url, options) => {
    const path = new URL(url).pathname;
    called.push(path);
    if (path === "/auth/v1/user") {
      const bearer = options.headers.Authorization;
      assert.equal(options.headers.apikey,"public");
      if (bearer === "Bearer bad.jwt.user") return Response.json({}, {status:401});
      return Response.json({id:bearer === "Bearer another.jwt.user" ? second : first,
        role:"authenticated",email_confirmed_at:"2026-12-03",is_anonymous:bearer === "Bearer anonymous.jwt.user"});
    }
    assert.equal(options.headers.apikey,"private");
    if (path === "/rest/v1/rpc/get_man_intake_owner") {
      assert.ok([first,second].includes(JSON.parse(options.body).p_auth_user_id));
      return Response.json(owner);
    }
    if (path === "/rest/v1/man_entries") {
      assert.equal(new URL(url).searchParams.get("user_id"),"eq." + owner);
      return Response.json([{id:first,user_id:owner,hanzi:"茶",pinyin:"chá",meaning_en:"tea"}]);
    }
    if (path === "/rest/v1/man_vocabulary_submissions") {
      assert.equal(new URL(url).searchParams.get("owner_id"),"eq." + owner);
      return Response.json([{id:receiptId,status:"pending",original_vocabulary:{personalNote:"PRIVATE"}}]);
    }
    assert.equal(path,"/rest/v1/rpc/stage_man_learner_vocabulary");
    writes.push(JSON.parse(options.body));
    return Response.json(receiptId);
  }});
  const send = (body, auth, from = origin) => handler(new Request(base+"/functions/v1/vocabulary-intake",{
    method:"POST",headers:{Origin:from,"Content-Type":"application/json",...(auth ? {Authorization:auth} : {})},body:JSON.stringify(body),
  }));
  const preflight = await handler(new Request(base,{method:"OPTIONS",headers:{Origin:origin}}));
  assert.equal(preflight.status,204);
  assert.equal(preflight.headers.get("Access-Control-Allow-Origin"),origin);
  assert.equal((await send({mode:"new",words},"Bearer good.jwt.user","https://other.example")).status,403);
  assert.equal((await send({mode:"new",words})).status,401);
  assert.equal(called.length,0);
  assert.equal((await send({mode:"new",words},"Bearer bad.jwt.user")).status,401);
  assert.equal((await send({mode:"new",words},"Bearer anonymous.jwt.user")).status,403);
  assert.equal((await send({mode:"historical",words},"Bearer good.jwt.user")).status,403);
  assert.equal(writes.length,0);
  const accepted = await send({mode:"new",words},"Bearer good.jwt.user");
  assert.equal(accepted.status,200);
  const response = await accepted.json();
  assert.equal(response.historicalEnabled,false);
  assert.equal(response.results[0].submissionId,receiptId);
  assert.doesNotMatch(JSON.stringify(writes),/PRIVATE/);
  assert.equal(writes[0].p_owner_id,owner);
  const status = {mode:"status",receipts:[response.results[0].receipt]};
  assert.equal((await send(status,"Bearer another.jwt.user")).status,403);
  assert.deepEqual(await (await send(status,"Bearer good.jwt.user")).json(),{results:[{status:"pending"}]});
});

test("membership is checked for every intake mode and rollout failures fail closed", async () => {
  let membership;
  const paths = [];
  const handler = vocabularyIntake({ projectUrl:base,publishableKey:"public",secretKey:"private",intakeEnabled:true,request:async (url, options) => {
    const path = new URL(url).pathname;
    paths.push(path);
    if (path === "/auth/v1/user") return Response.json({id:first,role:"authenticated",email_confirmed_at:"2026-12-08"});
    assert.equal(path, "/rest/v1/rpc/get_man_intake_owner");
    assert.equal(options.headers.apikey, "private");
    assert.deepEqual(JSON.parse(options.body), {p_auth_user_id:first});
    return membership();
  }});
  const send = mode => handler(new Request(base,{
    method:"POST",headers:{Origin:origin,Authorization:"Bearer fixture.jwt.user","Content-Type":"application/json"},
    body:JSON.stringify({mode,words,receipts:["fixture"],userId:second}),
  }));
  for (const mode of ["new","scan","status"]) {
    membership = () => Response.json(null);
    const response = await send(mode);
    assert.equal(response.status,403);
    assert.match((await response.json()).error,/active myCello membership/);
  }
  for (const failure of [
    () => new Response(null,{status:404}),
    () => Response.json({auth_user_id:first}),
    () => { throw Error("fixture network outage"); },
  ]) {
    membership = failure;
    assert.equal((await send("new")).status,503);
  }
  assert.deepEqual(paths, Array.from({length:6}, () => ["/auth/v1/user","/rest/v1/rpc/get_man_intake_owner"]).flat());
});

test("a stale dictionary read cannot stage a word for another owner", async () => {
  const handler = vocabularyIntake({ projectUrl:base,publishableKey:"public",secretKey:"private",intakeEnabled:true,request:async url => {
    const path = new URL(url).pathname;
    if (path === "/auth/v1/user") return Response.json({id:first,role:"authenticated",email_confirmed_at:"2026-12-08"});
    if (path === "/rest/v1/rpc/get_man_intake_owner") return Response.json(owner);
    assert.equal(path,"/rest/v1/man_entries");
    return Response.json([{id:first,user_id:second,hanzi:"茶",pinyin:"chá",meaning_en:"tea",entry_type:"character"}]);
  }});
  const response = await handler(new Request(base,{
    method:"POST",headers:{Origin:origin,Authorization:"Bearer fixture.jwt.user","Content-Type":"application/json"},
    body:JSON.stringify({mode:"new",words}),
  }));
  assert.equal(response.status,503);
});

test("hosted lookups tolerate a dictionary without the optional French gloss", async () => {
  const { learnerDictionary } = await import("../supabase/functions/_shared/learner-dictionary.mjs");
  const requests = [];
  const run = learnerDictionary(async (url, options) => {
    const target = new URL(url);
    assert.equal(target.pathname, "/rest/v1/man_entries");
    assert.equal(target.searchParams.get("user_id"), "eq." + owner);
    assert.equal(options.method, undefined);
    const fields = target.searchParams.get("select").split(",");
    requests.push(fields);
    if (fields.includes("meaning_fr"))
      return Response.json({code:"42703",message:"column man_entries.meaning_fr does not exist"},{status:400});
    return Response.json([{id:first,user_id:owner,hanzi:"读",pinyin:"dú",meaning_en:"read",entry_type:"character",verification_status:"needs_review"}]);
  }, base + "/rest/v1/", false, undefined, first, owner);
  const result = await run({mode:"scan",words:[{hanzi:"读",pinyin:"dú",meaning_en:"read",entry_type:"character"}]});
  assert.deepEqual(result, {results:[{status:"existing",id:first}],historicalEnabled:false});
  assert.equal(requests.length, 2);
  assert.deepEqual(requests[1], requests[0].filter(field => field !== "meaning_fr"));
});

test("pilot denies the legacy origin and other subjects, and holds ambiguous new submissions", async () => {
  const pilotOrigin="https://mandarin-pilot.test";
  const calls=[];
  const run=vocabularyIntake({projectUrl:base,publishableKey:"public",secretKey:"private",pilotSubject:first,
    hostedOrigins:[pilotOrigin],accountOrigin:pilotOrigin,intakeEnabled:true,request:async(url,options)=>{
      const route=new URL(url).pathname;
      calls.push(route);
      if(route==="/auth/v1/user")return Response.json({
        id:options.headers.Authorization==="Bearer signed.other.account"?second:first,
        role:"authenticated",email_confirmed_at:"2026-12-10",
      });
      if(route.endsWith("/get_man_intake_owner"))return Response.json(owner);
      assert.equal(route,"/rest/v1/man_entries");
      return Response.json([{id:first,user_id:owner,hanzi:"纸伞",pinyin:"zhǐsǎn",meaning_en:"oil-paper umbrella",entry_type:"expression"}]);
    }});
  const request=(from,mode,token="signed.pilot.account")=>run(new Request(base,{
    method:"POST",headers:{Origin:from,Authorization:"Bearer "+token,"Content-Type":"application/json"},
    body:JSON.stringify({mode,words}),
  }));
  assert.equal((await request(origin,"new")).status,403);
  assert.deepEqual(calls,[]);
  assert.equal((await request(pilotOrigin,"new","signed.other.account")).status,403);
  assert.deepEqual(calls,["/auth/v1/user"]);
  const response=await request(pilotOrigin,"new");
  assert.equal(response.status,200);
  assert.equal((await response.json()).results[0].status,"ambiguous");
  const invalid=await request(pilotOrigin,"historical");
  assert.equal(invalid.status,403);
});

test("learner signs in, refreshes authorization and signs out without storing the password or using a privileged key", async () => {
  const values = new Map();
  const calls = [];
  const storage = {getItem:key=>values.get(key),setItem:(key,value)=>values.set(key,value),removeItem:key=>values.delete(key)};
  const auth = create({projectUrl:base,publicKey:"public",storage,request:async (url, options)=>{
    calls.push({url,options});
    assert.equal(options.headers.apikey,"public");
    if (url.endsWith("grant_type=password"))
      return Response.json({user:{id:first,email:"learner@example.test"},access_token:"first.token",refresh_token:"refresh.one",expires_in:1});
    if (url.endsWith("grant_type=refresh_token"))
      return Response.json({user:{id:first,email:"learner@example.test"},access_token:"next.token",refresh_token:"refresh.two",expires_in:900});
    return new Response(null,{status:204});
  }});
  await auth.signIn("learner@example.test","test-password");
  assert.equal(auth.account().id,first);
  assert.doesNotMatch(JSON.stringify([...values.values()]),/test-password/);
  await auth.send({method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({mode:"new",words})});
  assert.equal(calls[2].options.headers.Authorization,"Bearer next.token");
  await auth.signOut();
  assert.equal(values.size,0);
  assert.equal(auth.account(),undefined);
  assert.match(calls[3].url,/logout\?scope=local$/u);
});

test("an in-flight refresh cannot send a queued request under a replacement account", async () => {
  const values = new Map();
  const storage = {getItem:key=>values.get(key),setItem:(key,value)=>values.set(key,value),removeItem:key=>values.delete(key)};
  const response = (id, lifetime) => Response.json({
    user:{id},access_token:"fixture.token." + id,refresh_token:"fixture-refresh",expires_in:lifetime,
  });
  let completeRefresh, intakeRequests = 0;
  const auth = create({projectUrl:base,publicKey:"public",storage,request:async (url,options) => {
    if (url.endsWith("grant_type=password"))
      return JSON.parse(options.body).email === "first@example.test" ? response(first,1) : response(second,900);
    if (url.endsWith("grant_type=refresh_token"))
      return new Promise(resolve => { completeRefresh = () => resolve(response(first,900)); });
    if (url.includes("/logout")) return new Response(null,{status:204});
    intakeRequests++;
    return new Response(null,{status:204});
  }});
  await auth.signIn("first@example.test","fixture-password");
  const previous = assert.rejects(auth.send({method:"POST"}),/account changed/i);
  await auth.signOut();
  await auth.signIn("second@example.test","fixture-password");
  completeRefresh();
  await previous;
  assert.equal(intakeRequests,0);
  assert.equal(auth.account().id,second);
  await auth.send({method:"POST"});
  assert.equal(intakeRequests,1);
});

test("myCello joins only from the configured origin after explicit consent with the verified identity", async () => {
  const appOrigin = "https://mycello.example.test";
  const enrollments = [];
  const handler = vocabularyIntake({ projectUrl:base, publishableKey:"public", secretKey:"private",
    hostedOrigins:[origin,appOrigin], enrollmentOrigin:appOrigin, request:async (url, options) => {
      const path = new URL(url).pathname;
      if (path === "/auth/v1/user")
        return Response.json({id:first,role:"authenticated",email_confirmed_at:"2026-12-08"});
      assert.equal(path,"/rest/v1/rpc/enroll_man_member");
      assert.equal(options.headers.apikey,"private");
      enrollments.push(JSON.parse(options.body));
      return Response.json(enrollments.length === 1);
    } });
  const send = (from, confirm) => handler(new Request(base,{
    method:"POST",headers:{Origin:from,Authorization:"Bearer fixture.jwt.user","Content-Type":"application/json"},
    body:JSON.stringify({mode:"enroll",confirm,auth_user_id:second}),
  }));
  assert.equal((await send(origin,true)).status,403);
  assert.equal((await send(appOrigin,false)).status,403);
  assert.deepEqual(enrollments,[]);
  assert.equal((await send(appOrigin,true)).status,200);
  assert.deepEqual(enrollments,[{p_auth_user_id:first}]);
  assert.equal((await send(appOrigin,true)).status,403);
});

function authStorage() {
  const entries = new Map();
  return { getItem:key => entries.get(key) ?? null, setItem:(key,value) => entries.set(key,value), removeItem:key => entries.delete(key) };
}

test("account status uses only the verified subject and vocabulary processing defaults off", async () => {
  const appOrigin = "https://mandarin.example.test";
  const calls = [];
  const handle = vocabularyIntake({ projectUrl:base, publishableKey:"public", secretKey:"fixture-server",
    accountOrigin:appOrigin, hostedOrigins:[appOrigin], request:async (url, options) => {
      const path = new URL(url).pathname;
      calls.push(path);
      if (path === "/auth/v1/user")
        return Response.json({ id:first, role:"authenticated", email_confirmed_at:"2026-12-08" });
      assert.equal(path, "/rest/v1/rpc/get_man_account_status");
      assert.deepEqual(JSON.parse(options.body), { p_auth_user_id:first });
      return Response.json("invited");
    } });
  const send = mode => handle(new Request(base, {
    method:"POST", headers:{ Origin:appOrigin, Authorization:"Bearer fixture.jwt.user", "Content-Type":"application/json" },
    body:JSON.stringify({ mode, p_auth_user_id:second, confirm:true }),
  }));
  assert.deepEqual(await (await send("account")).json(), { membership:"invited", canEnroll:false });
  for (const mode of ["enroll", "scan", "new", "status", "historical"]) assert.equal((await send(mode)).status,403);
  assert.deepEqual(calls.filter(path => path.startsWith("/rest")), ["/rest/v1/rpc/get_man_account_status"]);
});

test("learner preserves the signed-in account and distinguishes pilot denial, membership and service failure", async () => {
  let result, replyStatus;
  let authChecks = 0;
  const storage = authStorage();
  const liveDenial = vocabularyIntake({projectUrl:base,publishableKey:"public",secretKey:"private",pilotSubject:first,
    accountOrigin:origin,hostedOrigins:[origin],request:async url => {
      assert.equal(new URL(url).pathname,"/auth/v1/user");
      authChecks++;
      return Response.json({id:second,role:"authenticated",email_confirmed_at:"2026-12-10"});
    }});
  const auth = create({projectUrl:base,publicKey:"public",storage,request:async (url,options) => {
    if (url.endsWith("grant_type=password"))
      return Response.json({user:{id:second},access_token:"fixture.access.token",refresh_token:"fixture-refresh",expires_in:900});
    assert.deepEqual(JSON.parse(options.body),{mode:"account"});
    if (replyStatus === undefined) return liveDenial(new Request(url,{...options,headers:{...options.headers,Origin:origin}}));
    return Response.json(result,{status:replyStatus});
  }});
  await auth.signIn("fixture@example.test","fixture-password");
  await assert.rejects(auth.membership(),error=>error.code === "pilot-account-required" &&
    error.status === 403 && /approved Mandarin account/.test(error.message));
  assert.equal(authChecks,1);
  replyStatus=200;
  for (const membership of ["enrolled","not-enrolled","revoked"]) {
    result={membership,canEnroll:false};
    assert.deepEqual(await auth.membership(),result);
  }
  result={error:"Upstream details"};
  replyStatus=503;
  await assert.rejects(auth.membership(),error=>error.code === "membership-check-failed" &&
    error.status === 503 && !error.message.includes(result.error));
  replyStatus=403;
  await assert.rejects(auth.membership(),error=>error.code === "membership-access-denied");
  assert.equal(auth.account().id,second);
});

test("Google PKCE denies a wrong purpose, canceled attempt, expired verifier and replay", async () => {
  const storage = authStorage();
  const calls = [];
  const auth = create({ projectUrl:base, publicKey:"public", storage, enrollmentRedirect:"https://mandarin.example.test/",
    request:async (url, options) => {
      assert.match(url,/grant_type=pkce$/);
      calls.push(JSON.parse(options.body));
      return Response.json({ user:{id:first}, access_token:"fixture.access", refresh_token:"fixture.refresh", expires_in:3600 });
    } });
  const url = new URL(await auth.googleSignIn());
  assert.equal(url.origin, base);
  assert.equal(url.pathname, "/auth/v1/authorize");
  assert.equal(url.searchParams.get("provider"), "google");
  assert.equal(url.searchParams.get("redirect_to"), "https://mandarin.example.test/?mycello_auth=google");
  assert.match(url.searchParams.get("code_challenge"), /^[\w-]{43}$/);
  await assert.rejects(auth.completeEmailFlow("recover","code"), /cannot verify the reset link/);
  await assert.rejects(auth.completeEmailFlow("google",null), /canceled/);
  await assert.rejects(auth.completeEmailFlow("google","code"), /same tab/);
  assert.deepEqual(calls,[]);
  await auth.googleSignIn();
  const key = "myCelloEmailFlowV1";
  storage.setItem(key, JSON.stringify({ ...JSON.parse(storage.getItem(key)), expiresAt:0 }));
  await assert.rejects(auth.completeEmailFlow("google","code"), /same tab/);
  await auth.googleSignIn();
  await auth.completeEmailFlow("google","code");
  assert.deepEqual(auth.account(), {id:first,email:""});
  assert.equal(calls.length,1);
  await assert.rejects(auth.completeEmailFlow("google","code"), /same tab/);
});

test("resending confirmation keeps the same-tab PKCE challenge and accepts only the original address", async () => {
  const calls = [];
  const auth = create({ projectUrl:base, publicKey:"public", storage:authStorage(), enrollmentRedirect:"https://mandarin.example.test/",
    request:async (url, options) => { calls.push({url,body:JSON.parse(options.body)}); return Response.json({}); } });
  await auth.startEmailFlow("confirm","learner@example.test","synthetic-password");
  await assert.rejects(auth.resendConfirmation("another@example.test"), /before resending/);
  await auth.resendConfirmation("learner@example.test");
  assert.match(calls[1].url,/\/resend\?redirect_to=/);
  assert.deepEqual(calls[1].body, { type:"signup", email:"learner@example.test",
    code_challenge:calls[0].body.code_challenge, code_challenge_method:"s256" });
});

test("confirmation uses same-tab PKCE and joining is a distinct authenticated action", async () => {
  const storage = authStorage();
  const requests = [];
  const enrollmentRedirect = "https://mycello.example.test/";
  const auth = create({projectUrl:base,publicKey:"public",storage,enrollmentRedirect,request:async (url,options) => {
    const route = new URL(url);
    const body = JSON.parse(options.body);
    requests.push(route.pathname);
    if (route.pathname.endsWith("/signup")) {
      assert.equal(route.searchParams.get("redirect_to"), enrollmentRedirect + "?mycello_auth=confirm");
      assert.match(body.code_challenge,/^[A-Za-z0-9_-]{43}$/);
      assert.equal(body.code_challenge_method,"s256");
      assert.doesNotMatch(url,/fixture-password/);
      return Response.json({});
    }
    if (route.pathname.endsWith("/token")) {
      assert.equal(route.searchParams.get("grant_type"),"pkce");
      assert.match(body.code_verifier,/^[a-f0-9]{64}$/);
      assert.equal(body.auth_code,"fixture-confirm");
      return Response.json({user:{id:first},access_token:"fixture.access.first",refresh_token:"fixture-refresh",expires_in:900});
    }
    assert.equal(route.pathname,"/functions/v1/vocabulary-intake");
    assert.deepEqual(body,{mode:"enroll",confirm:true});
    return Response.json({enrolled:true});
  }});
  await auth.startEmailFlow("confirm","learner@example.test","fixture-password");
  assert.equal(auth.account(),undefined);
  await assert.rejects(auth.completeEmailFlow("recover","fixture-confirm"),/cannot verify the reset link/);
  await auth.completeEmailFlow("confirm","fixture-confirm");
  assert.equal(auth.account().id,first);
  assert.deepEqual(requests,["/auth/v1/signup","/auth/v1/token"]);
  await assert.rejects(auth.completeEmailFlow("confirm","fixture-confirm"),/tab that requested/);
  await auth.enroll();
});

test("password recovery uses an isolated session and never enrolls or sends vocabulary", async () => {
  const requests = [];
  const storage = authStorage();
  const auth = create({projectUrl:base,publicKey:"public",storage,enrollmentRedirect:"https://mycello.example.test/",
    request:async (url,options) => {
      const route = new URL(url);
      requests.push(route.pathname);
      if (route.pathname.endsWith("/recover")) {
        assert.match(route.searchParams.get("redirect_to"),/mycello_auth=recover$/);
        assert.equal(JSON.parse(options.body).password,undefined);
        return Response.json({});
      }
      if (route.pathname.endsWith("/token"))
        return Response.json({user:{id:first},access_token:"fixture.recovery.token",refresh_token:"fixture-refresh",expires_in:900});
      if (route.pathname.endsWith("/user")) {
        assert.equal(options.method,"PUT");
        assert.equal(options.headers.Authorization,"Bearer fixture.recovery.token");
        assert.deepEqual(JSON.parse(options.body),{password:"new fixture password"});
        return Response.json({});
      }
      assert.equal(route.pathname,"/auth/v1/logout");
      return new Response(null,{status:204});
    } });
  await auth.startEmailFlow("recover","learner@example.test");
  await auth.completeEmailFlow("recover","fixture-recovery");
  assert.equal(auth.state().recovering,true);
  assert.equal(auth.account(),undefined);
  assert.equal(storage.getItem("myCelloVocabularyAuthV1"),null);
  await assert.rejects(auth.enroll(),/account changed/i);
  await auth.finishRecovery("new fixture password");
  assert.equal(auth.state().recovering,false);
  assert.deepEqual(requests,["/auth/v1/recover","/auth/v1/token","/auth/v1/user","/auth/v1/logout"]);
});

test("same-profile recovery crosses tabs independently of remember and consumes the verifier once", async () => {
  for (const remember of [false, true]) {
    const shared = authStorage();
    let last = Promise.resolve(), challenge, exchanged = 0, password = "old-fixture-password";
    const withLock = fn => { const work = last.then(fn); last = work.catch(() => {}); return work; };
    const session = {user:{id:first},access_token:"fixture.recovery.token",refresh_token:"fixture-refresh",expires_in:900};
    const createTab = (recoveryStorage = shared) => create({projectUrl:base,publicKey:"public",storage:authStorage(),
      durableStorage:shared,withLock,recoveryStorage,withRecoveryLock:withLock,enrollmentRedirect:"https://mycello.example.test/",
      request:async (url,options) => {
        const route = new URL(url), body = JSON.parse(options.body || "{}");
        if (route.pathname.endsWith("/recover")) {
          challenge = body.code_challenge;
          assert.equal(body.code_challenge_method,"s256");
          return Response.json({});
        }
        if (route.searchParams.get("grant_type") === "pkce") {
          exchanged++;
          const calculated = require("node:crypto").createHash("sha256").update(body.code_verifier).digest("base64url");
          if (body.auth_code !== "fresh-recovery" || calculated !== challenge)
            return Response.json({error_code:"bad_code_verifier",message:"fixture secret must not be shown"},{status:400});
          return Response.json(session);
        }
        if (route.searchParams.get("grant_type") === "password")
          return body.password === password ? Response.json(session) : Response.json({code:"invalid_credentials"},{status:400});
        if (route.pathname.endsWith("/user")) {
          assert.equal(options.method,"PUT");
          assert.equal(options.headers.Authorization,"Bearer fixture.recovery.token");
          if (body.password === "weak") return Response.json({code:"weak_password",weak_password:{reasons:["length"]}},{status:422});
          password = body.password;
          return Response.json({});
        }
        assert.equal(route.pathname,"/auth/v1/logout");
        return new Response(null,{status:204});
      }});
    const requesting = createTab(), receiving = createTab();
    await assert.rejects(requesting.startEmailFlow("recover","https://example.test/reset"),/valid email/);
    await requesting.startEmailFlow("recover","learner@example.test",undefined,remember);
    assert.equal(shared.getItem("myCelloRememberedSessionV1"),null);
    const otherProfile = createTab(authStorage());
    await assert.rejects(otherProfile.completeEmailFlow("recover",null),/reset link/);
    await assert.rejects(otherProfile.completeEmailFlow("recover","bad/code"),/reset link/);
    await assert.rejects(otherProfile.completeEmailFlow("recover","fresh-recovery"),/cannot verify/);
    await assert.rejects(otherProfile.finishRecovery("bypass"),/reset link/);
    assert.equal(exchanged,0);
    await assert.rejects(receiving.completeEmailFlow("recover","expired-link"),
      error=>error.code === "bad_code_verifier" && /expired/.test(error.message) && !error.message.includes("fixture secret"));
    const reopened = createTab();
    const results = await Promise.allSettled([receiving.completeEmailFlow("recover","fresh-recovery"),
      reopened.completeEmailFlow("recover","fresh-recovery")]);
    assert.deepEqual(results.map(result=>result.status),["fulfilled","rejected"]);
    assert.equal(exchanged,2);
    assert.equal(shared.getItem("myCelloRecoveryVerifierV1"),null);
    assert.equal(receiving.account(),undefined);
    await assert.rejects(receiving.finishRecovery("weak"),/longer password/);
    assert.equal(receiving.state().recovering,true);
    await receiving.finishRecovery("new-fixture-password");
    assert.match(receiving.state().notice,/Password updated/);
    await assert.rejects(receiving.signIn("learner@example.test","old-fixture-password",remember),/Check your email/);
    await receiving.signIn("learner@example.test","new-fixture-password",remember);
    assert.equal(receiving.state().remembered,remember);
    assert.doesNotMatch(JSON.stringify(shared.getItem("myCelloRememberedSessionV1")),/fixture-password/);
  }
});

test("opt-in durable sessions restore across tabs, serialize refresh and clear on shared sign-out", async () => {
  const durableStorage = authStorage();
  let sequence = Promise.resolve(), refreshes = 0;
  const withLock = fn => {
    const result = sequence.then(fn);
    sequence = result.catch(() => {});
    return result;
  };
  const make = () => create({projectUrl:base,publicKey:"public",storage:authStorage(),durableStorage,withLock,
    request:async (url) => {
      if (url.includes("grant_type=refresh_token")) refreshes++;
      if (url.includes("grant_type")) return Response.json({
        user:{id:first},access_token:"fixture.access." + refreshes,
        refresh_token:"fixture-refresh-" + refreshes,expires_in:refreshes ? 900 : 1,
      });
      return new Response(null,{status:204});
    } });
  const one = make();
  await one.signIn("learner@example.test","fixture-password",true);
  const two = make();
  assert.equal(two.account().id,first);
  await Promise.all([one.send({}),two.send({})]);
  assert.equal(refreshes,1);
  await one.forgetDevice();
  assert.equal(one.account().id,first);
  assert.equal(one.state().remembered,false);
  two.checkPersistence();
  assert.equal(two.account(),undefined);
  assert.equal(make().account(),undefined);
  await one.signIn("learner@example.test","fixture-password",true);
  const three = make();
  await one.signOut();
  three.checkPersistence();
  assert.equal(three.account(),undefined);
  assert.equal(make().account(),undefined);
});
