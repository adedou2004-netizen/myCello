import { learnerDictionary } from "../_shared/learner-dictionary.mjs";

const defaultOrigin = "https://adedou2004-netizen.github.io";
const maxBytes = 65536;
const userId = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;

async function requestBody(request) {
  const reader = request.body?.getReader();
  if (!reader) throw Error("Expected a JSON request.");
  const decoder = new TextDecoder();
  let size = 0, json = "";
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > maxBytes) throw Object.assign(Error("Request is too large."), { status: 413 });
      json += decoder.decode(value, { stream: true });
    }
    return JSON.parse(json + decoder.decode());
  } finally {
    await reader.cancel().catch(() => {});
  }
}

export function vocabularyIntake({ projectUrl, publishableKey, secretKey, receiptKey = secretKey, request = fetch,
  hostedOrigins = [defaultOrigin], enrollmentOrigin, accountOrigin = enrollmentOrigin, intakeEnabled = false,
  statusEnabled = false, pilotSubject }) {
  const rest = new URL("/rest/v1/", projectUrl);
  const accounts = new URL("/auth/v1/user", projectUrl);
  const intakeAccess = new URL("rpc/get_man_intake_owner", rest);
  const privileged = (url, options) => request(url, {
    ...options, headers: { ...options.headers, apikey: secretKey, ...(secretKey.startsWith("eyJ") ? { Authorization: "Bearer " + secretKey } : {}) },
  });
  const uploads = new Map();
  function permitSubmission(id) {
    const now = Date.now();
    for (const [user, data] of uploads) if (data.until <= now) uploads.delete(user);
    const data = uploads.get(id) || { count: 0, until: now + 60000 };
    if (data.count >= 15 || uploads.size >= 10000 && !uploads.has(id)) return false;
    data.count++;
    uploads.set(id, data);
    return true;
  }

  return async function handle(req) {
    const headers = { "Cache-Control": "no-store", Vary: "Origin" };
    const origin = req.headers.get("Origin");
    if (hostedOrigins.includes(origin)) Object.assign(headers, {
      "Access-Control-Allow-Origin": origin, "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    });
    const reply = (status, error, code) => Response.json({ error, ...(code ? { code } : {}) }, { status, headers });
    if (!headers["Access-Control-Allow-Origin"]) return reply(403, "Origin is not authorized for vocabulary intake.");
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
    if (req.method !== "POST") return reply(405, "Use POST for vocabulary intake.");
    const auth = req.headers.get("Authorization") || "";
    if (!/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/u.test(auth) || auth.length > 8192)
      return reply(401, "Sign in to submit vocabulary.");
    if (!/^application\/json(?:\s*;|$)/iu.test(req.headers.get("Content-Type") || ""))
      return reply(415, "Expected a JSON request.");
    if (Number(req.headers.get("Content-Length")) > maxBytes) return reply(413, "Request is too large.");

    let user;
    try {
      const response = await request(accounts.href, { headers: { apikey: publishableKey, Authorization: auth },
        redirect: "error", signal: AbortSignal.timeout(8000) });
      if (response.status >= 500) return reply(503, "Sign-in could not be checked. Try again.");
      if (!response.ok) return reply(401, "Sign in to submit vocabulary.");
      user = await response.json();
    } catch {
      return reply(503, "Sign-in could not be checked. Try again.");
    }
    if (!userId.test(user?.id || "") || user.role !== "authenticated" || user.is_anonymous)
      return reply(403, "A confirmed Mandarin account is required.");
    if (pilotSubject !== undefined && user.id !== pilotSubject)
      return reply(403, "This account does not have access to the dictionary pilot.");

    let body;
    try { body = await requestBody(req); }
    catch (error) { return reply(error.status || 400, error.status ? error.message : "Invalid JSON request."); }
    if (body?.mode === "account") {
      if (!accountOrigin || origin !== accountOrigin) return reply(403, "Account access is unavailable.");
      if (!user.email_confirmed_at) return Response.json({ membership: "confirmation-required" }, { headers });
      try {
        const response = await privileged(new URL("rpc/get_man_account_status", rest).href, {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ p_auth_user_id: user.id }), redirect: "error", signal: AbortSignal.timeout(8000),
        });
        if (response.ok) {
          const membership = await response.json();
          if (["confirmation-required", "not-enrolled", "invited", "enrolled", "revoked"].includes(membership))
            return Response.json({ membership, canEnroll: origin === enrollmentOrigin && membership === "invited" }, { headers });
        }
      } catch {}
      return reply(503, "Membership could not be checked. Try again.");
    }
    if (!user.email_confirmed_at) return reply(403, "A confirmed Mandarin account is required.");
    if (body?.mode === "enroll") {
      if (!enrollmentOrigin || origin !== enrollmentOrigin || body.confirm !== true)
        return reply(403, "myCello enrollment is unavailable.");
      try {
        const response = await privileged(new URL("rpc/enroll_man_member", rest).href, {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ p_auth_user_id: user.id }),
          redirect: "error", signal: AbortSignal.timeout(8000),
        });
        if (response.ok) {
          const active = await response.json();
          if (active === true) return Response.json({ enrolled: true }, { headers });
          if (active === false) return reply(403, "This account cannot enroll in myCello.");
        }
      } catch {}
      return reply(503, "myCello enrollment could not be completed. Try again later.");
    }
    if (!["scan", "new", "status", "capture-lookup"].includes(body?.mode))
      return reply(body?.mode === "historical" ? 403 : 400, body?.mode === "historical" ? "Historical submission is disabled." : "Invalid intake operation.");
    const readReceipts = body.mode === "status" && statusEnabled && Boolean(pilotSubject) && origin === accountOrigin;
    const captureLookup = body.mode === "capture-lookup";
    const dedicatedPilot = Boolean(pilotSubject) && origin === accountOrigin;
    if (captureLookup ? !dedicatedPilot : !intakeEnabled && !readReceipts)
      return reply(403, "Vocabulary intake is paused.");

    let dictionaryOwner;
    try {
      const response = await privileged(intakeAccess.href, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ p_auth_user_id: user.id }),
        redirect: "error", signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) return reply(503, "Vocabulary access could not be checked. Try again.");
      dictionaryOwner = await response.json();
    } catch {
      return reply(503, "Vocabulary access could not be checked. Try again.");
    }
    if (dictionaryOwner === null) return reply(403, "An active myCello membership is required.");
    if (typeof dictionaryOwner !== "string" || !userId.test(dictionaryOwner))
      return reply(503, "Vocabulary access could not be checked. Try again.");

    if (body.mode === "new" && !permitSubmission(user.id)) return reply(429, "Wait a minute before submitting more vocabulary.");
    try {
      const intake = learnerDictionary(privileged, rest, false, receiptKey, user.id, dictionaryOwner);
      return Response.json(await intake(body), { headers });
    } catch (error) {
      return reply(error.status || 502, error.status ? error.message : "Vocabulary intake is temporarily unavailable.", error.code);
    }
  };
}
