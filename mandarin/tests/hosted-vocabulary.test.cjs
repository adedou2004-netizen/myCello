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

test("hosted intake requires verified Auth, keeps historical off, stages allowed fields and scopes receipts", async () => {
  const writes = [];
  const called = [];
  const handler = vocabularyIntake({ projectUrl:base,publishableKey:"public",secretKey:"private",request:async (url, options) => {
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
    if (path === "/rest/v1/man_entries") return Response.json([{id:first,user_id:owner,hanzi:"茶",pinyin:"chá",meaning_en:"tea"}]);
    if (path === "/rest/v1/man_vocabulary_submissions") return Response.json([{id:receiptId,status:"pending",original_vocabulary:{personalNote:"PRIVATE"}}]);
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
