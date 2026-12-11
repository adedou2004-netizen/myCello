"use strict";

const Core = require("./core.js");
const { canonicalForms, dictionaryAccess, forms, resolve, meaningMatches } = require("./learner-dictionary.cjs");

const fields = ["hanzi", "traditional_hanzi", "pinyin", "meaning_en", "entry_type", "part_of_speech", "hsk_level", "sound_clue", "usage_note_en"];
const types = ["character", "expression", "radical", "sentence"];
const uuid = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
const failure = (status, message) => Object.assign(Error(message), { status });
const terminal = new Set(["approved", "merged", "rejected"]);

function lexicalFields(source) {
  const vocabulary = Object.fromEntries(fields.map(field => [field, Core.norm(source?.[field])]));
  const parts = Array.isArray(source?.part_of_speech) ? source.part_of_speech : vocabulary.part_of_speech.split(/[,;]+/u);
  vocabulary.part_of_speech = [...new Set(parts.map(Core.norm).filter(Boolean))];
  return vocabulary;
}

function verifyVocabulary(source, dictionary, distinctConfirmed = false) {
  const word = lexicalFields(source);
  const issues = [];
  const names = forms(word);
  const matches = dictionary.filter(row => forms(row).some(name => names.includes(name)));
  const hanzi = /^\p{Script=Han}{1,64}$/u;
  const sentence = /^(?=.*\p{Script=Han})[\p{Script=Han}，。；、：？！「」『』（）\s]{1,120}$/u;
  const hanziPattern = word.entry_type === "sentence" ? sentence : hanzi;
  if (!hanziPattern.test(word.hanzi) || (word.traditional_hanzi && !hanziPattern.test(word.traditional_hanzi)))
    issues.push("Enter valid Hanzi in the simplified and traditional fields.");
  if (!types.includes(word.entry_type) || (word.entry_type === "character" && [...word.hanzi].length !== 1))
    issues.push("Choose an entry type that matches the Hanzi.");
  if (word.entry_type === "sentence") issues.push("Sentences stay outside the learner vocabulary publication workflow.");
  const reading = word.pinyin.length <= 100 ? Core.pinyinKey(word.pinyin) : null;
  if (!reading || !/[1-5āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/iu.test(word.pinyin))
    issues.push("Enter Hanyu Pinyin with tone marks or tone numbers, including 5 for an explicitly neutral reading.");
  if (!/\p{Script=Latin}/u.test(word.meaning_en) || word.meaning_en.length > 500)
    issues.push("Enter an English meaning of up to 500 characters.");
  if (word.hsk_level && (!/^\d+$/u.test(word.hsk_level) || +word.hsk_level < 1 || +word.hsk_level > 32767))
    issues.push("HSK level must be a positive whole number.");
  if (word.part_of_speech.length > 12 || word.part_of_speech.some(part => part.length > 80) ||
      word.sound_clue.length > 240 || word.usage_note_en.length > 1500)
    issues.push("Shorten the part of speech, pronunciation hint, or usage notes.");
  const formatValid = issues.length === 0;
  const normalized = canonicalForms(word, matches);
  const match = resolve(normalized, matches);
  const exactSense = reading && matches.some(row => Core.pinyinKey(row.pinyin) === reading && meaningMatches(word.meaning_en, row.meaning_en));
  const ambiguousForm = new Set(matches.map(row => Core.norm(row.hanzi))).size > 1;
  const incompleteMatch = matches.some(row => !Core.pinyinKey(row.pinyin) || !Core.norm(row.meaning_en));
  if (exactSense) issues.push("This sense already exists in the central dictionary.");
  const distinctCandidate = ["missing", "ambiguous"].includes(match.status) && matches.length > 0 &&
    !exactSense && !ambiguousForm && !incompleteMatch;
  if (match.status === "ambiguous" && (!distinctCandidate || !distinctConfirmed))
    issues.push("A matching reading or possible additional meaning needs manual attention.");
  if (ambiguousForm)
    issues.push("The Hanzi match more than one simplified form. Verify the intended traditional variant.");
  if (incompleteMatch) issues.push("An existing match is missing pinyin or meaning. Review it for enrichment before publishing another entry.");
  if (matches.length && match.status === "missing" && !incompleteMatch && (!distinctCandidate || !distinctConfirmed))
    issues.push("The same Hanzi has another reading. Confirm this as a distinct reading before publication.");
  return { valid: issues.length === 0, formatValid, match: match.status,
    equivalentId: match.status === "existing" && !ambiguousForm && !incompleteMatch ? match.id : null,
    issues, distinctCandidate, candidates: matches.map(({ user_id, ...row }) => row) };
}

function evidence(source) {
  if (!source || typeof source !== "object" || Array.isArray(source)) throw failure(400, "Invalid linguistic verification result.");
  const notes = Core.norm(source.notes);
  if (notes.length > 4000 || !Array.isArray(source.sources) || source.sources.length > 20 ||
      source.sources.some(value => typeof value !== "string" || value.length > 1000 || !URL.canParse(value) ||
        !["https:", "http:"].includes(new URL(value).protocol) || new URL(value).username || new URL(value).password))
    throw failure(400, "Enter up to 20 public HTTP or HTTPS sources and a result of up to 4,000 characters.");
  return { confirmed: source.confirmed === true, distinct: source.distinct === true, notes, sources: [...new Set(source.sources)] };
}

function vocabularyVerification(request, rest, administratorId) {
  const { query, readDictionary } = dictionaryAccess(request, rest);
  async function requireAdministrator(extraFields = "") {
    if (!uuid.test(administratorId || "")) throw failure(503, "Configure reviewer authentication on the connected server.");
    const dictionary = await readDictionary(extraFields);
    if (!dictionary.some(row => row.user_id === administratorId))
      throw failure(403, "The signed-in reviewer does not own the canonical dictionary.");
    return dictionary;
  }
  const rpc = (name, body) => query("rpc/" + name, {}, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  const table = "man_vocabulary_submissions";
  const select = "id,status,submitted_at,original_vocabulary,proposed_vocabulary,verification,linguistic_evidence,central_entry_id,resolved_by,resolved_at,corrected_at,decision_note,resolution,review_history,revision";

  async function list() {
    await requireAdministrator();
    const rows = [];
    for (let offset = 0; ; offset += 200) {
      const batch = await query(table, { select, order: "submitted_at.desc,id", limit: 200, offset });
      if (!Array.isArray(batch)) throw failure(502, "Invalid verification queue response.");
      rows.push(...batch);
      if (batch.length < 200) break;
    }
    if (new Set(rows.map(row => row.id)).size !== rows.length) throw failure(409, "The queue changed. Refresh and try again.");
    return { submissions: rows, canReview: true };
  }

  async function act(body) {
    if (!uuid.test(administratorId || "")) throw failure(503, "Configure the administration account before recording vocabulary decisions.");
    if (body?.action === "bulk") {
      if (!Array.isArray(body.items) || !body.items.length || body.items.length > 25)
        throw failure(400, "Select between 1 and 25 ready submissions.");
      const results = [];
      for (const item of body.items) {
        try { results.push({ id: item?.id, submission: await act({ action: "approve", id: item?.id, revision: item?.revision, fromReadyQueue: true }) }); }
        catch (error) { results.push({ id: item?.id, error: error.message }); }
      }
      return { results };
    }
    const { action, id, revision } = body || {};
    if (!uuid.test(id || "") || !Number.isSafeInteger(revision) || revision < 1 || !["verify", "approve", "correct", "merge", "reject"].includes(action))
      throw failure(400, "Invalid vocabulary review action.");
    const dictionary = await requireAdministrator("part_of_speech,hsk_level,sound_clue,usage_note_en");
    const [current] = await query(table, { select, id: "eq." + id, limit: 1 });
    if (!current) throw failure(404, "Vocabulary submission no longer exists.");
    if (action === "merge" && !uuid.test(body.targetId || "")) throw failure(400, "Choose an existing dictionary entry.");
    if (current.revision !== revision && !terminal.has(current.status)) throw failure(409, "The submission changed. Reload it before recording a decision.");
    if (body.fromReadyQueue && (!['ready', 'approved', 'merged'].includes(current.status) || !current.linguistic_evidence?.confirmed))
      throw failure(422, "Only verified submissions ready for approval can be approved together.");
    if (terminal.has(current.status)) {
      const replay = current.status === ({ approve: "approved", correct: "approved", merge: "merged", reject: "rejected" })[action] &&
        (current.status !== "approved" || Boolean(current.corrected_at) === (action === "correct")) &&
        (action !== "merge" || current.central_entry_id === body.targetId);
      if (replay || (body.fromReadyQueue && current.status === "approved") ||
          (action === "approve" && current.status === "merged" && current.resolution?.equivalentApproval)) return current;
      throw failure(409, "This vocabulary submission already has a final decision.");
    }
    const draft = lexicalFields(body.fromReadyQueue ? current.proposed_vocabulary : body.vocabulary);
    const result = evidence(body.fromReadyQueue ? current.linguistic_evidence : body.linguisticEvidence);
    const note = Core.norm(body.note);
    if (note.length > 1500) throw failure(400, "Shorten the decision note to 1,500 characters.");
    const rejectionReasons = ["invalid_hanzi", "nonexistent_word", "incorrect_combination", "unverifiable_meaning", "cannot_correct", "other"];
    const explanation = Core.norm(body.explanation), replacement = Core.norm(body.replacement);
    const replacementId = body.replacementId || null;
    if (action === "reject" && (!rejectionReasons.includes(body.reason) || (body.reason === "other" && !explanation) ||
        explanation.length > 1500 || replacement.length > 240 || (replacementId && !uuid.test(replacementId))))
      throw failure(422, "Choose a rejection reason and add an explanation for Other.");
    if (replacementId && !dictionary.some(row => row.id === replacementId && Core.pinyinKey(row.pinyin) && Core.norm(row.meaning_en)))
      throw failure(422, "Choose a replacement entry with pinyin and an English meaning.");
    const verification = verifyVocabulary(draft, dictionary, result.confirmed && result.distinct && Boolean(result.notes));
    const unchanged = JSON.stringify(lexicalFields(current.original_vocabulary)) === JSON.stringify(draft);
    const reviewAction = action === "approve" && body.fromReadyQueue && !unchanged ? "correct" : action;
    if (reviewAction === "approve" && !unchanged) throw failure(422, "Use Correct & Approve to preserve the original submission and record the correction.");
    if (action === "correct" && unchanged) throw failure(422, "Change a vocabulary field before choosing Correct & Approve.");
    const equivalent = verification.formatValid && verification.equivalentId;
    if (["approve", "correct"].includes(reviewAction) && ((!verification.valid && !equivalent) || !result.confirmed))
      throw failure(422, "Complete the programmatic checks and confirm the linguistic verification before publication.");
    if (action === "merge") {
      const target = verification.candidates.find(row => row.id === body.targetId);
      const targetReading = Core.pinyinKey(target?.pinyin), draftReading = Core.pinyinKey(draft.pinyin);
      const sameMeaning = target && meaningMatches(draft.meaning_en, target.meaning_en);
      if (!target || !verification.formatValid || !result.confirmed || !note ||
          (targetReading ? targetReading !== draftReading || (!sameMeaning && body.sameSense !== true) : !sameMeaning))
        throw failure(422, "Select an equivalent reading and sense, confirm the equivalence, and provide a merge reason.");
    }

    const word = canonicalForms(draft, verification.candidates);
    const names = forms(word);
    const expected = dictionary.filter(row => forms(row).some(name => names.includes(name)))
      .map(({ id, hanzi, traditional_hanzi, pinyin, meaning_en, entry_type }) => ({ id, hanzi, traditional_hanzi, pinyin, meaning_en, entry_type }));
    const published = { ...word, pinyin: Core.displayPinyin(word.pinyin), hsk_level: word.hsk_level ? +word.hsk_level : null };
    const equivalentApproval = reviewAction === "approve" && Boolean(equivalent);
    const effectiveAction = equivalentApproval ? "merge" : reviewAction;
    const targetId = action === "merge" ? body.targetId : ["merge", "correct"].includes(effectiveAction) ? equivalent || null : null;
    return rpc("review_man_vocabulary_submission", {
      p_id: id, p_revision: revision, p_admin_id: administratorId, p_action: effectiveAction,
      p_draft: draft, p_word: published, p_verification: verification, p_linguistic_evidence: result,
      p_expected: expected, p_target_id: targetId, p_note: equivalentApproval ? "Equivalent dictionary entry" : note,
      p_resolution: action === "reject" ? { reason: body.reason, explanation, replacement, replacementId } :
        { equivalentApproval, enrich: action === "merge" && body.enrich === true },
    });
  }

  return { list, act };
}

module.exports = { vocabularyVerification, verifyVocabulary };
