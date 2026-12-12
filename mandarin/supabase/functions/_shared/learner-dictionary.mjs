import * as adminCoreModule from "../../../admin/core.js";

const Core = adminCoreModule.default || globalThis.AdminCore;

const limit = 50;
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const hanzi = /^\p{Script=Han}{1,16}$/u;
const error = (status, message) => Object.assign(Error(message), { status });
const gloss = (value) => Core.norm(value).toLowerCase().replace(/\s+/g, " ");
const glosses = (value) => gloss(value).split(/\s*[;/,]\s*/).filter(Boolean);
const meaningMatches = (incoming, saved) => gloss(incoming) === gloss(saved) ||
  (glosses(incoming).length > 0 && glosses(incoming).every(item => glosses(saved).includes(item)));

function parseCandidate(value) {
  const han = Core.norm(value?.hanzi);
  const traditional = Core.norm(value?.traditional_hanzi);
  const pinyin = Core.norm(value?.pinyin);
  const meaning = Core.norm(value?.meaning_en).replace(/\s+/g, " ");
  const type = value?.entry_type;
  if (!hanzi.test(han) || (traditional && !hanzi.test(traditional)) ||
      !["character", "expression"].includes(type) || (type === "character") !== ([...han].length === 1) ||
      pinyin.length > 100 || meaning.length > 240 || /[\p{Script=Han}\r\n]/u.test(value?.meaning_en || ""))
    throw error(400, "Invalid dictionary vocabulary.");
  return { hanzi: han, traditional_hanzi: traditional || null, pinyin, meaning_en: meaning, entry_type: type,
    centralId: uuid.test(value.centralId || "") ? value.centralId : null };
}

function forms(word) {
  return [Core.norm(word.hanzi), Core.norm(word.traditional_hanzi)].filter(Boolean);
}

function canonicalForms(word, rows) {
  const names = forms(word);
  const known = rows.filter(row => forms(row).some(name => names.includes(name)));
  const simplified = new Set(known.map(row => Core.norm(row.hanzi)));
  if (simplified.size !== 1) return word;
  const [hanzi] = simplified;
  const traditional = new Set(known.map(row => Core.norm(row.traditional_hanzi)).filter(Boolean));
  const traditional_hanzi = word.hanzi !== hanzi ? word.hanzi : word.traditional_hanzi ||
    (traditional.size === 1 ? [...traditional][0] : null);
  return { ...word, hanzi, traditional_hanzi };
}

function resolve(word, rows) {
  const names = forms(word);
  const candidates = rows.filter(row => forms(row).some(name => names.includes(name)));
  const reading = Core.pinyinKey(word.pinyin);
  const display = candidates.map(({ id, hanzi, pinyin, meaning_en, entry_type }) => ({
    id, hanzi, pinyin, meaning_en, entry_type, sameReading: Boolean(reading && Core.pinyinKey(pinyin) === reading),
  }));
  const existing = ({ id, hanzi, traditional_hanzi, pinyin, meaning_en, meaning_fr, entry_type, audio_path, verification_status }) => ({
    status: "existing", id,
    ...(verification_status === "verified" ? { canonicalWord: { id, hanzi, traditional_hanzi, pinyin, meaning_en, meaning_fr, entry_type, audio_path, verification_status } } : {}),
  });
  const hasMeaning = /\p{L}/u.test(word.meaning_en);
  const linked = candidates.find(row => row.id === word.centralId &&
    (!reading || Core.pinyinKey(row.pinyin) === reading) && (!hasMeaning || meaningMatches(word.meaning_en, row.meaning_en)));
  if (!reading || !hasMeaning) return linked?.verification_status === "verified" ? existing(linked) : { status: "incomplete", candidates: display };

  const readings = candidates.filter(row => Core.pinyinKey(row.pinyin) === reading);
  const sameSense = readings.filter(row => meaningMatches(word.meaning_en, row.meaning_en));
  if (linked || sameSense.length === 1) return existing(linked || sameSense[0]);
  if (sameSense.length || readings.length || candidates.some(row => !Core.pinyinKey(row.pinyin)))
    return { status: "ambiguous", candidates: display };
  return { status: "missing" };
}

function dictionaryAccess(request, rest, dictionaryOwner) {
  async function query(path, params, options = {}) {
    const url = new URL(path, rest);
    url.search = new URLSearchParams(params).toString();
    let result;
    try {
      result = await request(url.href, { redirect: "error", signal: AbortSignal.timeout(12000), ...options });
    } catch (cause) {
      if (cause.status === 503) throw cause;
      throw error(502, "Could not reach the central dictionary.");
    }
    if (!result.ok) {
      const detail = await result.json().catch(() => null);
      // Hosted dictionaries may omit the optional French gloss.
      if (path === "man_entries" && detail?.code === "42703" && /\bmeaning_fr\b/.test(detail.message || "")) {
        const fields = params.select?.split(",");
        if (fields?.includes("meaning_fr"))
          return query(path, { ...params, select: fields.filter(field => field !== "meaning_fr").join(",") }, options);
      }
      if (detail?.code === "40001") throw error(409, "The dictionary or submission changed. Refresh and verify the current matches.");
      if (detail?.code === "42501") throw error(403, "The connected account is not authorized for this dictionary operation.");
      if (["PGRST202", "PGRST205"].includes(detail?.code)) throw error(503, "The connected database does not have the vocabulary verification migration.");
      throw error(502, "Central dictionary request failed (HTTP " + result.status + ").");
    }
    try { return await result.json(); }
    catch { throw error(502, "Invalid central dictionary response."); }
  }

  async function readDictionary(extraFields = "") {
    const rows = [];
    for (let offset = 0; ; offset += 250) {
      const batch = await query("man_entries", {
        select: "id,user_id,hanzi,traditional_hanzi,pinyin,meaning_en,entry_type" + (extraFields ? "," + extraFields : ""), order: "id", limit: 250, offset,
        ...(dictionaryOwner ? { user_id: "eq." + dictionaryOwner } : {}),
      });
      if (!Array.isArray(batch)) throw error(502, "Invalid central dictionary response.");
      rows.push(...batch);
      if (batch.length < 250) break;
    }
    if (new Set(rows.map(row => row.id)).size !== rows.length)
      throw error(409, "The central dictionary changed during the scan. Retry.");
    const owners = new Set(rows.map(row => row.user_id));
    if (owners.size !== 1 || !uuid.test(rows[0]?.user_id || "") ||
        (dictionaryOwner && !owners.has(dictionaryOwner)))
      throw error(503, "The central dictionary owner could not be resolved.");
    return rows;
  }

  return { query, readDictionary };
}

function learnerDictionary(request, rest, historicalEnabled, receiptKey, subject = "", dictionaryOwner) {
  const { query, readDictionary } = dictionaryAccess(request, rest, dictionaryOwner);
  async function captureLookup(hanzi) {
    if (!dictionaryOwner || typeof hanzi !== "string" || !/^[\p{Script=Han}]{1,16}$/u.test(hanzi))
      throw error(400, "Select a single word or expression to look up.");
    const rows = await query("man_entries", {
      select: "id,hanzi,traditional_hanzi,pinyin,meaning_en,entry_type,verification_status",
      user_id: "eq." + dictionaryOwner, or: `(hanzi.eq.${hanzi},traditional_hanzi.eq.${hanzi})`,
      entry_type: "in.(character,expression)", limit: 2,
    });
    if (!Array.isArray(rows)) throw error(502, "Invalid central dictionary response.");
    const [word] = rows;
    return { ambiguous: rows.length > 1, word: rows.length === 1 && word.verification_status === "verified" &&
      Core.pinyinKey(word.pinyin) && word.meaning_en?.trim() ? word : null };
  }
  const encoder = new TextEncoder();
  let signingKey;
  const key = () => signingKey ??= crypto.subtle.importKey("raw", typeof receiptKey === "string" ? encoder.encode(receiptKey) : receiptKey,
    { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
  const material = id => encoder.encode("dictionary-submission:" + (subject ? subject + ":" : "") + id);
  async function receiptDigest(id) {
    const signature = await crypto.subtle.sign("HMAC", await key(), material(id));
    return Array.from(new Uint8Array(signature), item => item.toString(16).padStart(2, "0")).join("");
  }

  async function readStatuses(receipts) {
    if (!receiptKey || !Array.isArray(receipts) || !receipts.length || receipts.length > limit)
      throw error(400, "Invalid submission receipts.");
    const ids = await Promise.all(receipts.map(async value => {
      const match = typeof value === "string" && value.match(/^([\da-f-]{36})\.([\da-f]{64})$/u);
      if (!match || !uuid.test(match[1])) return null;
      const signature = Uint8Array.from(match[2].match(/../g), pair => Number.parseInt(pair, 16));
      if (!await crypto.subtle.verify("HMAC", await key(), signature, material(match[1])))
        return null;
      return match[1];
    }));
    const verified = [...new Set(ids.filter(Boolean))];
    if (!verified.length || (!dictionaryOwner && ids.includes(null)))
      throw Object.assign(error(403, "Submission receipt is invalid for this account."), { code: "invalid-receipt" });
    const rows = await query("man_vocabulary_submissions", {
      select: "id,status,central_entry_id,corrected_at,resolution", id: "in.(" + verified.join(",") + ")",
      ...(dictionaryOwner ? { owner_id: "eq." + dictionaryOwner } : {}),
    });
    const links = [...new Set(rows.flatMap(row => [row.central_entry_id, row.resolution?.replacementId]).filter(value => uuid.test(value || "")))];
    const words = links.length ? await query("man_entries", {
      select: "id,hanzi,traditional_hanzi,pinyin,meaning_en,meaning_fr,entry_type,audio_path,verification_status", id: "in.(" + links.join(",") + ")",
      ...(dictionaryOwner ? { user_id: "eq." + dictionaryOwner } : {}),
    }) : [];
    return { results: ids.map(id => {
      if (!id) return { status: "invalid-receipt" };
      const row = rows.find(item => item.id === id);
      if (!row) return { status: "pending" };
      if (row.status === "rejected") return { status: "rejected", reason: row.resolution?.reason,
        explanation: row.resolution?.explanation, replacement: row.resolution?.replacement,
        replacementWord: words.find(word => word.id === row.resolution?.replacementId) };
      if (["approved", "merged"].includes(row.status)) return { status: row.corrected_at ? "corrected" : row.status,
        word: words.find(word => word.id === row.central_entry_id) };
      return { status: "pending" };
    }) };
  }

  return async function run({ mode, words, receipts, hanzi }) {
    if (mode === "status") return readStatuses(receipts);
    if (mode === "capture-lookup") return captureLookup(hanzi);
    if (!["scan", "new", "historical"].includes(mode) || !Array.isArray(words) || !words.length || words.length > limit)
      throw error(400, "Invalid vocabulary synchronization request.");
    if (mode === "historical" && !historicalEnabled)
      throw error(403, "Historical submission is disabled pending verification workflow approval.");
    if (mode !== "scan" && words.length !== 1) throw error(400, "Submit one vocabulary item at a time.");

    const parsed = words.map(parseCandidate);
    const rows = await readDictionary("meaning_fr,audio_path,verification_status");
    const vocabulary = rows.filter(row => row.entry_type !== "sentence");
    const entries = parsed.map(word => canonicalForms(word, vocabulary));
    const results = entries.map(word => resolve(word, vocabulary));
    if ((mode !== "scan" && results[0].status === "missing") ||
        (!dictionaryOwner && mode === "new" && results[0].status === "ambiguous")) {
      const { centralId, ...word } = parsed[0];
      const queueId = await query("rpc/stage_man_learner_vocabulary", {}, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ p_owner_id: rows[0].user_id, p_word: word, p_identity_hanzi: entries[0].hanzi, p_reading: Core.pinyinKey(word.pinyin) }),
      });
      if (!uuid.test(queueId || "")) throw error(502, "Invalid dictionary submission acknowledgment.");
      results[0] = { status: "submitted", submissionId: queueId,
        ...(receiptKey ? { receipt: queueId + "." + await receiptDigest(queueId) } : {}) };
    }
    return { results, historicalEnabled };
  };
}

export { learnerDictionary, dictionaryAccess, canonicalForms, forms, resolve, meaningMatches };
