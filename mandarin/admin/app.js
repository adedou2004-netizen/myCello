"use strict";
const A = AdminCore,
  $ = (id) => document.getElementById(id),
  esc = (s) =>
    String(s ?? "").replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
let data,
  tag,
  inventory,
  page = "words",
  selected = null,
  filter = "",
  hsk = "",
  dashboardView = "catalog",
  detailView = "details",
  selectedCard = null,
  dictionaryRefreshing = false,
  bulkOpen = false,
  query = "",
  checked = new Set(),
  previewResults = new Map(),
  previewURL = null,
  wordPage = 0, studioStep = 0, reportPage = 0;
function pageSize() { return 5; }
function pager(id, index, count, change) {
  const el = $(id);
  el.innerHTML = `<button type="button" data-prev ${index === 0 ? "disabled" : ""}>← Previous</button><span>Page ${index + 1} of ${count}</span><button type="button" data-next ${index + 1 >= count ? "disabled" : ""}>Next →</button>`;
  el.querySelector("[data-prev]").onclick = () => change(index - 1);
  el.querySelector("[data-next]").onclick = () => change(index + 1);
}
function message(s, error = false) {
  $("message").textContent = s;
  $("message").className = error ? "error" : "";
  if ($("studioDialog").open) {
    $("studioMessage").textContent = s;
    $("studioMessage").classList.toggle("error", error);
  }
}
async function load() {
  const r = await fetch("/api/data");
  if (!r.ok) throw Error((await r.json()).error);
  data = A.validate(await r.json());
  inventory = A.cardInventory(data.objects);
  tag = r.headers.get("ETag");
  selected = data.entries[0]?.id;
  render();
  message(`${data.entries.length} words loaded · saved on this computer.`);
}
async function commit(next) {
  const r = await fetch("/api/data", {
      method: "PUT",
      headers: { "Content-Type": "application/json", "If-Match": tag },
      body: JSON.stringify(next),
    }),
    result = await r.json();
  if (!r.ok) throw Error(result.error);
  tag = result.etag;
  data = next;
  inventory = A.cardInventory(data.objects);
  message("Saved on this computer.");
}
const act = (fn) => async () => {
  try {
    await fn();
  } catch (e) {
    message(e.message, true);
  }
};
function download(text, name, type = "application/json") {
  const u = URL.createObjectURL(new Blob([text], { type })),
    a = document.createElement("a");
  a.href = u;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(u), 1000);
}
function cardsFor(id) {
  return data.cards.filter((c) => c.entry_id === id);
}
function cardStatus(id) {
  const cards = cardsFor(id);
  if (cards.some(pending)) return "Draft";
  if (cards.some(published)) return "Approved";
  if (cards.some(card => card.review_status === "pending" && card.local_review_note)) return "Changes Requested";
  if (cards.some((card) => card.review_status === "approved")) return "Approved";
  if (cards.some((card) => card.review_status === "rejected")) return "Rejected";
  return "Missing";
}
const previewKey = (card) => JSON.stringify([card.id, card.storage_bucket, card.vocabulary_card_path]);
function hasInventoryImage(id) {
  return cardsFor(id).some((card) => {
    const result = previewResults.get(previewKey(card));
    return card.review_status !== "rejected" &&
      (result === "available" || (result === undefined && A.cardImageAvailable(card, inventory)));
  });
}
function hasUnsavedWordChanges() {
  const controls = document.querySelectorAll("#wordForm input, #wordForm select, #wordForm textarea, #hint");
  return [...controls].some(control => {
    const saved = control.tagName === "SELECT"
      ? ([...control.options].find(option => option.defaultSelected) || control.options[0])?.value
      : control.defaultValue;
    return control.value !== (saved ?? "");
  });
}
async function refreshSharedDictionary() {
  if (dictionaryRefreshing) return;
  if (hasUnsavedWordChanges()) throw Error("Save the open word or hint before refreshing. Your edits are still open.");
  const startingTag = tag;
  dictionaryRefreshing = true;
  if ($("syncDictionary")) $("syncDictionary").disabled = true;
  try {
    const response = await fetch("/api/sync-dictionary", { method: "POST", headers: { "If-Match": startingTag } });
    const result = await response.json();
    if (response.status === 404 && result.error === "Not found.")
      throw Error("This admin server is out of date. Open the updated connected admin server.");
    if (!response.ok) throw Error(result.error);
    if (tag !== startingTag) throw Error("Another save completed while refreshing. Reload to see the latest saved data.");
    data = A.validate(result.data);
    inventory = A.cardInventory(data.objects);
    tag = result.etag;
    if (page === "words" && !hasUnsavedWordChanges()) words();
    message(`${result.sharedCount} shared words · ${result.added} added · ${result.updated} refreshed · ${result.retained} words with local edits kept.`);
  } finally {
    dictionaryRefreshing = false;
    if ($("syncDictionary")) $("syncDictionary").disabled = false;
  }
}
function setPage(p) {
  if (!data) return;
  page = p;
  render();
}
function render() {
  document
    .querySelectorAll("[data-page]")
    .forEach((b) => b.classList.toggle("active", b.dataset.page === page));
  $("heading").textContent = {
    words: "Local Administration",
    verification: "Vocabulary Verification",
    lessons: "Included Lessons",
    transfer: "Import / Export",
    settings: "Settings",
  }[page];
  $("intro").textContent =
    page === "words"
      ? "Manage vocabulary, pronunciation profiles, and card review in one place."
      : "";
  ({ words: words, verification: () => VocabularyVerification.render({ content: $("content"), escape: esc, message, refreshDictionary: refreshSharedDictionary }),
    lessons: IncludedLessons.render, transfer: transfer, settings: settings })[
    page
  ]();
}
const pending = (card) => card.review_status === "pending" && !card.is_shared && !card.local_review_note;
const published = (card) => card.review_status === "approved" && card.is_shared;
function reviewCards() {
  const match = dashboardView === "queue" ? pending : published;
  return data.cards.filter((card) => card.entry_id && match(card));
}
function statusBadge(entry) {
  const status = cardStatus(entry.id);
  if (status === "Draft") return '<span class="status pending">Card Pending</span>';
  if (status === "Changes Requested") return '<span class="status pending">Changes Requested</span>';
  if (status === "Missing") return '<span class="status missing">Missing Card</span>';
  if (entry.verification_status === "verified") return '<span class="status verified">Verified</span>';
  return `<span class="status">${status}</span>`;
}
function words() {
  const views = {
    catalog: "Vocabulary & Cards",
    profiles: "Pronunciation Profiles",
    queue: `Review Queue (${data.cards.filter(card => card.entry_id && pending(card)).length})`,
    published: `Published (${data.cards.filter(card => card.entry_id && published(card)).length})`,
  };
  $("content").innerHTML = `<nav class="dashboard-tabs" aria-label="Vocabulary dashboard">${Object.entries(views).map(([id, label]) => `<button data-view="${id}" aria-pressed="${id === dashboardView}" class="${id === dashboardView ? "active" : ""}">${label}</button>`).join("")}</nav><div id="dashboardBody"></div>`;
  $("content").querySelectorAll("[data-view]").forEach((button) => {
    button.onclick = () => {
      dashboardView = button.dataset.view;
      filter = query = hsk = "";
      wordPage = 0;
      selectedCard = null;
      words();
    };
  });
  if (dashboardView === "profiles") {
    $("dashboardBody").innerHTML = `<section class="panel"><h2>Pronunciation Profiles</h2>${profileForm()}</section>`;
    bindProfiles(words);
    return;
  }
  const reviewing = dashboardView !== "catalog";
  const reviewEntries = reviewing ? new Set(reviewCards().map(card => card.entry_id)) : null;
  const list = A.search(data.entries, query).filter(
    (e) => (!reviewEntries || reviewEntries.has(e.id)) &&
      (!hsk || (hsk === "none" ? !e.hsk_level : String(e.hsk_level) === hsk)) &&
      (!filter || (filter === "available" ? hasInventoryImage(e.id) :
        filter === "verified" ? e.verification_status === "verified" : cardStatus(e.id) === filter)),
  );
  const size = pageSize(), count = Math.max(1, Math.ceil(list.length / size));
  wordPage = Math.min(wordPage, count - 1);
  const visible = list.slice(wordPage * size, (wordPage + 1) * size);
  if (selected !== null && !list.some(entry => entry.id === selected)) {
    selected = list[0]?.id;
    selectedCard = null;
  }
  const options = (values, current) => values.map(([value, label]) => `<option value="${esc(value)}" ${value === current ? "selected" : ""}>${esc(label)}</option>`).join("");
  const levels = [...new Set(data.entries.map(entry => entry.hsk_level).filter(Boolean))].sort((a, b) => a - b);
  $("dashboardBody").innerHTML = `<div class="dashboard-grid">
    <section class="panel word-list" aria-labelledby="browserHeading">
      <h2 id="browserHeading">Vocabulary Browser</h2><p class="panel-description">Select a word to manage its details, pronunciation, and card.</p>
      <input id="search" type="search" aria-label="Search vocabulary" placeholder="Search Chinese, Pinyin, English or French…" value="${esc(query)}">
      <div class="filters">
        <label>HSK <select id="hskFilter">${options([["", "All"], ...levels.map(level => [String(level), level]), ["none", "Unassigned"]], hsk)}</select></label>
        <label>Status <select id="statusFilter">${options([["", "All"], ["verified", "Verified"], ["available", "Inventoried"], ["Approved", "Approved"], ["Draft", "Card pending"], ["Changes Requested", "Changes requested"], ["Rejected", "Rejected"], ["Missing", "Missing card"]], filter)}</select></label>
      </div>
      <div class="word-table"><table><thead><tr><th><input id="checkAll" type="checkbox" aria-label="Select visible words" ${visible.length && visible.every(entry => checked.has(entry.id)) ? "checked" : ""}></th><th>Hanzi</th><th>Pinyin</th><th>Meaning (EN)</th><th>Status</th></tr></thead><tbody>${visible.map(e => `<tr data-entry-row="${esc(e.id)}" class="${e.id === selected ? "selected" : ""}"><td><input type="checkbox" data-check="${esc(e.id)}" ${checked.has(e.id) ? "checked" : ""} aria-label="Select ${esc(e.hanzi)}"></td><td><button class="word" data-word="${esc(e.id)}" lang="zh-Hans">${esc(e.hanzi)}</button></td><td>${esc(A.displayPinyin(e.pinyin))}</td><td>${esc(e.meaning_en)}</td><td>${statusBadge(e)}</td></tr>`).join("")}</tbody></table>${list.length ? "" : "<p>No matching words.</p>"}</div>
      <small>${list.length ? wordPage * size + 1 : 0}–${Math.min((wordPage + 1) * size, list.length)} of ${list.length} words</small><div class="pager" id="wordPager"></div>
      <div class="browser-actions"><button id="addWord" class="primary">Add Word</button><details ${bulkOpen ? "open" : ""} id="vocabActions"><summary>Vocabulary actions</summary><div class="row"><span>${checked.size} selected</span><button id="syncCards">Synchronize with Supabase</button><button id="reconcileCards">Reconcile Vocabulary Cards</button><button id="bulkReview">Mark needs review</button><button id="bulkPrompt">Export card prompts</button><button id="bulkLesson">Create lesson</button><button id="bulkImport">Bulk import JSON</button><input type="file" accept="application/json,.json" id="bulkFile" hidden></div></details></div>
    </section><section class="panel" id="details"></section><section class="panel" id="linkedCards"></section>
    </div>`;
  $("vocabActions").ontoggle = event => { bulkOpen = event.target.open; };
  const syncDictionary = document.createElement("button");
  syncDictionary.id = "syncDictionary";
  syncDictionary.textContent = "Refresh shared dictionary";
  syncDictionary.disabled = dictionaryRefreshing;
  syncDictionary.onclick = act(refreshSharedDictionary);
  $("addWord").after(" ", syncDictionary);
  pager("wordPager", wordPage, count, i => { wordPage = i; words(); });
  $("search").oninput = (e) => {
    const position = e.target.selectionStart;
    query = e.target.value;
    wordPage = 0;
    words();
    $("search").focus();
    $("search").setSelectionRange(position, position);
  };
  $("statusFilter").onchange = (event) => { filter = event.target.value; wordPage = 0; words(); $("statusFilter").focus(); };
  $("hskFilter").onchange = (event) => { hsk = event.target.value; wordPage = 0; words(); $("hskFilter").focus(); };
  function selectWord(id) {
    selected = id;
    selectedCard = null;
    detailView = "details";
    words();
  }
  document.querySelectorAll("[data-entry-row]").forEach(row => { row.onclick = event => { if (!event.target.closest("input,button")) selectWord(row.dataset.entryRow); }; });
  document.querySelectorAll("[data-word]").forEach(
    (b) =>
      (b.onclick = () => selectWord(b.dataset.word)),
  );
  document.querySelectorAll("[data-check]").forEach(
    (b) =>
      (b.onchange = () => {
        b.checked
          ? checked.add(b.dataset.check)
          : checked.delete(b.dataset.check);
        words();
      }),
  );
  $("checkAll").onchange = (e) => {
    visible.forEach((x) =>
      e.target.checked ? checked.add(x.id) : checked.delete(x.id),
    );
    words();
  };
  $("addWord").onclick = () => {
    dashboardView = "catalog";
    selectWord(null);
    $("wordForm").elements.hanzi.focus();
  };
  $("syncCards").onclick = act(async () => {
    $("syncCards").disabled = true;
    try {
      const response = await fetch("/api/sync-cards",{method:"POST"}), result = await response.json();
      if (!response.ok) throw Error(result.error);
      data = A.validate(result.data); inventory = A.cardInventory(data.objects); tag = result.etag; words();
      message(`${result.objects} images found · ${result.changed} links updated · ${result.report.filter(r=>r.status!=="linked").length} items need review.`);
    } finally { if ($("syncCards")) $("syncCards").disabled = false; }
  });

  $("reconcileCards").onclick = act(async () => {
    const report = A.reconcile(data);
    const dialog = document.createElement("dialog");
    dialog.style.cssText = "width:min(1100px,90vw);max-height:85vh;overflow:auto;padding:24px";
    const rows = report.filter(r => r.status !== "linked");
    dialog.innerHTML = `<h2>Reconcile vocabulary cards</h2><p>${report.length} inventory results · ${report.length-rows.length} linked · ${rows.length} need attention.</p><p>Review proposed associations before saving. Existing approval statuses are preserved; new records are drafts. Changes are saved locally.</p><div class="row"><button data-save class="primary">Save selected associations</button><button data-close>Close</button></div><table><thead><tr><th>File / status</th><th>Vocabulary entry</th><th>Apply</th></tr></thead><tbody>${rows.map((r,i)=>`<tr><td>${esc(r.bucket+"/"+r.path)}<br><small>${esc(r.status)}</small>${r.cardId && r.status!=="file missing"?`<br><a href="/api/card-image?id=${encodeURIComponent(r.cardId)}" target="_blank" rel="noopener">Preview image</a>`:""}</td><td>${r.status==="file missing"?"Locate missing file in storage":`<select data-entry="${i}"><option value="">Choose word…</option>${data.entries.map(e=>`<option value="${esc(e.id)}" ${e.id===r.entryId?"selected":""}>${esc(e.hanzi+" · "+A.displayPinyin(e.pinyin)+" · "+e.meaning_en)}</option>`).join("")}</select>`}</td><td>${r.status==="file missing"?"":`<input type="checkbox" data-apply="${i}" aria-label="Apply association" ${["match available","path mismatch"].includes(r.status)?"checked":""}>`}</td></tr>`).join("")}</tbody></table>`;
    document.body.append(dialog);
    dialog.addEventListener("close",()=>dialog.remove(),{once:true});
    dialog.querySelector("[data-close]").onclick=()=>dialog.close();
    dialog.querySelector("[data-save]").onclick=act(async()=>{
      const next=structuredClone(data);
      let changed=0;
      for(const check of dialog.querySelectorAll("[data-apply]:checked")){
        const i=Number(check.dataset.apply), row=rows[i];
        const entry=next.entries.find(e=>e.id===dialog.querySelector('[data-entry="'+i+'"]').value);
        if(!entry) throw Error("Select a vocabulary entry for "+row.path);
        const owners=next.cards.filter(c=>c.storage_bucket===row.bucket&&c.vocabulary_card_path===row.path);
        const card=next.cards.find(c=>c.id===row.cardId)|| (owners.length===1?owners[0]:null);
        if(owners.length>1 || (owners.length && card!==owners[0])) throw Error("Conflicting card records: "+row.path);
        if(card){
          if(card.entry_id && card.entry_id!==entry.id) throw Error("Existing association cannot be reassigned here: "+row.path);
          if(card.subject_text && card.subject_text!==entry.hanzi) throw Error("Character conflicts with existing card: "+row.path);
          card.entry_id=entry.id;
          card.storage_bucket=row.bucket;
          card.vocabulary_card_path=row.path;
        } else {
          next.cards.push({id:crypto.randomUUID(),entry_id:entry.id,subject_text:entry.hanzi,pinyin:entry.pinyin,sense:row.sense||entry.meaning_en,storage_bucket:row.bucket,vocabulary_card_path:row.path,review_status:"pending",is_shared:false});
        }
        changed++;
      }
      await commit(next);
      dialog.close(); words(); message(changed+" local card associations saved. Approval statuses preserved.");
    });
    dialog.showModal();
  });
  $("bulkReview").onclick = act(async () => {
    if (!checked.size) throw Error("Select words first.");
    const n = structuredClone(data);
    n.entries
      .filter((e) => checked.has(e.id))
      .forEach((e) => (e.verification_status = "needs_review"));
    await commit(n);
    words();
  });
  $("bulkPrompt").onclick = act(async () => {
    if (!checked.size) throw Error("Select words first.");

    download(
      (await Promise.all([...checked].map(completeCardRequest))).join("\n\n---\n\n"),
      "vocabulary_card_prompts.md",
      "text/markdown",
    );
  });
  $("bulkLesson").onclick = act(async () => {
    if (!checked.size) throw Error("Select words first.");
    const title = prompt("Lesson title (for example Le Petit Prince 1)");
    if (!title?.trim()) return;
    const n = structuredClone(data);
    n.lessons ??= [];
    n.lessons.push({
      id: crypto.randomUUID(),
      title: title.trim(),
      kind: "book",
      items: [...checked],
    });
    await commit(n);
    message(
      "Lesson saved locally. Export the learning bundle to transfer it to the app.",
    );
  });
  $("bulkImport").onclick = () => $("bulkFile").click();
  $("bulkFile").onchange = act(async () => {
    const rows = JSON.parse(await $("bulkFile").files[0].text());
    if (!Array.isArray(rows) || !rows.length)
      throw Error("Import a JSON array of vocabulary records.");
    const n = structuredClone(data);
    for (const row of rows) {
      if (!A.norm(row.hanzi) || !A.norm(row.pinyin) || !A.norm(row.meaning_en))
        throw Error("Every row requires hanzi, pinyin and meaning_en.");
      A.numbered(row.pinyin);
      if (
        n.entries.some(
          (e) =>
            A.norm(e.hanzi) === A.norm(row.hanzi) &&
            A.pinyinKey(e.pinyin) === A.pinyinKey(row.pinyin) &&
            A.norm(e.meaning_en) === A.norm(row.meaning_en),
        )
      )
        continue;
      n.entries.push({
        id: crypto.randomUUID(),
        hanzi: A.norm(row.hanzi),
        pinyin: A.norm(row.pinyin),
        meaning_en: A.norm(row.meaning_en),
        entry_type: row.entry_type || "expression",
        verification_status: "unverified",
      });
    }
    await commit(n);
    words();
  });
  details(list);
}
async function rasterizePng(url) {
  const image = new Image();
  image.src = url;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  canvas.getContext("2d").drawImage(image, 0, 0);
  const png = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!png) throw Error("PNG conversion failed.");
  return png;
}

const pronunciationProfiles = {
  en: { label: "English", sounds: { q: "ch", x: "sh", zh: "j", c: "ts", u: "oo", v: "ü" } },
  fr: { label: "Français (QC)" },
  de: { label: "Deutsch", sounds: { q: "tsch", x: "sch", zh: "dsch", j: "dsch", sh: "sch", ch: "tsch", c: "z", v: "ü", e: "ö" } },
};
function profileForm() {
  const active = data.pronunciation_profile || "en";
  return `<fieldset class="profile-box"><legend>Pronunciation Profile</legend><div class="profile-options">${Object.entries(pronunciationProfiles).map(([id, profile]) => `<label><input type="radio" name="pronunciationProfile" value="${id}" ${id === active ? "checked" : ""}> ${profile.label}</label>`).join("")}</div><small>Generate an editable sound approximation using this local profile. Official pinyin stays the same.</small></fieldset>`;
}
function bindProfiles(onError) {
  document.querySelectorAll('[name="pronunciationProfile"]').forEach((radio) => {
    radio.onchange = async () => {
      try {
        const next = structuredClone(data);
        next.pronunciation_profile = radio.value;
        await commit(next);
      } catch (error) {
        onError();
        message(error.message, true);
      }
    };
  });
}
function generateHint(pinyin) {
  const syllables = A.numbered(pinyin).split("-");
  if (data.pronunciation_profile === "fr")
    return CaptureCore.defaultPronunciationHint({ pinyin: syllables.map(A.displayPinyin).join(" ") });
  const { sounds } = pronunciationProfiles[data.pronunciation_profile] || pronunciationProfiles.en;
  return syllables.map((part) => {
    const syllable = part.replace(/[1-5]$/, "");
    const [, onset, rest] = /^([zcs]h|[bpmfdtnlgkhjqxrzcsyw]?)(.*)$/.exec(syllable);
    const ending = rest === "u" && /^[jqxy]$/.test(onset) ? "v" : rest;
    return (sounds[onset] || onset) + (sounds[ending] || ending);
  }).join("-");
}
function details(list) {
  if (selected === undefined) {
    $("details").innerHTML = "<h2>Word Details</h2><p>Select a word to see its details.</p>";
    $("linkedCards").innerHTML = "<h2>Vocabulary Card Review</h2><p>Select a word to review its cards.</p>";
    return;
  }
  const e = data.entries.find((x) => x.id === selected) || {
    hanzi: "",
    pinyin: "",
    meaning_en: "",
    entry_type: "character",
  };
  const linked = selected ? (dashboardView === "catalog"
    ? cardsFor(selected).sort((a, b) => Number(pending(b)) - Number(pending(a)))
    : reviewCards().filter(card => card.entry_id === selected)) : [];
  const tabs = { details: "Details", components: "Components", examples: "Examples", lessons: "Lessons" };
  const components = data.components.filter(component => component.entry_id === selected);
  $("details").innerHTML =
    `<h2>${selected ? "Word Details" : "Add Word"}</h2>
    ${selected ? `<nav class="detail-tabs" aria-label="Word information">${Object.entries(tabs).map(([id, label]) => `<button data-detail="${id}" aria-pressed="${detailView === id}">${label}</button>`).join("")}</nav>
    <div class="word-summary">${e.illustration && /^data:image\/(png|jpeg|webp);base64,/.test(e.illustration) ? `<img src="${esc(e.illustration)}" alt="">` : ""}
      <div><div class="hanzi" lang="zh-Hans">${esc(e.hanzi)}</div>
        <div class="word-reading"><strong class="reading" lang="zh-Latn">${esc(A.displayPinyin(e.pinyin))}</strong>
          <button type="button" class="hear-word" data-play aria-label="Hear Mandarin" title="Hear Mandarin">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M11 5 6 9H3v6h3l5 4V5zM15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/></svg>
          </button>
        </div><p>${esc(e.meaning_en)}${e.meaning_fr ? ` <span>· ${esc(e.meaning_fr)}</span>` : ""}</p>
      </div>
      ${e.verification_status === "verified" ? '<span class="status verified">Verified</span>' : ""}
    </div>` : ""}
    <form id="wordForm" ${detailView !== "details" ? "hidden" : ""}>
      <div class="word-fields"><label>Type<select name="entry_type">${[...new Set(["character", "expression", "radical", "sentence", e.entry_type].filter(Boolean))].map(t => `<option ${e.entry_type === t ? "selected" : ""}>${esc(t)}</option>`).join("")}</select></label>
      <label>HSK<input name="hsk_level" type="number" min="1" value="${esc(e.hsk_level)}"></label>
      <label>Notes<textarea name="admin_notes">${esc(e.admin_notes)}</textarea></label></div>
      <details ${selected ? "" : "open"}><summary>${selected ? "Edit vocabulary and translations" : "Vocabulary and translations"}</summary>
        <div class="translation-fields"><label>Chinese<input name="hanzi" value="${esc(e.hanzi)}" required></label><label>Pinyin<input name="pinyin" value="${esc(e.pinyin)}" required></label><label>English<input name="meaning_en" value="${esc(e.meaning_en)}" required></label><label>French<input name="meaning_fr" value="${esc(e.meaning_fr)}"></label></div>
      </details><button class="primary">Save Word Locally</button>
    </form>
    ${selected && detailView === "details" ? `<section class="pronunciation"><h3>Pronunciation</h3><form id="hintForm"><label for="hint">Pronunciation hint</label><div class="hint-row"><input id="hint" value="${esc(e.pronunciation_hint)}"><button type="button" id="generateHint">Generate from profile</button></div><button>Save Hint</button></form>${profileForm()}</section>` : ""}
    ${detailView === "components" ? `<section><h3>Components</h3>${components.map(component => {
      const word = data.entries.find(entry => entry.id === component.component_entry_id);
      return `<p><strong lang="zh-Hans">${esc(word.hanzi)}</strong> · ${esc(A.displayPinyin(word.pinyin))} · ${esc(word.meaning_en)}<br>${esc([component.role, component.explanation_en].filter(Boolean).join(" · "))}</p>`;
    }).join("") || "<p>No components recorded.</p>"}</section>` : ""}
    ${detailView === "examples" ? `<section><h3>Example sentence</h3>${e.example?.hanzi ? `<p lang="zh-Hans">${esc(e.example.hanzi)}</p><p>${esc(A.displayPinyin(e.example.pinyin))}</p><p>${esc(e.example.meaning)}</p>` : "<p>No example recorded.</p>"}</section>` : ""}
    ${detailView === "lessons" ? '<section id="wordLessons" aria-label="Included lesson memberships"></section>' : ""}`;
  if ($("wordLessons")) IncludedLessons.forWord($("wordLessons"), e.id);
  $("details").querySelectorAll("[data-detail]").forEach(button => {
    button.onclick = () => { detailView = button.dataset.detail; details(list); $("details").querySelector('[aria-pressed="true"]').focus(); };
  });
  if ($("hintForm")) {
    bindProfiles(() => details(list));
    $("generateHint").onclick = act(() => { $("hint").value = generateHint(e.pinyin); $("hint").focus(); });
    $("hintForm").onsubmit = (event) => {
      event.preventDefault();
      act(async () => {
        const next = structuredClone(data);
        next.entries.find(entry => entry.id === e.id).pronunciation_hint = $("hint").value.trim();
        await commit(next);
      })();
    };
  }
  const playButton = $("details").querySelector("[data-play]");
  if (playButton) playButton.onclick = act(() => {
    if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) throw Error("Speech playback is unavailable in this browser.");
    const utterance = new SpeechSynthesisUtterance(e.hanzi);
    utterance.lang = "zh-CN";
    utterance.voice = speechSynthesis.getVoices().find(voice => /^zh[-_]CN$/i.test(voice.lang)) || null;
    utterance.onerror = event => { if (!["canceled", "interrupted"].includes(event.error)) message("Mandarin playback is unavailable on this device.", true); };
    speechSynthesis.cancel();
    speechSynthesis.speak(utterance);
  });
  $("linkedCards").innerHTML = `<h2>Vocabulary Card Review</h2><p class="panel-description">Review and approve the vocabulary card.</p>
    <div id="linkedChoice"></div><div id="reviewBadge"></div><p id="reviewVisibility"></p>
    <img id="linkedImage" class="linked-image" alt="Attached vocabulary card" hidden><p id="linkedStatus" role="status"></p>
    <div id="reviewActions"><button id="approveLinked" class="primary" hidden>Approve &amp; Publish</button><div class="decision-row"><button id="rejectLinked" hidden>Reject</button><button id="requestChanges" hidden>Request Changes</button></div></div>
    <section id="reviewInfo" hidden></section><div id="cardPager" class="pager" hidden></div>
    <div class="row"><button id="openStudio" ${selected ? "" : "disabled"}>Create / Edit Card</button><button id="chooseExisting" ${selected ? "" : "disabled"}>Choose existing card</button></div>`;
  let previewRequest = 0;
  async function showLinked(index) {
    const request = ++previewRequest;
    const card = linked[index], image = $("linkedImage"), status = $("linkedStatus");
    image.onload = image.onerror = null;
    image.hidden = true;
    image.removeAttribute("src");
    $("reviewActions").querySelectorAll("button").forEach(button => { button.hidden = true; });
    if (!card) { status.textContent = "No vocabulary card attached to this word."; return; }
    selectedCard = card.id;
    const shared = published(card);
    const cloud = Boolean(card.storage_bucket && card.vocabulary_card_path);
    const needsChanges = card.review_status === "pending" && Boolean(card.local_review_note);
    const label = needsChanges ? "Changes Requested" : shared ? "Published" :
      { pending: "Pending Review", approved: "Approved Locally", rejected: "Rejected" }[card.review_status] || "Card";
    $("reviewBadge").innerHTML = `<span class="status ${shared || card.review_status === "approved" ? "verified" : card.review_status === "rejected" ? "missing" : "pending"}">${label}</span>`;
    $("reviewVisibility").textContent = shared ? "Shared with authorized users." : "Private card · available for local review.";
    $("reviewInfo").hidden = false;
    $("reviewInfo").innerHTML = `<h3>Submission Info</h3><dl>
      <dt>Card file</dt><dd>${esc(card.vocabulary_card_path || "Local card")}</dd>
      <dt>Visibility</dt><dd>${shared ? "Shared" : "Private"}</dd>
      ${card.created_at ? `<dt>Submitted</dt><dd>${esc(card.created_at)}</dd>` : ""}
      ${card.local_review_note ? `<dt>Requested changes</dt><dd>${esc(card.local_review_note)}</dd>` : ""}
    </dl>`;
    const mutable = card.review_status === "pending" && !card.is_shared;
    const approve = $("approveLinked");
    approve.textContent = cloud ? "Approve & Publish" : "Approve Locally";
    approve.onclick = act(async () => {
      if (cloud) await approvePath(card.vocabulary_card_path, card.storage_bucket);
      else await saveReview(card.id, "approved");
    });
    const reject = $("rejectLinked");
    reject.hidden = !mutable;
    reject.onclick = act(() => saveReview(card.id, "rejected"));
    const requestChanges = $("requestChanges");
    requestChanges.hidden = !mutable;
    requestChanges.textContent = needsChanges ? "Return to Review Queue" : "Request Changes";
    requestChanges.onclick = act(async () => {
      const note = needsChanges ? "" : prompt("What changes are needed for this card?");
      if (!needsChanges && !note?.trim()) return;
      await saveReview(card.id, "pending", note.trim());
    });
    const sequence = dashboardView === "catalog" ? linked
      : reviewCards().filter(item => list.some(entry => entry.id === item.entry_id));
    if (sequence.length > 1) {
      $("cardPager").hidden = false;
      pager("cardPager", sequence.findIndex(item => item.id === card.id), sequence.length, (position) => {
        selected = sequence[position].entry_id;
        selectedCard = sequence[position].id;
        wordPage = Math.floor(list.findIndex(entry => entry.id === selected) / pageSize());
        words();
      });
    }
    const current = () => request === previewRequest && image.isConnected;
    const recordResult = (result, message) => {
      if (!current()) return;
      previewResults.set(previewKey(card), result);
      status.textContent = message;
    };
    status.textContent = "Loading image…";
    let objectUrl;
    try {
      let source = card.local_image || (card.local_svg && "data:image/svg+xml;charset=utf-8," + encodeURIComponent(card.local_svg));
      if (!source) {
        const response = await fetch("/api/card-image?id=" + encodeURIComponent(card.id));
        if (!response.ok) {
          const result = await response.json().catch(() => ({}));
          recordResult(response.status === 404 ? "missing" : "unavailable", result.error || "Image could not be retrieved.");
          return;
        }
        const bytes = await response.blob();
        if (!current()) return;
        source = objectUrl = URL.createObjectURL(bytes);
      }
      if (!current()) return;
      image.src = source;
      await image.decode();
      if (!current()) return;
      image.hidden = false;
      approve.hidden = !((mutable && !needsChanges) || (cloud && card.review_status === "approved" && !shared));
      recordResult("available", "");
    } catch {
      recordResult("unavailable", "Image could not be loaded.");
    } finally {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    }
  }
  async function saveReview(id, status, note = "") {
    const next = structuredClone(data);
    const card = next.cards.find(item => item.id === id);
    if (!card || card.review_status !== "pending" || card.is_shared) throw Error("This card is no longer pending review.");
    card.review_status = status;
    if (note) card.local_review_note = note;
    else delete card.local_review_note;
    await commit(next);
    words();
    message(note ? "Requested changes saved locally." :
      { approved: "Card approved locally.", rejected: "Card rejected locally.", pending: "Card returned to the review queue." }[status]);
  }
  $("linkedChoice").innerHTML = linked.length ? `<select id="linkedSelect" aria-label="Attached vocabulary cards">${linked.map((card,i) => `<option value="${i}">${esc(card.review_status + " · " + (card.vocabulary_card_path || "Local card"))}</option>`).join("")}</select>` : "";
  const cardIndex = Math.max(0, linked.findIndex(card => card.id === selectedCard));
  if ($("linkedSelect")) {
    $("linkedSelect").value = cardIndex;
    $("linkedSelect").hidden = linked.length === 1;
    $("linkedSelect").onchange = event => showLinked(+event.target.value);
  }

  async function approvePath(path, bucket) {
    if (detailView !== "details") {
      detailView = "details";
      $("wordForm").hidden = false;
    }
    const form=$("wordForm");
    if(!form.reportValidity())return;
    const values=Object.fromEntries(new FormData(form));
    A.numbered(values.pinyin);
    const entryId=selected;
    const response=await fetch("/api/approve-vocabulary-card",{method:"POST",headers:{"Content-Type":"application/json","If-Match":tag},body:JSON.stringify({entryId,path,bucket,values})});
    const result=await response.json();
    if(!response.ok)throw Error(result.error);
    data=A.validate(result.data); tag=result.etag; inventory=A.cardInventory(data.objects);
    selected=entryId; words(); message("Vocabulary entry and card saved · approved in Supabase.");
  }
  $("chooseExisting").onclick=act(async()=>{
    const response=await fetch("/api/vocabulary-card-gallery");
    const result=await response.json();
    if(!response.ok)throw Error(result.error);
    const dialog=document.createElement("dialog");
    dialog.style.cssText="width:min(1050px,92vw);max-height:85vh;overflow:auto;padding:20px";
    dialog.innerHTML='<h2>Choose vocabulary card</h2><p>For '+esc(e.hanzi+" · "+e.pinyin+" · "+e.meaning_en)+'</p><p>Choose an image, then explicitly approve it. Approval shares the card with the learning app.</p><div class="row"><input data-search placeholder="Search filenames or pinyin" aria-label="Search cards"><button data-close>Close</button></div><p data-count></p><div data-gallery style="display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:12px"></div>';
    const input=dialog.querySelector("[data-search]"), gallery=dialog.querySelector("[data-gallery]");
    const suggested=new Set(result.objects.filter(o=>A.cardFilenameMatches(o.name,e)).map(o=>o.name));
    const sorted=result.objects.slice().sort((a,b)=>Number(suggested.has(b.name))-Number(suggested.has(a.name))||a.name.localeCompare(b.name));
    function draw(){
      const q=input.value.trim().toLowerCase(), shown=sorted.filter(o=>!q||o.name.toLowerCase().includes(q));
      dialog.querySelector("[data-count]").textContent=shown.length+" images · suggested matches first";
      gallery.replaceChildren();
      for(const o of shown){
        const button=document.createElement("button");button.type="button";button.style.cssText="white-space:normal;display:flex;flex-direction:column;gap:6px;align-items:center;overflow-wrap:anywhere;padding:8px";
        const img=document.createElement("img");img.loading="lazy";img.alt=o.name;img.style.cssText="width:100%;height:150px;object-fit:contain";img.src="/api/vocabulary-card-preview?path="+encodeURIComponent(o.name);
        const label=document.createElement("span");label.textContent=(suggested.has(o.name)?"Suggested · ":"")+o.name;button.append(img,label);
        button.onclick = () => {
          dialog.close();
          ++previewRequest;
          const image = $("linkedImage"), approve = $("approveLinked");
          image.src = img.src;
          image.hidden = false;
          $("linkedStatus").textContent = "Selected: " + o.name + " · unsaved";
          $("reviewBadge").textContent = "Selected image";
          $("reviewVisibility").textContent = "Approve to attach and share this image.";
          $("reviewInfo").hidden = $("cardPager").hidden = $("rejectLinked").hidden = $("requestChanges").hidden = true;
          approve.textContent = "Approve & Publish";
          approve.hidden = false;
          approve.onclick = act(() => approvePath(o.name, o.bucket_id));
        };
        gallery.append(button);
      }
    }
    input.oninput=draw;dialog.querySelector("[data-close]").onclick=()=>dialog.close();dialog.addEventListener("close",()=>dialog.remove(),{once:true});
    document.body.append(dialog);draw();dialog.showModal();input.focus();
  });
  showLinked(cardIndex);
  $("wordForm").onsubmit = async (event) => {
    event.preventDefault();
    try {
      const values = Object.fromEntries(new FormData(event.target));
      A.numbered(values.pinyin);
      const n = structuredClone(data);
      let target = n.entries.find((x) => x.id === selected);
      if (!target) {
        target = { id: crypto.randomUUID(), verification_status: "unverified" };
        n.entries.push(target);
      } else if (
        target.hanzi !== values.hanzi ||
        target.pinyin !== values.pinyin ||
        target.meaning_en !== values.meaning_en
      ) {
        target.verification_status = "needs_review";
        const r = n.research.find((x) => x.entry_id === target.id);
        if (r) r.verification_status = "needs_review";
      }
      Object.assign(target, values, {
        hsk_level: values.hsk_level ? +values.hsk_level : null,
      });
      await commit(n);
      selected = target.id;
      if (query && !A.search([target], query).length) query = "";
      if (hsk && String(target.hsk_level) !== hsk) hsk = "";
      if (dashboardView === "catalog") filter = "";
      words();
    } catch (e) {
      message(e.message, true);
    }
  };
  $("openStudio").onclick = () => {
    studioStep = 0;
    $("studioMessage").textContent = "";
    studio();
    $("studioDialog").showModal();
  };
}
let imagePromptTemplate;
async function completeCardRequest(id) {
  const word = data.entries.find(entry => entry.id === id);
  const research = data.research.find(row => row.entry_id === id);
  const components = data.components.filter(row => row.entry_id === id && row.verification_status === "verified").map(row => {
    const entry = data.entries.find(item => item.id === row.component_entry_id);
    return [entry.hanzi, A.displayPinyin(entry.pinyin), entry.meaning_en, row.role, row.explanation_en].filter(Boolean).join(" · ");
  });
  const fields = {
    hanzi: word.hanzi,
    pinyin: A.displayPinyin(word.pinyin),
    meaning_en: word.meaning_en,
    meaning_fr: word.meaning_fr,
    traditional: word.traditional_hanzi,
    components: components.join("; "),
    etymology: research?.verification_status === "verified" ? [
      research.verified_origin_en,
      ...(research.sources || []).map(source => typeof source === "string" ? source : JSON.stringify(source)),
    ].filter(Boolean).join(" · ") : "",
    mnemonic: word.mnemonic_type === "invented" ? word.mnemonic : "",
    example_sentence: [word.example?.hanzi, A.displayPinyin(word.example?.pinyin), word.example?.meaning].filter(Boolean).join(" · "),
  };
  imagePromptTemplate ||= fetch("/docs/design/vocabulary_card_image_prompt.md").then(response => {
    if (!response.ok) throw Error("The vocabulary card image prompt could not be loaded.");
    return response.text();
  }).catch(error => { imagePromptTemplate = undefined; throw error; });
  const template = await imagePromptTemplate;
  return template.replace(/^No specific vocabulary entry was supplied.*$/m, "Use this selected vocabulary entry.").replace(
    /\{\{(\w+)\}\}/g,
    (_, field) => fields[field] || "Unspecified",
  );
}
function studio() {
  const e = data.entries.find((x) => x.id === selected);
  if (!e) {
    $("studioContent").innerHTML = "<p>Select or add a word in the Vocabulary Browser first.</p>";
    return;
  }
  const r = data.research.find((x) => x.entry_id === e.id) || {},
    components = data.components.filter((c) => c.entry_id === e.id);
  $("studioContent").innerHTML =
    `<div class="split"><div><section class="panel"><h2>Word research</h2><div class="hanzi">${esc(e.hanzi)}</div><p>${esc(A.displayPinyin(e.pinyin))} · ${esc(e.meaning_en)}</p><p class="muted">Local dictionary · no AI service connected</p><form id="researchForm"><label>Verified history<textarea id="origin">${esc(r.verified_origin_en)}</textarea></label><label>Sources (at least two independent URLs, one per line)<textarea id="sources">${esc((r.sources || []).map((x) => (typeof x === "string" ? x : JSON.stringify(x))).join("\n"))}</textarea></label><label><input id="verified" type="checkbox" ${r.verification_status === "verified" ? "checked" : ""}> I have checked this history against these sources</label><label>Character formation type<input id="formationType" value="${esc(r.formation_type)}" placeholder="Pictograph, phonosemantic, etc."></label><label><input id="noComponents" type="checkbox" ${r.components_not_applicable ? "checked" : ""}> Component decomposition not applicable</label><h3>Components</h3>${components
      .map((c) => {
        const p = data.entries.find((x) => x.id === c.component_entry_id);
        return `<div class="component-row" data-component="${esc(c.id)}"><strong class="component">${esc(p?.hanzi)}</strong> ${esc(p?.pinyin)} · ${esc(p?.meaning_en)}<label>Role<select data-role>${["", "semantic", "phonetic", "both", "visual_mnemonic"].map((v) => `<option value="${v}" ${c.role === v ? "selected" : ""}>${v || "Unverified"}</option>`).join("")}</select></label><label>Explanation<textarea data-explanation>${esc(c.explanation_en)}</textarea></label><label><input data-verified type="checkbox" ${c.verification_status === "verified" ? "checked" : ""}> Component verified</label></div>`;
      })
      .join(
        "",
      )}<label>Add component from dictionary<select id="componentSelect"><option value="">Choose a component…</option>${data.entries
      .filter((x) => x.id !== selected)
      .map(
        (x) =>
          `<option value="${esc(x.id)}">${esc(x.hanzi + " · " + x.pinyin + " · " + x.meaning_en)}</option>`,
      )
      .join(
        "",
      )}</select></label><button type="button" id="addComponent">Add Component</button><h3>Memory trick</h3><label>Mnemonic type<select id="mnemonicType">${["","historical","component","invented"].map(v => `<option value="${v}" ${e.mnemonic_type === v ? "selected" : ""}>${v || "Choose type"}</option>`).join("")}</select></label><label>Concrete visual memory trick<textarea id="mnemonic">${esc(e.mnemonic)}</textarea></label><label>Example sentence<input id="exampleHanzi" value="${esc(e.example?.hanzi)}"></label><label>Example pinyin<input id="examplePinyin" value="${esc(e.example?.pinyin)}"></label><label>Example English translation<input id="exampleEnglish" value="${esc(e.example?.meaning)}"></label><label>English identifier for filename<input id="filenameMeaning" value="${esc(e.filenameMeaning || e.meaning_en.split(/[;,/]/)[0].trim())}"></label><label>Import illustration<input id="illustration" type="file" accept="image/png,image/jpeg,image/webp"></label><p class="muted">Use your existing art or a locally generated illustration. Importing keeps it local and does not approve it.</p><button class="primary">Save Research and Details</button></form></section><section class="panel" style="margin-top:20px"><h2>Generation requirements</h2><p>Portrait 2:3 (1024 × 1536), large Hanzi, verified history, two source URLs, a meaningful memory trick and an example sentence.</p><p id="promptStatus" class="warning">${esc(A.promptErrors(data, selected).join(" "))}</p><button id="researchPrompt">Export Research Request</button> <button id="prompt" ${A.promptErrors(data, selected).length ? "disabled" : ""}>Export Image Prompt</button></section></div><section class="panel"><h2>Card preview</h2><button id="generate" class="primary">Create Draft Card</button><p id="cardErrors" class="warning"></p><img id="preview" class="preview" alt="Generated vocabulary card draft" hidden><div class="actions"><button id="exportPNG" disabled>Export PNG</button><button id="approve" disabled>Approve Draft</button><button id="reject" disabled>Reject Draft</button></div><p>Drafts remain unapproved until you explicitly accept them.</p><h3>Existing card records</h3>${
      cardsFor(e.id)
        .map(
          (c) =>
            `<p>${esc(c.vocabulary_card_path)} · ${esc(c.review_status === "pending" ? "Draft" : c.review_status)} ${c.local_svg ? `<button data-draft="${esc(c.id)}">Open saved card</button>` : ""}</p>`,
        )
        .join("") || "<p>No card linked yet.</p>"
    }</section></div>`;
  async function saveResearch() {
    try {
      const n = structuredClone(data),
        word = n.entries.find((x) => x.id === selected);
      let research = n.research.find((x) => x.entry_id === selected);
      if (!research) {
        research = { id: crypto.randomUUID(), entry_id: selected };
        n.research.push(research);
      }
      Object.assign(research, {
        verified_origin_en: $("origin").value.trim(),
        formation_type: $("formationType").value.trim(),
        components_not_applicable: $("noComponents").checked,
        sources: $("sources")
          .value.split("\n")
          .map((x) => x.trim())
          .filter(Boolean),
        verification_status: $("verified").checked
          ? "verified"
          : "needs_review",
      });
      Object.assign(word, {
        mnemonic: $("mnemonic").value.trim(),
        mnemonic_type: $("mnemonicType").value,
        example: { hanzi: $("exampleHanzi").value.trim(), pinyin: $("examplePinyin").value.trim(), meaning: $("exampleEnglish").value.trim() },
        filenameMeaning: $("filenameMeaning").value.trim(),
      });
      for (const row of document.querySelectorAll("[data-component]")) {
        const c = n.components.find((x) => x.id === row.dataset.component);
        c.role = row.querySelector("[data-role]").value || null;
        c.explanation_en = row.querySelector("[data-explanation]").value;
        c.verification_status = row.querySelector("[data-verified]").checked
          ? "verified"
          : "needs_review";
      }
      const image = $("illustration").files[0];
      if (image) {
        if (image.size > 6 * 1024 * 1024)
          throw Error("Illustration must be under 6 MB.");
        word.illustration = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = reject;
          reader.readAsDataURL(image);
        });
      }
      await commit(n);
      return true;
    } catch (err) {
      message(err.message, true);
      return false;
    }
  }
  $("researchForm").onsubmit = async event => { event.preventDefault(); if (await saveResearch()) studio(); };
  $("addComponent").onclick = act(async () => {
    const id = $("componentSelect").value;
    if (!id) throw Error("Choose a component.");
    if (components.some((c) => c.component_entry_id === id))
      throw Error("Component already linked.");
    if (!(await saveResearch())) return;
    const n = structuredClone(data);
    n.components.push({
      id: crypto.randomUUID(),
      entry_id: selected,
      component_entry_id: id,
      position: components.length + 1,
      role: null,
      verification_status: "needs_review",
    });
    await commit(n);
    studio();
  });
  setupStudioSteps(saveResearch);
  const quick = document.createElement("section"); quick.className="panel"; quick.innerHTML = `<h2>Vocabulary card · ${esc(e.hanzi)} · ${esc(A.displayPinyin(e.pinyin))}</h2><p>${esc(e.meaning_en)}</p><div class="actions"><button id="quickPrompt" class="primary">Export AI card request</button><button id="quickImport">Import completed card</button><button id="advancedResearch">Advanced research</button></div><input id="completedCard" type="file" accept="image/png,image/webp,image/jpeg" hidden><p id="quickStatus"></p>`;
  const layout = $("studioContent").querySelector(".studio-layout"), nav = $("studioContent").querySelector(".step-nav");
  layout.hidden = nav.hidden = true; $("studioContent").prepend(quick);
  $("advancedResearch").onclick = () => { layout.hidden = nav.hidden = !layout.hidden; };
  $("quickPrompt").onclick = act(async () => download(await completeCardRequest(e.id), "vocabulary_card_request.md", "text/markdown"));
  $("quickImport").onclick = () => $("completedCard").click();
  $("completedCard").onchange = act(async () => {
    const file = $("completedCard").files[0]; if(!file) return;
    if(file.size > 6*1024*1024 || !["image/png","image/jpeg","image/webp"].includes(file.type)) throw Error("Choose a PNG, JPEG or WebP under 6 MB.");
    const entryId = e.id;
    const url = URL.createObjectURL(file);
    let png;
    try { png = await rasterizePng(url); }
    finally { URL.revokeObjectURL(url); }
    if (png.size > 6 * 1024 * 1024) throw Error("The converted PNG exceeds 6 MB.");
    const image = await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(png);});
    const n=structuredClone(data); const word=n.entries.find(x=>x.id===entryId); const sense=word.filenameMeaning || word.meaning_en.split(/[;,/]/)[0].trim();
    if (n.cards.some((card) => card.entry_id === entryId && card.local_image === image))
      throw Error("This image is already attached to the selected word.");
    const name=A.nextCardFilename(n,sense,word.pinyin);
    n.cards.push({id:crypto.randomUUID(),entry_id:entryId,subject_text:word.hanzi,pinyin:word.pinyin,sense,storage_bucket:null,vocabulary_card_path:name,review_status:"pending",is_shared:false,local_image:image});
    await commit(n);
    dashboardView = "catalog";
    selectedCard = n.cards.at(-1).id;
    $("studioDialog").close();
  });
  $("researchPrompt").onclick = act(() => download(A.researchPrompt(data, selected), "vocabulary_research_request.md", "text/markdown"));
  $("prompt").onclick = act(() =>
    download(
      A.prompt(data, selected),
      "vocabulary_card_prompt.md",
      "text/markdown",
    ),
  );
  let draft = null,
    svg = null;
  function showDraft(c) {
    draft = c;
    svg = c.local_svg;
    if (previewURL) URL.revokeObjectURL(previewURL);
    previewURL = URL.createObjectURL(
      new Blob([svg], { type: "image/svg+xml" }),
    );
    $("preview").src = previewURL;
    $("preview").hidden = false;
    $("cardErrors").textContent =
      c.review_status === "pending" ? "Draft · not approved." : c.review_status;
    for (const id of ["exportPNG", "approve", "reject"]) $(id).disabled = false;
  }
  document
    .querySelectorAll("[data-draft]")
    .forEach(
      (b) =>
        (b.onclick = () =>
          showDraft(data.cards.find((c) => c.id === b.dataset.draft))),
    );
  $("generate").onclick = act(async () => {
    const errors = A.cardErrors(data, selected);
    if (errors.length) {
      $("cardErrors").textContent = errors.join(" ");
      return;
    }
    svg = A.renderCard(data, selected);
    if (previewURL) URL.revokeObjectURL(previewURL);
    previewURL = URL.createObjectURL(
      new Blob([svg], { type: "image/svg+xml" }),
    );
    $("preview").src = previewURL;
    $("preview").hidden = false;
    $("cardErrors").textContent = "Draft · not approved.";
    draft = {
      id: crypto.randomUUID(),
      entry_id: selected,
      subject_text: e.hanzi,
      pinyin: e.pinyin,
      sense: e.filenameMeaning || e.meaning_en.split(/[;,/]/)[0].trim(),
      storage_bucket: null,
      vocabulary_card_path: A.nextCardFilename(data, e.filenameMeaning || e.meaning_en.split(/[;,/]/)[0].trim(), e.pinyin),
      review_status: "pending",
      is_shared: false,
      local_svg: svg,
    };
    const n = structuredClone(data);
    n.cards.push(draft);
    await commit(n);
    for (const id of ["exportPNG", "approve", "reject"]) $(id).disabled = false;
  });
  $("exportPNG").onclick = act(async () => {
    if (!draft) return;
    const blob = await rasterizePng(previewURL);
    const u = URL.createObjectURL(blob),
      a = document.createElement("a");
    a.href = u;
    a.download = /\.png$/.test(draft.vocabulary_card_path)
      ? draft.vocabulary_card_path
      : A.filename(e.filenameMeaning || e.meaning_en.split(/[;,/]/)[0].trim(), e.pinyin);
    a.click();
    setTimeout(() => URL.revokeObjectURL(u), 1000);
  });
  for (const [id, status] of [
    ["approve", "approved"],
    ["reject", "rejected"],
  ])
    $(id).onclick = act(async () => {
      if (!draft) return;
      const n = structuredClone(data),
        c = n.cards.find((c) => c.id === draft.id);
      c.review_status = status;
      await commit(n);
      $("cardErrors").textContent =
        status === "approved"
          ? "Approved by you · saved locally."
          : "Rejected by you · retained locally.";
    });
}
function setupStudioSteps(saveResearch) {
  const form = $("researchForm"), root = $("studioContent").firstElementChild;
  root.classList.add("studio-layout");
  const researchPanel = form.parentElement, generationPanel = researchPanel.nextElementSibling, previewPanel = root.lastElementChild;
  const steps = ["History & sources", "Components", "Memory trick", "Example & illustration", "Generate & review"];
  const groups = Array.from({length: 4}, () => { const div = document.createElement("div"); div.className = "studio-step"; return div; });
  let group = 0;
  for (const child of [...form.children]) {
    if (child.tagName === "H3" && child.textContent === "Components") group = 1;
    if (child.tagName === "H3" && child.textContent === "Memory trick") group = 2;
    if (child.querySelector("#exampleHanzi")) group = 3;
    groups[group].append(child);
  }
  groups.forEach(g => form.append(g));
  const nav = document.createElement("nav"); nav.className = "step-nav"; nav.innerHTML = `<div class="step-title"></div><div class="pager"><button type="button" id="stepBack">← Previous</button><button type="button" id="stepNext" class="primary">Save & Next →</button></div>`;
  $("studioContent").prepend(nav);
  function show() {
    groups.forEach((g,i) => g.hidden = i !== studioStep);
    researchPanel.hidden = studioStep === 4;
    generationPanel.hidden = previewPanel.hidden = studioStep !== 4;
    root.classList.toggle("review-step", studioStep === 4);
    nav.querySelector(".step-title").textContent = `Step ${studioStep + 1} of ${steps.length} · ${steps[studioStep]}`;
    $("stepBack").disabled = studioStep === 0;
    $("stepNext").hidden = studioStep === 4;
    if (studioStep === 4) { const errors = A.promptErrors(data, selected); $("promptStatus").textContent = errors.join(" "); $("prompt").disabled = !!errors.length; }
  }
  $("stepBack").onclick = act(async () => { if (studioStep < 4 && !(await saveResearch())) return; studioStep--; show(); });
  $("stepNext").onclick = act(async () => { if (!(await saveResearch())) return; studioStep++; show(); });
  show();
}
function transfer() {
  const report = A.reconcile(data), size = pageSize(), count = Math.max(1, Math.ceil(report.length / size));
  reportPage = Math.min(reportPage, count - 1);
  $("content").innerHTML =
    `<section class="panel"><h2>Backup and restore</h2><p>Includes vocabulary, research, components, card metadata, local illustrations, generated cards and administration lessons. Learning progress belongs to the learning app’s backup.</p><div class="row"><a href="/api/backup" download>Download Administration Backup</a><button id="learningExport">Export Learning Bundle</button><label>Restore administration backup<input id="restore" type="file" accept="application/json,.json"></label></div></section><section class="panel" style="margin-top:20px"><h2>Vocabulary card connections</h2><p>${report.length} inventory results. Matching never approves cards or renames images.</p><button id="match">Apply Unambiguous Matches Locally</button><button id="report">Download Connection Report</button><table><thead><tr><th>File</th><th>Word</th><th>Connection</th></tr></thead><tbody>${report.slice(reportPage * size, (reportPage + 1) * size).map((r) => `<tr><td>${esc(r.bucket + "/" + r.path)}</td><td>${esc(r.hanzi)}</td><td>${esc(r.status)}</td></tr>`).join("")}</tbody></table><div id="reportPager" class="pager"></div></section>`;
  pager("reportPager", reportPage, count, i => { reportPage = i; transfer(); });
  $("restore").onchange = act(async () => {
    const n = A.validate(JSON.parse(await $("restore").files[0].text()));
    if (
      !confirm(
        "Replace this computer’s administration data with this backup? The original backup will be retained.",
      )
    )
      return;
    await commit(n);
    selected = data.entries[0]?.id;
    checked.clear();
    render();
  });
  $("match").onclick = act(async () => {
    const result = A.applyMatches(data);
    await commit(result.next);
    transfer();
    message(
      `${result.changed} local card connections updated. Approval statuses preserved.`,
    );
  });
  $("report").onclick = () =>
    download(JSON.stringify(report, null, 2), "card_connections.json");
  $("learningExport").onclick = () => {
    const entries = data.entries.map((e) => ({
      id: e.id,
      simplified: e.hanzi,
      traditional: e.traditional_hanzi || "",
      pinyin: e.pinyin || "",
      meaning: e.meaning_en,
      meaning_fr: e.meaning_fr || "",
      type: e.entry_type,
      status: "new",
      source: "admin",
      srsEligible: false,
    }));
    const lessons = data.lessons || [];
    download(
      JSON.stringify(
        { format: "myCello-vocabulary-bundle", version: 1, entries, lessons },
        null,
        2,
      ),
      "myCello-learning-bundle.json",
    );
  };
}
function settings() {
  $("content").innerHTML =
    '<section class="panel"><h2>Local Administration</h2><p>The local administration file stores vocabulary, pronunciation profiles and hints, research, and card drafts.</p><p>Learning progress and SRS live in the learning app’s browser storage.</p><p>Run <code>npm run admin</code> for Supabase previews, synchronization and publishing. Run <code>npm run admin -- --offline</code> to work from the local snapshot and local card files.</p></section>';
}
$("help").onclick = () => $("helpDialog").showModal();
$("helpClose").onclick = () => $("helpDialog").close();
$("closeStudio").onclick = () => $("studioDialog").close();
$("studioDialog").onclose = () => {
  if (previewURL) URL.revokeObjectURL(previewURL);
  previewURL = null;
  $("studioContent").replaceChildren();
  words();
  $("openStudio")?.focus();
};
document
  .querySelectorAll("[data-page]")
  .forEach((b) => (b.onclick = () => setPage(b.dataset.page)));
load().catch((e) => message(e.message, true));
