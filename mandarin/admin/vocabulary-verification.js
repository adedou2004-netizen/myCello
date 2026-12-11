/* Vocabulary submission review inside Local Administration. */
const VocabularyVerification = (() => {
  "use strict";
  let reviewerSession, authConfiguration;
  const tabs = {
    pending: "Pending verification", ready: "Ready for approval", attention: "Requires manual attention",
    approved: "Approved", corrected: "Corrected", merged: "Merged", rejected: "Rejected",
  };
  const final = new Set(["approved", "corrected", "merged", "rejected"]);
  const rejectionReasons = {
    invalid_hanzi: "Invalid Hanzi", nonexistent_word: "Nonexistent word", incorrect_combination: "Incorrect character combination",
    unverifiable_meaning: "Unverifiable meaning", cannot_correct: "Cannot reasonably correct", other: "Other",
  };
  const bucket = row => row.status === "approved" && row.corrected_at ? "corrected" : row.status;
  const date = value => value ? new Date(value).toLocaleString() : "";

  async function configuration() {
    if (authConfiguration) return authConfiguration;
    const response = await fetch("/api/vocabulary-verification/config", { cache: "no-store" });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.projectUrl || !result.publishableKey)
      throw Error(result.error || "Reviewer sign-in is not configured on this server.");
    const project = new URL(result.projectUrl);
    if (project.origin !== result.projectUrl || !/^https:$/u.test(project.protocol))
      throw Error("Reviewer sign-in has an invalid project configuration.");
    authConfiguration = result;
    return authConfiguration;
  }

  async function call(body, accessToken = reviewerSession?.accessToken) {
    const response = await fetch("/api/vocabulary-verification", body ? {
      method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + accessToken },
      body: JSON.stringify(body),
    } : { headers: { Authorization: "Bearer " + accessToken } });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw Error(result.error || "Vocabulary verification is unavailable.");
    return result;
  }

  function render(context) {
    if (reviewerSession) {
      renderQueue(context);
      return;
    }
    renderSignIn(context);
  }

  function renderSignIn(context) {
    const { content, escape, message } = context;
    content.innerHTML = `<section class="panel verification-auth">
      <h2>Sign in to review submissions</h2>
      <p>Use the confirmed account configured as the canonical dictionary administrator. Credentials are sent directly to Supabase and are not saved by this page.</p>
      <form data-reviewer-login>
        <label>Email<input name="email" type="email" autocomplete="username" required></label>
        <label>Password<input name="password" type="password" autocomplete="current-password" required></label>
        <button type="submit" class="primary">Sign in</button>
      </form>
      <p data-auth-status role="status" aria-live="polite"></p>
    </section>`;
    const form = content.querySelector("[data-reviewer-login]");
    const status = content.querySelector("[data-auth-status]");
    form.onsubmit = async event => {
      event.preventDefault();
      const email = form.elements.email.value.trim();
      const password = form.elements.password.value;
      const submit = form.querySelector('[type="submit"]');
      submit.disabled = true;
      status.textContent = "Checking reviewer account…";
      try {
        const config = await configuration();
        const tokenUrl = new URL("/auth/v1/token?grant_type=password", config.projectUrl);
        const response = await fetch(tokenUrl.href, {
          method: "POST", headers: { apikey: config.publishableKey, "Content-Type": "application/json" },
          body: JSON.stringify({ email, password }), cache: "no-store", redirect: "error",
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok || typeof result.access_token !== "string")
          throw Error(response.status === 429 || response.status >= 500
            ? "Reviewer sign-in is temporarily unavailable. Try again."
            : "Could not sign in. Check the account details and email confirmation.");
        const queue = await call(undefined, result.access_token);
        if (queue.canReview !== true) throw Error("This account is not authorized to review vocabulary.");
        reviewerSession = { accessToken: result.access_token, email: result.user?.email || email, config };
        renderQueue(context);
      } catch (error) {
        status.textContent = error.message;
        message(error.message, true);
      } finally {
        form.elements.password.value = "";
        submit.disabled = false;
      }
    };
  }

  function renderQueue({ content, escape, message, refreshDictionary }) {
    content.innerHTML = `<div class="verification-page">
      <div class="verification-session"><span>Signed in as ${escape(reviewerSession.email)}</span><button type="button" data-sign-out>Sign out</button></div>
      <nav class="dashboard-tabs" aria-label="Verification status"></nav>
      <div class="dashboard-grid">
        <section class="panel word-list"><h2>Submissions</h2>
          <label>Search Hanzi, pinyin or English<input type="search" data-search></label>
          <div class="word-table" data-list></div><button type="button" data-refresh>Refresh queue</button>
          <button type="button" data-export>Export vocabulary for research</button>
          <button type="button" class="primary" data-bulk hidden>Approve Selected</button><ul data-bulk-results aria-live="polite"></ul>
        </section>
        <section class="panel" data-review aria-label="Submission review"><p>Loading submissions…</p></section>
        <section class="panel" data-matches aria-label="Verification results"></section>
      </div>
    </div>`;
    const root = content.firstElementChild;
    const find = selector => root.querySelector(selector);
    const nav = find("nav"), list = find("[data-list]"), panel = find("[data-review]"), matched = find("[data-matches]");
    const selectedForApproval = new Set();
    let submissions = [], active = "pending", selectedId, canReview = false, busy = false;

    find("[data-sign-out]").onclick = () => {
      const session = reviewerSession;
      reviewerSession = undefined;
      render({ content, escape, message, refreshDictionary });
      void fetch(new URL("/auth/v1/logout?scope=local", session.config.projectUrl).href, {
        method: "POST", headers: { apikey: session.config.publishableKey, Authorization: "Bearer " + session.accessToken },
        redirect: "error", cache: "no-store",
      }).catch(() => {});
    };

    function renderTabs() {
      nav.innerHTML = Object.entries(tabs).map(([id, title]) => {
        const count = submissions.filter(row => bucket(row) === id).length;
        return `<button type="button" data-filter="${id}" aria-pressed="${active === id}" class="${active === id ? "active" : ""}">${title} (${count})</button>`;
      }).join("");
    }

    function renderList() {
      const search = find("[data-search]").value;
      const rows = submissions.filter(row => bucket(row) === active && [row.proposed_vocabulary, row.original_vocabulary]
        .some(word => AdminCore.search([word], search).length));
      const batch = canReview && active === "ready";
      const bulk = find("[data-bulk]");
      bulk.hidden = !batch;
      bulk.disabled = busy || !selectedForApproval.size;
      list.innerHTML = rows.length ? `<table><thead><tr>${batch ? '<th scope="col">Select</th>' : ""}<th scope="col">Word</th><th scope="col">Meaning</th></tr></thead><tbody>${rows.map(row => {
        const word = row.proposed_vocabulary;
        return `<tr class="${selectedId === row.id ? "selected" : ""}">${batch ? `<td><input type="checkbox" aria-label="Select ${escape(word.hanzi)}" data-ready="${escape(row.id)}" ${selectedForApproval.has(row.id) ? "checked" : ""}></td>` : ""}<td><button type="button" class="word" data-select="${escape(row.id)}" lang="zh-Hans">${escape(word.hanzi)}</button><br>${escape(AdminCore.displayPinyin(word.pinyin))}</td><td>${escape(word.meaning_en)}</td></tr>`;
      }).join("")}</tbody></table>` : "<p>No submissions in this view.</p>";
    }

    function renderDetails() {
      const row = submissions.find(item => item.id === selectedId);
      if (!row) {
        panel.innerHTML = "<h2>Review vocabulary</h2><p>Select a submission.</p>";
        matched.innerHTML = "<h2>Verification results</h2>";
        return;
      }
      const word = row.proposed_vocabulary, original = row.original_vocabulary;
      const proof = row.linguistic_evidence || {}, check = row.verification || {};
      const editable = canReview && !final.has(bucket(row));
      const field = (name, label, value = word[name], attributes = "") =>
        `<label>${label}<input name="${name}" value="${escape(value)}" ${attributes}></label>`;
      const area = (name, label, value) => `<label>${label}<textarea name="${name}">${escape(value)}</textarea></label>`;
      const knownCandidates = check.candidates || [];
      const warnings = check.issues || [];
      const resolution = row.resolution || {};
      panel.innerHTML = `<h2>Review vocabulary</h2><div class="hanzi" lang="zh-Hans">${escape(word.hanzi)}</div>
        <p class="reading" lang="zh-Latn">${escape(AdminCore.displayPinyin(word.pinyin))}</p>
        <p>Submitted <time datetime="${escape(row.submitted_at)}">${escape(date(row.submitted_at))}</time></p>
        ${row.resolved_at ? `<p>${tabs[bucket(row)]} ${escape(date(row.resolved_at))}<br>Administrator ${escape(row.resolved_by)}</p>` : ""}
        ${row.central_entry_id ? `<p>Central entry <code>${escape(row.central_entry_id)}</code></p>` : ""}
        ${row.review_history?.length ? `<details><summary>Review history</summary><ol>${row.review_history.map(event =>
          `<li>${escape(event.action)} · ${escape(date(event.reviewed_at))} · ${escape(event.reviewed_by)}${event.note ? ` · ${escape(event.note)}` : ""}</li>`).join("")}</ol></details>` : ""}
        <details><summary>Original submission</summary><dl>${Object.entries(original).filter(([, value]) => value).map(([name, value]) =>
          `<dt>${escape({hanzi:"Simplified Hanzi",traditional_hanzi:"Traditional Hanzi",pinyin:"Hanyu Pinyin",meaning_en:"English meaning",entry_type:"Entry type"}[name] || name)}</dt><dd>${escape(value)}</dd>`).join("")}</dl></details>
        ${canReview ? "" : '<p class="warning">Configure the administrator account on the connected server to record decisions.</p>'}
        <form data-review-form><fieldset ${editable ? "" : "disabled"}>
          ${field("hanzi", "Simplified Hanzi", word.hanzi, 'lang="zh-Hans"')}
          ${field("traditional_hanzi", "Traditional Hanzi", word.traditional_hanzi, 'lang="zh-Hant"')}
          ${field("pinyin", "Hanyu Pinyin", word.pinyin, 'lang="zh-Latn"')}
          ${field("meaning_en", "English meaning")}
          <label>Entry type<select name="entry_type"><option value="">Choose an entry type</option>${["character", "expression", "radical", "sentence"].map(type => `<option value="${type}" ${word.entry_type === type ? "selected" : ""}>${type}</option>`).join("")}</select></label>
          ${field("part_of_speech", "Part of speech", Array.isArray(word.part_of_speech) ? word.part_of_speech.join(", ") : word.part_of_speech)}
          ${field("hsk_level", "HSK level", word.hsk_level, 'type="number" min="1" max="32767"')}
          ${field("sound_clue", "Editorial pronunciation hint")}
          ${area("usage_note_en", "Usage notes", word.usage_note_en)}
          <h3>Linguistic verification</h3>
          ${area("notes", "Research result", proof.notes)}
          ${area("sources", "Source links, one per line", (proof.sources || []).join("\n"))}
          <details><summary>Import a research result</summary>${area("import", "Research JSON with notes and sources", "")}<button type="button" data-import>Import result</button></details>
          <label><input type="checkbox" name="confirmed" ${proof.confirmed ? "checked" : ""}> I checked the reading and meaning.</label>
          ${check.distinctCandidate ? `<label><input type="checkbox" name="distinct" ${proof.distinct ? "checked" : ""}> I confirmed a distinct reading or meaning and explained it above.</label>` : ""}
          ${knownCandidates.length ? `<label>Existing match for merge<select name="target"><option value="">Select an existing entry</option>${knownCandidates.map(item => `<option value="${escape(item.id)}">${escape(item.hanzi)} · ${escape(item.pinyin)} · ${escape(item.meaning_en)}</option>`).join("")}</select></label>` : ""}
          ${knownCandidates.length ? '<label><input type="checkbox" name="sameSense"> I confirmed these glosses mean the same thing.</label><label><input type="checkbox" name="enrich"> Fill missing dictionary information from these verified edits.</label>' : ""}
          ${area("note", "Decision reason for merge or rejection", row.decision_note)}
          <details ${resolution.reason ? "open" : ""}><summary>Rejection details</summary>
          <label>Rejection reason<select name="reason"><option value="">Choose a reason</option>${Object.entries(rejectionReasons).map(([value, title]) => `<option value="${value}" ${resolution.reason === value ? "selected" : ""}>${title}</option>`).join("")}</select></label>
          ${area("explanation", "Explanation for learner", resolution.explanation)}
          ${field("replacement", "Suggested replacement", resolution.replacement)}
          ${field("replacementId", "Suggested central entry ID", resolution.replacementId)}</details>
          ${editable ? `<div class="actions"><button type="button" data-action="verify">Verify Now</button><button type="button" class="primary" data-action="approve">Approve &amp; Publish</button><button type="button" data-action="correct">Correct &amp; Approve</button>${knownCandidates.length ? '<button type="button" data-action="merge">Merge with existing entry</button>' : ""}<button type="button" data-action="reject">Reject</button></div>` : ""}
        </fieldset></form>`;
      matched.innerHTML = `<h2>Verification results</h2><h3>Programmatic checks</h3>
        <p>${!Object.hasOwn(check, "valid") ? "Verification has not been run." : check.valid ? "Checks passed." : "Review required."} These checks cover formatting and dictionary matches. Linguistic accuracy requires a separate review.</p>
        ${warnings.length ? `<ul>${warnings.map(issue => `<li>${escape(issue)}</li>`).join("")}</ul>` : ""}
        <h3>Potential dictionary matches</h3>${knownCandidates.length ? knownCandidates.map(item => `<table class="verification-comparison"><thead><tr><th scope="col">Field</th><th scope="col">Proposed</th><th scope="col">Central</th></tr></thead><tbody>${Object.entries({ hanzi:"Hanzi",traditional_hanzi:"Traditional",pinyin:"Pinyin",meaning_en:"Meaning",part_of_speech:"Part of speech",hsk_level:"HSK",sound_clue:"Hint",usage_note_en:"Usage" }).map(([key,label]) => {
          const proposed = String(word[key] ?? ""), central = String(item[key] ?? "");
          if (!proposed && !central) return "";
          const diff = key === "pinyin" ? AdminCore.pinyinKey(proposed) !== AdminCore.pinyinKey(central) : AdminCore.norm(proposed) !== AdminCore.norm(central);
          return `<tr><th scope="row">${label}</th><td>${escape(proposed || "—")}</td><td>${diff ? `<mark>${escape(central || "Missing")}</mark>` : escape(central)}</td></tr>`;
        }).join("")}</tbody></table>`).join("") : "<p>No matches recorded.</p>"}`;
      const form = find("[data-review-form]");
      form.onsubmit = event => event.preventDefault();
      for (const name of ["hanzi", "traditional_hanzi", "pinyin", "meaning_en", "entry_type"]) {
        form.elements[name].oninput = () => { form.elements.confirmed.checked = false; if (form.elements.distinct) form.elements.distinct.checked = false; };
      }
      find("[data-import]").onclick = () => {
        try {
          const value = JSON.parse(form.elements.namedItem("import").value);
          if (typeof value?.notes !== "string" || !Array.isArray(value.sources) || value.sources.some(source => typeof source !== "string"))
            throw Error("Include notes text and a sources array of links.");
          if (value.submissionId && value.submissionId !== row.id) throw Error("The result belongs to another submission.");
          if (value.proposedVocabulary) {
            const fields = ["hanzi", "traditional_hanzi", "pinyin", "meaning_en", "entry_type", "hsk_level", "part_of_speech"];
            for (const key of fields) {
              const proposed = value.proposedVocabulary[key];
              if (typeof proposed === "string" || typeof proposed === "number") form.elements[key].value = proposed;
              else if (key === "part_of_speech" && Array.isArray(proposed) && proposed.every(part => typeof part === "string"))
                form.elements[key].value = proposed.join(", ");
            }
          }
          form.elements.notes.value = value.notes;
          form.elements.sources.value = value.sources.join("\n");
          form.elements.confirmed.checked = false;
          message("Research result loaded. Check it before recording verification.");
        } catch (error) { message(error.message, true); }
      };
      panel.querySelectorAll("[data-action]").forEach(button => {
        button.onclick = () => void record(button.dataset.action, row, form);
      });
    }

    async function record(action, row, form) {
      if (busy) return;
      const values = Object.fromEntries(new FormData(form));
      const { notes, sources, confirmed, distinct, note, target, sameSense, enrich, reason, explanation, replacement, replacementId,
        import: importedText, ...vocabulary } = values;
      busy = true;
      form.querySelector("fieldset").disabled = true;
      find("[data-refresh]").disabled = true;
      let decision;
      try {
        decision = await call({ action, id: row.id, revision: row.revision, vocabulary, note, targetId: target,
          sameSense: Boolean(sameSense), enrich: Boolean(enrich), reason, explanation, replacement, replacementId,
          linguisticEvidence: { notes, sources: sources.split(/\r?\n/).map(source => source.trim()).filter(Boolean),
            confirmed: Boolean(confirmed), distinct: Boolean(distinct) } });
        if (!root.isConnected) return;
        submissions = submissions.map(item => item.id === row.id ? decision : item);
        active = bucket(decision);
        renderTabs(); renderList(); renderDetails();
        if (["approved", "merged"].includes(decision.status)) {
          try { await refreshDictionary(); }
          catch (error) { message("Published in Supabase. The local dictionary refresh failed: " + error.message, true); return; }
        }
        if (root.isConnected) message({verify:"Verification saved.",approve:decision.status === "merged" ? "Linked to the equivalent dictionary entry." : "Vocabulary approved and published.",correct:"Correction recorded and synchronized.",
          merge:"Submission linked to the existing dictionary entry.",reject:"Submission rejected."}[action]);
      } catch (error) { if (root.isConnected) message(error.message, true); }
      finally {
        busy = false;
        if (form.isConnected) form.querySelector("fieldset").disabled = false;
        find("[data-refresh]").disabled = false;
      }
    }

    async function approveSelected() {
      if (busy || !selectedForApproval.size) return;
      const ready = submissions.filter(row => row.status === "ready" && selectedForApproval.has(row.id));
      busy = true;
      renderList();
      try {
        const results = [];
        for (let offset = 0; offset < ready.length; offset += 25) {
          const items = ready.slice(offset, offset + 25).map(({id,revision}) => ({id,revision}));
          try { results.push(...(await call({action:"bulk", items})).results); }
          catch (error) { results.push(...items.map(({id}) => ({id,error:error.message}))); }
        }
        if (!root.isConnected) return;
        const completed = new Map(results.filter(item => item.submission).map(item => [item.id, item.submission]));
        find("[data-bulk-results]").innerHTML = results.map(item => `<li>${escape(ready.find(row => row.id === item.id)?.proposed_vocabulary.hanzi)} · ${escape(item.error || tabs[bucket(item.submission)])}</li>`).join("");
        for (const id of completed.keys()) selectedForApproval.delete(id);
        submissions = submissions.map(row => completed.get(row.id) || row);
        const summary = `${completed.size} completed · ${results.length - completed.size} failed.`;
        if (completed.size) {
          try { await refreshDictionary(); }
          catch (error) { if (root.isConnected) message(`${summary} The local dictionary refresh failed: ${error.message}`, true); return; }
        }
        if (root.isConnected) message(summary);
      } catch (error) { if (root.isConnected) message(error.message, true); }
      finally { busy = false; if (root.isConnected) { renderTabs(); renderList(); renderDetails(); } }
    }

    async function refresh() {
      if (busy) return;
      busy = true;
      find("[data-refresh]").disabled = true;
      try {
        const next = await call();
        if (!root.isConnected) return;
        submissions = next.submissions;
        canReview = next.canReview;
        renderTabs(); renderList(); renderDetails();
        message(`${submissions.length} vocabulary submissions loaded.`);
      } catch (error) {
        if (root.isConnected) { message(error.message, true); renderDetails(); }
      } finally { busy = false; find("[data-refresh]").disabled = false; }
    }

    nav.onclick = event => {
      const button = event.target.closest("[data-filter]");
      if (!button || busy) return;
      active = button.dataset.filter;
      selectedForApproval.clear();
      selectedId = null;
      renderTabs(); renderList(); renderDetails();
    };
    list.onclick = event => {
      const button = event.target.closest("[data-select]");
      if (!button || busy) return;
      selectedId = button.dataset.select;
      renderList(); renderDetails();
    };
    find("[data-search]").oninput = renderList;
    list.onchange = event => {
      const checkbox = event.target.closest("[data-ready]");
      if (!checkbox || busy) return;
      if (checkbox.checked) selectedForApproval.add(checkbox.dataset.ready); else selectedForApproval.delete(checkbox.dataset.ready);
      find("[data-bulk]").disabled = !selectedForApproval.size;
    };
    find("[data-bulk]").onclick = () => void approveSelected();
    find("[data-export]").onclick = () => {
      const forResearch = submissions.filter(row => ["pending", "attention"].includes(row.status)).map(row => {
        const { hanzi, traditional_hanzi, pinyin, meaning_en, entry_type } = row.proposed_vocabulary;
        return { submissionId: row.id, proposedVocabulary: { hanzi, traditional_hanzi, pinyin, meaning_en, entry_type } };
      });
      if (!forResearch.length) { message("No submissions are awaiting research."); return; }
      const url = URL.createObjectURL(new Blob([JSON.stringify(forResearch, null, 2)], { type: "application/json" }));
      const link = Object.assign(document.createElement("a"), { href: url, download: "mandarin-vocabulary-for-research.json" });
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    };
    find("[data-refresh]").onclick = () => void refresh();
    void refresh();
  }

  return { render };
})();
