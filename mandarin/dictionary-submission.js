(function (root) {
  "use strict";

  const batchSize = 50;
  const build = "queue-stage2";
  const selectionLimit = 10;
  const normalize = value => String(value ?? "").normalize("NFC").trim();
  const hanzi = /^\p{Script=Han}{1,16}$/u;
  const validId = value => typeof value === "string" && /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(value);

  function candidate(entry) {
    if (!entry || (entry.type && !["character", "expression"].includes(entry.type))) return null;
    const simplified = normalize(entry.simplified), traditional = normalize(entry.traditional);
    const pinyin = normalize(entry.pinyin), meaning = normalize(entry.meaning);
    if (!hanzi.test(simplified) || (traditional && !hanzi.test(traditional)) ||
        pinyin.length > 100 || meaning.length > 240 || /[\p{Script=Han}\r\n]/u.test(meaning)) return null;
    return {
      hanzi: simplified, traditional_hanzi: traditional || null, pinyin, meaning_en: meaning,
      entry_type: [...simplified].length === 1 ? "character" : "expression",
      centralId: validId(canonicalId(entry)) ? canonicalId(entry) : null,
    };
  }

  const signature = word => JSON.stringify(word);
  const pending = database => Array.isArray(database.dictionarySubmissions) ? database.dictionarySubmissions : [];
  const suspended = entry => ["rejected", "removed"].includes(entry?.dictionaryResolution?.status);
  const canonicalId = entry => entry?.centralDictionaryId || entry?.entry_id;

  function verificationState(entry, job, needsLocalCheck = false) {
    const decision = entry.dictionaryResolution?.status;
    if (decision === "pending" && entry.dictionarySubmissionId) return "pending";
    if (["approved", "merged", "corrected"].includes(decision)) return "approved";
    if (suspended(entry) || ["ambiguous", "invalid", "incomplete"].includes(job?.hold)) return "clarification";
    if (job?.hold) return "held";
    if (job?.attempts) return "retrying";
    const word = candidate(entry);
    if (job && word && (word.centralId || (word.pinyin && /\p{L}/u.test(word.meaning_en)))) return "waiting";
    if (!normalize(entry.pinyin) || !normalize(entry.meaning) || (job && !word)) return "clarification";
    if (canonicalId(entry)) return "linked";
    if (entry.dictionaryLookupMiss === signature(word)) return "no-match";
    return needsLocalCheck ? "unverified" : "local";
  }

  function linkExisting(entry, id, word) {
    entry.centralDictionaryId = id;
    if (word?.id !== id || word.verification_status !== "verified") return;
    entry.traditional ||= word.traditional_hanzi || "";
    entry.pinyin ||= word.pinyin || "";
    entry.meaning ||= word.meaning_en || "";
    if (!entry.meaning_fr && word.meaning_fr) entry.meaning_fr = word.meaning_fr;
    if (!entry.type && word.entry_type) entry.type = word.entry_type;
    if (!entry.centralAudioPath && !entry.audio_path && word.audio_path) entry.centralAudioPath = word.audio_path;
  }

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

  function create({ getDatabase, commit, send, available, changed, statusAvailable = available,
    readingKey = normalize, account = () => null, requireOwner = false, allowClaim = false,
    manual = false, allowUnlinkedStatus = false, snapshotCurrent = () => true }) {
    let timer, running = false, refreshingStatuses, saveFailed = false;
    let approvalOwner = null, snapshotEpoch = 0;
    const approved = new Map();
    const holdMessages = {
      incomplete: "Add valid pinyin and an English meaning, then save the word.",
      invalid: "Open the local word and correct its dictionary fields. Private captures stay on this device.",
      ambiguous: "Scan personal vocabulary and choose the intended central meaning.",
      access: "Check dictionary access for this account, then retry.",
      historical: "Scan and approve the current word again.",
      older: "Review the local word or scan personal vocabulary before sending it again.",
    };
    const retryMessages = {
      rateLimit: "The dictionary is rate-limiting requests. Wait before retrying.",
      request: "The dictionary request did not finish. Check the connection or retry.",
    };

    function access() {
      if (!requireOwner) return "ready";
      const id = account();
      if (!id) return "signed-out";
      const owner = getDatabase().dictionarySyncOwner;
      if (!owner) return "unclaimed";
      return owner === id ? "ready" : "different-account";
    }

    function canRefreshStatuses() {
      const current = access();
      return !saveFailed && statusAvailable() && snapshotCurrent() &&
        (current === "ready" || (allowUnlinkedStatus && current === "unclaimed"));
    }

    function claim() {
      const id = account();
      const database = getDatabase();
      if (!allowClaim || !requireOwner || !available() || !snapshotCurrent() || access() !== "unclaimed" ||
          database.entries.some(entry => entry.dictionaryReceiptOwner && entry.dictionaryReceiptOwner !== id))
        throw Error("This dictionary cannot be linked to the signed-in account.");
      commit({ ...database, dictionarySyncOwner: id });
      if (!manual) wake();
      changed();
    }

    function eligible(word) {
      if (!word) return "invalid";
      if (!word.centralId && (!readingKey(word.pinyin) || !/\p{L}/u.test(word.meaning_en))) return "incomplete";
    }

    function canRetry(job, word) {
      return job.mode !== "historical" && ["new", "lookup"].includes(job.mode) && !eligible(word) &&
        signature(word) === job.key && (job.hold ? job.hold === "access" : job.attempts > 0 || saveFailed);
    }

    function jobReason(job) {
      if (job.hold) return Object.hasOwn(holdMessages, job.hold) ? holdMessages[job.hold] : holdMessages.older;
      if (job.attempts) return job.retryReason === "rateLimit" ? retryMessages.rateLimit : retryMessages.request;
    }

    const selectionKey = job => JSON.stringify([job.mode, job.key]);

    function selectionProblem(entry, job) {
      if (job.mode === "historical") return "Older bulk submission. Kept local.";
      if (!["lookup", "new"].includes(job.mode) || !entry || !Number.isFinite(job.nextAt))
        return "Older queue record. Review the saved word first.";
      if (suspended(entry) || entry.dictionaryResolution?.status === "pending")
        return "Resolve the existing dictionary decision first.";
      const word = candidate(entry);
      if (eligible(word) || (job.mode === "new" && (!readingKey(word.pinyin) || !/\p{L}/u.test(word.meaning_en))))
        return "Clarify the word and save it before processing.";
      if (signature(word) !== job.key) return "Saved word changed. Review and save it again before selecting it.";
      if (job.hold && job.hold !== "access") return jobReason(job);
      return "";
    }

    function processable(job, entry) {
      return !manual || (approvalOwner === account() && approved.get(job.localId) === selectionKey(job) &&
        !selectionProblem(entry, job));
    }

    function approveSelection(selection) {
      if (!manual || running || approved.size || saveFailed || !available() || !snapshotCurrent() || access() !== "ready")
        throw Error("Synchronization is paused. Check the linked account, browser data and connection.");
      if (!Array.isArray(selection) || !selection.length || selection.length > selectionLimit ||
          new Set(selection.map(item => item.localId)).size !== selection.length)
        throw Error(`Select between 1 and ${selectionLimit} queued words.`);
      const database = getDatabase();
      const next = { ...database, dictionarySubmissions: pending(database).slice() };
      for (const { localId, key } of selection) {
        const i = next.dictionarySubmissions.findIndex(job => job.localId === localId);
        const job = next.dictionarySubmissions[i];
        const entry = database.entries.find(word => word.id === localId);
        if (!job || selectionKey(job) !== key || selectionProblem(entry, job))
          throw Error("A selected word changed. Review the current queue before proceeding.");
        if (job.hold === "access") {
          const { hold, ...retryable } = job;
          next.dictionarySubmissions[i] = { ...retryable, nextAt: 0 };
        }
      }
      if (next.dictionarySubmissions.some((job, index) => job !== pending(database)[index])) commit(next);
      approvalOwner = account();
      for (const item of selection) approved.set(item.localId, item.key);
      wake();
      changed();
    }

    function pause() {
      approved.clear();
      approvalOwner = null;
      clearTimeout(timer);
      changed();
    }

    function reset() {
      snapshotEpoch++;
      saveFailed = false;
      pause();
    }

    function state() {
      const database = getDatabase();
      const connected = access() === "ready" && available() && snapshotCurrent();
      const jobs = pending(database).map(job => {
        const entry = database.entries.find(row => row.id === job.localId);
        const problem = manual ? selectionProblem(entry, job) : "";
        return { localId: job.localId, hanzi: entry?.simplified, pinyin: entry?.pinyin, meaning: entry?.meaning, mode: job.mode,
          state: job.hold ? "held" : job.attempts ? "retrying" : "waiting",
          reason: problem || jobReason(job), attempts: job.attempts || 0, nextAt: job.nextAt,
          selectionKey: selectionKey(job), canSelect: connected && !saveFailed && !problem && !running && !approved.size,
          canRetry: connected && !running && processable(job, entry) && canRetry(job, candidate(entry)) };
      });
      const receipts = database.entries.filter(entry => entry.dictionaryReceipt && entry.dictionaryResolution?.status === "pending");
      return { jobs, saveFailed, access: access(), manual, selected: approved.size, running, selectionLimit,
        receipts: receipts.map(entry => ({ hanzi: entry.simplified, status: manual && !entry.dictionaryReceiptOwner ? "original-source" :
          manual && !account() ? "sign-in-required" : manual && entry.dictionaryReceiptOwner !== account() ? "different-account" :
          entry.dictionaryReceiptHold ? "unverified" : "awaiting-decision" })),
        linked: database.entries.filter(entry => entry.centralDictionaryId).length,
        submitted: database.entries.filter(entry => verificationState(entry) === "pending").length,
        approved: database.entries.filter(entry => verificationState(entry) === "approved").length,
        lookupMisses: database.entries.filter(entry => entry.dictionaryLookupMiss &&
          !entry.centralDictionaryId && entry.dictionaryLookupMiss === signature(candidate(entry))).length };
    }

    function retry(localId) {
      if (running || access() !== "ready" || !available()) throw Error("Synchronization is paused. Check account, connection, and local storage.");
      const next = JSON.parse(JSON.stringify(getDatabase()));
      const job = pending(next).find(item => item.localId === localId);
      const word = candidate(next.entries.find(entry => entry.id === localId));
      if (!job || !snapshotCurrent() || !processable(job, next.entries.find(entry => entry.id === localId)) || !canRetry(job, word))
        throw Error(manual ? "Review and select this word before retrying." : "Review and save this word before retrying.");
      delete job.hold;
      job.nextAt = 0;
      commit(next);
      saveFailed = false;
      wake();
      changed();
    }

    async function request(mode, words, maySend) {
      if (access() !== "ready" || !snapshotCurrent()) throw Error("Dictionary synchronization is paused.");
      const response = await send(mode, words, maySend);
      const data = await response.json().catch(() => null);
      if (!response.ok) throw Object.assign(Error("The central dictionary could not complete this request."), { status: response.status });
      const statuses = ["existing", "submitted", "missing", "ambiguous", "incomplete"];
      if (!Array.isArray(data?.results) || data.results.length !== words.length || data.results.some(result =>
        !statuses.includes(result?.status) || (mode === "scan" ? result.status === "submitted" : result.status === "missing") ||
        (["existing", "submitted"].includes(result.status) &&
        !validId(result.status === "existing" ? result.id : result.submissionId))))
        throw Error("Invalid central dictionary response.");
      return data;
    }

    function wake() {
      clearTimeout(timer);
      const database = getDatabase();
      if (manual && (approvalOwner !== account() || !snapshotCurrent())) approved.clear();
      if (manual) for (const id of approved.keys()) {
        const job = pending(database).find(item => item.localId === id);
        if (!job || job.hold || !processable(job, database.entries.find(entry => entry.id === id))) approved.delete(id);
      }
      if (running || saveFailed || access() !== "ready" || !available() || !snapshotCurrent()) return;
      const times = pending(database).filter(job => !job.hold && Number.isFinite(job.nextAt) &&
        processable(job, database.entries.find(entry => entry.id === job.localId))).map(job => job.nextAt);
      if (times.length) timer = setTimeout(run, Math.max(0, Math.min(...times) - Date.now()));
    }

    async function run() {
      if (running || saveFailed || access() !== "ready" || !available() || !snapshotCurrent()) return;
      const database = getDatabase();
      const job = pending(database).find(item => !item.hold && item.nextAt <= Date.now() &&
        processable(item, database.entries.find(entry => entry.id === item.localId)));
      if (!job) return wake();
      running = true;
      const submitter = account();
      const epoch = snapshotEpoch;
      const word = candidate(getDatabase().entries.find(entry => entry.id === job.localId));
      let receipt, hold = eligible(word), retryReason, paused;
      try {
        if (!hold && signature(word) === job.key) {
          const maySend = () => {
            if (epoch !== snapshotEpoch || !snapshotCurrent() || access() !== "ready" || submitter !== account()) return false;
            const latest = getDatabase();
            const current = pending(latest).find(item => item.localId === job.localId);
            const currentEntry = latest.entries.find(item => item.id === job.localId);
            return Boolean(current && selectionKey(current) === selectionKey(job) && signature(candidate(currentEntry)) === job.key &&
              processable(current, currentEntry));
          };
          const { results } = await request(job.mode === "lookup" ? "scan" : job.mode, [word], maySend);
          receipt = results[0];
          if (["ambiguous", "incomplete"].includes(receipt.status)) hold = receipt.status;
        }
      } catch (error) {
        if (error.paused) paused = true;
        else if ([401, 403].includes(error.status)) hold = job.mode === "historical" ? "historical" : "access";
        else if ([400, 413, 415, 422].includes(error.status)) hold = "invalid";
        else retryReason = error.status === 429 ? "rateLimit" : "request";
      }

      try {
        if (paused || epoch !== snapshotEpoch || submitter !== account() || access() !== "ready" || !snapshotCurrent()) return;
        const next = JSON.parse(JSON.stringify(getDatabase()));
        const current = pending(next).find(item => item.localId === job.localId);
        if (!current || current.key !== job.key || current.mode !== job.mode) return;
        const entry = next.entries.find(item => item.id === job.localId);
        if (signature(candidate(entry)) !== job.key) {
          if (manual) return;
          if (current.mode === "historical") current.hold = "historical";
          else if (!candidate(entry)) current.hold = "invalid";
          else {
            next.dictionarySubmissions = pending(next).filter(item => item !== current);
            enqueue(next, entry, job.mode);
          }
        } else if (retryReason) {
          current.attempts++;
          current.retryReason = retryReason;
          current.nextAt = Date.now() + Math.min(3600000, 5000 * 2 ** Math.min(current.attempts - 1, 10));
        } else if (hold) current.hold = hold;
        else {
          if (receipt?.id) linkExisting(entry, receipt.id, receipt.canonicalWord);
          if (receipt?.status === "missing") entry.dictionaryLookupMiss = job.key;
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
      } catch {
        saveFailed = true;
      } finally {
        running = false;
        wake();
        changed();
      }
    }

    async function scan(entries) {
      if (manual) throw Error("Select individual queued lookups to check them on this hosted release.");
      const results = [];
      let historicalEnabled = false;
      const submitter = account();
      if (access() !== "ready") throw Error("Dictionary synchronization is paused.");
      const words = entries.map(entry => ({ localId: entry.id, word: candidate(entry) }));
      const eligible = words.filter(item => item.word);
      for (let offset = 0; offset < eligible.length; offset += batchSize) {
        if (submitter !== account()) throw Error("The dictionary account changed. Try again.");
        const batch = eligible.slice(offset, offset + batchSize);
        const response = await request("scan", batch.map(item => item.word));
        historicalEnabled = response.historicalEnabled === true;
        response.results.forEach((result, i) => results.push({ ...batch[i], ...result }));
      }
      if (submitter !== account() || access() !== "ready") throw Error("The dictionary account changed. Try again.");
      return { results, privateCount: words.length - eligible.length, historicalEnabled };
    }

    async function refreshStatuses() {
      if (refreshingStatuses) return refreshingStatuses;
      if (!canRefreshStatuses()) return 0;
      const submitter = account();
      const epoch = snapshotEpoch;
      const waiting = getDatabase().entries.filter(entry => entry.dictionaryReceipt && entry.dictionaryResolution?.status === "pending" &&
        (entry.dictionaryReceiptOwner || null) === submitter)
        .map(entry => ({ id: entry.id, receipt: entry.dictionaryReceipt }));
      if (!waiting.length) return 0;
      refreshingStatuses = (async () => {
        const updates = [];
        for (let i = 0; i < waiting.length; i += batchSize) {
          const current = () => epoch === snapshotEpoch && submitter === account() && canRefreshStatuses();
          if (!current()) return 0;
          const batch = waiting.slice(i, i + batchSize);
          const response = await send("status", batch.map(item => item.receipt), current);
          const data = await response.json().catch(() => null);
          if (manual && response.status === 403 && data?.code === "invalid-receipt") {
            for (const item of batch) updates.push({ ...item, result: { status: "invalid-receipt" } });
            continue;
          }
          if (!response.ok || !Array.isArray(data?.results) || data.results.length !== batch.length)
            throw Error("Could not refresh vocabulary decisions. Check dictionary access and try again.");
          data.results.forEach((result, index) => {
            if (["pending", "invalid-receipt", "rejected"].includes(result?.status) ||
                (["approved", "merged", "corrected"].includes(result?.status) && result.word?.id))
              updates.push({ ...batch[index], result });
          });
        }
        const next = JSON.parse(JSON.stringify(getDatabase()));
        let count = 0;
        let receiptChanged = false;
        for (const {id, receipt, result} of updates) {
          const entry = next.entries.find(row => row.id === id && row.dictionaryReceipt === receipt && row.dictionaryResolution?.status === "pending");
          if (!entry) continue;
          if (result.status === "invalid-receipt") {
            receiptChanged ||= entry.dictionaryReceiptHold !== result.status;
            entry.dictionaryReceiptHold = result.status;
            continue;
          }
          if (entry.dictionaryReceiptHold) { delete entry.dictionaryReceiptHold; receiptChanged = true; }
          if (result.status === "pending") continue;
          entry.dictionaryResolution = result;
          if (result.word?.id) {
            linkExisting(entry, result.word.id, result.word);
            if (!entry.centralAudioPath && !entry.audio_path && result.word.audio_path) entry.centralAudioPath = result.word.audio_path;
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
        if ((count || receiptChanged) && epoch === snapshotEpoch && submitter === account() &&
            canRefreshStatuses()) { commit(next); changed(); }
        else count = 0;
        return count;
      })().finally(() => { refreshingStatuses = null; });
      return refreshingStatuses;
    }

    return { access, claim, approveSelection, pause, reset, retry, state, wake, scan, canRefreshStatuses, refreshStatuses };
  }

  const api = { build, candidate, signature, enqueue, pending, suspended, canonicalId, applyCanonical, linkExisting, verificationState, create };
  if (typeof module === "undefined") root.DictionarySubmission = api;
  else module.exports = api;
})(typeof globalThis === "undefined" ? this : globalThis);
