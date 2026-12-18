"use strict";

(() => {
  const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, ch => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[ch]));

  const chevronSvg = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';

  function learningCycleDiagram() {
    const steps = [
      ["Discover", "Find words"],
      ["Collect", "Save & group"],
      ["Understand", "Meaning & card"],
      ["Practise", "3 passes"],
      ["Remember", "Review SRS"],
      ["Measure", "Quiz Stats"],
    ];
    return `<div class="help-diagram" role="img" aria-label="Learning cycle: Discover, Collect, Understand, Practise, Remember, Measure">
      <div class="help-cycle">${steps.map(([title, sub], i) => `
        <div class="help-cycle-step"><strong>${escapeHtml(title)}</strong><span>${escapeHtml(sub)}</span></div>
        ${i < steps.length - 1 ? '<span class="help-cycle-arrow" aria-hidden="true">→</span>' : ""}`).join("")}
      </div>
    </div>`;
  }

  function reviewDiagram() {
    return `<figure class="help-figure">
      <svg class="help-svg" viewBox="0 0 320 110" role="img" aria-label="Illustrative example of spaced repetition: memory strengthens after scheduled reviews">
        <rect x="0" y="0" width="320" height="110" rx="12" fill="#fbfcff" stroke="#dce3ec"/>
        <line x1="28" y1="86" x2="300" y2="86" stroke="#cbd5e1" stroke-width="1.5"/>
        <line x1="28" y1="18" x2="28" y2="86" stroke="#cbd5e1" stroke-width="1.5"/>
        <path d="M28 24 Q65 72 95 76 L95 24 Q145 55 185 60 L185 24 Q245 40 295 44" fill="none" stroke="#101965" stroke-width="2.2" stroke-linecap="round"/>
        <circle cx="95" cy="24" r="4" fill="#168400"/>
        <circle cx="185" cy="24" r="4" fill="#168400"/>
        <text x="95" y="100" text-anchor="middle" font-size="10" fill="#475569">Review 1</text>
        <text x="185" y="100" text-anchor="middle" font-size="10" fill="#475569">Review 2</text>
        <text x="275" y="100" text-anchor="middle" font-size="10" fill="#475569">Longer</text>
      </svg>
      <figcaption>Illustrative example — actual intervals adapt to your recalls, not a fixed schedule or guarantee.</figcaption>
    </figure>`;
  }

  function captureDiagram() {
    return `<div class="help-steps-grid" role="group" aria-label="Three-step capture workflow">
      <div class="help-step-card"><strong>1. Capture</strong><span>Camera, photo, or manual Chinese text.</span></div>
      <div class="help-step-card"><strong>2. Select</strong><span>Correct OCR text and pick a word or phrase, e.g. 我在<mark>学校</mark>学习。</span></div>
      <div class="help-step-card"><strong>3. Save</strong><span>Choose a lesson and save to My Words.</span></div>
    </div>`;
  }

  function palaceDiagram() {
    return `<figure class="help-figure">
      <svg class="help-svg" viewBox="0 0 320 140" role="img" aria-label="Static room illustration showing vocabulary pins for door, window, bed, and table">
        <rect x="8" y="8" width="304" height="124" rx="12" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.5"/>
        <rect x="22" y="34" width="44" height="86" rx="4" fill="#e2e8f0" stroke="#64748b"/>
        <rect x="115" y="24" width="76" height="44" rx="4" fill="#e0f2fe" stroke="#0284c7"/>
        <rect x="206" y="76" width="90" height="42" rx="6" fill="#fef3c7" stroke="#b45309"/>
        <rect x="92" y="92" width="76" height="26" rx="4" fill="#ede9fe" stroke="#6d28d9"/>
        <g font-size="10.5" font-weight="700" fill="#101965">
          <rect x="18" y="54" width="56" height="20" rx="10" fill="#daf9cc" stroke="#168400"/>
          <text x="46" y="68" text-anchor="middle">门 mén</text>
          <rect x="112" y="36" width="84" height="20" rx="10" fill="#daf9cc" stroke="#168400"/>
          <text x="154" y="50" text-anchor="middle">窗 chuāng</text>
          <rect x="208" y="86" width="86" height="20" rx="10" fill="#daf9cc" stroke="#168400"/>
          <text x="251" y="100" text-anchor="middle">床 chuáng</text>
          <rect x="96" y="95" width="68" height="20" rx="10" fill="#daf9cc" stroke="#168400"/>
          <text x="130" y="109" text-anchor="middle">桌 zhuō</text>
        </g>
      </svg>
      <figcaption>Example room layout: place pins on memorable spots (door 门, window 窗, bed 床, table 桌).</figcaption>
    </figure>`;
  }

  function quizWaveformDiagram() {
    return `<figure class="help-figure">
      <svg class="help-svg" viewBox="0 0 320 72" role="img" aria-label="Illustrative amplitude waveform over time">
        <rect x="0" y="0" width="320" height="72" rx="10" fill="#fbfcff" stroke="#dce3ec"/>
        <line x1="12" y1="36" x2="308" y2="36" stroke="#cbd5e1" stroke-width="1"/>
        <path d="M16 36 L28 36 L34 22 L40 50 L46 16 L52 56 L58 28 L64 44 L72 36 L112 36 L118 24 L124 48 L130 14 L136 58 L142 20 L148 52 L154 30 L162 36 L210 36 L216 26 L222 46 L228 18 L234 54 L240 28 L248 36 L304 36" fill="none" stroke="#101965" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>
      <figcaption>Illustrative waveform — shows recorded loudness over time, not tone, pitch, or accuracy.</figcaption>
    </figure>`;
  }

  function quizGridDiagram() {
    return `<figure class="help-figure">
      <svg class="help-svg help-svg-square" viewBox="0 0 110 110" role="img" aria-label="Guided stroke-order practice grid">
        <rect x="5" y="5" width="100" height="100" rx="10" fill="#ffffff" stroke="#cbd5e1" stroke-width="2"/>
        <line x1="55" y1="5" x2="55" y2="105" stroke="#e2e8f0" stroke-dasharray="4 4"/>
        <line x1="5" y1="55" x2="105" y2="55" stroke="#e2e8f0" stroke-dasharray="4 4"/>
        <text x="55" y="72" text-anchor="middle" font-size="54" fill="#94a3b8" font-family="serif">中</text>
      </svg>
      <figcaption>Guided grid: trace strokes in order with on-screen prompts.</figcaption>
    </figure>`;
  }

  function statsExampleDiagram() {
    return `<figure class="help-figure">
      <div class="help-donut-row">
        <svg class="help-donut" viewBox="0 0 42 42" role="img" aria-label="Illustrative vocabulary breakdown: 40 learned, 55 learning, 5 unclassified out of 100 saved">
          <circle cx="21" cy="21" r="15.915" fill="transparent" stroke="#e5e7eb" stroke-width="6"/>
          <circle cx="21" cy="21" r="15.915" fill="transparent" stroke="#168400" stroke-width="6" stroke-dasharray="40 60" stroke-dashoffset="25"/>
          <circle cx="21" cy="21" r="15.915" fill="transparent" stroke="#1cb0f6" stroke-width="6" stroke-dasharray="55 45" stroke-dashoffset="-15"/>
          <circle cx="21" cy="21" r="15.915" fill="transparent" stroke="#f59e0b" stroke-width="6" stroke-dasharray="5 95" stroke-dashoffset="-70"/>
        </svg>
        <ul class="help-legend">
          <li><strong>100</strong> saved (example)</li>
          <li><strong>40</strong> learned (40%)</li>
          <li><strong>55</strong> still learning</li>
          <li><strong>5</strong> unclassified</li>
        </ul>
      </div>
      <figcaption>Synthetic example — your dashboard reflects your own local learning records.</figcaption>
    </figure>`;
  }

  function storageDiagram() {
    return `<figure class="help-figure">
      <div class="help-storage-grid" role="img" aria-label="Phone and computer store independent browser-local data; use backup files to transfer">
        <div class="help-storage-box"><strong>Phone browser</strong><span>Local storage</span></div>
        <div class="help-storage-mid" aria-hidden="true">⇄<br><small>Backup JSON</small></div>
        <div class="help-storage-box"><strong>Computer browser</strong><span>Separate local storage</span></div>
      </div>
      <figcaption>Separate devices, browser profiles, and site addresses keep separate local data. Signing in does not sync progress between them.</figcaption>
    </figure>`;
  }

  const aiPrompts = [
    {
      id: "discover",
      title: "Discover new vocabulary",
      text: "I am learning Mandarin. Create a short beginner-level story and extract ten useful vocabulary words with simplified Chinese, tone-marked pinyin and English meanings. Format each word on its own line as: Hanzi | pinyin | English",
    },
    {
      id: "browser-combine",
      title: "Direct browser — combine lessons",
      text: "If you have permission and access to my current myLexiGo browser, open the lessons named [lesson 1], [lesson 2] and [lesson 3]. Read only their vocabulary; do not modify the app. Create a natural Chinese story using primarily these words. Show the Chinese text first without pinyin or English translation. If you cannot access the lessons, tell me rather than guessing.",
    },
    {
      id: "browser-review",
      title: "Direct browser — review one lesson",
      text: "Open my myLexiGo lesson named [lesson name] if you can access it. Extract its vocabulary without changing anything. Create progressively more challenging exercises, one question at a time. Revisit words I have difficulty remembering. If you cannot read the lesson, ask me to paste its words.",
    },
    {
      id: "story",
      title: "Personalized story (pasted vocabulary or optional backup)",
      text: "Extract my Mandarin vocabulary from the list or attached myLexiGo backup. Create a short natural Chinese story using primarily familiar words. Introduce no more than two unfamiliar words. Show the Chinese text first without pinyin or translation. Wait for me to read it before explaining it.",
    },
    {
      id: "comprehension",
      title: "Reading comprehension",
      text: "Use my supplied Mandarin vocabulary to write a short passage using mostly familiar words. Ask comprehension questions one at a time. Do not reveal answers before I respond. Explain mistakes and revisit difficult vocabulary.",
    },
    {
      id: "conversation",
      title: "Conversation",
      text: "Use my supplied Mandarin vocabulary to create a realistic everyday conversation. Speak to me in Mandarin at an appropriate difficulty level and encourage me to answer with words I have studied.",
    },
    {
      id: "difficult",
      title: "Difficult vocabulary",
      text: "Examine the vocabulary and available learning records I have supplied. If the recorded evidence supports it, identify words I have difficulty remembering. Create varied exercises targeting them. Do not invent missing learning history.",
    },
    {
      id: "sentences",
      title: "Sentence construction",
      text: "Select familiar words from my supplied vocabulary and ask me to construct natural Chinese sentences. Give one exercise at a time, correct my grammar and gradually increase difficulty.",
    },
  ];

  const troubleshootingItems = [
    ["My vocabulary is missing", "Check your device, browser profile, and exact website address (for example localhost vs the hosted site). Signing in does not copy another device’s data. Do not clear browser data; check existing backup files first."],
    ["My lesson cannot be practised", "A personal lesson needs at least 10 words and must be saved (not left as a draft) before practice becomes available."],
    ["The camera is not working", "Check browser and device camera permissions and make sure you are on a supported HTTPS or localhost address. You can also choose an existing photo or enter Chinese text manually."],
    ["Chinese text is recognized incorrectly", "Use a clear, well-lit photo, crop out extra background, and correct any misread characters before selecting words and saving. The first OCR run downloads the Chinese recognition model (~chi_sim) and needs an internet connection."],
    ["I cannot hear pronunciation", "Check your device volume, output device, and connection when canonical audio is used. If a canonical audio file is unavailable, the app falls back to your browser’s Chinese speech synthesis voice."],
    ["The microphone is not working", "Check browser and device microphone permissions, then retry using Start recording in Quiz → Speak. Some embedded or restricted browsers do not support MediaRecorder audio capture."],
    ["A vocabulary card is unavailable", "Not every word has an approved vocabulary card yet. Check your internet connection if the shared gallery cannot be reached, or try another word."],
    ["My statistics are empty", "Charts grow as you record Review, Lesson, and Quiz activity. Missing historical data is shown as unavailable rather than 0% performance."],
    ["My dictionary synchronization is paused", "Check the status in Settings → Dictionary synchronization. The shared dictionary queue is separate from your personal learning progress and remains paused unless enabled."],
    ["I am changing my phone or computer", "On your old device, open Settings → Backup & recovery → Back Up My Data. Transfer the JSON file securely, back up any existing data on the new device first, then use Restore From Backup."],
  ];

  const topics = [
    {
      id: "getting-started",
      title: "Getting started",
      summary: "Your first lesson and vocabulary words",
      contexts: ["unknown"],
      render() {
        return `
          <p>Welcome to <strong>myLexiGo Mandarin</strong>. Build your own Chinese vocabulary collection, remember what you learn, and track your progress — your vocabulary, your pace.</p>
          <ul>
            <li><strong>Start with an Included Lesson:</strong> explore ready-made vocabulary lessons and begin practising.</li>
            <li><strong>Create your own lesson:</strong> collect words from books, videos, conversations, or an AI tutor.</li>
            <li><strong>Capture Chinese text:</strong> use a photograph or manual text to discover and save vocabulary.</li>
          </ul>
          <div class="help-actions">
            <button type="button" class="primary" data-help-nav="included-lessons">Included Lessons</button>
            <button type="button" data-help-nav="new-lesson">New Lesson</button>
            <button type="button" data-help-nav="capture">Capture</button>
          </div>
          ${learningCycleDiagram()}
          <p><strong>Quick navigation:</strong> <strong>Review</strong> = scheduled practice; <strong>My Words</strong> = personal vocabulary; <strong>Lessons</strong> = organize and practise groups; <strong>Capture</strong> = photos/text; <strong>Palaces</strong> = visual locations; <strong>Quiz</strong> = listening, speaking, drawing, and Stats; <strong>Settings (⚙)</strong> = account, backups, and pronunciation hints.</p>
          <p class="muted">Your learning data is stored locally in this browser. Regular backups keep it safe.</p>
        `;
      },
    },
    {
      id: "review-srs",
      title: "Review & spaced repetition",
      summary: "How to remember vocabulary",
      contexts: ["today"],
      render() {
        return `
          <p>Learn new words inside <strong>Lessons</strong>, then strengthen long-term memory in <strong>Review</strong>. Lesson practice builds familiarity; global Review schedules words when they are due.</p>
          <p><strong>Three-pass graduation rule:</strong> in lesson practice, three consecutive <strong>Knew it · Next</strong> answers for an eligible word add it to scheduled Review (first due in 24 hours if not already scheduled). Tapping <strong>Again</strong> resets that consecutive pass count.</p>
          <p class="help-example">Example: <strong>学 · xué · to learn</strong> → 3 consecutive passes → scheduled Review.</p>
          <ul>
            <li><strong>Again:</strong> resets your Review streak for that word, lowers its strength (floor 1.3), and schedules it again in 24 hours.</li>
            <li><strong>Knew it · Next:</strong> advances your Review streak. The first two consecutive successes schedule 10 minutes; later intervals grow based on word strength and rounded days.</li>
            <li><strong>Previous / Next:</strong> moves between cards without recording a grade or changing due dates.</li>
          </ul>
          <p><strong>Learning aids:</strong> <strong>Show English</strong> (or <strong>English</strong>), <strong>Pinyin</strong> (or <strong>Character</strong> in Pinyin practice), <strong>Vocabulary Card</strong>, and <strong>Hear</strong>. Opening English, Pinyin, Character, or Vocabulary Card marks the attempt as hinted for statistics.</p>
          ${reviewDiagram()}
          <p>Practise due and overdue words regularly; harder words naturally return more often.</p>
        `;
      },
    },
    {
      id: "my-words",
      title: "My Words",
      summary: "Your personal vocabulary collection",
      contexts: ["library"],
      render() {
        return `
          <p>Search your saved vocabulary by Chinese characters, pinyin (with or without tone marks/numbers), or English meaning. Tap any word to consult large Hanzi, tone-marked pinyin, and meaning.</p>
          <p class="help-example">Example: <strong>走 · zǒu · to walk; to leave</strong></p>
          <ul>
            <li><strong>Consult:</strong> use <strong>Hear</strong> and <strong>Vocabulary Card</strong> (when available), plus personal pronunciation hints, examples, and source context if saved.</li>
            <li><strong>Edit:</strong> update Hanzi, pinyin, meaning, or pronunciation hint, then choose <strong>Save changes</strong> (marks edited fields locally pending) or <strong>Save and mark checked</strong> (requires Hanzi, pinyin, and meaning; records your own check of the entry without granting shared approval or learning credit).</li>
            <li><strong>Filter words:</strong> choose a dictionary status. Dictionary verification is separate from whether you have learned a word.</li>
          </ul>
        `;
      },
    },
    {
      id: "lessons",
      title: "Lessons",
      summary: "Organize your learning",
      contexts: ["lessons"],
      render() {
        return `
          <p><strong>Included Lessons</strong> are ready-made lessons. <strong>My Lessons</strong> are lessons you build from books, videos, conversations, or AI tutors.</p>
          <ul>
            <li><strong>＋ New Lesson:</strong> add a title (and optional cover image), then add words using one of three modes:</li>
            <li><strong>Paste a List:</strong> one word per line using <code>Hanzi | pinyin | English</code> (leave a field blank if unknown).<br>Example: <code>学校 | xuéxiào | school</code></li>
            <li><strong>Find a Word:</strong> search by Hanzi, pinyin, or English (powered by CC-CEDICT).</li>
            <li><strong>Add Manually:</strong> Hanzi is required; pinyin and English are optional.</li>
          </ul>
          <p>You can save a lesson with fewer than ten words as a draft; practice becomes available once a saved lesson has at least <strong>10 words</strong>. Cancel prompts before discarding unsaved edits.</p>
          <p><strong>SRS progress bar:</strong> e.g. <strong>7 of 10 words in SRS</strong> shows how many words in that lesson are currently enrolled in scheduled <button type="button" class="help-inline-link" data-help-topic="review-srs">Review &amp; spaced repetition</button> — not simply viewed or completed once.</p>
        `;
      },
    },
    {
      id: "capture",
      title: "Capture",
      summary: "Learn from the world around you",
      contexts: ["capture"],
      render() {
        return `
          ${captureDiagram()}
          <ol>
            <li><strong>Capture the text:</strong> use your camera, choose an existing photo, or switch to manual Chinese text. Crop or rotate the image to isolate the text.</li>
            <li><strong>Review and select:</strong> check the recognized text, fix any OCR errors, choose the type (<em>Character</em>, <em>Expression</em>, or <em>More than one line</em>), and highlight the word to save — e.g. <code>我在学校学习。</code> with <strong>学校 · xuéxiào · school</strong>.</li>
            <li><strong>Save:</strong> pick a lesson and tap <strong>Save to lesson</strong>, or choose <em>Dictionary only</em> and tap <strong>Save vocabulary</strong>. Reopen the lesson or My Words to check the saved word.</li>
          </ol>
          <p><strong>Tips &amp; requirements:</strong> use clear lighting and crop out extra background. The first OCR scan downloads the Simplified Chinese recognition model (<code>chi_sim</code>) and needs an internet connection; your photos and source notes stay local on this device. Dictionary suggestions use your shared dictionary or CC-CEDICT reference lookup.</p>
        `;
      },
    },
    {
      id: "memory-palace",
      title: "Memory Palace",
      summary: "Remember through places and pictures",
      contexts: ["palaces"],
      render() {
        return `
          <p>Associate vocabulary with memorable places in a room or photo and mentally revisit them. While vocabulary cards link form and meaning, a Memory Palace adds a spatial cue.</p>
          ${palaceDiagram()}
          <ol>
            <li>Choose a palace or tap <strong>＋ New</strong>, then <strong>Choose photo</strong> (or <strong>Load saved photo</strong> when available).</li>
            <li>Tap <strong>⊕ Add</strong>, pick a word, and tap/click where it belongs on the picture.</li>
            <li>Select any pin to view its word and Vocabulary Card (when available), or use <strong>✥ Move</strong> (tap destination or drag on pointer devices) and <strong>Remove</strong>.</li>
            <li>Tap <strong>Cancel</strong> to exit placement mode, and <strong>Save Palace</strong> when you see <em>Unsaved changes</em>.</li>
          </ol>
        `;
      },
    },
    {
      id: "quiz",
      title: "Quiz",
      summary: "Practise different language skills",
      contexts: ["quiz-listen", "quiz-speak", "quiz-draw"],
      render(subMode) {
        const subBadge = mode => subMode === mode ? ' <span class="help-badge">Current mode</span>' : "";
        return `
          <div class="help-subblock${subMode === "listen" ? " is-active" : ""}">
            <h4>Hear${subBadge("listen")}</h4>
            <p>Listen to the pronunciation and choose the matching written answer. Eligible unaided single-Hanzi answers feed your listening statistics.</p>
          </div>
          <div class="help-subblock${subMode === "speak" ? " is-active" : ""}">
            <h4>Speak${subBadge("speak")}</h4>
            <p>Read the Hanzi, pinyin, and pronunciation hint. Record yourself, stop, then play your recording. Compare it with the dictionary pronunciation and record again to practise. Speaking is <strong>ungraded</strong>. Your recording stays in this browser tab and is excluded from backups.</p>
            ${quizWaveformDiagram()}
          </div>
          <div class="help-subblock${subMode === "draw" ? " is-active" : ""}">
            <h4>Draw${subBadge("draw")}</h4>
            <p>Guided stroke-order practice powered by Hanzi Writer. This trains stroke sequence with on-screen guidance rather than independent handwriting mastery.</p>
            ${quizGridDiagram()}
          </div>
          <p>Switch to <strong>Stats</strong> inside Quiz to see your progress — see <button type="button" class="help-inline-link" data-help-topic="statistics">Statistics</button>.</p>
        `;
      },
    },
    {
      id: "statistics",
      title: "Statistics",
      summary: "Understand your progress",
      contexts: ["quiz-stats"],
      render() {
        return `
          <p>Quiz → <strong>Stats</strong> organizes your local learning records into seven expandable sections:</p>
          ${statsExampleDiagram()}
          <ol>
            <li><strong>Vocabulary overview:</strong> saved, learned, still learning, and unclassified counts. Verification status can overlap and is shown separately.</li>
            <li><strong>Listening goal:</strong> distinct single Hanzi recognized through unaided <strong>Hear</strong> choices, alongside your editable goal and encountered characters (not written recognition).</li>
            <li><strong>Vocabulary growth:</strong> prospective daily totals recorded when you save vocabulary or complete practice; shows tracking start date and coverage.</li>
            <li><strong>Practice activity:</strong> recorded attempts by local calendar day for Today, 7, 30, 90 days, or All time (attempts, not necessarily unique words).</li>
            <li><strong>Quiz performance:</strong> graded Hear and guided Draw accuracy with sample counts, plus ungraded Speak recording counts. Missing data is never shown as 0%.</li>
            <li><strong>Review &amp; retention:</strong> due now, reviewed today, self-assessed recall, streak, and observed delayed recall (an unaided recorded review at least 24 hours after the prior recorded review for the same word — not a memory prediction).</li>
            <li><strong>Words needing practice:</strong> words with at least 2 recorded mistakes across eligible practice sources.</li>
          </ol>
        `;
      },
    },
    {
      id: "ai-tutors",
      title: "Learning with AI tutors",
      summary: "Your vocabulary, your choice of tutor",
      contexts: [],
      render() {
        return `
          <p>myLexiGo keeps your vocabulary organized and supports retention; external AI tutors (such as ChatGPT or Gemini) can provide grammar explanations, stories, conversation, and extra exercises. No AI API, account linking, or automatic transmission is built into myLexiGo.</p>
          <p><strong>Three ways to share vocabulary (selective sharing is recommended):</strong></p>
          <ol>
            <li><strong>Direct browser access (recommended when supported):</strong> if your AI assistant can access this exact browser environment with your permission, ask it to open only the selected lessons by name and read their vocabulary without modifying the app. (A URL alone does not grant access to local browser data.)</li>
            <li><strong>Copy and paste (recommended):</strong> copy visible words into your AI chat, sharing only the specific vocabulary needed rather than private notes or full history.</li>
            <li><strong>Optional backup file (use with caution):</strong> full backups exported via <em>Settings → Backup &amp; recovery → Back Up My Data</em> are primarily intended for device backup and recovery, not routine AI sharing. A full backup may contain private information — including personal examples, notes, learning history, and Memory Palace data — and the AI provider receives the entire attached file. Prefer selective sharing unless you explicitly choose to share your full backup.</li>
          </ol>
          <p>To bring new words back from an AI tutor, use <strong>Lessons → ＋ New Lesson → Paste a List</strong> with <code>Hanzi | pinyin | English</code>.</p>
          <div class="help-prompts">
            ${aiPrompts.map(prompt => `
              <div class="help-prompt-card">
                <div class="help-prompt-head">
                  <strong>${escapeHtml(prompt.title)}</strong>
                  <button type="button" class="help-copy-btn" data-copy-prompt="${escapeHtml(prompt.id)}">Copy</button>
                </div>
                <textarea class="help-prompt-text" readonly rows="3" aria-label="${escapeHtml(prompt.title)} prompt">${escapeHtml(prompt.text)}</textarea>
                <span class="help-copy-status muted" role="status" aria-live="polite" data-copy-status="${escapeHtml(prompt.id)}"></span>
              </div>
            `).join("")}
          </div>
        `;
      },
    },
    {
      id: "backup-privacy",
      title: "Backup, recovery & privacy",
      summary: "Protect your learning progress",
      contexts: ["settings"],
      render() {
        return `
          ${storageDiagram()}
          <ul>
            <li><strong>Browser-local data:</strong> separate devices, browser profiles, and site addresses (including <code>localhost</code> vs hosted URLs) keep independent data.</li>
            <li><strong>Sign-in &amp; accounts:</strong> signing in or switching dictionary accounts does not create a separate local learning profile or sync personal progress across devices. Anyone using the same browser profile can see local learning data.</li>
            <li><strong>Back up regularly:</strong> go to <strong>Settings → Backup &amp; recovery → Back Up My Data</strong> weekly, after major edits, before clearing browser data, and before changing devices.</li>
            <li><strong>Restore / transfer:</strong> back up the destination device first. Open <strong>Settings → Backup &amp; recovery → Restore From Backup</strong>. After validation and confirmation, the backup <strong>replaces</strong> the current local database. The browser keeps a pre-restore copy only if it already has a snapshot in localStorage.</li>
            <li><strong>Capture drafts:</strong> the file includes draft information, but restoring does not reopen the draft. Save unfinished vocabulary before transferring your data.</li>
            <li><strong>What backups cover:</strong> personal vocabulary, examples/source context, lessons, reviews/SRS, statistics &amp; growth history, Memory Palace rooms/pins, settings, and pronunciation hints. Session tokens, Capture photo bytes, and tab-local Speak recordings are excluded.</li>
            <li><strong>Shared dictionary synchronization:</strong> check Settings for the current sharing status. A paused queue does not send pending entries. Dictionary sharing does not sync your learning progress. See <button type="button" class="help-inline-link" data-help-topic="troubleshooting">Troubleshooting</button>.</li>
          </ul>
        `;
      },
    },
    {
      id: "licenses",
      title: "Dictionary sources & licenses",
      summary: "About our learning resources",
      contexts: [],
      render() {
        return `
          <p>myLexiGo Mandarin uses the following third-party learning resources and libraries. Third-party resource licenses are separate from commercial application licensing.</p>
          <ul class="help-license-list">
            <li><strong>CC-CEDICT</strong> (Chinese–English dictionary used in Find a Word and Capture reference lookup; glosses shortened in-app): CC-CEDICT contributors, published by MDBG (<a href="https://cc-cedict.org/wiki/start" target="_blank" rel="noopener noreferrer">cc-cedict.org</a>), licensed under <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener noreferrer">CC BY-SA 4.0</a>.</li>
            <li><strong>Tesseract.js &amp; <code>chi_sim</code> OCR model</strong> (client-side Chinese text recognition in Capture): Apache License 2.0 (<a href="https://www.apache.org/licenses/LICENSE-2.0" target="_blank" rel="noopener noreferrer">apache.org/licenses/LICENSE-2.0</a>).</li>
            <li><strong>Hanzi Writer</strong> (stroke-order practice in Quiz → Draw): MIT License (<a href="https://opensource.org/licenses/MIT" target="_blank" rel="noopener noreferrer">opensource.org/licenses/MIT</a>).</li>
            <li><strong>Hanzi Writer character stroke data</strong> (derived from <em>Make Me a Hanzi</em> / Arphic fonts): Arphic Public License (APL).</li>
            <li><strong>Nunito font</strong>: SIL Open Font License 1.1 (<a href="https://scripts.sil.org/OFL" target="_blank" rel="noopener noreferrer">scripts.sil.org/OFL</a>).</li>
          </ul>
          <p class="muted">See <code>mandarin/docs/THIRD_PARTY_LICENSES.md</code> in the repository for the full version and compliance inventory.</p>
        `;
      },
    },
    {
      id: "troubleshooting",
      title: "Troubleshooting",
      summary: "How can we help?",
      contexts: [],
      render() {
        return `
          <div class="help-faq">
            ${troubleshootingItems.map(([q, a]) => `
              <details class="help-faq-item">
                <summary>${escapeHtml(q)}</summary>
                <p>${escapeHtml(a)}</p>
              </details>
            `).join("")}
          </div>
          <p class="muted"><strong>Reporting an issue:</strong> include your device and browser, the affected screen, steps to reproduce, and a redacted screenshot if helpful. Never send passwords, tokens, or full personal backups by default.</p>
        `;
      },
    },
  ];

  function resolveContextTopic(ctx = {}) {
    if (ctx.settingsOpen) return { topicId: "backup-privacy", quizSubMode: null };
    if (ctx.tab === "today") return { topicId: "review-srs", quizSubMode: null };
    if (ctx.tab === "library") return { topicId: "my-words", quizSubMode: null };
    if (ctx.tab === "lessons" || ctx.tab === "lesson" || ctx.tab === "lesson-editor") return { topicId: "lessons", quizSubMode: null };
    if (ctx.tab === "capture") return { topicId: "capture", quizSubMode: null };
    if (ctx.tab === "palaces") return { topicId: "memory-palace", quizSubMode: null };
    if (ctx.tab === "quiz") {
      if (ctx.quizMode === "stats") return { topicId: "statistics", quizSubMode: null };
      if (["listen", "speak", "draw"].includes(ctx.quizMode)) return { topicId: "quiz", quizSubMode: ctx.quizMode };
      return { topicId: "quiz", quizSubMode: null };
    }
    return { topicId: "getting-started", quizSubMode: null };
  }

  function openHelpGuide({ dialog, titleEl, bodyEl, opener, context, onNavigate } = {}) {
    if (!dialog || !titleEl || !bodyEl) return;
    const { topicId, quizSubMode } = resolveContextTopic(context);
    const openSet = new Set([topicId]);

    titleEl.textContent = "Help & learning guide";
    const intro = document.createElement("p");
    intro.className = "help-intro";
    intro.textContent = "Explore any topic below. Multiple sections can stay open at once, and closing Help returns you to where you left off.";

    const list = document.createElement("div");
    list.className = "help-accordion";
    list.innerHTML = topics.map(topic => {
      const expanded = openSet.has(topic.id);
      return `
        <section class="help-topic" data-help-topic-id="${escapeHtml(topic.id)}">
          <h2 class="help-topic-heading">
            <button type="button" class="help-topic-toggle" id="help-btn-${escapeHtml(topic.id)}"
              aria-expanded="${expanded}" aria-controls="help-panel-${escapeHtml(topic.id)}">
              <span class="help-topic-text">
                <span class="help-topic-title">${escapeHtml(topic.title)}</span>
                <span class="help-topic-summary">${escapeHtml(topic.summary)}</span>
              </span>
              <span class="help-topic-chevron">${chevronSvg}</span>
            </button>
          </h2>
          <div class="help-topic-panel" id="help-panel-${escapeHtml(topic.id)}" role="region"
            aria-labelledby="help-btn-${escapeHtml(topic.id)}"${expanded ? "" : " hidden"}>
            ${topic.render(topic.id === "quiz" ? quizSubMode : null)}
          </div>
        </section>`;
    }).join("");

    bodyEl.replaceChildren(intro, list);

    const cssEscape = value => (typeof CSS !== "undefined" && typeof CSS.escape === "function" ? CSS.escape(value) : value);
    function setTopicOpen(id, open) {
      const safeId = cssEscape(id);
      const btn = bodyEl.querySelector(`#help-btn-${safeId}`);
      const panel = bodyEl.querySelector(`#help-panel-${safeId}`);
      if (!btn || !panel) return;
      btn.setAttribute("aria-expanded", String(open));
      panel.hidden = !open;
    }

    list.addEventListener("click", async event => {
      const toggle = event.target.closest(".help-topic-toggle");
      if (toggle) {
        const expanded = toggle.getAttribute("aria-expanded") === "true";
        const id = toggle.closest(".help-topic")?.dataset.helpTopicId;
        if (id) setTopicOpen(id, !expanded);
        return;
      }

      const inlineTopic = event.target.closest("[data-help-topic]");
      if (inlineTopic) {
        const targetId = inlineTopic.dataset.helpTopic;
        setTopicOpen(targetId, true);
        const targetBtn = bodyEl.querySelector(`#help-btn-${cssEscape(targetId)}`);
        targetBtn?.scrollIntoView?.({ block: "nearest" });
        targetBtn?.focus?.({ preventScroll: true });
        return;
      }

      const navBtn = event.target.closest("[data-help-nav]");
      if (navBtn) {
        const target = navBtn.dataset.helpNav;
        dialog.close();
        if (typeof onNavigate === "function") onNavigate(target);
        return;
      }

      const copyBtn = event.target.closest("[data-copy-prompt]");
      if (copyBtn) {
        const id = copyBtn.dataset.copyPrompt;
        const prompt = aiPrompts.find(p => p.id === id);
        const statusEl = bodyEl.querySelector(`[data-copy-status="${id}"]`);
        const textarea = copyBtn.closest(".help-prompt-card")?.querySelector("textarea");
        if (!prompt) return;
        let copied = false;
        try {
          if (navigator.clipboard?.writeText) {
            await navigator.clipboard.writeText(prompt.text);
            copied = true;
          }
        } catch {
          copied = false;
        }
        if (copied) {
          if (statusEl) statusEl.textContent = "Copied prompt to clipboard.";
        } else {
          if (textarea) {
            textarea.focus();
            textarea.select();
          }
          if (statusEl) statusEl.textContent = "Clipboard unavailable — prompt text selected for manual copy.";
        }
      }
    });

    const restoreFocus = () => {
      if (opener && typeof opener.focus === "function" && opener.isConnected) {
        opener.focus({ preventScroll: true });
      }
    };
    dialog.addEventListener("close", restoreFocus, { once: true });
    if (!dialog.open) dialog.showModal();
  }

  globalThis.HelpGuide = {
    topics,
    aiPrompts,
    troubleshootingItems,
    resolveContextTopic,
    openHelpGuide,
  };
})();
