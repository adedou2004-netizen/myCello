"use strict";

const LESSONS = "man_included_lessons";
const MEMBERSHIPS = "man_included_lesson_words";
const fields = "id,title,source_label,sort_order,published_at,lesson_cover_image_path";
const wordFields = "id,hanzi,pinyin,meaning_en,audio_path";
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const error = (status, message) => Object.assign(Error(message), { status });

function id(value) {
  if (typeof value !== "string" || !uuid.test(value)) throw error(400, "Invalid lesson or vocabulary ID.");
  return value.toLowerCase();
}

async function savePayload(req) {
  let length = 0;
  const chunks = [];
  for await (const chunk of req) {
    length += chunk.length;
    if (length > 1024 * 1024) throw error(413, "Lesson edits exceed 1 MB.");
    chunks.push(chunk);
  }
  const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  if (!body || typeof body.title !== "string" || !body.title.trim() || body.title.length > 300 ||
    !Number.isInteger(body.sort_order) || body.sort_order < -2147483648 || body.sort_order > 2147483647 ||
    typeof body.published !== "boolean" || !Array.isArray(body.entryIds) ||
    (body.id != null && (!body.original || !Array.isArray(body.original.members))))
    throw error(400, "Enter a lesson title, integer sort order, and valid vocabulary selection.");
  const entryIds = body.entryIds.map(id);
  if (new Set(entryIds).size !== entryIds.length) throw error(400, "A lesson can contain each vocabulary entry only once.");
  function optionalText(value, max) {
    if (value == null) return null;
    if (typeof value !== "string" || value.length > max) throw error(400, "Invalid optional lesson field.");
    return value.trim() || null;
  }
  const cover = optionalText(body.cover, 1000);
  if (cover && (!/\.(png|webp|jpe?g)$/i.test(cover) ||
    cover.split("/").some(part => !part || part === "." || part === ".." || /[\\:\x00]/.test(part))))
    throw error(400, "Enter a PNG, JPEG, or WebP object path in the lesson cover bucket.");
  return {
    p_lesson_id: id(body.id == null ? body.newId : body.id),
    p_title: body.title.trim(),
    p_source_label: optionalText(body.source_label, 300),
    p_sort_order: body.sort_order,
    p_cover: cover,
    p_published: body.published,
    p_entry_ids: entryIds,
    p_original: body.original || null,
  };
}

async function lessonApi(req, url, rest, request) {
  async function query(table, filters, method = "GET", payload) {
    const endpoint = new URL(table, rest);
    endpoint.search = new URLSearchParams(filters).toString();
    const response = await request(endpoint.href, {
      method, redirect: "error", signal: AbortSignal.timeout(15000),
      ...(payload !== undefined && { headers: { "Content-Type": "application/json", Prefer: "return=representation" }, body: JSON.stringify(payload) }),
    });
    if (!response.ok) {
      const result = await response.json().catch(() => ({}));
      if (result.code === "23505" || response.status === 409)
        throw error(409, "The lesson changed or already contains this word. Refresh before trying again.");
      if (result.code === "23503") throw error(409, "This lesson or shared vocabulary entry no longer exists.");
      if (result.code === "40001") throw error(409, "This lesson changed since it was opened. Your edits are still open.");
      if (result.code === "PGRST202") throw error(503, "Atomic lesson saving is unavailable. Your edits are still open.");
      throw error(502, "Supabase could not complete the lesson request.");
    }
    return response.status === 204 ? null : response.json();
  }
  async function rows(table, filters) {
    const result = [];
    const limit = 100;
    for (let offset = 0; ; offset += limit) {
      const batch = await query(table, { ...filters, limit, offset });
      result.push(...batch);
      if (batch.length < limit) return result;
    }
  }
  async function readLesson(lessonId, includeWords) {
    const [lessons, members] = await Promise.all([
      query(LESSONS, { select: fields, id: "eq." + lessonId }),
      rows(MEMBERSHIPS, {
        select: "entry_id,position" + (includeWords ? ",word:man_entries(" + wordFields + ")" : ""),
        lesson_id: "eq." + lessonId, order: "position",
      }),
    ]);
    if (!lessons.length) throw error(404, "Included lesson no longer exists.");
    return { ...lessons[0], members };
  }
  async function saveLesson(payload) {
    const saved = await query("rpc/save_man_included_lesson", {}, "POST", payload);
    if (!saved?.id) throw error(502, "Supabase did not return the saved lesson ID.");
    return saved;
  }
  const pathname = url.pathname;
  const method = req.method;
  const param = name => url.searchParams.get(name);
  if (method === "GET" && pathname === "/api/learner-included-lessons") {
    const preview = param("preview") === "1";
    if (preview && !req.allowLessonPreview) throw error(403, "Shared lesson preview is disabled on this server.");
    const publication = preview ? {} : { published_at: "lte." + new Date().toISOString() };
    const [lessons, members] = await Promise.all([
      rows(LESSONS, { select: fields, ...publication, order: "sort_order,title,id" }),
      rows(MEMBERSHIPS, {
        select: "lesson_id,entry_id,position,word:man_entries(" + wordFields + ",traditional_hanzi,entry_type,sound_clue),lesson:" + LESSONS + "!inner(id)",
        ...(preview ? {} : { "lesson.published_at": publication.published_at }),
        order: "lesson_id,position",
      }),
    ]);
    const catalog = new Map(lessons.map(({ lesson_cover_image_path, ...lesson }) => [lesson.id, {
      ...lesson,
      cover_url: lesson_cover_image_path ? "/api/learner-included-lesson-cover?id=" + lesson.id + (preview ? "&preview=1" : "") : null,
      members: [],
    }]));
    for (const { lesson_id, entry_id, position, word } of members)
      catalog.get(lesson_id)?.members.push({ entry_id, position, word });
    return { lessons: [...catalog.values()] };
  }
  if (method === "GET" && pathname === "/api/included-lessons") {
    const lessons = await rows(LESSONS, { select: fields + "," + MEMBERSHIPS + "(count)", order: "sort_order,title,id" });
    return lessons.map(({ [MEMBERSHIPS]: memberships, ...lesson }) => ({ ...lesson, word_count: memberships?.[0]?.count ?? 0 }));
  }
  if (method === "GET" && pathname === "/api/included-lesson")
    return readLesson(id(param("id")), true);
  if (method === "GET" && pathname === "/api/included-lesson-vocabulary")
    return rows("man_entries", { select: wordFields, order: "id" });
  if (method === "PUT" && pathname === "/api/included-lesson")
    return saveLesson(await savePayload(req));
  if (method === "GET" && pathname === "/api/included-lesson-memberships") {
    const entryId = id(param("entryId"));
    const [[entry], memberships] = await Promise.all([
      query("man_entries", { select: "id", id: "eq." + entryId }),
      rows(MEMBERSHIPS, { select: "lesson_id,position,lesson:" + LESSONS + "(" + fields + ")", entry_id: "eq." + entryId, order: "lesson_id" }),
    ]);
    return { shared: Boolean(entry), memberships };
  }
  if (pathname === "/api/included-lesson-memberships" && ["POST", "DELETE"].includes(method)) {
    const lessonId = id(param("lessonId"));
    const entryId = id(param("entryId"));
    const { id: lessonKey, ...lesson } = await readLesson(lessonId, false);
    const ids = lesson.members.map(member => member.entry_id);
    if (method === "POST" && ids.includes(entryId)) return { saved: true };
    if (method === "DELETE" && !ids.includes(entryId)) return { saved: true };
    await saveLesson({
      p_lesson_id: lessonKey, p_title: lesson.title, p_source_label: lesson.source_label,
      p_sort_order: lesson.sort_order, p_cover: lesson.lesson_cover_image_path,
      p_published: Boolean(lesson.published_at), p_original: lesson,
      p_entry_ids: method === "POST" ? [...ids, entryId] : ids.filter(value => value !== entryId),
    });
    return { saved: true };
  }
  throw error(405, "Unsupported lesson request.");
}

module.exports = { lessonApi };
