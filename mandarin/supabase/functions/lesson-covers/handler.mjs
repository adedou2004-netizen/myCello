const bucket = "man_lesson_covers";
const ttl = 300;
const pageSize = 100;
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const imagePath = path => typeof path === "string" && /\.(png|webp|jpe?g)$/i.test(path) &&
  path.split("/").every(part => part && part !== "." && part !== ".." && !/[\\:\x00-\x1f]/.test(part));

function signedCover(origin, { path, signedURL, error }) {
  if (error || typeof signedURL !== "string" || !signedURL.startsWith("/object/sign/")) return "";
  try {
    const url = new URL("/storage/v1" + signedURL, origin);
    if (decodeURIComponent(url.pathname) === "/storage/v1/object/sign/" + bucket + "/" + path &&
      url.searchParams.get("token")) return url.href;
  } catch {}
  return "";
}

export function lessonCovers({ projectUrl, secretKey, publicKeys, origins, request = fetch, now = Date.now }) {
  const origin = new URL(projectUrl).origin;
  const service = { apikey: secretKey, ...(secretKey.startsWith("eyJ") ? { Authorization: "Bearer " + secretKey } : {}) };
  async function upstream(path, options = {}) {
    const response = await request(new URL(path, origin), {
      ...options, headers: { ...service, ...options.headers }, redirect: "error", signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw Error("Lesson cover lookup failed.");
    const rows = await response.json();
    if (!Array.isArray(rows)) throw Error("Invalid lesson cover response.");
    return rows;
  }
  return async req => {
    const caller = req.headers.get("Origin");
    const allowed = origins.includes(caller);
    const headers = {
      "Cache-Control": "no-store", Vary: "Origin",
      ...(allowed && { "Access-Control-Allow-Origin": caller, "Access-Control-Allow-Methods": "GET, OPTIONS", "Access-Control-Allow-Headers": "apikey" }),
    };
    const reply = (status, body) => Response.json(body, { status, headers });
    if (!allowed) return reply(403, { error: "Origin unavailable." });
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
    if (req.method !== "GET") return reply(405, { error: "Method unavailable." });
    if (!publicKeys.includes(req.headers.get("apikey"))) return reply(401, { error: "Project key required." });
    if (new URL(req.url).search) return reply(400, { error: "Lesson covers take no request parameters." });
    try {
      const published = now();
      const covers = [];
      for (let offset = 0; ; offset += pageSize) {
        const rows = await upstream("/rest/v1/man_included_lessons?" + new URLSearchParams({
          select: "id,published_at,lesson_cover_image_path", published_at: "lte." + new Date(published).toISOString(),
          lesson_cover_image_path: "not.is.null", order: "id", limit: pageSize, offset,
        }));
        const lessons = rows.filter(row => uuid.test(row?.id) && Date.parse(row.published_at) <= published && imagePath(row.lesson_cover_image_path));
        const paths = [...new Set(lessons.map(lesson => lesson.lesson_cover_image_path))];
        if (paths.length) {
          const signed = await upstream("/storage/v1/object/sign/" + bucket, {
            method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ paths, expiresIn: ttl }),
          });
          const byPath = new Map(signed.filter(row => row && paths.includes(row.path)).map(row => [row.path, signedCover(origin, row)]));
          for (const lesson of lessons) {
            const url = byPath.get(lesson.lesson_cover_image_path);
            if (url) covers.push({ lessonId: lesson.id, url });
          }
        }
        if (rows.length < pageSize) return reply(200, { covers });
      }
    } catch {
      return reply(502, { error: "Lesson cover lookup failed." });
    }
  };
}
