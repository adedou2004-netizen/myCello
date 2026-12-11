"use strict";

const IncludedLessons = (() => {
  const endpoint = "/api/included-lesson";
  const sharedId = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
  let catalog = [], search = "", publication = "", editor = null;
  let loadVersion = 0;

  async function request(path, params, options) {
    const suffix = params ? "?" + new URLSearchParams(params) : "";
    const response = await fetch(endpoint + path + suffix, options);
    const result = await response.json();
    if (response.status === 404 && result.error === "Not found.")
      throw Error("Lesson retrieval failed (HTTP 404). This is an older admin server. Open the updated connected admin server.");
    if (!response.ok) throw Error(result.error || "The lesson request failed.");
    return result;
  }

  const status = lesson => lesson.published_at ? "Published" : "Unpublished";
  function cover(path, preview) {
    const src = preview || (path ? endpoint + "-cover?path=" + encodeURIComponent(path) : "");
    return `<span class="lesson-cover-slot">
      ${src ? `<img class="lesson-cover" src="${esc(src)}" alt="Lesson cover" loading="lazy">` : ""}
      <span class="muted" ${src ? "hidden" : ""}>No cover</span></span>`;
  }
  function watchCovers(panel) {
    for (const image of panel.querySelectorAll(".lesson-cover")) {
      image.addEventListener("error", () => {
        image.nextElementSibling.hidden = false;
        image.remove();
      }, { once: true });
    }
  }
  function clearCoverFile(draft) {
    if (draft.coverPreview) URL.revokeObjectURL(draft.coverPreview);
    draft.coverFile = draft.coverPreview = null;
  }

  async function forWord(panel, entryId) {
    if (!sharedId.test(entryId)) {
      panel.textContent = "This word exists only in the local dictionary. Included lessons use shared vocabulary.";
      return;
    }
    panel.innerHTML = '<p role="status">Loading included lessons…</p>';
    try {
      const [{ shared, memberships }, lessons] = await Promise.all([
        request("-memberships", { entryId }), request("s"),
      ]);
      if (!panel.isConnected) return;
      if (!shared) {
        panel.textContent = "This word exists only in the local dictionary. Included lessons use shared vocabulary.";
        return;
      }
      const byLesson = new Map(memberships.map(row => [row.lesson_id, row]));
      const connected = memberships.map(row => row.lesson).sort((a, b) =>
        a.sort_order - b.sort_order || a.title.localeCompare(b.title));
      const available = lessons.filter(lesson => !byLesson.has(lesson.id));
      panel.innerHTML = `<h3>Included lessons (${memberships.length})</h3>
        ${connected.length ? `<ul class="word-lesson-list">${connected.map(lesson => `<li>
          <button type="button" data-open-lesson="${esc(lesson.id)}">${esc(lesson.title)}</button>
          <span>Position ${byLesson.get(lesson.id).position} · ${status(lesson)}</span>
          <button type="button" data-remove-lesson="${esc(lesson.id)}" aria-label="Remove from ${esc(lesson.title)}">Remove</button>
        </li>`).join("")}</ul>` : "<p>This word belongs to no included lessons.</p>"}
        <form><label>Included lesson<select name="lessonId" required><option value="">Choose a lesson</option>
          ${available.map(lesson => `<option value="${esc(lesson.id)}">${esc(lesson.title)}</option>`).join("")}</select></label>
          <button class="primary" ${available.length ? "" : "disabled"}>Add to Included Lesson</button></form>
        <p data-feedback role="status"></p>`;
      const form = panel.querySelector("form");
      async function change(method, lessonId) {
        const buttons = [...panel.querySelectorAll("button:not(:disabled)")];
        for (const button of buttons) button.disabled = true;
        try {
          await request("-memberships", { lessonId, entryId }, { method });
          if (panel.isConnected) await forWord(panel, entryId);
        } catch (error) {
          panel.querySelector("[data-feedback]").textContent = error.message;
          for (const button of buttons) button.disabled = false;
        }
      }
      form.onsubmit = event => {
        event.preventDefault();
        void change("POST", form.elements.lessonId.value);
      };
      panel.querySelectorAll("[data-remove-lesson]").forEach(button => {
        button.onclick = () => change("DELETE", button.dataset.removeLesson);
      });
      panel.querySelectorAll("[data-open-lesson]").forEach(button => {
        button.onclick = () => open(button.dataset.openLesson);
      });
    } catch (error) {
      panel.querySelector("[role=status]").textContent = error.message;
    }
  }

  function render() {
    ++loadVersion;
    $("content").innerHTML = `<section class="panel"><h2>Shared lesson catalog</h2>
      <div class="row lesson-catalog-tools"><label>Search lesson titles<input type="search" id="lessonSearch" value="${esc(search)}"></label>
      <label>Publication<select id="lessonPublication"><option value="">All</option><option value="published">Published</option><option value="unpublished">Unpublished</option></select></label>
      <button id="newIncludedLesson" class="primary">New Lesson</button><button id="refreshIncludedLessons">Refresh</button></div>
      <p id="lessonCatalogStatus" role="status"></p><div class="lesson-table" id="lessonCatalog"></div></section>
      <section class="panel" id="lessonEditor" hidden></section>`;
    $("lessonPublication").value = publication;
    $("lessonSearch").oninput = event => { search = event.target.value; showCatalog(); };
    $("lessonPublication").onchange = event => { publication = event.target.value; showCatalog(); };
    $("newIncludedLesson").onclick = () => open(null);
    $("refreshIncludedLessons").onclick = refresh;
    showCatalog();
    drawEditor();
    void refresh();
  }

  function showCatalog() {
    const results = catalog.filter(lesson =>
      lesson.title.toLowerCase().includes(search.trim().toLowerCase()) &&
      (!publication || status(lesson).toLowerCase() === publication));
    $("lessonCatalog").innerHTML = `<p>${results.length} of ${catalog.length} lessons</p>
      <table><thead><tr><th>Title</th><th>Source</th><th>Words</th><th>Sort order</th><th>Status</th><th>Cover</th><th>Action</th></tr></thead>
      <tbody>${results.map(lesson => `<tr><td>${esc(lesson.title)}</td><td>${esc(lesson.source_label || "—")}</td><td>${lesson.word_count}</td>
        <td>${lesson.sort_order}</td><td>${status(lesson)}</td><td>${cover(lesson.lesson_cover_image_path)}</td><td>
        <button data-edit-lesson="${esc(lesson.id)}" aria-label="Edit ${esc(lesson.title)}">Edit</button></td></tr>`).join("")}</tbody></table>`;
    $("lessonCatalog").querySelectorAll("[data-edit-lesson]").forEach(button => {
      button.onclick = () => open(button.dataset.editLesson);
    });
    watchCovers($("lessonCatalog"));
  }

  async function refresh() {
    const feedback = $("lessonCatalogStatus");
    feedback.textContent = "Loading shared lessons…";
    try {
      const lessons = await request("s");
      if (!feedback.isConnected) return;
      catalog = lessons;
      showCatalog();
      feedback.textContent = "";
    } catch (error) {
      feedback.textContent = error.message;
    }
  }

  async function open(id) {
    if (editor?.saving) return;
    if (editor?.dirty && !confirm("Discard unsaved lesson edits?")) return;
    if (editor) clearCoverFile(editor);
    editor = null;
    if (page !== "lessons") setPage("lessons");
    const version = ++loadVersion;
    const panel = $("lessonEditor");
    panel.hidden = false;
    panel.innerHTML = '<p role="status">Loading lesson editor…</p>';
    try {
      const [lesson, vocabulary] = await Promise.all([
        id ? request("", { id }) : { id: null, newId: crypto.randomUUID(), title: "", source_label: "", sort_order: 0, members: [] },
        request("-vocabulary"),
      ]);
      if (!panel.isConnected || version !== loadVersion) return;
      editor = { lesson, vocabulary, fields: { ...lesson }, members: lesson.members.map(row => row.word),
        selection: new Set(), search: "", picker: false, dirty: false, saving: false };
      drawEditor();
      panel.scrollIntoView?.({ block: "start" });
      panel.querySelector('[name="title"]').focus();
    } catch (error) {
      if (version === loadVersion) panel.querySelector("[role=status]").textContent = error.message;
    }
  }

  function drawEditor() {
    const panel = $("lessonEditor");
    panel.hidden = !editor;
    if (!editor) { panel.replaceChildren(); return; }
    const draft = editor;
    const fields = draft.fields;
    panel.innerHTML = `<h2>${draft.lesson.id ? "Edit included lesson" : "New included lesson"}</h2>
      <form id="includedLessonForm"><div class="lesson-editor-fields">
        <label>Title<input name="title" value="${esc(fields.title)}" required maxlength="300"></label>
        <label>Source label<input name="source_label" value="${esc(fields.source_label)}" maxlength="300"></label>
        <label>Sort order<input name="sort_order" type="number" step="1" min="-2147483648" max="2147483647" value="${esc(fields.sort_order)}" required></label>
        <label>Cover image path<input name="lesson_cover_image_path" value="${esc(fields.lesson_cover_image_path)}" maxlength="1000"></label>
        <label>Publication<select name="publication"><option value="unpublished">Unpublished</option><option value="published" ${fields.published_at ? "selected" : ""}>Published</option></select></label>
      </div><div id="lessonEditorCover"></div>
      <div class="row"><label>Cover image<input id="includedLessonCoverFile" type="file" accept="image/png,image/jpeg,image/webp"></label>
      <button type="button" id="removeIncludedCover">Remove Cover</button></div>
      <h3>Vocabulary (${draft.members.length})</h3>
      <div class="lesson-table"><table><thead><tr><th>Position</th><th>Hanzi</th><th>Pinyin</th><th>English</th><th>Card</th><th>Audio</th><th>Actions</th></tr></thead>
        <tbody>${draft.members.map((word, index) => `<tr><td>${index + 1}</td><td lang="zh-Hans">${esc(word.hanzi)}</td><td>${esc(A.displayPinyin(word.pinyin))}</td>
          <td>${esc(word.meaning_en)}</td><td>${hasInventoryImage(word.id) ? "Available" : cardStatus(word.id) === "Missing" ? "Not linked locally" : "Linked"}</td><td>${word.audio_path ? "Recording linked" : "Device voice"}</td>
          <td><div class="row"><button type="button" data-move="-1" data-index="${index}" aria-label="Move ${esc(word.hanzi)} up" ${index === 0 ? "disabled" : ""}>↑</button>
          <button type="button" data-move="1" data-index="${index}" aria-label="Move ${esc(word.hanzi)} down" ${index === draft.members.length - 1 ? "disabled" : ""}>↓</button>
          <button type="button" data-remove-word="${index}" aria-label="Remove ${esc(word.hanzi)}">Remove</button></div></td></tr>`).join("")}</tbody></table></div>
      ${draft.members.length ? "" : "<p>This lesson has no vocabulary yet.</p>"}
      <div class="row"><button type="button" id="toggleLessonPicker">${draft.picker ? "Close vocabulary picker" : "Add vocabulary"}</button>
      <button class="primary">Save changes</button><button type="button" id="cancelIncludedLesson">Cancel</button></div>
      <p id="lessonEditorStatus" role="status"></p></form>
      <section id="lessonPicker" ${draft.picker ? "" : "hidden"}><h3>Add shared vocabulary</h3>
      <label>Search Hanzi, pinyin or English<input id="lessonWordSearch" type="search" value="${esc(draft.search)}"></label>
      <button type="button" id="appendLessonWords" class="primary"></button><div id="lessonWordResults" class="lesson-picker-results"></div></section>`;
    const form = $("includedLessonForm");
    form.oninput = event => {
      const input = event.target;
      if (!input.name) return;
      if (input.name === "publication") fields.published_at = input.value === "published" ? (draft.lesson.published_at || true) : null;
      else fields[input.name] = input.value;
      draft.dirty = true;
    };
    function drawCover() {
      const panel = $("lessonEditorCover");
      panel.innerHTML = cover(fields.lesson_cover_image_path, draft.coverPreview);
      watchCovers(panel);
      $("removeIncludedCover").disabled = !draft.coverFile && !fields.lesson_cover_image_path;
    }
    form.elements.lesson_cover_image_path.onchange = () => {
      clearCoverFile(draft);
      $("includedLessonCoverFile").value = "";
      drawCover();
    };
    $("includedLessonCoverFile").onchange = event => {
      const file = event.target.files[0];
      if (!file) return;
      event.target.value = "";
      const type = file.type || A.imageType(file.name);
      if (!["image/png", "image/jpeg", "image/webp"].includes(type) || !file.size || file.size > 20 * 1024 * 1024) {
        $("lessonEditorStatus").textContent = "Choose a PNG, JPEG, or WebP image up to 20 MB.";
        return;
      }
      clearCoverFile(draft);
      draft.coverFile = { file, type };
      draft.coverPreview = URL.createObjectURL(file);
      draft.dirty = true;
      $("lessonEditorStatus").textContent = "";
      drawCover();
    };
    $("removeIncludedCover").onclick = () => {
      clearCoverFile(draft);
      fields.lesson_cover_image_path = "";
      form.elements.lesson_cover_image_path.value = "";
      $("includedLessonCoverFile").value = "";
      draft.dirty = true;
      drawCover();
    };
    drawCover();
    panel.querySelectorAll("[data-move]").forEach(button => {
      button.onclick = () => {
        const index = Number(button.dataset.index), next = index + Number(button.dataset.move);
        [draft.members[index], draft.members[next]] = [draft.members[next], draft.members[index]];
        draft.dirty = true;
        drawEditor();
        panel.querySelector(`[data-move="${button.dataset.move}"][data-index="${next}"]:not(:disabled)`)?.focus();
      };
    });
    panel.querySelectorAll("[data-remove-word]").forEach(button => {
      button.onclick = () => { draft.members.splice(Number(button.dataset.removeWord), 1); draft.dirty = true; drawEditor(); };
    });
    $("toggleLessonPicker").onclick = () => {
      draft.picker = !draft.picker;
      drawEditor();
      if (draft.picker) $("lessonWordSearch").focus();
    };
    $("cancelIncludedLesson").onclick = () => {
      if (!draft.dirty || confirm("Discard unsaved lesson edits?")) {
        clearCoverFile(draft);
        editor = null;
        drawEditor();
      }
    };
    form.onsubmit = event => { event.preventDefault(); void save(draft); };
    if (draft.saving) $("lessonEditorStatus").textContent = "Saving lesson…";
    $("lessonWordSearch").oninput = event => { draft.search = event.target.value; drawPicker(draft); };
    $("appendLessonWords").onclick = () => {
      const words = new Map(draft.vocabulary.map(word => [word.id, word]));
      draft.members.push(...[...draft.selection].map(id => words.get(id)));
      draft.selection.clear();
      draft.dirty = true;
      drawEditor();
    };
    if (draft.picker) drawPicker(draft);
    if (draft.saving) panel.querySelectorAll("button,input,select").forEach(control => { control.disabled = true; });
  }

  function drawPicker(draft) {
    const used = new Set(draft.members.map(word => word.id));
    const results = A.search(draft.vocabulary, draft.search);
    const container = $("lessonWordResults");
    container.innerHTML = results.length ? results.map(word => `<label>
      <input type="checkbox" value="${esc(word.id)}" ${used.has(word.id) ? "disabled" : ""} ${draft.selection.has(word.id) ? "checked" : ""}>
      <strong lang="zh-Hans">${esc(word.hanzi)}</strong> ${esc(A.displayPinyin(word.pinyin))} · ${esc(word.meaning_en)}
      ${used.has(word.id) ? " · Already in lesson" : ""}</label>`).join("") : "<p>No matching shared words.</p>";
    const append = $("appendLessonWords");
    function update() {
      append.disabled = !draft.selection.size;
      append.textContent = "Add selected (" + draft.selection.size + ")";
    }
    container.onchange = event => {
      const checkbox = event.target;
      if (checkbox.checked) draft.selection.add(checkbox.value);
      else draft.selection.delete(checkbox.value);
      update();
    };
    update();
  }

  async function save(draft) {
    if (draft.saving) return;
    draft.saving = true;
    drawEditor();
    try {
      let coverUpload;
      if (draft.coverFile) {
        const { file, type } = draft.coverFile;
        const image = new Image();
        image.src = draft.coverPreview;
        await image.decode().catch(() => { throw Error("The cover image could not be opened."); });
        const data = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result.split(",")[1]);
          reader.onerror = () => reject(Error("Could not read the cover file."));
          reader.readAsDataURL(file);
        });
        coverUpload = { type, data };
      }
      const lesson = await request("", null, { method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: draft.lesson.id, newId: draft.lesson.newId, title: draft.fields.title, source_label: draft.fields.source_label,
          sort_order: Number(draft.fields.sort_order), cover: draft.fields.lesson_cover_image_path, coverUpload,
          published: Boolean(draft.fields.published_at), entryIds: draft.members.map(word => word.id),
          original: draft.lesson.id ? {
            title: draft.lesson.title, source_label: draft.lesson.source_label,
            sort_order: draft.lesson.sort_order, published_at: draft.lesson.published_at,
            lesson_cover_image_path: draft.lesson.lesson_cover_image_path,
            members: draft.lesson.members.map(({ entry_id, position }) => ({ entry_id, position })),
          } : null,
        }) });
      clearCoverFile(draft);
      editor = null;
      if (page === "lessons") {
        await open(lesson.id);
        if ($("lessonEditorStatus")) $("lessonEditorStatus").textContent = "Lesson saved.";
        if ($("lessonCatalogStatus")) await refresh();
      }
      message("Included lesson saved.");
    } catch (error) {
      draft.saving = false;
      if (page === "lessons" && editor === draft) {
        drawEditor();
        $("lessonEditorStatus").textContent = error.message;
      } else message(error.message, true);
    }
  }

  return { render, forWord };
})();
