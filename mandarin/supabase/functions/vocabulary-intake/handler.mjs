import { learnerDictionary } from "../_shared/learner-dictionary.mjs";

const hostedOrigin = "https://adedou2004-netizen.github.io";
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

export function vocabularyIntake({ projectUrl, publishableKey, secretKey, receiptKey = secretKey, request = fetch }) {
  const rest = new URL("/rest/v1/", projectUrl);
  const accounts = new URL("/auth/v1/user", projectUrl);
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
    if (req.headers.get("Origin") === hostedOrigin) Object.assign(headers, {
      "Access-Control-Allow-Origin": hostedOrigin, "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    });
    const reply = (status, error) => Response.json({ error }, { status, headers });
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
    if (!userId.test(user?.id || "") || user.role !== "authenticated" || user.is_anonymous || !user.email_confirmed_at)
      return reply(403, "A confirmed Mandarin account is required.");

    let body;
    try { body = await requestBody(req); }
    catch (error) { return reply(error.status || 400, error.status ? error.message : "Invalid JSON request."); }
    if (!["scan", "new", "status"].includes(body?.mode))
      return reply(body?.mode === "historical" ? 403 : 400, body?.mode === "historical" ? "Historical submission is disabled." : "Invalid intake operation.");
    if (body.mode === "new" && !permitSubmission(user.id)) return reply(429, "Wait a minute before submitting more vocabulary.");
    try {
      const intake = learnerDictionary(privileged, rest, false, receiptKey, user.id);
      return Response.json(await intake(body), { headers });
    } catch (error) {
      return reply(error.status || 502, error.status ? error.message : "Vocabulary intake is temporarily unavailable.");
    }
  };
}
