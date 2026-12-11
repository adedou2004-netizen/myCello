"use strict";
const http = require("node:http"),
  fs = require("node:fs/promises"),
  path = require("node:path"),
  crypto = require("node:crypto"),
  { parseEnv } = require("node:util");
const Core = require("./core.js");
const { lessonApi } = require("./lessons.cjs");
const { fetchSharedDictionary, mergeSharedDictionary } = require("./dictionary-sync.cjs");
const { learnerDictionary } = require("./learner-dictionary.cjs");
const { vocabularyVerification } = require("./vocabulary-verification.cjs");
const ROOT = path.resolve(__dirname, "..");
const DATA_DIR = path.join(__dirname, ".data");
const CARD_BUCKETS = [Core.CARD_BUCKET, Core.LEGACY_CARD_BUCKET];
const MAX_IMAGE_SIZE = 20 * 1024 * 1024;
const STORAGE = "https://dbqrenlvinqheyjppxby.supabase.co/storage/v1";
const REST = new URL("/rest/v1/", STORAGE);
const PNG_SIGNATURE = Buffer.from("89504e470d0a1a0a", "hex");

function environmentStorageKey(env) {
  return env.MYCELLO_SUPABASE_KEY || env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_SECRET_KEY;
}

async function loadLocalEnvironment(dataDir = DATA_DIR) {
  let raw;
  try {
    raw = await fs.readFile(path.join(dataDir, ".env.local"), "utf8");
  } catch (error) {
    if (error.code === "ENOENT") return {};
    throw Error("Could not read the local admin configuration file.");
  }
  try {
    return parseEnv(raw);
  } catch {
    throw Error("Could not parse the local admin configuration file.");
  }
}

async function loadAdminEnvironment(dataDir = DATA_DIR, env = process.env) {
  return { ...(await loadLocalEnvironment(dataDir)), ...env };
}

async function loadStorageKey(dataDir = DATA_DIR, env = process.env) {
  const settings = await loadAdminEnvironment(dataDir, env);
  return settings.MYCELLO_SUPABASE_KEY?.trim() || environmentStorageKey(settings)?.trim();
}

function validPublishableKey(value) {
  if (/^sb_publishable_[A-Za-z0-9_-]+$/.test(value || "")) return true;
  try {
    const parts = value?.split(".");
    return parts?.length === 3 && JSON.parse(Buffer.from(parts[1], "base64url")).role === "anon";
  } catch {
    return false;
  }
}

function validSupabaseProjectUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password &&
      url.pathname === "/" && !url.search && !url.hash;
  } catch {
    return false;
  }
}

function createVocabularyReviewerVerifier({ projectUrl, publishableKey, administratorId, request = fetch } = {}) {
  return async authorization => {
    const failure = (status, message) => Object.assign(Error(message), { status });
    if (!/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/u.test(authorization || "") || authorization.length > 8192)
      throw failure(401, "Sign in with the configured vocabulary administrator account.");
    if (!validSupabaseProjectUrl(projectUrl) || !validPublishableKey(publishableKey) ||
        !/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(administratorId || ""))
      throw failure(503, "Configure reviewer authentication on the connected server.");

    let response;
    try {
      response = await request(new URL("/auth/v1/user", projectUrl).href, {
        headers: { apikey: publishableKey, Authorization: authorization },
        redirect: "error", signal: AbortSignal.timeout(8000), cache: "no-store",
      });
    } catch {
      throw failure(503, "Reviewer sign-in could not be checked. Try again.");
    }
    if (response.status === 401 || response.status === 403)
      throw failure(401, "Your reviewer session expired. Sign in again.");
    if (!response.ok) throw failure(503, "Reviewer sign-in could not be checked. Try again.");

    let user;
    try {
      user = await response.json();
    } catch {
      throw failure(503, "Reviewer sign-in could not be checked. Try again.");
    }
    if (user?.id !== administratorId || user?.role !== "authenticated" ||
        user?.is_anonymous || !user?.email_confirmed_at)
      throw failure(403, "This confirmed account is not the configured vocabulary administrator.");
    return user.id;
  };
}

function storageHeaders(key = environmentStorageKey(process.env)) {
 if (!key) throw Object.assign(Error("Supabase connection not configured. Set MYCELLO_SUPABASE_KEY on the local server."), { status: 503 });
 return {apikey:key, ...(key.startsWith("eyJ") ? {Authorization:"Bearer " + key} : {})};
}
async function storageRequest(fetchStorage, route, options = {}) {
  let response;
  try {
    response = await fetchStorage(STORAGE + route, { ...options, redirect: "error", signal: AbortSignal.timeout(20000) });
  } catch (error) {
    if (error.code === "ADMIN_OFFLINE" || (error.status === 503 && error.message === "Supabase connection not configured. Set MYCELLO_SUPABASE_KEY on the local server.")) throw error;
    throw Object.assign(Error("Could not reach Supabase Storage."), { status: 502 });
  }
  if (response.status === 404 && !options.method)
    throw Object.assign(Error("Image file not found in Supabase Storage."), { status: 404 });
  if (!response.ok)
    throw Object.assign(Error("Supabase Storage request failed (HTTP " + response.status + "). Check local credentials and permissions."), { status: 502 });
  return response;
}
async function listCardObjects(fetchStorage, bucket, prefix = "") {
  const objects = [];
  for (let offset = 0; ; offset += 100) {
    const response = await storageRequest(fetchStorage, "/object/list/" + bucket, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prefix, limit: 100, offset, sortBy: { column: "name", order: "asc" } }),
    });
    const batch = await response.json();
    if (!Array.isArray(batch)) throw Error("Invalid storage inventory.");
    for (const item of batch) {
      if (item.id && typeof item.name === "string" && Core.imageType(item.name))
        objects.push({ bucket_id: bucket, name: item.name });
    }
    if (batch.length < 100) return objects;
  }
}
function authenticatedStorageFetch(url, options, key, request = fetch) {
  return request(url, { ...options, headers: { ...options.headers, ...storageHeaders(key) } });
}
async function dictionaryRows(fetchAuthorized, table, filters) {
  const url = new URL(table, REST);
  url.search = new URLSearchParams(filters).toString();
  const response = await fetchAuthorized(url.href, { redirect: "error", signal: AbortSignal.timeout(12000) });
  if (!response.ok) throw Object.assign(Error("Could not check vocabulary card links."), {status:502});
  const rows = await response.json();
  if (!Array.isArray(rows)) throw Object.assign(Error("Invalid vocabulary card lookup response."), {status:502});
  return rows;
}
const cardSelection = "entry_id,subject_text,storage_bucket,vocabulary_card_path";
const sameMeaning = (a,b) => Core.norm(a).toLowerCase() === Core.norm(b).toLowerCase();
const ambiguousCard = () => Object.assign(Error("More than one match needs review."), {status:409});
async function findLearnerCard(fetchAuthorized, entry) {
  const reading = Core.pinyinKey(entry.pinyin);
  const select = "id,hanzi,pinyin,meaning_en,entry_type";
  const byId = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(entry.id)
    ? await dictionaryRows(fetchAuthorized, "man_entries", { select, id: "eq." + entry.id })
    : [];
  const entries = byId.length ? byId
    : await dictionaryRows(fetchAuthorized, "man_entries", { select, hanzi: "eq." + entry.hanzi });
  const exact = entries.filter(row=>row.hanzi===entry.hanzi && (byId.length ||
    (row.entry_type===entry.type && Core.pinyinKey(row.pinyin)===reading && sameMeaning(row.meaning_en,entry.meaning_en))));
  if (exact.length>1) throw ambiguousCard();
  const linkedId = exact[0]?.id;
  if (linkedId) {
    const cards = await dictionaryRows(fetchAuthorized, "vocabulary_cards", {
      select:cardSelection+",review_status,is_shared", entry_id:"eq."+linkedId
    });
    const approved = cards.filter(card=>card.review_status==="approved"&&card.is_shared);
    if (approved.length>1) throw ambiguousCard();
    if (approved.length===1) return approved[0];
    if (cards.length) throw Object.assign(Error("The linked card is not approved for the learner app."), {status:403});
  }
  if (!reading || !entry.meaning_en) throw Object.assign(Error("A meaning and valid pinyin are needed to check for a card."), {status:422});
  const files = await listCardObjects(fetchAuthorized, Core.CARD_BUCKET);
  const matches = files.filter(file=>Core.cardFilenameMatches(file.name, entry));
  if (matches.length>1) throw ambiguousCard();
  if (!matches.length) return null;
  const match = matches[0];
  const owners = await dictionaryRows(fetchAuthorized, "vocabulary_cards", {
    select:cardSelection+",review_status,is_shared", storage_bucket:"eq."+match.bucket_id, vocabulary_card_path:"eq."+match.name
  });
  if (owners.some(card=>(card.entry_id && card.entry_id!==linkedId) || card.subject_text!==entry.hanzi))
    throw ambiguousCard();
  if (owners.some(card=>card.review_status!=="approved"||!card.is_shared))
    throw Object.assign(Error("The matching card is not approved for the learner app."), {status:403});
  return {storage_bucket:match.bucket_id,vocabulary_card_path:match.name};
}
async function sendStorageCard(res, fetchStorage, bucket, objectPath) {
  const parts = objectPath.split("/");
  const type = Core.imageType(objectPath);
  if (!CARD_BUCKETS.includes(bucket) || !type || parts.some(p=>!p||p==="."||p===".."||/[\\:\x00]/.test(p)))
    throw Object.assign(Error("The card has an unsupported storage path."), {status:502});
  return sendStorageImage(res, fetchStorage, bucket, parts, type);
}
async function sendStorageImage(res, fetchStorage, bucket, parts, type) {
  const route = "/object/authenticated/" + bucket + "/" + parts.map(encodeURIComponent).join("/");
  const remote = await storageRequest(fetchStorage, route);
  const remoteType = remote.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  if (!remote.body || (remoteType && remoteType !== type && remoteType !== "application/octet-stream"))
    throw Object.assign(Error("Storage did not return the expected image."), {status:502});
  const chunks = [];
  let size = 0;
  for await (const chunk of remote.body) {
    size += chunk.length;
    if (size > MAX_IMAGE_SIZE) throw Object.assign(Error("Image too large."), {status:413});
    chunks.push(chunk);
  }
  if (!size) throw Object.assign(Error("Storage returned an empty card image."), {status:502});
  res.setHeader("Content-Type", type);
  res.end(Buffer.concat(chunks, size));
}
async function readJson(req) {
  const error = (status, message) => Object.assign(Error(message), { status });
  if (!/^application\/json(?:\s*;|$)/i.test(req.headers["content-type"] || "")) throw error(415, "Expected a JSON request.");
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 65536) throw error(413, "Request is too large.");
    chunks.push(chunk);
  }
  let body;
  try { body = JSON.parse(Buffer.concat(chunks).toString("utf8")); }
  catch { throw error(400, "Invalid JSON request."); }
  if (!body || typeof body !== "object" || Array.isArray(body)) throw error(400, "Invalid JSON request.");
  return body;
}

function createAdminServer(dataDir = DATA_DIR, fetchStorage = authenticatedStorageFetch, {
  lessonPreview = false, historicalDictionarySubmission = false, vocabularyAdministratorId, vocabularyReceiptKey = crypto.randomBytes(32),
  vocabularyAuthConfig, verifyVocabularyReviewer,
} = {}) {
  const file = path.join(dataDir, "dictionary.json");
  const syncLearnerDictionary = learnerDictionary(fetchStorage, REST, historicalDictionarySubmission, vocabularyReceiptKey);
  let queue = Promise.resolve();
  const read = async () =>
    Core.validate(JSON.parse(await fs.readFile(file, "utf8")));
  const etag = (raw) => crypto.createHash("sha256").update(raw).digest("hex");
  async function write(next, expected) {
    const before = await fs.readFile(file, "utf8");
    if (etag(before) !== expected)
      throw Object.assign(
        Error("Data changed in another window. Reload before saving."),
        { status: 409 },
      );
    await fs
      .copyFile(
        file,
        path.join(dataDir, "original-backup.json"),
        fs.constants.COPYFILE_EXCL,
      )
      .catch((e) => {
        if (e.code !== "EEXIST") throw e;
      });
    const raw = JSON.stringify(Core.validate(next), null, 2);
    await fs.writeFile(file + ".tmp", raw, { mode: 0o600 });
    await fs.rename(file + ".tmp", file);
    return etag(raw);
  }
  return http.createServer(async (req, res) => {
    const fail = (code, msg) => {
      res.writeHead(code, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: msg }));
    };
    const host = req.headers.host;
    if (!/^(127\.0\.0\.1|localhost):\d+$/.test(host || ""))
      return fail(403, "Local access only.");
    if (req.headers.origin && req.headers.origin !== `http://${host}`)
      return fail(403, "Same-origin access required.");
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    try {
      const url = new URL(req.url, `http://${host}`);
      if (url.pathname === "/api/learner-dictionary-sync" && req.method === "POST") {
        if (req.headers["sec-fetch-site"] && req.headers["sec-fetch-site"] !== "same-origin")
          return fail(403, "Same-origin access required.");
        const result = await syncLearnerDictionary(await readJson(req));
        res.setHeader("Content-Type", "application/json");
        return res.end(JSON.stringify(result));
      }
      if (url.pathname === "/api/vocabulary-verification/config" && req.method === "GET") {
        if (!validSupabaseProjectUrl(vocabularyAuthConfig?.projectUrl) ||
            !validPublishableKey(vocabularyAuthConfig.publishableKey))
          return fail(503, "Reviewer sign-in is not configured on this server.");
        res.setHeader("Content-Type", "application/json");
        return res.end(JSON.stringify(vocabularyAuthConfig));
      }
      if (url.pathname === "/api/vocabulary-verification" && ["GET", "POST"].includes(req.method)) {
        if (req.headers["sec-fetch-site"] && req.headers["sec-fetch-site"] !== "same-origin")
          return fail(403, "Same-origin access required.");
        if (typeof verifyVocabularyReviewer !== "function")
          return fail(503, "Reviewer identity verification is not configured on this server.");
        const reviewerId = await verifyVocabularyReviewer(req.headers.authorization);
        const verification = vocabularyVerification(fetchStorage, REST, reviewerId);
        const result = req.method === "GET" ? await verification.list() : await verification.act(await readJson(req));
        res.setHeader("Content-Type", "application/json");
        return res.end(JSON.stringify(result));
      }
      if (req.method === "GET" && ["/api/learner-included-lessons", "/api/learner-included-lesson-cover"].includes(url.pathname)) {
        if (req.headers["sec-fetch-site"] && req.headers["sec-fetch-site"] !== "same-origin")
          return fail(403, "Same-origin access required.");
        res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
        req.allowLessonPreview = lessonPreview;
        if (url.pathname === "/api/learner-included-lessons") {
          const result = await lessonApi(req, url, REST, fetchStorage);
          res.setHeader("Content-Type", "application/json");
          return res.end(JSON.stringify(result));
        }
        const preview = url.searchParams.get("preview") === "1";
        if (preview && !lessonPreview) return fail(403, "Shared lesson preview is disabled on this server.");
        const id = url.searchParams.get("id") || "";
        if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id)) return fail(400, "Invalid lesson ID.");
        const [lesson] = await dictionaryRows(fetchStorage, "man_included_lessons", {
          select: "lesson_cover_image_path", id: "eq." + id,
          ...(preview ? {} : { published_at: "lte." + new Date().toISOString() }),
        });
        const cover = lesson?.lesson_cover_image_path || "";
        const parts = cover.split("/"), type = Core.imageType(cover);
        if (!type || parts.some(part => !part || part === "." || part === ".." || /[\\:\x00]/.test(part)))
          return fail(404, "Lesson cover unavailable.");
        return await sendStorageImage(res, fetchStorage, "man_lesson_covers", parts, type);
      }
      if (url.pathname === "/api/included-lesson-cover" && req.method === "GET") {
        const objectPath = url.searchParams.get("path") || "";
        const parts = objectPath.split("/");
        const type = Core.imageType(objectPath);
        if (!type || parts.some(part => !part || part === "." || part === ".." || /[\\:\x00]/.test(part)))
          return fail(400, "Invalid lesson cover path.");
        if (req.headers["sec-fetch-site"] && req.headers["sec-fetch-site"] !== "same-origin")
          return fail(403, "Same-origin access required.");
        res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
        return await sendStorageImage(res, fetchStorage, "man_lesson_covers", parts, type);
      }
      if (/^\/api\/included-lesson(?:s|-memberships|-vocabulary)?$/.test(url.pathname)) {
        if (req.headers["sec-fetch-site"] && req.headers["sec-fetch-site"] !== "same-origin")
          return fail(403, "Same-origin access required.");
        const result = await lessonApi(req, url, REST, fetchStorage);
        res.setHeader("Content-Type", "application/json");
        return res.end(JSON.stringify(result));
      }
      if (url.pathname === "/api/learner-palace-gallery" && req.method === "GET") {
        if (req.headers["sec-fetch-site"] && req.headers["sec-fetch-site"] !== "same-origin")
          return fail(403, "Same-origin access required.");
        res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
        const image = url.searchParams.get("image");
        if (image !== null) {
          const parts = image.split("/");
          const type = Core.imageType(image);
          if (!type || !/^(?:templates\/)?[^/\\:\x00]+\.(?:webp|png|jpe?g)$/i.test(image))
            return fail(400, "Invalid palace photo path.");
          return await sendStorageImage(res, fetchStorage, "memory_palaces", parts, type);
        }
        const [privatePhotos, templates] = await Promise.all([
          listCardObjects(fetchStorage, "memory_palaces"),
          listCardObjects(fetchStorage, "memory_palaces", "templates")
        ]);
        res.setHeader("Content-Type", "application/json");
        return res.end(JSON.stringify([
          ...privatePhotos.map(photo=>photo.name),
          ...templates.map(photo=>"templates/"+photo.name)
        ]));
      }
      if (url.pathname === "/api/learner-palace-home" && req.method === "GET") {
        if (req.headers["sec-fetch-site"] && req.headers["sec-fetch-site"] !== "same-origin")
          return fail(403, "Same-origin access required.");
        res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
        return await sendStorageImage(res, fetchStorage, "memory_palaces", ["home.webp"], "image/webp");
      }
      if (url.pathname === "/api/learner-card" && req.method === "GET") {
        if (req.headers["sec-fetch-site"] && req.headers["sec-fetch-site"] !== "same-origin")
          return fail(403, "Same-origin access required.");
        res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
        const param = key => Core.norm(url.searchParams.get(key));
        const entry = {id:param("id"),hanzi:param("hanzi"),pinyin:param("pinyin"),meaning_en:param("meaning"),type:param("type")};
        if (!entry.hanzi || Object.values(entry).some(value=>value.length>300)) return fail(400,"Invalid vocabulary entry.");
        const card = await findLearnerCard(fetchStorage, entry);
        if (!card) {res.statusCode=204;return res.end()}
        if (!card.storage_bucket && card.vocabulary_card_path === Core.BUNDLED_CARD) {
          const bytes = await fs.readFile(path.join(ROOT, "memory-palace", "hui.svg"));
          res.setHeader("Content-Type", "image/svg+xml");
          return res.end(bytes);
        }
        try {return await sendStorageCard(res, fetchStorage, card.storage_bucket, card.vocabulary_card_path || "")}
        catch(error){if(error.status===404)return fail(502,"The matched card could not be loaded.");throw error}
      }

      if (url.pathname === "/api/vocabulary-card-gallery" && req.method === "GET") {
        const objects=await listCardObjects(fetchStorage,Core.CARD_BUCKET);
        res.setHeader("Content-Type","application/json");
        return res.end(JSON.stringify({objects}));
      }
      if (url.pathname === "/api/vocabulary-card-preview" && req.method === "GET") {
        if (req.headers["sec-fetch-site"] && req.headers["sec-fetch-site"] !== "same-origin") return fail(403,"Same-origin access required.");
        res.setHeader("Cross-Origin-Resource-Policy","same-origin");
        return await sendStorageCard(res,fetchStorage,Core.CARD_BUCKET,url.searchParams.get("path")||"");
      }
      if (url.pathname === "/api/approve-vocabulary-card" && req.method === "POST") {
        let size=0; const chunks=[];
        for await(const chunk of req){size+=chunk.length;if(size>65536)return fail(413,"Request too large.");chunks.push(chunk);}
        const body=JSON.parse(Buffer.concat(chunks).toString());
        const operation=queue.then(async()=>{
          const raw=await fs.readFile(file,"utf8");
          if(etag(raw)!==req.headers["if-match"])throw Object.assign(Error("Local data changed. Reload before saving."),{status:409});
          const snapshot=Core.validate(JSON.parse(raw));
          const entry=snapshot.entries.find(e=>e.id===body.entryId);
          if(!entry||!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(entry.id))throw Error("Save an existing Supabase vocabulary entry first.");
          const bucket=body.bucket, objectPath=body.path;
          if(!CARD_BUCKETS.includes(bucket)||typeof objectPath!=="string"||!Core.imageType(objectPath)||objectPath.split("/").some(p=>!p||p==="."||p===".."||p.includes("\\")||p.includes(":")))throw Error("Invalid storage image path.");
          const files=await listCardObjects(fetchStorage,bucket);
          if(!files.some(o=>o.name===objectPath))throw Error("Image not found in Supabase storage.");
          const values=body.values||{};
          const fields={hanzi:Core.norm(values.hanzi),pinyin:Core.norm(values.pinyin),meaning_en:Core.norm(values.meaning_en),entry_type:values.entry_type,hsk_level:values.hsk_level?Number(values.hsk_level):null,admin_notes:Core.norm(values.admin_notes)};
          if(!fields.hanzi||!fields.meaning_en||!["character","expression","radical","sentence"].includes(fields.entry_type)|| (fields.hsk_level!==null&&(!Number.isInteger(fields.hsk_level)||fields.hsk_level<1)))throw Error("Invalid vocabulary fields.");
          Core.numbered(fields.pinyin);
          const existing=await dictionaryRows(fetchStorage,"man_entries",{select:"*",id:"eq."+entry.id});
          if(existing.length!==1)throw Error("This vocabulary entry does not exist in Supabase.");
          if(fields.hanzi!==existing[0].hanzi||Core.pinyinKey(fields.pinyin)!==Core.pinyinKey(existing[0].pinyin))throw Error("Changing the Chinese or reading of an existing shared entry requires separate review.");
          const owners=await dictionaryRows(fetchStorage,"vocabulary_cards",{select:"*",storage_bucket:"eq."+bucket,vocabulary_card_path:"eq."+objectPath});
          if(owners.length>1||owners.some(c=>(c.entry_id&&c.entry_id!==entry.id)||c.subject_text!==fields.hanzi|| (c.pinyin&&Core.pinyinKey(c.pinyin)!==Core.pinyinKey(fields.pinyin))||c.review_status==="rejected"))throw Error("This image has a conflicting or rejected card association. Resolve it without overwriting the existing record.");
          const old=owners[0];
          const approved=await dictionaryRows(fetchStorage,"vocabulary_cards",{select:"*",entry_id:"eq."+entry.id,review_status:"eq.approved",is_shared:"eq.true"});
          if(approved.some(c=>c.id!==old?.id))throw Error("This word already has a different approved shared card. Existing approved materials were preserved.");
          async function mutate(table,method,filters,payload){
            const endpoint=new URL(table,REST);endpoint.search=new URLSearchParams(filters).toString();
            const response=await fetchStorage(endpoint.href,{method,headers:{"Content-Type":"application/json",Prefer:"return=representation"},body:JSON.stringify(payload),redirect:"error",signal:AbortSignal.timeout(15000)});
            if(!response.ok)throw Error("Supabase "+table+" save failed (HTTP "+response.status+").");
            const rows=await response.json();if(!Array.isArray(rows)||rows.length!==1)throw Error("Supabase save did not return exactly one row.");
            return rows[0];
          }
          const payload={entry_id:entry.id,subject_text:fields.hanzi,pinyin:fields.pinyin,storage_bucket:bucket,vocabulary_card_path:objectPath,review_status:"approved",is_shared:true};
          const card=old?await mutate("vocabulary_cards","PATCH",{id:"eq."+old.id},payload):await mutate("vocabulary_cards","POST",{},{...payload,id:crypto.randomUUID(),subject_type:fields.entry_type,sense:fields.meaning_en});
          try {
            const changed=Object.entries(fields).some(([k,v])=>v!==existing[0][k]);
            if(changed)await mutate("man_entries","PATCH",{id:"eq."+entry.id},{...fields,verification_status:"needs_review"});
            Object.assign(entry,fields,{meaning_fr:Core.norm(values.meaning_fr)});
            if(changed)entry.verification_status="needs_review";
            const local=snapshot.cards.find(c=>c.id===card.id)||snapshot.cards.find(c=>c.storage_bucket===bucket&&c.vocabulary_card_path===objectPath);
            if(local)Object.assign(local,card);else snapshot.cards.push(card);
            snapshot.objects=snapshot.objects.filter(o=>o.bucket_id!==bucket).concat(files);
            const nextTag=await write(snapshot,etag(raw));
            return {data:snapshot,etag:nextTag};
          }catch(error){throw Error("Card was approved in Supabase, but remaining entry/local save failed: "+error.message+". Reload and retry.");}
        });
        queue=operation.catch(()=>{});
        const result=await operation;res.setHeader("Content-Type","application/json");return res.end(JSON.stringify(result));
      }
      if (url.pathname === "/api/sync-dictionary" && req.method === "POST") {
        if (req.headers["sec-fetch-site"] && req.headers["sec-fetch-site"] !== "same-origin")
          return fail(403, "Same-origin access required.");
        const expected = req.headers["if-match"];
        const initial = await fs.readFile(file, "utf8");
        if (etag(initial) !== expected) return fail(409, "Data changed in another window. Reload before refreshing.");
        const shared = await fetchSharedDictionary(fetchStorage, REST);
        const operation = queue.then(async () => {
          const { next, ...counts } = mergeSharedDictionary(Core.validate(JSON.parse(initial)), shared);
          if (etag(await fs.readFile(file, "utf8")) !== expected)
            throw Object.assign(Error("Data changed while refreshing. Reload before trying again."), { status: 409 });
          await fs.writeFile(path.join(dataDir, "before-shared-refresh-" + expected + ".json"), initial,
            { flag: "wx", mode: 0o600 }).catch(error => { if (error.code !== "EEXIST") throw error; });
          const nextTag = await write(next, expected);
          return { ...counts, data: next, etag: nextTag };
        });
        queue = operation.catch(() => {});
        const result = await operation;
        res.setHeader("Content-Type", "application/json");
        return res.end(JSON.stringify(result));
      }
      if (url.pathname === "/api/sync-cards" && req.method === "POST") {
        const [current, legacy] = await Promise.all(CARD_BUCKETS.map((bucket) => listCardObjects(fetchStorage, bucket)));
        const operation = queue.then(async () => {
          const raw = await fs.readFile(file,"utf8"), snapshot = Core.validate(JSON.parse(raw));
          snapshot.objects = snapshot.objects.filter(o => !CARD_BUCKETS.includes(o.bucket_id)).concat(current, legacy);
          const result = Core.applyMatches(snapshot);
          const tag = await write(result.next, etag(raw));
          const report = Core.reconcile(result.next);
          const legacyCount = report.filter(row => row.bucket === Core.LEGACY_CARD_BUCKET && row.status !== "file missing").length;
          return { etag: tag, data: result.next, changed: result.changed, report, objects: current.length + legacyCount };
        });
        queue = operation.catch(()=>{});
        const result = await operation;
        res.setHeader("Content-Type","application/json");
        return res.end(JSON.stringify(result));
      }
      if (url.pathname === "/api/card-image" && req.method === "GET") {
        const snapshot = await read();
        const card = snapshot.cards.find(c => c.id === url.searchParams.get("id"));
        if (!card) return fail(404, "Card record not found.");
        const objectPath = card.vocabulary_card_path || "";
        if (!card.storage_bucket && objectPath === Core.BUNDLED_CARD) {
          const bytes = await fs.readFile(path.join(ROOT, "memory-palace", "hui.svg"));
          res.setHeader("Content-Type", "image/svg+xml");
          return res.end(bytes);
        }
        const parts = objectPath.split("/");
        const type = Core.imageType(objectPath);
        if (!type || parts.some(p => !p || p === "." || p === ".." || /[\\:\x00]/.test(p)))
          return fail(404, "No supported image path.");
        const imageRoot = path.resolve(dataDir, "cards");
        const localPaths = [];
        if (CARD_BUCKETS.includes(card.storage_bucket)) localPaths.push(path.resolve(imageRoot, card.storage_bucket, ...parts));
        const conflictingPath = snapshot.cards.some(other =>
          other.storage_bucket !== card.storage_bucket &&
          other.vocabulary_card_path?.toLowerCase() === objectPath.toLowerCase(),
        );
        if (!conflictingPath) localPaths.push(path.resolve(imageRoot, ...parts));
        for (const local of localPaths) {
          if (!local.startsWith(imageRoot + path.sep)) return fail(404, "Invalid card path.");
          try {
            const actual = await fs.realpath(local);
            if (!actual.startsWith(await fs.realpath(imageRoot) + path.sep)) return fail(404, "Invalid local image path.");
            const info = await fs.stat(actual);
            if (!info.isFile()) continue;
            if (info.size > MAX_IMAGE_SIZE) return fail(413, "Card image too large.");
            const bytes = await fs.readFile(actual);
            res.setHeader("Content-Type", type);
            return res.end(bytes);
          } catch (e) { if (e.code !== "ENOENT") throw e; }
        }
        if (!CARD_BUCKETS.includes(card.storage_bucket)) return fail(404, "Image not available locally.");
        return await sendStorageCard(res, fetchStorage, card.storage_bucket, objectPath);
      }
      if (url.pathname === "/api/data" && req.method === "GET") {
        const raw = await fs.readFile(file, "utf8");
        Core.validate(JSON.parse(raw));
        res.setHeader("Content-Type", "application/json");
        res.setHeader("ETag", etag(raw));
        return res.end(raw);
      }
      if (url.pathname === "/api/data" && req.method === "PUT") {
        let size = 0,
          chunks = [];
        for await (const chunk of req) {
          size += chunk.length;
          if (size > 32 * 1024 * 1024)
            return fail(413, "Backup exceeds 32 MB.");
          chunks.push(chunk);
        }
        const next = Core.validate(
          JSON.parse(Buffer.concat(chunks).toString()),
        );
        const operation = queue.then(() =>
          write(next, req.headers["if-match"]),
        );
        queue = operation.catch(() => {});
        const tag = await operation;
        res.setHeader("Content-Type", "application/json");
        return res.end(JSON.stringify({ saved: true, etag: tag }));
      }
      if (url.pathname === "/api/backup" && req.method === "GET") {
        res.setHeader("Content-Type", "application/json");
        res.setHeader(
          "Content-Disposition",
          'attachment; filename="myCello-admin-backup.json"',
        );
        return res.end(JSON.stringify(await read(), null, 2));
      }
      if (req.method !== "GET") return fail(405, "Method not allowed.");
      let requested =
        url.pathname === "/"
          ? "/admin/index.html"
          : decodeURIComponent(url.pathname);
      if (requested === "/mandarin/") requested = "/index.html";
      else if (requested.startsWith("/mandarin/")) requested = requested.slice("/mandarin".length);
      const logo = requested === "/design-references/mylexigo-logo.png";
      const imagePrompt = requested === "/docs/design/vocabulary_card_image_prompt.md";
      const target = path.resolve(ROOT, "." + requested);
      if (
        !target.startsWith(ROOT + path.sep) ||
        requested.split("/").some((x) => x.startsWith(".")) ||
        (!logo && !imagePrompt && ![".html", ".css", ".js", ".svg"].includes(path.extname(target)))
      )
        return fail(404, "Not found.");
      res.setHeader(
        "Content-Type",
        {
          ".html": "text/html; charset=utf-8",
          ".js": "text/javascript; charset=utf-8",
          ".css": "text/css; charset=utf-8",
          ".svg": "image/svg+xml",
          ".png": "image/png",
          ".md": "text/plain; charset=utf-8",
        }[path.extname(target)],
      );
      res.end(await fs.readFile(target));
    } catch (e) {
      fail(
        e.status || (e.code === "ENOENT" ? 404 : 400),
        e.code === "ENOENT"
          ? "Local dictionary not installed. Put your administration backup in mandarin/admin/.data/dictionary.json."
          : e.message,
      );
    }
  });
}
async function verifyStorage(fetchStorage) {
  const samples = [
    [Core.CARD_BUCKET, "drink_he1.png"],
    [Core.LEGACY_CARD_BUCKET, "drink_he.png"],
  ];
  await Promise.all(samples.map(async ([bucket, name]) => {
    const response = await storageRequest(fetchStorage, "/object/authenticated/" + bucket + "/" + name, {
      headers: { Range: "bytes=0-7" },
    }).catch((error) => { throw Error(bucket + ": " + error.message); });
    const reader = response.body?.getReader();
    let signature = Buffer.alloc(0);
    try {
      while (reader && signature.length < PNG_SIGNATURE.length) {
        const { value, done } = await reader.read();
        if (done) break;
        signature = Buffer.concat([signature, Buffer.from(value).subarray(0, PNG_SIGNATURE.length - signature.length)]);
      }
    } catch {
      throw Error(bucket + ": could not read the Storage preview.");
    } finally {
      await reader?.cancel().catch(() => {});
    }
    if (!signature.equals(PNG_SIGNATURE))
      throw Error(bucket + ": Supabase did not return the expected PNG preview.");
  }));
}

async function startAdminServer({
  dataDir = DATA_DIR,
  env = process.env,
  port = Number(env.MYCELLO_ADMIN_PORT || 8765),
  request = fetch,
  offline = false,
  lessonPreview = false,
} = {}) {
  let vocabularyReceiptKey;
  const settings = await loadAdminEnvironment(dataDir, env);
  let fetchStorage = async () => {
    throw Object.assign(Error("Supabase is unavailable in offline mode. Restart without --offline for storage access."), { code: "ADMIN_OFFLINE", status: 503 });
  };
  if (!offline) {
    const key = settings.MYCELLO_SUPABASE_KEY?.trim() || environmentStorageKey(settings)?.trim();
    if (!key) throw Error("Set MYCELLO_SUPABASE_KEY in mandarin/admin/.data/.env.local.");
    if (!/^sb_secret_[A-Za-z0-9_-]+$|^eyJ[A-Za-z0-9_-]*\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(key))
      throw Error("Configure a Supabase project Secret key in mandarin/admin/.data/.env.local.");
    vocabularyReceiptKey = env.MYCELLO_VOCABULARY_RECEIPT_KEY?.trim() || key;
    const defaultOrigin = new URL(STORAGE).origin;
    const project = new URL(settings.MYCELLO_SUPABASE_URL?.trim() || defaultOrigin);
    const localProject = ["localhost", "127.0.0.1"].includes(project.hostname);
    if ((project.protocol !== "https:" && !(project.protocol === "http:" && localProject)) ||
        project.username || project.password || project.pathname !== "/" || project.search || project.hash)
      throw Error("MYCELLO_SUPABASE_URL must be a Supabase project origin.");
    fetchStorage = (url, options) => {
      const endpoint = new URL(url);
      if (endpoint.origin !== defaultOrigin) throw Error("Unexpected Supabase request origin.");
      const destination = new URL(endpoint.pathname + endpoint.search, project.origin).href;
      return authenticatedStorageFetch(destination, options, key, request);
    };
    await verifyStorage(fetchStorage);
  }
  const projectUrl = settings.MYCELLO_SUPABASE_URL?.trim() || new URL(STORAGE).origin;
  const publishableKey = settings.MYCELLO_SUPABASE_PUBLISHABLE_KEY?.trim();
  const vocabularyAdministratorId = settings.MYCELLO_VOCABULARY_ADMIN_ID?.trim();
  const verifyVocabularyReviewer = createVocabularyReviewerVerifier({
    projectUrl, publishableKey, administratorId: vocabularyAdministratorId, request,
  });
  const vocabularyAuthConfig = !offline && validSupabaseProjectUrl(projectUrl) && validPublishableKey(publishableKey)
    ? { projectUrl: new URL(projectUrl).origin, publishableKey } : undefined;
  const server = createAdminServer(dataDir, fetchStorage, {
    lessonPreview, historicalDictionarySubmission: env.MYCELLO_ENABLE_HISTORICAL_DICTIONARY_SUBMISSION === "1",
    vocabularyAdministratorId, vocabularyReceiptKey, verifyVocabularyReviewer,
    vocabularyAuthConfig,
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", () => {
      server.removeListener("error", reject);
      resolve();
    });
  });
  return server;
}

if (require.main === module) {
  const offline = process.argv.includes("--offline");
  startAdminServer({ offline, lessonPreview: process.argv.includes("--preview-shared-lessons") }).then((server) => {
    const mode = offline ? "Offline mode." : "Supabase Storage verified.";
    console.log(`${mode} Administration: http://127.0.0.1:${server.address().port}/`);
  }).catch((error) => {
    const message = error.code === "EADDRINUSE" ? "The configured admin port is already in use." : error.message;
    console.error("Admin did not start. " + message);
    process.exitCode = 1;
  });
}
module.exports = { createAdminServer, createVocabularyReviewerVerifier, loadAdminEnvironment, loadStorageKey, startAdminServer };
