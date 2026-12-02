(function (root) {
  "use strict";
  const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
  // These original course senses were reviewed against their shared entries.
  const reviewedAliases = new Map([
    ["s287", { id: "083ee49b-aad1-4ece-b7ed-7fbf8a2ade53", hanzi: "息", pinyin: "xī" }],
    ["s288", { id: "aef41aea-298a-4c49-a552-5980eb87c00f", hanzi: "游", pinyin: "yóu" }],
  ]);
  const gloss = value => String(value || "").normalize("NFC").toLowerCase().split(/[;／/]/)
    .map(part => part.trim().replace(/\s+/g, " ")).filter(Boolean).sort().join(";");
  function identity(word, pinyinKey) {
    const reading = pinyinKey(word.pinyin);
    const meaning = gloss(word.meaning);
    return typeof word.simplified === "string" && reading && meaning
      ? JSON.stringify([word.simplified.normalize("NFC"), reading, meaning, word.type || "character"]) : null;
  }
  function parse(payload, preview) {
    if (!Array.isArray(payload?.lessons)) throw Error("Invalid shared lesson catalog.");
    const ids = new Set();
    return payload.lessons.map(lesson => {
      if (!uuid.test(lesson.id) || ids.has(lesson.id) || typeof lesson.title !== "string" ||
        !Number.isInteger(lesson.sort_order) || !Array.isArray(lesson.members))
        throw Error("Invalid shared lesson record.");
      ids.add(lesson.id);
      const published = Date.parse(lesson.published_at) <= Date.now();
      const members = new Set(), positions = new Set();
      const words = lesson.members.slice().sort((a,b) => a.position - b.position).map(({ entry_id, position, word }) => {
        if (!uuid.test(entry_id) || word?.id !== entry_id || members.has(entry_id) ||
          !Number.isInteger(position) || position < 1 || positions.has(position) ||
          typeof word.hanzi !== "string" || typeof word.meaning_en !== "string")
          throw Error("Invalid shared vocabulary membership.");
        members.add(entry_id);
        positions.add(position);
        return { id: entry_id, simplified: word.hanzi, traditional: word.traditional_hanzi,
          pinyin: word.pinyin, meaning: word.meaning_en, type: word.entry_type, sound: word.sound_clue,
          audio_path: word.audio_path, entry_id, source: "course", srsEligible: false };
      });
      return { id: lesson.id, title: lesson.title, kind: "included", source: lesson.source_label,
        words, items: words.map(word => word.id), published, sortOrder: lesson.sort_order,
        cover: typeof lesson.cover_url === "string" ? lesson.cover_url : "" };
    }).filter(lesson => preview || lesson.published)
      .sort((a,b) => a.sortOrder - b.sortOrder || a.title.localeCompare(b.title) || a.id.localeCompare(b.id));
  }
  function mapping(seedEntries, seedLessons, sharedLessons, pinyinKey, prior = {}) {
    const shared = new Map(sharedLessons.flatMap(lesson => lesson.words.map(word => [word.id, word])));
    const byIdentity = new Map();
    for (const word of shared.values()) {
      const key = identity(word, pinyinKey);
      if (key) byIdentity.set(key, [...(byIdentity.get(key) || []), word.id]);
    }
    const matches = new Map(), unresolved = [];
    const seedById = new Map(seedEntries.map(word => [word.id, word]));
    for (const [legacyId, id] of Object.entries(prior || {})) {
      if (seedById.has(legacyId) && !reviewedAliases.has(legacyId) && uuid.test(id)) matches.set(legacyId, id);
    }
    for (const word of seedEntries) {
      if (matches.has(word.id)) continue;
      const reviewed = reviewedAliases.get(word.id);
      if (reviewed) {
        const current = shared.get(reviewed.id);
        const reading = pinyinKey(reviewed.pinyin);
        if (word.simplified === reviewed.hanzi && pinyinKey(word.pinyin) === reading &&
          current?.simplified === reviewed.hanzi && pinyinKey(current.pinyin) === reading && current.type === word.type)
          matches.set(word.id, reviewed.id);
        else unresolved.push({ id: word.id, hanzi: word.simplified, reason: "reviewed shared entry unavailable" });
        continue;
      }
      const candidates = byIdentity.get(identity(word, pinyinKey)) || [];
      if (candidates.length === 1) matches.set(word.id, candidates[0]);
      else unresolved.push({ id: word.id, hanzi: word.simplified, reason: candidates.length ? "ambiguous identity" : "no exact identity" });
    }
    const bySharedWord = new Map();
    for (const [legacy, id] of matches) {
      bySharedWord.set(id, [...(bySharedWord.get(id) || []), legacy]);
    }
    const memberships = new Map();
    for (const lesson of sharedLessons) for (const id of lesson.items)
      memberships.set(id, [...(memberships.get(id) || []), lesson.id]);
    const lessons = new Map(), unresolvedLessons = [];
    for (const legacy of seedLessons) {
      const resolved = legacy.items.map(id => matches.get(id));
      const sets = resolved.filter(Boolean).map(id => memberships.get(id) || []);
      const candidates = sets.length ? sets[0].filter(id => sets.every(set => set.includes(id))) : [];
      if (candidates.length === 1 && resolved.every(Boolean)) lessons.set(legacy.id, candidates[0]);
      else unresolvedLessons.push({ id: legacy.id, matchedWords: resolved.filter(Boolean).length, candidateLessons: candidates });
    }
    return { matches, bySharedWord, lessons, unresolved, unresolvedLessons };
  }
  function resume(session, items) {
    const available = new Set(items), seen = new Set();
    const queue = [];
    let index = 0;
    if (Array.isArray(session?.order) && Number.isInteger(session.index) && session.index >= 0) {
      session.order.forEach((id, position) => {
        if (!available.has(id) || seen.has(id)) return;
        queue.push(id);
        seen.add(id);
        if (position < session.index) index++;
      });
    }
    queue.push(...items.filter(id => !seen.has(id)));
    return index < queue.length
      ? { order: queue, index, pinyin: Boolean(session?.pinyin) }
      : { order: items.slice(), index: 0, pinyin: Boolean(session?.pinyin) };
  }
  function audioUrl(reference, supabaseUrl) {
    if (typeof reference !== "string" || !reference.trim()) return null;
    const prefix = "/storage/v1/object/public/man_audio/";
    let path = reference.trim();
    try {
      const absolute = /^[a-z][a-z\d+.-]*:/i.test(path);
      if (absolute) {
        const url = new URL(path);
        if (url.origin !== supabaseUrl || !url.pathname.startsWith(prefix) ||
          url.username || url.password || url.search || url.hash) return null;
        path = url.pathname.slice(prefix.length);
      }
      const parts = path.split("/").map(part => absolute ? decodeURIComponent(part) : part);
      if (parts.some(part => !part || part === "." || part === ".." || /[/\\:\x00]/.test(part))) return null;
      return supabaseUrl + prefix + parts.map(encodeURIComponent).join("/");
    } catch {
      return null;
    }
  }
  const api = { parse, mapping, resume, identity, audioUrl };
  if (typeof module !== "undefined") module.exports = api;
  else root.SharedLessons = api;
})(globalThis);
