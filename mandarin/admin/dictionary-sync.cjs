"use strict";

const { isDeepStrictEqual } = require("node:util");
const { validate } = require("./core.js");

const fields = [
  "hanzi", "traditional_hanzi", "pinyin", "meaning_en", "entry_type", "part_of_speech",
  "hsk_level", "sound_clue", "audio_path", "usage_note_en", "admin_notes", "verification_status", "verified_at",
];

async function fetchSharedDictionary(request, rest) {
  const rows = [];
  const ids = new Set();
  const limit = 100;
  for (let offset = 0; ; offset += limit) {
    const url = new URL("man_entries", rest);
    url.search = new URLSearchParams({ select: ["id", ...fields].join(","), order: "id", limit, offset });
    const response = await request(url.href, { redirect: "error", signal: AbortSignal.timeout(15000) });
    if (!response.ok) throw Object.assign(Error("Could not refresh the shared dictionary from Supabase."), { status: 502 });
    const batch = await response.json();
    if (!Array.isArray(batch) || batch.some(row => !row?.id || !row.hanzi || !row.meaning_en))
      throw Object.assign(Error("Supabase returned an invalid shared dictionary page."), { status: 502 });
    for (const row of batch) {
      if (ids.has(row.id)) throw Object.assign(Error("The shared dictionary changed while refreshing. Try again."), { status: 409 });
      ids.add(row.id);
      rows.push(row);
    }
    if (batch.length < limit) return rows;
  }
}

function mergeSharedDictionary(snapshot, shared) {
  const next = structuredClone(snapshot);
  const previous = new Map((snapshot.shared_dictionary_baseline || []).map(row => [row.id, row]));
  const local = new Map(next.entries.map(entry => [entry.id, entry]));
  let added = 0, updated = 0, retained = 0;
  for (const cloud of shared) {
    const entry = local.get(cloud.id);
    if (!entry) {
      next.entries.push({ ...cloud });
      added++;
      continue;
    }
    const baseline = previous.get(cloud.id);
    let changed = false, localOverride = false;
    for (const field of fields) {
      const current = entry[field];
      if (isDeepStrictEqual(current ?? null, cloud[field] ?? null)) continue;
      // On the first refresh, an existing differing value may be an intentional local edit.
      if (baseline ? isDeepStrictEqual(current ?? null, baseline[field] ?? null) : current === undefined) {
        entry[field] = cloud[field];
        changed = true;
      } else localOverride = true;
    }
    if (changed) updated++;
    if (localOverride) retained++;
  }
  next.shared_dictionary_baseline = structuredClone(shared);
  return { next: validate(next), added, updated, retained, sharedCount: shared.length };
}

module.exports = { fetchSharedDictionary, mergeSharedDictionary };
