"use strict";

const { randomUUID } = require("node:crypto");
const LESSONS = "man_included_lessons";
const MEMBERSHIPS = "man_included_lesson_words";
const fields = "id,title,source_label,sort_order,published_at,lesson_cover_image_path";
const wordFields = "id,hanzi,pinyin,meaning_en,audio_path";
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const error = (status, message) => Object.assign(Error(message), { status });
const COVER_BUCKET = "man_lesson_covers";
const MAX_COVER_SIZE = 20 * 1024 * 1024;
const MAX_EDIT_SIZE = 1024 * 1024 + 4 * Math.ceil(MAX_COVER_SIZE / 3);
const confirmedRejection = new Set(["22023", "23502", "23503", "23505", "23514", "40001", "42501", "PGRST202"]);
const pngSignature = Buffer.from("89504e470d0a1a0a", "hex");

function id(value) {
  if (typeof value !== "string" || !uuid.test(value)) throw error(400, "Invalid lesson or vocabulary ID.");
  return value.toLowerCase();
}

async function savePayload(req) {
  let length = 0;
  const chunks = [];
  for await (const chunk of req) {
    length += chunk.length;
    if (length > MAX_EDIT_SIZE) throw error(413, "Lesson edit or cover is too large.");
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
    cover.split("/").some(part => !part || part === "." || part === ".." || /[\\:\x00-\x1f]/.test(part))))
    throw error(400, "Enter a PNG, JPEG, or WebP object path in the lesson cover bucket.");
  if (cover?.startsWith("uploads/") && (body.id == null || cover !== body.original.lesson_cover_image_path))
    throw error(400, "Choose a cover file to attach a new upload.");
  const upload = body.coverUpload == null ? null : coverUpload(body.coverUpload);
  if (length - (body.coverUpload?.data?.length || 0) > 1024 * 1024) throw error(413, "Lesson edits exceed 1 MB.");
  return { upload, payload: {
    p_lesson_id: id(body.id == null ? body.newId : body.id),
    p_title: body.title.trim(),
    p_source_label: optionalText(body.source_label, 300),
    p_sort_order: body.sort_order,
    p_cover: cover,
    p_published: body.published,
    p_entry_ids: entryIds,
    p_original: body.original || null,
  } };
}

function coverUpload({ type, data }) {
  const extension = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };
  if (!Object.hasOwn(extension, type) || typeof data !== "string" || !data ||
    data.length > 4 * Math.ceil(MAX_COVER_SIZE / 3) || !/^[A-Za-z0-9+/]+={0,2}$/.test(data))
    throw error(415, "Choose a PNG, JPEG, or WebP cover up to 20 MB.");
  const image = Buffer.from(data, "base64");
  if (image.length > MAX_COVER_SIZE) throw error(413, "Lesson cover exceeds 20 MB.");
  const valid = type === "image/png" ? image.subarray(0, 8).equals(pngSignature) :
    type === "image/jpeg" ? image[0] === 255 && image[1] === 216 && image[2] === 255 :
      image.toString("ascii", 0, 4) === "RIFF" && image.toString("ascii", 8, 12) === "WEBP";
  if (!valid) throw error(415, "The cover file does not match its image format.");
  return { type, image, extension: extension[type] };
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
      const reject = (status, message) => Object.assign(error(status, message), {
        saveRejected: confirmedRejection.has(result?.code),
      });
      if (result.code === "23505" || response.status === 409)
        throw reject(409, "The lesson changed or already contains this word. Refresh before trying again.");
      if (result.code === "23503") throw reject(409, "This lesson or shared vocabulary entry no longer exists.");
      if (result.code === "40001") throw reject(409, "This lesson changed since it was opened. Your edits are still open.");
      if (result.code === "PGRST202") throw reject(503, "Atomic lesson saving is unavailable. Your edits are still open.");
      throw reject(502, "Supabase could not complete the lesson request.");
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
  async function saveLessonWithCover(payload, upload) {
    // Each attempt owns its object. A rejected retry cannot delete a cover attached by another save.
    const path = `uploads/${payload.p_lesson_id}/${randomUUID()}.${upload.extension}`;
    const endpoint = new URL(`/storage/v1/object/${COVER_BUCKET}/${path}`, rest);
    async function storage(method, options = {}) {
      return request(endpoint.href, { method, redirect: "error", signal: AbortSignal.timeout(20000), ...options });
    }
    let created;
    try {
      created = await storage("POST", {
        headers: { "Content-Type": upload.type, "x-upsert": "false" }, body: upload.image,
      });
    } catch {
      throw error(502, `Upload could not be confirmed. Check private Storage for ${path} before retrying.`);
    }
    if (!created.ok) throw error(502, created.status >= 500 ?
      `Upload could not be confirmed. Check private Storage for ${path} before retrying.` : "Could not upload the lesson cover.");
    try {
      return await saveLesson({ ...payload, p_cover: path });
    } catch (failure) {
      if (failure.saveRejected) {
        const removed = await storage("DELETE").catch(() => null);
        if (removed?.ok || removed?.status === 404) throw failure;
        throw error(failure.status, `${failure.message} Cleanup could not be confirmed. Check private Storage for ${path}.`);
      }
      // A timeout can hide a committed save. Only a confirmed database rejection authorizes deletion.
      const current = await query(LESSONS, {
        select: "lesson_cover_image_path", id: "eq." + payload.p_lesson_id,
      }).catch(() => []);
      if (current?.[0]?.lesson_cover_image_path === path) return { id: payload.p_lesson_id };
      throw error(502, `Lesson save could not be confirmed. Reopen the lesson before retrying. Retained private cover: ${path}.`);
    }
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
  if (method === "PUT" && pathname === "/api/included-lesson") {
    const { payload, upload } = await savePayload(req);
    return upload ? saveLessonWithCover(payload, upload) : saveLesson(payload);
  }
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
