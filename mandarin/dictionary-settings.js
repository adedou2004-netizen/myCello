/* Settings controls for read-only reconciliation and explicit recovery approval. */
function updateDictionaryQueueStatus(message) {
  const unseen = db.entries.filter(entry => ["approved","merged","corrected","rejected"].includes(entry.dictionaryResolution?.status) && !entry.dictionaryResolution.seen);
  let notice = $("#dictionaryDecisionNotice");
  if (unseen.length && !notice) {
    notice = Object.assign(document.createElement("button"), { id:"dictionaryDecisionNotice", type:"button" });
    $("header").append(notice);
    notice.onclick = () => {
      try {
        const next = JSON.parse(JSON.stringify(db));
        for (const entry of next.entries) {
          if (["approved","merged","corrected","rejected"].includes(entry.dictionaryResolution?.status)) entry.dictionaryResolution.seen = true;
        }
        captureCommit(next);
        notice.remove();
      } catch (error) { notice.textContent = error.message; }
      $("#appSettings").click();
    };
  }
  if (unseen.length) notice.textContent = `${unseen.length} ${unseen.length === 1 ? "vocabulary decision" : "vocabulary decisions"}`;
  else notice?.remove();
  const status = $("#dictionaryQueueStatus");
  if (!status) return;
  const jobs = DictionarySubmission.pending(db);
  const held = jobs.filter(job => job.hold).length;
  status.textContent = message || `${jobs.length - held} awaiting synchronization · ${held} need attention`;
  renderDictionaryDecisions();
}

function renderDictionaryDecisions() {
  const list = $("#dictionaryDecisions");
  if (!list) return;
  const labels = {pending:"Awaiting verification",approved:"Approved",corrected:"Corrected",merged:"Linked to dictionary",rejected:"Rejected · practice suspended"};
  list.replaceChildren();
  for (const entry of db.entries.filter(row => labels[row.dictionaryResolution?.status])) {
    const decision = entry.dictionaryResolution;
    const item = document.createElement("li");
    item.append(`${entry.simplified} · ${labels[decision.status]}`);
    if (decision.status === "corrected" && decision.word) {
      const word = decision.word;
      item.append(` · ${word.hanzi} · ${word.pinyin} · ${word.meaning_en}`);
      if (!decision.accepted) addAction("Use correction", (target) => {
        DictionarySubmission.applyCanonical(target, word, AdminCore.pinyinKey);
        target.dictionaryResolution.accepted = true;
      });
    }
    if (decision.status === "rejected") {
      if (decision.explanation || decision.reason) item.append(` · ${decision.explanation || decision.reason.replaceAll("_", " ")}`);
      if (decision.replacement) item.append(` · Suggested replacement ${decision.replacement}`);
      if (decision.replacementWord) {
        const word = decision.replacementWord;
        item.append(` · ${word.hanzi} · ${word.pinyin} · ${word.meaning_en}`);
        addAction("Use suggested entry", (target) => {
          DictionarySubmission.applyCanonical(target, word, AdminCore.pinyinKey);
          target.dictionaryPreviousRejection = target.dictionaryResolution;
          target.dictionaryResolution = { status: "merged", word };
        });
      }
      const edit = Object.assign(document.createElement("button"), { type:"button", textContent:"Edit and resubmit" });
      edit.onclick = () => { $("#appInfo").close(); openDictionaryEntry(entry.id); };
      item.append(" ", edit);
      addAction("Remove from active study", target => { target.dictionaryResolution.status = "removed"; });
    }
    list.append(item);

    function addAction(label, update) {
      const action = Object.assign(document.createElement("button"), { type:"button", textContent:label });
      action.onclick = () => {
        try {
          const next = JSON.parse(JSON.stringify(db));
          update(next.entries.find(row => row.id === entry.id));
          captureCommit(next);
          updateDictionaryQueueStatus();
        } catch (error) { updateDictionaryQueueStatus(error.message); }
      };
      item.append(" ", action);
    }
  }
}

function renderDictionarySynchronization(container) {
  const section = document.createElement("section");
  section.setAttribute("aria-labelledby", "dictionarySyncHeading");
  section.innerHTML = `<h2 id="dictionarySyncHeading">Dictionary Synchronization</h2>
    <div id="dictionaryAccount"></div>
    <p id="dictionaryQueueStatus" role="status"></p>
    <button type="button" id="refreshDictionaryDecisions">Refresh submission decisions</button>
    <ul id="dictionaryDecisions"></ul>
    <button type="button" id="scanDictionary">Scan personal vocabulary</button>
    <label id="scanDictionaryBackup">Or dry-run a personal backup <input type="file" accept=".json,application/json"></label>
    <p id="dictionaryScanStatus" role="status"></p>
    <div id="dictionaryScanResults"></div>`;
  container.append(section);
  updateDictionaryQueueStatus();
  const scan = section.querySelector("#scanDictionary");
  const backup = section.querySelector("#scanDictionaryBackup input");
  const status = section.querySelector("#dictionaryScanStatus");
  const refreshDecisions = section.querySelector("#refreshDictionaryDecisions");
  const resultsBox = section.querySelector("#dictionaryScanResults");
  const currentWord = id => DictionarySubmission.candidate(db.entries.find(entry => entry.id === id));
  const unchanged = result => DictionarySubmission.signature(currentWord(result.localId)) === DictionarySubmission.signature(result.word);
  if (dictionaryAuth) {
    const account = section.querySelector("#dictionaryAccount");
    const rerender = () => {
      if (!section.isConnected) return;
      section.remove();
      renderDictionarySynchronization(container);
    };
    const signedIn = dictionaryAuth.account();
    if (signedIn) {
      const name = Object.assign(document.createElement("p"), { textContent: `Signed in${signedIn.email ? " as " + signedIn.email : ""}.` });
      const logout = Object.assign(document.createElement("button"), { type: "button", textContent: "Sign out" });
      logout.onclick = () => {
        void dictionaryAuth.signOut();
        dictionarySubmission.wake();
        rerender();
      };
      account.append(name, logout);
    } else {
      account.innerHTML = `<form id="dictionarySignIn">
        <label>Email <input type="email" name="email" autocomplete="username" required></label>
        <label>Password <input type="password" name="password" autocomplete="current-password" required></label>
        <button type="submit">Sign in</button><p role="status"></p>
      </form>`;
      const form = account.querySelector("form");
      form.onsubmit = async event => {
        event.preventDefault();
        const button = form.querySelector("button");
        const feedback = form.querySelector("[role='status']");
        const { email, password } = form.elements;
        button.disabled = true;
        feedback.textContent = "Signing in…";
        try {
          await dictionaryAuth.signIn(email.value.trim(), password.value);
          dictionarySubmission.wake();
          refreshDictionaryDecisions();
          rerender();
        } catch (error) { feedback.textContent = error.message; }
        finally { password.value = ""; button.disabled = false; }
      };
    }
  }
  if (!dictionarySyncConnected()) {
    scan.disabled = true;
    refreshDecisions.disabled = true;
    backup.parentElement.style.display = "none";
    status.textContent = dictionaryAuth ? "Sign in with an existing account to send queued vocabulary for review." :
      "Open the connected local Mandarin app to synchronize vocabulary. New vocabulary remains queued on this device.";
  }
  refreshDecisions.onclick = async () => {
    refreshDecisions.disabled = true;
    try { const count = await dictionarySubmission.refreshStatuses(); updateDictionaryQueueStatus(`${count} new vocabulary decisions.`); }
    catch (error) { updateDictionaryQueueStatus(error.message); }
    finally { refreshDecisions.disabled = false; }
  };

  function renderResults(preview, fromBackup) {
    const labels = { existing: "Already in Supabase", missing: "Missing vocabulary", ambiguous: "Ambiguous matches", incomplete: "Missing pinyin or meaning" };
    const selection = new Map();
    const groups = Object.keys(labels).map(key => [key, preview.results.filter(result => result.status === key)]);
    status.textContent = `${preview.results.length} checked · ${preview.privateCount} kept local. ${fromBackup ? "Backup dry run complete." : "Scan complete."}`;
    const submit = Object.assign(document.createElement("button"), {
      type: "button", textContent: "Submit selected missing vocabulary", disabled: true,
    });

    for (const [kind, results] of groups) {
      const details = document.createElement("details");
      const title = Object.assign(document.createElement("summary"), { textContent: `${labels[kind]} (${results.length})` });
      details.append(title);
      if (kind === "missing" || kind === "ambiguous") details.open = results.length > 0;
      const list = document.createElement("ul");
      for (const result of results) {
        const item = document.createElement("li");
        const text = `${result.word.hanzi} · ${result.word.pinyin || "Pinyin needed"} · ${result.word.meaning_en || "Meaning needed"}`;
        if (kind === "missing" && preview.historicalEnabled) {
          const label = document.createElement("label");
          const check = Object.assign(document.createElement("input"), { type: "checkbox" });
          selection.set(result, check);
          check.onchange = () => { submit.disabled = ![...selection.values()].some(box => box.checked); };
          label.append(check, ` ${text}`);
          item.append(label);
        } else item.textContent = text;

        if (kind === "ambiguous") {
          const choices = document.createElement("ul");
          for (const match of result.candidates || []) {
            const choice = document.createElement("li");
            choice.textContent = `${match.hanzi} · ${match.pinyin || "Pinyin needed"} · ${match.meaning_en}`;
            if (match.sameReading && !fromBackup) {
              const use = Object.assign(document.createElement("button"), { type: "button", textContent: "Use this meaning" });
              use.onclick = () => {
                try {
                  if (!unchanged(result)) throw Error("This word changed. Scan again before linking it.");
                  if (!window.confirm(`Link ${result.word.hanzi} to “${match.meaning_en}”?`)) return;
                  const next = JSON.parse(JSON.stringify(db));
                  next.entries.find(entry => entry.id === result.localId).centralDictionaryId = match.id;
                  next.dictionarySubmissions = DictionarySubmission.pending(next).filter(job => job.localId !== result.localId);
                  captureCommit(next);
                  updateDictionaryQueueStatus();
                  void scan.onclick();
                } catch (error) { status.textContent = error.message; }
              };
              choice.append(" ", use);
            }
            choices.append(choice);
          }
          item.append(choices);
        }
        if (!fromBackup && (kind === "ambiguous" || kind === "incomplete")) {
          const edit = Object.assign(document.createElement("button"), { type: "button", textContent: "Open local word" });
          edit.onclick = () => { $("#appInfo").close(); openDictionaryEntry(result.localId); };
          item.append(" ", edit);
        }
        list.append(item);
      }
      if (results.length) details.append(list);
      resultsBox.append(details);
    }

    submit.onclick = () => {
      const approved = [...selection].filter(([, check]) => check.checked).map(([result]) => result);
      try {
        if (!approved.length) return;
        if (approved.some(result => !unchanged(result))) throw Error("Vocabulary changed. Scan again before submitting.");
        if (!window.confirm(`Submit ${approved.length} selected entries to the central dictionary for verification?`)) return;
        const next = JSON.parse(JSON.stringify(db));
        for (const result of approved) DictionarySubmission.enqueue(next, next.entries.find(entry => entry.id === result.localId), "historical");
        captureCommit(next);
        dictionarySubmission.wake();
        updateDictionaryQueueStatus();
        resultsBox.replaceChildren();
        status.textContent = `${approved.length} approved entries queued for synchronization.`;
      } catch (error) { status.textContent = error.message; }
    };
    if (preview.historicalEnabled) resultsBox.append(submit);
    else if (!fromBackup) resultsBox.append(Object.assign(document.createElement("p"), {
      textContent: "Historical submission will be available after the verification workflow is confirmed and enabled.",
    }));
  }

  async function runScan(file) {
    scan.disabled = true;
    backup.disabled = true;
    resultsBox.replaceChildren();
    status.textContent = "Checking the central dictionary…";
    try {
      let data = db;
      if (file) {
        const parsed = JSON.parse(await file.text());
        if (parsed?.format !== "myCello-backup" || parsed.version !== 1) throw Error("Choose a personal Mandarin backup exported from Capture.");
        data = CaptureCore.validateDB(parsed.database);
      }
      const used = new Set(data.lessons.filter(lesson => !isIncludedLesson(lesson)).flatMap(lesson => lesson.items));
      const entries = data.entries.filter(entry => (entry.source !== "course" && entry.source !== "shared") ||
        used.has(entry.id) || data.reviews[entry.id] || entry.srsEligible === true);
      const preview = await dictionarySubmission.scan(entries);
      if (file) preview.historicalEnabled = false;
      renderResults(preview, Boolean(file));
    } catch (error) { status.textContent = `Scan failed. ${error.message}`; }
    finally { scan.disabled = false; backup.disabled = false; }
  }

  scan.onclick = () => runScan();
  backup.onchange = () => {
    const [file] = backup.files;
    backup.value = "";
    if (file) void runScan(file);
  };
}
