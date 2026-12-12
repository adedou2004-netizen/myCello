/* Settings controls for read-only reconciliation and explicit recovery approval. */
const dictionarySettingsBuild = "settings-read-only-receipts.1";

const settingsSections = [
  { key: "account", title: "Sign in", summary: "Manage your Mandarin account", icon: "myLessons" },
  { key: "backup", title: "Backup & recovery", summary: "Protect and restore local Mandarin data.", icon: "backup" },
  { key: "dictionary", title: "Dictionary synchronization", summary: "", icon: "synchronization" },
  { key: "pronunciation", title: "Personal pronunciation rules", summary: "Customize your sound clues.", icon: "pronunciation" },
];
let activeSettingsSection = null;
let settingsReturnScroll = 0;
let renderedAccountView;
let settingsBackupChanged = false;
let recoveryRequestOpen = false;
let recoveryCallbackPending = false;

function setSettingsSection(key) {
  if (activeSettingsSection === "account" && key !== "account") {
    $("#dictionaryAccount").querySelectorAll('input[type="password"]').forEach(input => { input.value = ""; });
  }
  activeSettingsSection = key;
  for (const item of settingsSections) {
    const expanded = item.key === key;
    $(`#settings-${item.key}-button`).setAttribute("aria-expanded", String(expanded));
    $(`#settings-${item.key}-panel`).hidden = !expanded;
  }
}

function openSettings(section = "account") {
  const page = $("#settingsPage");
  if (!page.hidden) {
    setSettingsSection(section);
    return;
  }
  settingsReturnScroll = window.scrollY;
  stopSpeechListening();
  if (tab === "quiz") stopHearAudio();
  if (tab === "capture" && typeof captureStopCamera === "function") captureStopCamera();
  page.innerHTML = settingsSections.map(({ key, title, summary, icon }) => `
    <section class="card settings-section" data-settings-section="${key}">
      <h2><button type="button" class="settings-toggle" id="settings-${key}-button"
        aria-expanded="false" aria-controls="settings-${key}-panel"
        aria-labelledby="settings-${key}-label" aria-describedby="settings-${key}-summary${key === "dictionary" ? " settingsDictionaryPending" : ""}">
        <span class="settings-icon">${screenIcon(icon)}</span>
        <span class="settings-toggle-text"><span id="settings-${key}-label">${title}</span>
          <span id="settings-${key}-summary" class="settings-summary">${summary}</span></span>
        ${key === "dictionary" ? '<span id="settingsDictionaryPending" class="settings-count"></span>' : ""}
        <span class="settings-chevron">${screenIcon("disclosure")}</span>
      </button></h2>
      <div class="settings-panel" id="settings-${key}-panel" role="region" aria-labelledby="settings-${key}-button" hidden></div>
    </section>`).join("");
  for (const { key } of settingsSections) {
    $(`#settings-${key}-button`).onclick = () => setSettingsSection(activeSettingsSection === key ? null : key);
  }
  $("#settings-account-panel").innerHTML = '<div id="dictionaryAccount" class="dictionary-account"></div>';
  refreshSettingsAccount(true);
  renderSettingsBackup($("#settings-backup-panel"));
  renderDictionarySynchronization($("#settings-dictionary-panel"));
  renderPersonalPronunciationRules($("#settings-pronunciation-panel"));
  setSettingsSection(section);
  $("#app").hidden = true;
  $("#learningHeading").hidden = true;
  $(".settings-heading").hidden = false;
  $("#appSettings").disabled = true;
  document.body.classList.add("settings-open");
  page.hidden = false;
  document.scrollingElement?.scrollTo?.(0, 0);
  $("#settingsTitle").focus({ preventScroll: true });
}

function closeSettings(returnFocus = false) {
  const page = $("#settingsPage");
  if (page.hidden) return;
  page.hidden = true;
  page.replaceChildren();
  activeSettingsSection = null;
  renderedAccountView = undefined;
  $("#app").hidden = false;
  $("#learningHeading").hidden = false;
  $(".settings-heading").hidden = true;
  $("#appSettings").disabled = false;
  document.body.classList.remove("settings-open");
  const restored = settingsBackupChanged;
  settingsBackupChanged = false;
  if (returnFocus) {
    if (restored) renderLearningAfterBackup();
    document.scrollingElement?.scrollTo?.(0, settingsReturnScroll);
    $("#appSettings").focus({ preventScroll: true });
  }
}

function renderSettingsBackup(panel) {
  panel.innerHTML = `
    <p>Save a copy of your words, examples, lessons, review progress, Memory Palaces, pronunciation rules, and pending vocabulary.</p>
    <p>Back up your current data before restoring a file that replaces it.</p>
    <div class="row settings-backup-actions">
      <button class="primary" type="button" id="settingsBackupExport">Back Up My Data</button>
      <button type="button" id="settingsBackupRestore">Restore From Backup</button>
    </div>
    <input id="settingsBackupFile" type="file" accept="application/json,.json" hidden>
    <p class="settings-backup-status" id="settingsBackupStatus" role="status"></p>`;
  const exportButton = panel.querySelector("#settingsBackupExport");
  const restoreButton = panel.querySelector("#settingsBackupRestore");
  const input = panel.querySelector("#settingsBackupFile");
  const status = panel.querySelector("#settingsBackupStatus");
  function report(message, error = false) {
    status.textContent = message;
    status.classList.toggle("error", error);
  }
  exportButton.onclick = () => {
    try {
      captureExport();
      report("Backup download started.");
    } catch (error) { report("Could not export the backup: " + error.message, true); }
  };
  restoreButton.onclick = () => input.click();
  input.onchange = async () => {
    const [file] = input.files;
    input.value = "";
    if (!file || restoreButton.disabled) return;
    exportButton.disabled = restoreButton.disabled = true;
    report("Checking the backup…");
    const rules = $("#personalRules");
    const previousRules = (db.personalPronunciationRules || []).map(rule => rule.key + " = " + rule.hint).join("\n");
    try {
      const result = await captureImport(file, () => panel.isConnected);
      if (!panel.isConnected) return;
      if (result) {
        settingsBackupChanged = true;
        if (!storageLoadError) $("#learningStorageWarning")?.remove();
        if (rules.value === previousRules) {
          const pronunciationPanel = $("#settings-pronunciation-panel");
          pronunciationPanel.replaceChildren();
          renderPersonalPronunciationRules(pronunciationPanel);
        }
        updateDictionaryQueueStatus();
      }
      report(result || "Restore canceled. Your data was kept.");
    } catch (error) {
      report("Backup was not restored: " + error.message, true);
    } finally {
      exportButton.disabled = restoreButton.disabled = false;
    }
  };
}

function renderLearningAfterBackup() {
  hearQuestion = null;
  reviewHints.clear();
  lessonHints.clear();
  if (tab === "lesson") {
    const lessonId = activeLesson?.id;
    activeLesson = null;
    if (lessonId) openLesson(lessonId);
    if (!activeLesson) select("lessons", lessonTab);
  } else if (tab === "lesson-editor") {
    renderLessonEditorWords();
  } else if (tab === "library") {
    if (study && entry(study)) openDictionaryEntry(study);
    else if (study) select("library");
    else renderLibrary();
  } else if (tab === "capture") {
    renderCapture(db.lessons.some(lesson => lesson.id === captureLessonId) ? captureLessonId : null);
  } else {
    select(tab, lessonTab);
  }
}

function takeDictionaryAuthCallback() {
  const url = new URL(location.href);
  const callback = new URL(dictionaryAccountCallback);
  if (url.pathname !== callback.pathname ||
      !["mycello_auth", "code", "error", "error_code", "access_token", "token_hash"].some(key => url.searchParams.has(key)) &&
      !/(?:^#|&)(?:access_token|error_code|error|type)=/.test(url.hash)) return;
  const fragment = new URLSearchParams(url.hash.slice(1));
  const purpose = url.searchParams.get("mycello_auth") ||
    ([url.searchParams.get("type"), fragment.get("type")].includes("recovery") ? "recover" : null);
  const code = url.searchParams.get("code");
  const failed = url.searchParams.has("error") || url.searchParams.has("error_code") || url.hash.length > 0;
  for (const key of ["mycello_auth", "code", "error", "error_code", "error_description", "state", "type", "token", "token_hash",
    "access_token", "refresh_token", "provider_token", "provider_refresh_token", "token_type", "expires_in", "expires_at"])
    url.searchParams.delete(key);
  url.hash = "";
  history.replaceState(null, "", url);
  return { purpose, code:failed ? null : code };
}

async function openDictionaryAuthCallback({ purpose, code }) {
  const recovering = purpose === "recover";
  recoveryCallbackPending = recovering;
  openSettings("account");
  try {
    await dictionaryAuth.completeEmailFlow(purpose, code);
    if (recovering) {
      recoveryCallbackPending = false;
      refreshSettingsAccount();
      if (activeSettingsSection === "account" && !$("#settingsPage").hidden) $("#dictionaryNewPassword")?.focus();
    }
  } catch (error) {
    if (recovering) {
      recoveryCallbackPending = false;
      recoveryRequestOpen = true;
      refreshSettingsAccount(true);
    }
    const status = $("#dictionaryAccountStatus");
    if (status) {
      status.textContent = recovering ? error.message : "Sign-in could not be completed. Start again in this tab.";
      if (activeSettingsSection === "account" && !$("#settingsPage").hidden)
        $(recovering ? "#dictionaryRecoveryEmail" : "#settings-account-button")?.focus();
    }
  }
}

function renderDictionaryEnrollment(account, recovering, remember) {
  if (!dictionaryAccountRelease) return;
  const signedIn = dictionaryAuth.account();
  if (signedIn && !recovering) {
    const result = Object.assign(document.createElement("p"), { role: "status" });
    result.textContent = "Checking Mandarin membership…";
    const check = Object.assign(document.createElement("button"), { type: "button", textContent: "Check membership" });
    const join = Object.assign(document.createElement("button"), { type: "button", textContent: "Accept invitation" });
    join.hidden = true;
    const labels = {
      invited: "You have an invitation to myLexiGo Mandarin.", enrolled: "Mandarin membership is active.",
      "not-enrolled": "This account does not have Mandarin membership. Contact the app owner if you expected access.",
      revoked: "Mandarin membership for this account is inactive.",
      "confirmation-required": "Confirm your email before using Mandarin account access.",
    };
    check.onclick = async () => {
      check.disabled = true;
      join.hidden = true;
      try {
        const { membership, canEnroll } = await dictionaryAuth.membership();
        result.textContent = labels[membership];
        join.hidden = canEnroll !== true;
        if (membership === "invited" && !canEnroll) result.textContent += " Invitation acceptance is paused.";
      } catch (error) { result.textContent = error.message; }
      finally { check.disabled = false; }
    };
    join.onclick = async () => {
      join.disabled = check.disabled = true;
      try {
        await dictionaryAuth.enroll();
        result.textContent = labels.enrolled;
        join.hidden = true;
        check.focus();
      } catch (error) { result.textContent = error.message; }
      finally { join.disabled = check.disabled = false; }
    };
    account.append(result, check, join);
    void check.onclick();
    if (!recoveryRequestOpen) return;
  }
  const panel = document.createElement(recovering ? "div" : "details");
  panel.innerHTML = recovering ? `<form id="dictionaryRecoveryPassword"><label>New password
    <input id="dictionaryNewPassword" type="password" name="newPassword" autocomplete="new-password" required></label>
    <label>Confirm new password <input type="password" name="confirmation" autocomplete="new-password" required></label>
    <label class="dictionary-remember"><input type="checkbox" name="showPasswords"> Show both passwords</label>
    <button class="primary" type="submit">Set password</button><p role="status"></p></form>
    <button id="dictionaryRecoveryRestart" type="button">Request a new reset email</button>` :
    `<summary>${dictionaryRegistrationEnabled ? "Confirm an email or reset a password" : "Forgot your password?"}</summary>
    <p>Open the reset link from your email in this same browser profile. Password changes apply to your shared account.</p>
    <form id="dictionaryRecoveryEmailForm"><label>Email address <input id="dictionaryRecoveryEmail" type="email" name="email" autocomplete="email" required></label>
    ${dictionaryRegistrationEnabled ? `<label>New account password <input type="password" name="newPassword" autocomplete="new-password" minlength="12"></label>
    <button type="submit" value="confirm">Send confirmation email</button>
    <button type="submit" value="resend" formnovalidate>Resend confirmation email</button>` : ""}
    <button type="submit" value="recover" formnovalidate>Send reset email</button><p role="status"></p></form>`;
  const form = panel.querySelector("form");
  const password = form.elements.newPassword;
  const confirmation = form.elements.confirmation;
  if (recovering) {
    form.elements.showPasswords.onchange = event => {
      password.type = confirmation.type = event.target.checked ? "text" : "password";
    };
    panel.querySelector("#dictionaryRecoveryRestart").onclick = () => {
      recoveryRequestOpen = true;
      dictionaryAuth.cancelRecovery();
      $("#dictionaryRecoveryEmail")?.focus();
    };
  } else {
    const signInEmail = account.querySelector("#dictionarySignIn [name=email]");
    const email = form.elements.email;
    const prefill = () => { if (!email.value) email.value = signInEmail?.value || signedIn?.email || ""; };
    panel.ontoggle = () => { if (panel.open) prefill(); };
    panel.open = recoveryRequestOpen;
    prefill();
  }
  form.onsubmit = async event => {
    event.preventDefault();
    if (form.getAttribute("aria-busy") === "true") return;
    const feedback = form.querySelector("[role='status']");
    const purpose = recovering ? "recover" : event.submitter?.value || (dictionaryRegistrationEnabled ? "confirm" : "recover");
    const email = form.elements.email;
    $("#dictionaryAccountStatus").textContent = "";
    account.querySelector("#dictionarySignIn [role=status]")?.replaceChildren();
    feedback.textContent = "";
    if (email && (!email.checkValidity() || /[:/]/.test(email.value))) {
      feedback.textContent = "Enter your email address.";
      email.focus();
      return;
    }
    if (recovering && (!password.value || password.value !== confirmation.value)) {
      feedback.textContent = "Enter the same new password in both fields.";
      confirmation.focus();
      return;
    }
    if (purpose === "confirm" && password.value.length < 12) {
      feedback.textContent = "Use at least 12 characters.";
      return;
    }
    const buttons = panel.querySelectorAll("button");
    form.setAttribute("aria-busy", "true");
    for (const button of buttons) button.disabled = true;
    feedback.textContent = recovering ? "Updating your password…" : purpose === "recover" ? "Requesting a reset email…" : "Requesting a confirmation email…";
    try {
      if (recovering) {
        recoveryRequestOpen = false;
        await dictionaryAuth.finishRecovery(password.value);
      }
      else {
        if (purpose === "resend") await dictionaryAuth.resendConfirmation(email.value.trim());
        else await dictionaryAuth.startEmailFlow(purpose, email.value.trim(), password?.value, remember?.checked);
        feedback.textContent = purpose === "recover" ? "If an account can be reset at that address, you’ll receive an email. Open its link in this browser." :
          "If this address can receive confirmation, check your email. An existing shared account can sign in or reset its password.";
      }
    } catch (error) {
      if (error.recoveryExpired) {
        recoveryRequestOpen = true;
        dictionaryAuth.cancelRecovery();
        $("#dictionaryAccountStatus").textContent = error.message;
        $("#dictionaryRecoveryEmail")?.focus();
      } else feedback.textContent = error.message;
    } finally {
      if (password) password.value = "";
      if (confirmation) confirmation.value = "";
      form.removeAttribute("aria-busy");
      for (const button of buttons) button.disabled = false;
    }
  };
  account.append(panel);
}

function dictionaryAccountChanged() {
  refreshSettingsAccount();
  setDictionaryControls();
  updateDictionaryQueueStatus();
  dictionarySubmission.wake();
  refreshDictionaryDecisions();
}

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
      openSettings("dictionary");
    };
  }
  if (unseen.length) notice.textContent = `${unseen.length} ${unseen.length === 1 ? "vocabulary decision" : "vocabulary decisions"}`;
  else notice?.remove();
  const status = $("#dictionaryQueueStatus");
  if (!status) return;
  setDictionaryControls();
  const state = dictionarySubmission.state();
  const blocked = storageLoadError ? "Synchronization paused. Recover your saved dictionary before trying again." :
    state.saveFailed ? "Synchronization paused. The result could not be saved locally. Check device storage or reload if another tab saved changes, then retry." :
    dictionaryAccountRelease && !dictionaryHostedQueueEnabled ? (state.access === "signed-out" ?
      "Queue processing is paused. Sign in with the approved account to refresh submission decisions." :
      state.access === "different-account" ? "Queue processing is paused. Use the account linked to this browser to refresh its receipts." :
      "Queue processing is paused. You can preview jobs and refresh decisions for receipts owned by this account.") :
    !localDictionarySync && !dictionaryHostedQueueEnabled ? "Vocabulary synchronization is disabled on this hosted build. Pending jobs stay in this browser and are included in Settings → Backup & recovery. Signing in leaves them on this device." :
    state.access === "signed-out" ? "Signed out. Sign in with an existing account to check synchronization access." :
    state.access === "unclaimed" ? "This device’s vocabulary is unlinked. Automatic synchronization is paused until the device and account can be linked with approval." :
    state.access === "different-account" ? "Synchronization paused for this account. Sign in with the account linked to this device’s vocabulary." :
    !navigator.onLine ? "Offline. Synchronization will resume when the connection returns." :
    !dictionarySyncConnected() ? "The dictionary connection is unavailable. Pending jobs stay in this browser." :
    state.manual && !state.selected ? "Queue processing is paused. Select the words to process." : "";
  status.textContent = blocked;
  $("#settings-dictionary-summary").textContent = blocked ? "Synchronization is paused." : "Synchronization is available.";
  $("#settingsDictionaryPending").textContent = `${state.jobs.length} pending`;
  if (message !== undefined) $("#dictionaryQueueFeedback").textContent = message;

  const counts = $("#dictionaryQueueCounts");
  counts.replaceChildren();
  if (dictionaryAccountRelease) {
    const pending = Object.assign(document.createElement("li"), {
      textContent: `${state.jobs.length} pending · ${db.dictionarySyncOwner ? "linked to an account" : "unlinked"}`,
    });
    counts.append(pending);
  }
  const groups = state.manual ?
    [[["lookup"], "Lookups"], [["new"], "New submissions"], [["historical"], "Older bulk jobs"]] :
    [[["lookup"], "Lookups"], [["new", "historical"], "Submissions"]];
  for (const [modes, label] of groups) {
    const jobs = state.jobs.filter(job => modes.includes(job.mode));
    const count = name => jobs.filter(job => job.state === name).length;
    const row = document.createElement("li");
    row.textContent = `${label}: ${count("waiting")} waiting · ${count("retrying")} retrying · ${count("held")} held`;
    counts.append(row);
  }
  $("#dictionarySynchronized").textContent =
    `${state.linked} linked · ${state.submitted} pending verification · ${state.approved} approved or resolved · ${state.lookupMisses} lookups with no match`;
  if (state.manual) renderDeviceQueue(state);

  const list = $("#dictionaryQueueDetails");
  list.replaceChildren();
  for (const job of state.jobs.filter(job => !state.manual && (job.reason || job.canRetry))) {
    const item = document.createElement("li");
    const kind = job.mode === "lookup" ? "Lookup" : "Submission";
    item.textContent = `${kind} · ${job.hanzi || "Saved word"} · ${job.reason || "Ready to retry."}`;
    if (job.state === "retrying") {
      item.append(` Failed attempts: ${job.attempts}.`);
      if (Number.isFinite(job.nextAt) && job.nextAt > Date.now())
        item.append(` Next retry after ${new Date(job.nextAt).toLocaleString()}.`);
    }
    if (job.canRetry) {
      const retry = Object.assign(document.createElement("button"), { type: "button", textContent: "Retry" });
      retry.onclick = () => {
        try {
          dictionarySubmission.retry(job.localId);
          updateDictionaryQueueStatus("Retry scheduled.");
        } catch {
          updateDictionaryQueueStatus("Unable to retry. Check this account, the connection, and device storage before trying again.");
        }
      };
      item.append(" ", retry);
    }
    list.append(item);
  }
  renderDictionaryDecisions();
}

async function verifyDictionaryDeviceAccount() {
  const id = dictionaryAuth?.account()?.id;
  const result = await dictionaryAuth?.membership();
  if (!id || dictionaryAuth.account()?.id !== id || result?.membership !== "enrolled")
    throw Error("An unchanged signed-in account with active Mandarin membership is required.");
}

function renderDeviceQueue(state) {
  const panel = $("#dictionaryDeviceQueue");
  panel.hidden = false;
  const account = dictionaryAuth?.account();
  $("#dictionaryDeviceOwner").textContent = state.access === "different-account" ?
    "This browser is linked to another account." :
    (account ? `Signed in as ${account.email || "your Mandarin account"}. ` : "") +
    (db.dictionarySyncOwner ? "This browser already has a linked account." : "This browser is unlinked.");
  const claim = $("#linkDictionaryDevice");
  claim.hidden = !dictionaryHostedQueueEnabled || state.access !== "unclaimed";
  claim.onclick = async () => {
    if (!window.confirm("Link vocabulary in this browser to the signed-in account? This does not process the queue.")) return;
    const snapshot = db;
    claim.disabled = true;
    try {
      await verifyDictionaryDeviceAccount();
      if (!claim.isConnected || document.hidden || db !== snapshot)
        throw Error("The browser or saved data changed. Review the queue again.");
      dictionarySubmission.claim();
      updateDictionaryQueueStatus("Browser linked. The queue is still paused.");
    } catch (error) { updateDictionaryQueueStatus(error.message); }
    finally { claim.disabled = false; }
  };
  const receiptState = state.receipts.reduce((counts, item) => ({ ...counts, [item.status]: (counts[item.status] || 0) + 1 }), {});
  $("#dictionaryDeviceReceipts").textContent =
    `Receipts awaiting a decision: ${state.receipts.length}. ${receiptState["original-source"] || 0} require the original source, ${receiptState["different-account"] || 0} have a different owner and ${receiptState.unverified || 0} could not be verified.`;
  const receiptList = $("#dictionaryDeviceReceiptList");
  const receiptLabels = { "original-source":"Check the original source", "different-account":"Linked to another account",
    "sign-in-required":"Sign in to check ownership", unverified:"Receipt could not be verified", "awaiting-decision":"Pending verification" };
  receiptList.replaceChildren(...state.receipts.map(item => Object.assign(document.createElement("li"), {
    textContent: `${item.hanzi} · ${receiptLabels[item.status]}`,
  })));
  const list = $("#dictionaryDeviceJobs");
  const previous = new Map([...list.querySelectorAll("input:checked")].map(input => [input.value, input.dataset.key]));
  const focus = list.contains(document.activeElement) ? document.activeElement.value : null;
  list.replaceChildren();
  const process = $("#processDictionarySelection");
  process.hidden = !dictionaryHostedQueueEnabled;
  const updateProcess = () => { process.disabled = !list.querySelector("input:checked"); };
  for (const job of state.jobs) {
    const item = document.createElement("li");
    const label = document.createElement("label");
    if (dictionaryHostedQueueEnabled && job.canSelect) {
      const box = Object.assign(document.createElement("input"), { type:"checkbox", value:job.localId,
        checked:previous.get(job.localId) === job.selectionKey });
      box.dataset.key = job.selectionKey;
      box.onchange = () => {
        if (list.querySelectorAll("input:checked").length > state.selectionLimit) {
          box.checked = false;
          $("#dictionaryQueueFeedback").textContent = `Select up to ${state.selectionLimit} words at a time.`;
        }
        updateProcess();
      };
      label.append(box, " ");
      if (focus === job.localId) queueMicrotask(() => box.isConnected && box.focus());
    }
    const mode = { lookup:"Lookup", new:"New submission", historical:"Older bulk job" }[job.mode] || "Older job";
    label.append([job.hanzi || "Saved word", job.pinyin, job.meaning, mode, job.reason || job.state].filter(Boolean).join(" · "));
    item.append(label);
    list.append(item);
  }
  updateProcess();
  $("#pauseDictionarySelection").hidden = !state.selected && !state.running;
  $("#pauseDictionarySelection").onclick = () => {
    dictionarySubmission.pause();
    updateDictionaryQueueStatus("Processing paused. A request already sent may still be acknowledged.");
  };
  process.onclick = async () => {
    const selection = [...list.querySelectorAll("input:checked")].map(box => ({localId:box.value,key:box.dataset.key}));
    if (!selection.length || !window.confirm(`Process only these ${selection.length} selected vocabulary jobs?`)) return;
    const snapshot = db;
    process.disabled = true;
    try {
      await verifyDictionaryDeviceAccount();
      if (!process.isConnected || document.hidden || db !== snapshot)
        throw Error("The browser or saved data changed. Review the selection again.");
      dictionarySubmission.approveSelection(selection);
      updateDictionaryQueueStatus("Only the selected vocabulary jobs can be processed.");
    } catch (error) { updateDictionaryQueueStatus(error.message); }
    finally { updateProcess(); }
  };
}

function renderDictionaryDecisions() {
  const list = $("#dictionaryDecisions");
  if (!list) return;
  const labels = {pending:"Pending verification",approved:"Approved",corrected:"Corrected",merged:"Linked to dictionary",rejected:"Rejected · practice suspended"};
  list.replaceChildren();
  for (const entry of db.entries.filter(row => labels[row.dictionaryResolution?.status])) {
    const decision = entry.dictionaryResolution;
    if (decision.status === "pending" && !entry.dictionarySubmissionId) continue;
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
      edit.onclick = () => { closeSettings(); openDictionaryEntry(entry.id); };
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


function refreshSettingsAccount(force = false) {
  const account = $("#dictionaryAccount");
  if (!account) return;
  if (!dictionaryAuth) {
    account.textContent = "Account sign-in is unavailable on this version.";
    return;
  }
  const { notice, storageWarning, recovering, remembered, canRemember } = dictionaryAuth.state();
  const signedIn = dictionaryAuth.account();
  $("#settings-account-label").textContent = signedIn ? "My account" : "Sign in";
  $("#settings-account-summary").textContent = signedIn ? "Manage your signed-in account" : "Manage your Mandarin account";
  const message = [recoveryCallbackPending ? "Verifying reset link…" : notice,
    storageWarning ? "Session storage is unavailable. Sign-in changes may not persist on reload." : ""]
    .filter(Boolean).join(" ");
  const view = JSON.stringify([signedIn?.id, signedIn?.email, recovering, recoveryCallbackPending, remembered, canRemember]);
  if (!force && renderedAccountView === view) {
    // Keep ongoing input and local feedback when only a session notice changes.
    const status = $("#dictionaryAccountStatus");
    if (status.dataset.authNotice !== message) {
      status.textContent = message;
      status.dataset.authNotice = message;
    }
    return;
  }
  renderedAccountView = view;
  const focused = account.contains(document.activeElement);
  const accountStatus = Object.assign(document.createElement("p"), { id: "dictionaryAccountStatus", textContent: message });
  accountStatus.setAttribute("role", "status");
  accountStatus.dataset.authNotice = message;
  const deviceInfo = Object.assign(document.createElement("p"), {
    textContent: "Learning data stays in this browser. Signing in or switching accounts keeps the same local learning data.",
  });
  account.replaceChildren(deviceInfo, accountStatus);
  if (recoveryCallbackPending) return;
  if (recovering) {
    account.append(Object.assign(document.createElement("p"), { textContent: "Choose a new password for this shared sign-in." }));
  } else if (signedIn) {
    const name = Object.assign(document.createElement("p"), { textContent: `Signed in${signedIn.email ? " as " + signedIn.email : ""}.` });
    const logout = Object.assign(document.createElement("button"), { type: "button", textContent: "Sign out" });
    logout.onclick = () => { void dictionaryAuth.signOut(); };
    account.append(name, logout);
    if (remembered) {
      const forget = Object.assign(document.createElement("button"), { type: "button", textContent: "Stop remembering this device" });
      forget.onclick = () => { void dictionaryAuth.forgetDevice(); };
      account.append(forget);
    }
  } else {
    if (canRemember) account.insertAdjacentHTML("beforeend",
      '<label class="dictionary-remember"><input type="checkbox" id="dictionaryRemember"> Keep me signed in on this device</label>');
    if (dictionaryAccountRelease && dictionaryGoogleEnabled) account.insertAdjacentHTML("beforeend",
      '<button class="dictionary-google" type="button" aria-label="Sign in with Google"><img src="./design-references/google-sign-in.png" alt=""></button><p class="dictionary-email-alternative">Or use email and password</p>');
    account.insertAdjacentHTML("beforeend", `<form id="dictionarySignIn">
      <label>Email <input type="email" name="email" autocomplete="username" required></label>
      <label>Password <input type="password" name="password" autocomplete="current-password" required></label>
      <button class="primary" type="submit">Sign in</button><p role="status"></p>
    </form>`);
    const form = account.querySelector("form");
    const remember = account.querySelector("#dictionaryRemember");
    const google = account.querySelector(".dictionary-google");
    if (google) google.onclick = async () => {
      form.querySelector("[role=status]").textContent = "";
      google.disabled = form.querySelector("button").disabled = true;
      accountStatus.textContent = "Opening Google sign-in…";
      try { location.assign(await dictionaryAuth.googleSignIn(Boolean(remember?.checked))); }
      catch (error) {
        accountStatus.textContent = error.message;
        google.disabled = form.querySelector("button").disabled = false;
      }
    };
    form.onsubmit = async event => {
      event.preventDefault();
      const button = form.querySelector("button");
      const feedback = form.querySelector("[role='status']");
      const { email, password } = form.elements;
      if (button.disabled) return;
      accountStatus.textContent = "";
      account.querySelector("#dictionaryRecoveryEmailForm [role=status]")?.replaceChildren();
      button.disabled = true;
      if (google) google.disabled = true;
      feedback.textContent = "Signing in…";
      try {
        await dictionaryAuth.signIn(email.value.trim(), password.value, Boolean(remember?.checked));
      } catch (error) { feedback.textContent = error.message; }
      finally { password.value = ""; button.disabled = false; if (google) google.disabled = false; }
    };
  }
  renderDictionaryEnrollment(account, recovering, account.querySelector("#dictionaryRemember"));
  if (focused && activeSettingsSection === "account") $("#settings-account-button").focus();
}

function setDictionaryControls() {
  const scan = $("#scanDictionary");
  if (!scan) return;
  const refresh = $("#refreshDictionaryDecisions");
  const backup = $("#scanDictionaryBackup");
  const blocked = !dictionarySyncConnected() || dictionarySubmission.access() !== "ready" || Boolean(storageLoadError);
  scan.disabled = blocked;
  refresh.disabled = Boolean(refresh.dataset.refreshing) || !dictionarySubmission.canRefreshStatuses();
  backup.style.display = blocked || dictionaryAccountRelease ? "none" : "";
  scan.hidden = Boolean(dictionaryAccountRelease);
  refresh.hidden = !localDictionarySync && !dictionaryAccountRelease && !dictionaryHostedQueueEnabled;
}

function renderDictionarySynchronization(container) {
  const section = document.createElement("section");
  section.innerHTML = `<p id="dictionaryQueueStatus" role="status"></p>
    <ul id="dictionaryQueueCounts"></ul>
    <p id="dictionarySynchronized"></p>
    <ul id="dictionaryQueueDetails"></ul>
    <section id="dictionaryDeviceQueue" hidden>
      <p id="dictionaryDeviceOwner"></p>
      <button type="button" id="linkDictionaryDevice" hidden>Link this browser</button>
      <details><summary>Preview vocabulary queue</summary>
        <p id="dictionaryDeviceReceipts"></p><ul id="dictionaryDeviceReceiptList"></ul><ul id="dictionaryDeviceJobs"></ul>
        <button type="button" id="processDictionarySelection" disabled>Process selected vocabulary</button>
      </details>
      <button type="button" id="pauseDictionarySelection" hidden>Pause processing</button>
    </section>
    <p id="dictionaryQueueFeedback" role="status"></p>
    <p id="dictionaryBuild" class="muted"></p>
    <button type="button" id="refreshDictionaryDecisions">Refresh submission decisions</button>
    <ul id="dictionaryDecisions"></ul>
    <button type="button" id="scanDictionary">Scan personal vocabulary</button>
    <label id="scanDictionaryBackup">Or dry-run a personal backup <input type="file" accept=".json,application/json"></label>
    <p id="dictionaryScanStatus" role="status"></p>
    <div id="dictionaryScanResults"></div>`;
  container.append(section);
  const authBuild = typeof DictionaryAuth === "undefined" ? "auth unavailable" : DictionaryAuth.build || "auth unknown";
  section.querySelector("#dictionaryBuild").textContent =
    `Sync build: ${dictionarySettingsBuild} / ${DictionarySubmission.build || "queue unknown"} / ${authBuild}`;
  updateDictionaryQueueStatus();
  const scan = section.querySelector("#scanDictionary");
  const backup = section.querySelector("#scanDictionaryBackup input");
  const status = section.querySelector("#dictionaryScanStatus");
  const refreshDecisions = section.querySelector("#refreshDictionaryDecisions");
  const resultsBox = section.querySelector("#dictionaryScanResults");
  const currentWord = id => DictionarySubmission.candidate(db.entries.find(entry => entry.id === id));
  const unchanged = result => DictionarySubmission.signature(currentWord(result.localId)) === DictionarySubmission.signature(result.word);
  setDictionaryControls();
  refreshDecisions.onclick = async () => {
    if (refreshDecisions.disabled) return;
    refreshDecisions.dataset.refreshing = "true";
    refreshDecisions.disabled = true;
    updateDictionaryQueueStatus("Checking submission decisions…");
    try {
      const count = await dictionarySubmission.refreshStatuses();
      updateDictionaryQueueStatus(count ? `${count} new vocabulary decisions.` : "No new decisions for receipts owned by this account.");
    }
    catch (error) { updateDictionaryQueueStatus(error.message); }
    finally { delete refreshDecisions.dataset.refreshing; setDictionaryControls(); }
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
          edit.onclick = () => { closeSettings(); openDictionaryEntry(result.localId); };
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
        if (parsed?.format !== "myCello-backup" || parsed.version !== 1) throw Error("Choose a personal Mandarin backup exported from Settings.");
        data = CaptureCore.validateDB(parsed.database);
      }
      const used = new Set(data.lessons.filter(lesson => !isIncludedLesson(lesson)).flatMap(lesson => lesson.items));
      const entries = data.entries.filter(entry => (entry.source !== "course" && entry.source !== "shared") ||
        used.has(entry.id) || data.reviews[entry.id] || entry.srsEligible === true);
      const preview = await dictionarySubmission.scan(entries);
      if (file) preview.historicalEnabled = false;
      else {
        const matches = preview.results.filter(result => result.status === "existing" && result.canonicalWord && unchanged(result));
        if (matches.length) {
          const next = JSON.parse(JSON.stringify(db));
          const targets = new Map(next.entries.map(entry => [entry.id, entry]));
          const linked = new Set();
          for (const match of matches) {
            const entry = targets.get(match.localId);
            if (!entry || DictionarySubmission.suspended(entry) || DictionarySubmission.verificationState(entry) === "pending") continue;
            DictionarySubmission.linkExisting(entry, match.id, match.canonicalWord);
            linked.add(entry.id);
          }
          if (linked.size) {
            next.dictionarySubmissions = DictionarySubmission.pending(next).filter(job => !linked.has(job.localId));
            captureCommit(next);
            updateDictionaryQueueStatus();
          }
        }
      }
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
