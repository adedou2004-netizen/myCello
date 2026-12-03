(function (root) {
  "use strict";

  const batchSize = 50;
  const normalize = value => String(value ?? "").normalize("NFC").trim();
  const hanzi = /^\p{Script=Han}{1,16}$/u;

  function candidate(entry) {
    if (!entry || (entry.type && !["character", "expression"].includes(entry.type))) return null;
    const simplified = normalize(entry.simplified), traditional = normalize(entry.traditional);
    const pinyin = normalize(entry.pinyin), meaning = normalize(entry.meaning);
    if (!hanzi.test(simplified) || (traditional && !hanzi.test(traditional)) ||
        pinyin.length > 100 || meaning.length > 240 || /[\p{Script=Han}\r\n]/u.test(meaning)) return null;
    return {
      hanzi: simplified, traditional_hanzi: traditional || null, pinyin, meaning_en: meaning,
      entry_type: [...simplified].length === 1 ? "character" : "expression",
      centralId: entry.centralDictionaryId || null,
    };
  }

  const signature = word => JSON.stringify(word);
  const pending = database => Array.isArray(database.dictionarySubmissions) ? database.dictionarySubmissions : [];
  const suspended = entry => ["rejected", "removed"].includes(entry?.dictionaryResolution?.status);
  const canonicalId = entry => entry?.centralDictionaryId || entry?.entry_id;

  function applyCanonical(entry, word, readingKey) {
    const substantial = entry.simplified !== word.hanzi || readingKey(entry.pinyin) !== readingKey(word.pinyin) ||
      normalize(entry.meaning).toLowerCase() !== normalize(word.meaning_en).toLowerCase();
    Object.assign(entry, { simplified: word.hanzi, traditional: word.traditional_hanzi || "", pinyin: word.pinyin,
      meaning: word.meaning_en, type: word.entry_type, centralDictionaryId: word.id, centralAudioPath: word.audio_path || null });
    if (substantial) entry.dictionaryNeedsPractice = true;
  }

  function enqueue(database, entry, mode) {
    const word = candidate(entry);
    if (!word) return;
    const records = pending(database);
    const existing = records.find(job => job.localId === entry.id);
    const key = signature(word);
    if (existing?.key === key && (mode === "lookup" || (existing.mode === mode && (mode !== "historical" || !existing.hold)))) return;
    if (mode === "lookup" && existing?.mode === "new") mode = "new";
    database.dictionarySubmissions = [...records.filter(job => job.localId !== entry.id),
      { localId: entry.id, mode, key, attempts: 0, nextAt: 0 }];
  }

  function create({ getDatabase, commit, send, available, changed, readingKey = normalize, account = () => null }) {
    let timer, running = false, refreshingStatuses;

    async function request(mode, words) {
      const response = await send(mode, words);
      const data = await response.json().catch(() => null);
      if (!response.ok) throw Object.assign(Error(data?.error || "Central dictionary is unavailable."), { status: response.status });
      const statuses = ["existing", "submitted", "missing", "ambiguous", "incomplete"];
      if (!Array.isArray(data?.results) || data.results.length !== words.length || data.results.some(result =>
        !statuses.includes(result?.status) || (["existing", "submitted"].includes(result.status) &&
        !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test((result.status === "existing" ? result.id : result.submissionId) || ""))))
        throw Error("Invalid central dictionary response.");
      return data;
    }

    function wake() {
      clearTimeout(timer);
      if (running || !available()) return;
      const times = pending(getDatabase()).filter(job => !job.hold && Number.isFinite(job.nextAt)).map(job => job.nextAt);
      if (times.length) timer = setTimeout(run, Math.max(0, Math.min(...times) - Date.now()));
    }

    async function run() {
      if (running || !available()) return;
      const job = pending(getDatabase()).find(item => !item.hold && item.nextAt <= Date.now());
      if (!job) return wake();
      running = true;
      const submitter = account();
      const word = candidate(getDatabase().entries.find(entry => entry.id === job.localId));
      let receipt, hold, retry;
      try {
        if (word && signature(word) === job.key) {
          const { results } = await request(job.mode === "lookup" ? "scan" : job.mode, [word]);
          receipt = results[0];
          if (["ambiguous", "incomplete"].includes(receipt.status)) hold = receipt.status;
        }
      } catch (error) {
        if ([400, 401, 403, 415, 422].includes(error.status)) hold = error.message;
        else retry = true;
      }

      try {
        const next = JSON.parse(JSON.stringify(getDatabase()));
        const current = pending(next).find(item => item.localId === job.localId);
        if (!current || current.key !== job.key || current.mode !== job.mode) return;
        const entry = next.entries.find(item => item.id === job.localId);
        if (signature(candidate(entry)) !== job.key) {
          if (current.mode === "historical") current.hold = "Vocabulary changed after approval. Scan again.";
          else {
            next.dictionarySubmissions = pending(next).filter(item => item !== current);
            enqueue(next, entry, job.mode);
          }
        } else if (retry) {
          current.attempts++;
          current.nextAt = Date.now() + Math.min(3600000, 5000 * 2 ** Math.min(current.attempts - 1, 10));
        } else if (hold) current.hold = hold;
        else {
          if (receipt?.id) entry.centralDictionaryId = receipt.id;
          if (receipt?.submissionId) {
            entry.dictionarySubmissionId = receipt.submissionId;
            entry.dictionaryReceipt = receipt.receipt;
            if (submitter) entry.dictionaryReceiptOwner = submitter;
            if (suspended(entry)) entry.dictionaryPreviousRejection = entry.dictionaryResolution;
            entry.dictionaryResolution = { status: "pending" };
          }
          next.dictionarySubmissions = pending(next).filter(item => item !== current);
        }
        commit(next);
        changed();
      } catch (error) {
        changed(error.message);
        running = false;
        timer = setTimeout(wake, 60000);
        return;
      } finally {
        if (running) {
          running = false;
          wake();
        }
      }
    }

    async function scan(entries) {
      const results = [];
      let historicalEnabled = false;
      const words = entries.map(entry => ({ localId: entry.id, word: candidate(entry) }));
      const eligible = words.filter(item => item.word);
      for (let offset = 0; offset < eligible.length; offset += batchSize) {
        const batch = eligible.slice(offset, offset + batchSize);
        const response = await request("scan", batch.map(item => item.word));
        historicalEnabled = response.historicalEnabled === true;
        response.results.forEach((result, i) => results.push({ ...batch[i], ...result }));
      }
      return { results, privateCount: words.length - eligible.length, historicalEnabled };
    }

    async function refreshStatuses() {
      if (refreshingStatuses) return refreshingStatuses;
      if (!available()) return 0;
      const submitter = account();
      const waiting = getDatabase().entries.filter(entry => entry.dictionaryReceipt && entry.dictionaryResolution?.status === "pending" &&
        (entry.dictionaryReceiptOwner || null) === submitter)
        .map(entry => ({ id: entry.id, receipt: entry.dictionaryReceipt }));
      if (!waiting.length) return 0;
      refreshingStatuses = (async () => {
        const updates = [];
        for (let i = 0; i < waiting.length; i += batchSize) {
          const batch = waiting.slice(i, i + batchSize);
          const response = await send("status", batch.map(item => item.receipt));
          const data = await response.json().catch(() => null);
          if (!response.ok || !Array.isArray(data?.results) || data.results.length !== batch.length)
            throw Error(data?.error || "Could not refresh vocabulary decisions.");
          data.results.forEach((result, index) => {
            if (result?.status === "rejected" || (["approved", "merged", "corrected"].includes(result?.status) && result.word?.id))
              updates.push({ ...batch[index], result });
          });
        }
        const next = JSON.parse(JSON.stringify(getDatabase()));
        let count = 0;
        for (const {id, receipt, result} of updates) {
          const entry = next.entries.find(row => row.id === id && row.dictionaryReceipt === receipt && row.dictionaryResolution?.status === "pending");
          if (!entry) continue;
          entry.dictionaryResolution = result;
          if (result.word?.id) {
            entry.centralDictionaryId = result.word.id;
            entry.centralAudioPath = result.word.audio_path || null;
            const names = [result.word.hanzi, result.word.traditional_hanzi].filter(Boolean);
            const reading = readingKey(result.word.pinyin);
            if (reading) for (const peer of next.entries) {
              if (canonicalId(peer) || suspended(peer) || ![peer.simplified, peer.traditional].some(value => names.includes(value)) ||
                  readingKey(peer.pinyin) !== reading || normalize(peer.meaning).toLowerCase() !== normalize(result.word.meaning_en).toLowerCase()) continue;
              peer.centralDictionaryId = result.word.id;
            }
          }
          count++;
        }
        if (count && submitter === account()) { commit(next); changed(); }
        else count = 0;
        return count;
      })().finally(() => { refreshingStatuses = null; });
      return refreshingStatuses;
    }

    return { wake, scan, refreshStatuses };
  }

  const api = { candidate, signature, enqueue, pending, suspended, canonicalId, applyCanonical, create };
  if (typeof module === "undefined") root.DictionarySubmission = api;
  else module.exports = api;
})(typeof globalThis === "undefined" ? this : globalThis);
