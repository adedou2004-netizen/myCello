(function (root) {
  "use strict";
  // BEGIN learner pinyin
  const norm = (v) =>
    String(v ?? "")
      .normalize("NFC")
      .trim();
  const fold = (v) =>
    norm(v)
      .toLowerCase()
      .replace(/u:|ü|ǖ|ǘ|ǚ|ǜ/g, "v")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[1-5\s'’_-]/g, "");
  const syllables = new Set(
    "a ai an ang ao ba bai ban bang bao bei ben beng bi bian biao bie bin bing bo bu ca cai can cang cao ce cen ceng cha chai chan chang chao che chen cheng chi chong chou chu chua chuai chuan chuang chui chun chuo ci cong cou cu cuan cui cun cuo da dai dan dang dao de dei den deng di dia dian diao die ding diu dong dou du duan dui dun duo e ei en eng er fa fan fang fei fen feng fo fou fu ga gai gan gang gao ge gei gen geng gong gou gu gua guai guan guang gui gun guo ha hai han hang hao he hei hen heng hong hou hu hua huai huan huang hui hun huo ji jia jian jiang jiao jie jin jing jiong jiu ju juan jue jun ka kai kan kang kao ke kei ken keng kong kou ku kua kuai kuan kuang kui kun kuo la lai lan lang lao le lei leng li lia lian liang liao lie lin ling liu lo long lou lu luan lun luo lv lve ma mai man mang mao me mei men meng mi mian miao mie min ming miu mo mou mu na nai nan nang nao ne nei nen neng ni nian niang niao nie nin ning niu nong nou nu nuan nuo nv nve o ou pa pai pan pang pao pei pen peng pi pian piao pie pin ping po pou pu qi qia qian qiang qiao qie qin qing qiong qiu qu quan que qun ran rang rao re ren reng ri rong rou ru ruan rui run ruo sa sai san sang sao se sen seng sha shai shan shang shao she shei shen sheng shi shou shu shua shuai shuan shuang shui shun shuo si song sou su suan sui sun suo ta tai tan tang tao te teng ti tian tiao tie ting tong tou tu tuan tui tun tuo wa wai wan wang wei wen weng wo wu xi xia xian xiang xiao xie xin xing xiong xiu xu xuan xue xun ya yan yang yao ye yi yin ying yo yong you yu yuan yue yun za zai zan zang zao ze zei zen zeng zha zhai zhan zhang zhao zhe zhei zhen zheng zhi zhong zhou zhu zhua zhuai zhuan zhuang zhui zhun zhuo zi zong zou zu zuan zui zun zuo m n ng".split(
      " ",
    ),
  );
  function numbered(py) {
    const marks = "āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ";
    const source = norm(py)
      .toLowerCase()
      .replace(/u:/g, "ü")
      .replace(/’/g, "'");
    if (!source || /[^a-züāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ1-5\s'-]/.test(source))
      throw Error("Use Hanyu Pinyin, with tone marks or tone numbers.");
    const results = [];
    for (const chunk of source.split(/[\s'-]+/).filter(Boolean)) {
      function parse(at) {
        if (at === chunk.length) return [];
        for (let end = Math.min(chunk.length, at + 7); end > at; end--) {
          const part = chunk.slice(at, end);
          if (/[1-5]./.test(part)) continue;
          const base = fold(part);
          const rhoticSuffix=base==="r"&&end===chunk.length&&(at>0||results.length>0)&&!/[1-4]$/.test(part);
          if (!syllables.has(base) && !rhoticSuffix) continue;
          const tones = [...part]
            .filter((c) => marks.includes(c))
            .map((c) => (marks.indexOf(c) % 4) + 1);
          const digit = part.match(/[1-5]$/)?.[0];
          if (
            tones.length > 1 ||
            (digit && tones.length && +digit !== tones[0])
          )
            continue;
          const tail = parse(end);
          if (tail) return [base + (digit || tones[0] || ""), ...tail];
        }
        return null;
      }
      const found = parse(0);
      if (!found)
        throw Error(
          "Cannot split this pinyin into syllables. Add spaces between syllables.",
        );
      results.push(...found);
    }
    return results.join("-");
  }
  const pinyinKey = (py) => {
    try {
      return numbered(py)
        .replace(/-/g, "")
        .replace(/5(?=[a-z]|$)/g, "");
    } catch {
      return null;
    }
  };
  function displayPinyin(py) {
    if (!/[1-5v]|u:/i.test(py || "")) return py || "";
    try {
      return numbered(py).split("-").map((part) => {
        const tone = Number(part.match(/[1-5]$/)?.[0] || 5);
        const text = part.replace(/[1-5]$/, "").replace(/v/g, "ü");
        if (tone === 5) return text;
        const index = text.search(/[ae]/);
        const vowel = index >= 0 ? index : text.includes("ou") ? text.indexOf("o") : text.search(/[iouü](?!.*[iouü])/);
        const position = vowel >= 0 ? vowel : text.length - 1;
        return (text.slice(0, position + 1) + ["", "\u0304", "\u0301", "\u030c", "\u0300"][tone] + text.slice(position + 1)).normalize("NFC");
      }).join("");
    } catch {
      return py;
    }
  }
  // END learner pinyin
  function filename(meaning, py, version = 1) {
    const identifier = norm(meaning).toLowerCase().replace(/\s+/g, "-");
    if (!/^[a-z]+(?:-[a-z]+)*$/.test(identifier))
      throw Error("Use English words separated by spaces or hyphens for the filename.");
    if (!Number.isSafeInteger(version) || version < 1) throw Error("Invalid card version.");
    const reading = numbered(py).split("-").map((part) => /[1-5]$/.test(part) ? part : part + "5").join("-");
    return identifier + "_" + reading + (version === 1 ? "" : "_v" + version) + ".png";
  }
  function nextCardFilename(snapshot, meaning, py) {
    const base = filename(meaning, py).slice(0, -4);
    const paths = [
      ...snapshot.cards.map((card) => card.vocabulary_card_path),
      ...snapshot.objects.map((object) => object.name),
    ];
    let highest = 0;
    for (const name of paths) {
      const file = norm(name).toLowerCase();
      if (file === base + ".png") highest = Math.max(1, highest);
      if (file.startsWith(base + "_v")) {
        const version = Number(/^_v([1-9]\d*)\.png$/.exec(file.slice(base.length))?.[1]);
        if (Number.isSafeInteger(version)) highest = Math.max(highest, version);
      }
    }
    return filename(meaning, py, highest + 1);
  }
  // BEGIN learner search
  function search(entries, q) {
    const query = fold(q);
    return entries.filter((e) =>
      [e.hanzi, e.traditional_hanzi, e.pinyin, e.meaning_en, e.meaning_fr].some(
        (v) => fold(v).includes(query),
      ),
    );
  }
  // END learner search
  function validate(s) {
    if (!s || s.format !== "myCello-admin" || s.version !== 1)
      throw Error("Unsupported administration backup.");
    for (const k of [
      "entries",
      "research",
      "components",
      "cards",
      "objects",
      "buckets",
    ])
      if (!Array.isArray(s[k])) throw Error("Missing " + k);
    const ids = new Set();
    for (const e of s.entries) {
      if (!e.id || ids.has(e.id) || !norm(e.hanzi) || !norm(e.meaning_en))
        throw Error("Invalid or duplicate vocabulary entry.");
      ids.add(e.id);
    }
    for (const c of s.components)
      if (!ids.has(c.entry_id) || !ids.has(c.component_entry_id))
        throw Error("Component refers to a missing word.");
    for (const c of s.cards)
      if (c.entry_id && !ids.has(c.entry_id))
        throw Error("Card refers to a missing word.");
    for (const r of s.research)
      if (!ids.has(r.entry_id))
        throw Error("Research refers to a missing word.");
    return s;
  }
  const CARD_BUCKET = "man_vocabularyCard";
  const LEGACY_CARD_BUCKET = "mandarin-assets";
  // BEGIN learner cards
  const BUNDLED_CARD = "https://raw.githubusercontent.com/adedou2004-netizen/myCello/main/mandarin/memory-palace/hui.svg";
  const imageTypes = { png: "image/png", webp: "image/webp", jpg: "image/jpeg", jpeg: "image/jpeg" };
  const imageType = (name) => imageTypes[/\.(png|webp|jpe?g)$/i.exec(name)?.[1].toLowerCase()];
  // Both the learner and the admin exporter use this same local Markdown asset.
  function cardPromptLoader(base) {
    let template;
    return async fields => {
      const target = promptField(fields.hanzi);
      if (!target) throw Error("Choose a vocabulary term first.");
      template ||= fetch(new URL("docs/design/vocabulary_card_image_prompt.md?v=print3", base).href,
        {cache:"no-store"}).then(async response => {
        if (!response.ok) throw Error("Cannot load the card template.");
        const parts = (await response.text()).replace(/\r/g, "").split(/^## (.+)$/gm);
        const sections = new Map();
        for (let i = 1; i < parts.length; i += 2) sections.set(parts[i], parts[i+1].trim());
        for (const key of ["Request","Layout","Single","Compound","Mixed","Prepare",
          "Single additions","Compound additions","Mixed additions","Exact","Finish"]) {
          if (!sections.get(key) || /[{}]/.test(sections.get(key))) throw Error("Invalid card template.");
        }
        return sections;
      }).catch(error => { template = undefined; throw error; });
      return composeCardPrompt(await template, target, fields);
    };
  }

  function promptField(value) {
    if (typeof value !== "string") return "";
    const text = norm(value).replace(/\s+/gu, " ");
    return /[{}]|^(?:unspecified|unknown|unverified|tbd|to be written|null|undefined|n\/a)$/i.test(text) ? "" : text;
  }
  function promptReading(value) {
    const reading = displayPinyin(promptField(value));
    return /^[\p{Script=Latin}\p{M}'’ -]+$/u.test(reading) ? reading : "";
  }
  function composeCardPrompt(sections, target, fields) {
    const han = target.match(/[\p{Unified_Ideograph}〇]/gu) || [];
    const plain = han.length && han.join("") === target.replace(/\s/g, "");
    const format = !plain ? "Mixed" : han.length === 1 ? "Single" : "Compound";
    const term = plain ? han.join("") : target;
    const reading = promptReading(fields.pinyin);
    const en = promptField(fields.meaning_en), fr = promptField(fields.meaning_fr);
    const traditional = promptField(fields.traditional);
    const context = ["Simplified Hanzi: "+term];
    if (reading) context.push("Selected reading: "+reading);
    if (en) context.push("English meaning: "+en);
    if (fr) context.push("French translation: "+fr);
    if (format === "Single" && traditional !== term && /^[\p{Unified_Ideograph}〇]$/u.test(traditional))
      context.push("Traditional form: "+traditional);

    const lines = [term,reading,en,fr].filter(Boolean);
    const compact = text => text && text.length <= 48 && text.split(" ").length <= 8;
    const complete = reading && compact(en) && compact(fr);
    let exact = false;
    // Worked examples apply only to their reviewed reading and sense.
    const sample = sections.get(term)?.split("\n");
    const same = (a,b) => a.toLowerCase() === b.toLowerCase();
    if (sample && sample[1] === term && sample.length >= 5 && same(sample[2],reading) &&
        same(sample[3],en) && (!fr || same(sample[4],fr))) {
      context.push("Art direction: "+sample[0]);
      lines.splice(0,lines.length,...sample.slice(1));
      exact = true;
    } else if (format === "Mixed") {
      exact = !!complete;
    } else {
      const blocks = (fields.components || []).map(c =>
        [promptField(c.hanzi),promptReading(c.pinyin),promptField(c.meaning_en),
          format === "Single" ? promptField(c.role) : ""])
        .filter(([glyph]) => /^[\p{Unified_Ideograph}〇]+$/u.test(glyph));
      const history = format === "Single" ? promptField(fields.history) : "";
      if (format === "Single" && term === "生") {
        context.push("Use the whole form. Never decompose it into a modern equation or label 一 as ground.");
        blocks.length = 0;
      }
      const usable = format === "Single" ? blocks.slice(0,3) :
        blocks.map(b => b[0]).join("") === term ? blocks : [];
      const ready = usable.length && usable.every(([,py,gloss,role]) =>
        py && compact(gloss) && (!role || compact(role)));
      if (history) context.push("Verified origin: "+history);
      if (complete && (ready || (history && history.split(" ").length <= 15))) {
        if (ready) for (const [glyph,py,gloss,role] of usable)
          lines.push(glyph,py,role ? gloss+" · "+role : gloss);
        if (history && history.split(" ").length <= 15) lines.push("History: "+history);
        exact = true;
      } else {
        for (const block of usable) context.push("Verified component: "+block.filter(Boolean).join(" · "));
      }
    }
    return [sections.get("Request"),context.join("\n"),sections.get("Layout"),sections.get(format),
      exact ? sections.get("Exact") : sections.get("Prepare")+"\n"+sections.get(format+" additions"),
      (exact ? "Print text only:" : "Print text only — supplied lines to complete:")+"\n"+lines.join("\n"),
      sections.get("Finish")].join("\n\n");
  }
  // END learner cards
  const objectKey = (bucket, name) => JSON.stringify([bucket, name]);
  const cardKey = (card) => objectKey(card.storage_bucket, card.vocabulary_card_path);
  const cardImageAvailable = (card, inventory) => Boolean(
    card.local_image || card.local_svg || (!card.storage_bucket && card.vocabulary_card_path === BUNDLED_CARD) ||
    inventory.has(cardKey(card)),
  );
  const cardInventory = (objects) => new Set(objects.filter(({ bucket_id, name }) =>
    [CARD_BUCKET, LEGACY_CARD_BUCKET].includes(bucket_id) && imageType(name),
  ).map(({ bucket_id, name }) => objectKey(bucket_id, name)));

  function filenameIdentity(path) {
    const match = /^([a-z]+(?:-[a-z]+)*)[_+]([a-züv1-5-]+)(?:_v([2-9]|[1-9]\d+))?\.(png|webp|jpe?g)$/i.exec(path.split("/").at(-1));
    const reading = match && pinyinKey(match[2]);
    const version = match && Number(match[3] || 1);
    return reading && Number.isSafeInteger(version) && { sense: match[1].toLowerCase().replace(/-/g, " "), reading,
      suggestedName: filename(match[1], match[2], version),
      key: JSON.stringify([path.split("/").slice(0, -1), match[1].toLowerCase(), match[2].toLowerCase().replace(/-/g, ""), match[3], match[4].toLowerCase()]) };
  }

  function senseMatches(entry, identity) {
    return identity && pinyinKey(entry.pinyin) === identity.reading &&
      [entry.filenameMeaning, ...norm(entry.meaning_en).split(/[;,/]/)].some((sense) =>
        norm(sense).toLowerCase().replace(/[-\s]+/g, " ").replace(/^to /, "") === identity.sense.replace(/^to /, ""),
      );
  }

  function reconcile(s) {
    const paths = cardInventory(s.objects);
    const cardsByPath = new Map();
    for (const card of s.cards) {
      const key = cardKey(card);
      if (!cardsByPath.has(key)) cardsByPath.set(key, []);
      cardsByPath.get(key).push(card);
    }
    const objects = [...paths].map((key) => {
      const [bucket, path] = JSON.parse(key);
      return { bucket, path, known: cardsByPath.get(key) || [], identity: filenameIdentity(path) };
    });
    const currentObjects = objects.filter((o) => o.bucket === CARD_BUCKET);
    const absentCards = s.cards.filter((card) =>
      card.storage_bucket === CARD_BUCKET && !cardImageAvailable(card, paths),
    );
    const reported = new Set();
    const report = [];
    for (const { bucket, path, known, identity } of objects) {
      if (bucket === LEGACY_CARD_BUCKET && !known.length) continue;
      if (bucket === CARD_BUCKET && !known.length && s.card_reconciliation_holds?.[path]) continue;
      const candidates = s.entries.filter((entry) => senseMatches(entry, identity));
      const linked = s.entries.filter((entry) => known.some((card) => card.entry_id === entry.id));
      const repairs = bucket === CARD_BUCKET && identity ? absentCards.filter((card) =>
        filenameIdentity(card.vocabulary_card_path)?.key === identity.key,
      ) : [];
      const competing = bucket === CARD_BUCKET && identity && currentObjects.some((o) =>
        o.path !== path && o.identity?.key === identity.key && (o.known.length || !s.card_reconciliation_holds?.[o.path]),
      );
      const unlinked = known.length === 1 && !known[0].entry_id ? known[0] : null;
      const agreesWith = (card, entry) => entry &&
        (!card.subject_text || norm(card.subject_text) === norm(entry.hanzi)) &&
        (!card.pinyin || pinyinKey(card.pinyin) === pinyinKey(entry.pinyin));
      let status, match, card;
      for (const item of known) reported.add(item.id);
      if (known.length) {
        status = linked.length > 1 || (known.length > 1 && known.some((item) => !item.entry_id))
          ? "ambiguous"
          : linked.length ? "linked" : "entry missing";
        match = linked.length === 1 ? linked[0] : null;
        card = known.length === 1 ? known[0] : null;
        if (unlinked && candidates.length === 1 && agreesWith(unlinked, candidates[0])) {
          status = "match available";
          match = candidates[0];
        }
      } else if (competing || repairs.length > 1 || candidates.length > 1) {
        status = "ambiguous";
      } else if (repairs.length === 1) {
        const old = repairs[0];
        const entry = s.entries.find((e) => e.id === old.entry_id);
        if (candidates.length === 1 && (!old.entry_id || old.entry_id === candidates[0].id) &&
          agreesWith(old, entry || candidates[0])) {
          status = "path mismatch";
          match = entry || candidates[0];
          card = old;
          reported.add(old.id);
        } else {
          status = "needs review";
        }
      } else {
        match = candidates.length === 1 ? candidates[0] : null;
        status = match ? "match available" : "needs review";
      }
      report.push({
        bucket, path, status, entryId: match?.id ?? null, cardId: card?.id ?? null,
        hanzi: match?.hanzi ?? (linked.length ? linked : candidates).map((e) => e.hanzi).join(" / "),
        sense: identity?.sense ?? null,
        suggestedName: identity?.suggestedName ?? null,
      });
    }
    for (const card of s.cards) {
      if (![CARD_BUCKET, LEGACY_CARD_BUCKET].includes(card.storage_bucket) ||
        reported.has(card.id) || cardImageAvailable(card, paths)) continue;
      report.push({
        bucket: card.storage_bucket, path: card.vocabulary_card_path, status: "file missing",
        cardId: card.id, entryId: card.entry_id,
        hanzi: s.entries.find((entry) => entry.id === card.entry_id)?.hanzi || card.subject_text || "",
      });
    }
    return report;
  }

  function applyMatches(s, id = () => crypto.randomUUID()) {
    const next = structuredClone(s);
    let changed = 0;
    for (const row of reconcile(next)) {
      if (row.status !== "match available" && row.status !== "path mismatch") continue;
      const entry = next.entries.find((item) => item.id === row.entryId);
      const card = next.cards.find((item) => item.id === row.cardId);
      if (card) {
        if (row.status === "path mismatch") card.vocabulary_card_path = row.path;
        card.entry_id ??= entry.id;
      } else {
        next.cards.push({
          id: id(),
          entry_id: entry.id,
          subject_text: entry.hanzi,
          pinyin: entry.pinyin,
          sense: row.sense,
          storage_bucket: row.bucket,
          vocabulary_card_path: row.path,
          review_status: "pending",
          is_shared: false,
        });
      }
      changed++;
    }
    return { next, changed };
  }

  function cardErrors(s, entryId) {
    const e = s.entries.find((x) => x.id === entryId);
    if (!e) return ["Choose a word."];
    const r = s.research.find((x) => x.entry_id === e.id);
    const errors = [];
    if (!norm(e.pinyin) || !norm(e.meaning_en))
      errors.push("Pinyin and English meaning are required.");
    if (
      r?.verification_status !== "verified" ||
      !norm(r.verified_origin_en) ||
      !r.sources?.length
    )
      errors.push("Verified history and at least one source are required.");
    const components = s.components.filter((c) => c.entry_id === e.id);
    for (const c of components) {
      const part = s.entries.find((e) => e.id === c.component_entry_id);
      if (
        c.verification_status !== "verified" ||
        !c.role ||
        !part?.pinyin ||
        !part.meaning_en
      )
        errors.push("Each component needs verified role, pinyin and meaning.");
    }
    if (!norm(e.mnemonic))
      errors.push("Add an invented mnemonic, separate from history.");
    if (
      !e.illustration ||
      !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(
        e.illustration,
      )
    )
      errors.push("Import a PNG, JPEG or WebP illustration.");
    try {
      filename(e.filenameMeaning || e.meaning_en.split(/[;,/]/)[0].trim(), e.pinyin);
    } catch (err) {
      errors.push(err.message);
    }
    return errors;
  }
  const xml = (s) =>
    String(s ?? "").replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&apos;",
        })[c],
    );
  function lines(text, width = 58) {
    const words = norm(text).split(/\s+/),
      out = [];
    for (const word of words) {
      if (!out.length || out[out.length - 1].length + word.length + 1 > width)
        out.push(word);
      else out[out.length - 1] += " " + word;
    }
    return out;
  }
  function renderCard(s, entryId) {
    const errors = cardErrors(s, entryId);
    if (errors.length) throw Error(errors.join("\n"));
    const e = s.entries.find((x) => x.id === entryId),
      r = s.research.find((x) => x.entry_id === entryId);
    let y = 580;
    const paragraphs = [];
    function paragraph(label, text) {
      paragraphs.push(
        `<text x="54" y="${y}" font-size="24" font-weight="bold">${xml(label)}</text>`,
      );
      y += 34;
      for (const line of lines(text)) {
        paragraphs.push(
          `<text x="54" y="${y}" font-size="22">${xml(line)}</text>`,
        );
        y += 32;
      }
      y += 22;
    }
    for (const c of s.components
      .filter((x) => x.entry_id === entryId)
      .sort((a, b) => a.position - b.position)) {
      const p = s.entries.find((x) => x.id === c.component_entry_id);
      paragraph(
        "Component: " + p.hanzi + " · " + displayPinyin(p.pinyin) + " · " + p.meaning_en,
        c.role + ": " + (c.explanation_en || "Verified component."),
      );
    }
    paragraph("History — verified", r.verified_origin_en);
    paragraph("Mnemonic — invented", e.mnemonic);
    if (e.example?.hanzi) {
      paragraph(
        "Example",
        e.example.hanzi + " · " + e.example.pinyin + " · " + e.example.meaning,
      );
    }
    paragraph(
      "Sources",
      r.sources
        .map((x) => (typeof x === "string" ? x : JSON.stringify(x)))
        .join("; "),
    );
    return `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="${y + 25}" viewBox="0 0 960 ${y + 25}"><rect width="960" height="100%" rx="30" fill="#fff7f0"/><g fill="#15135d" font-family="sans-serif"><text x="54" y="180" font-size="${e.hanzi.length > 3 ? 90 : 140}">${xml(e.hanzi)}</text><text x="54" y="255" font-size="44">${xml(displayPinyin(e.pinyin))}</text><text x="54" y="315" font-size="32">${xml(e.meaning_en)}</text><text x="54" y="355" font-size="26">${xml(e.meaning_fr || "")}</text><image x="540" y="35" width="380" height="470" href="${e.illustration}"/>${paragraphs.join("")}</g></svg>`;
  }
  function promptErrors(s, entryId) {
    const e = s.entries.find((x) => x.id === entryId);
    if (!e) return ["Choose a word."];
    const r = s.research.find((x) => x.entry_id === entryId);
    const complete = (v) => !!norm(v) && !/^(unverified|to be written|tbd|unknown|null|n\/a)\b/i.test(norm(v));
    const errors = [];
    if (![e.hanzi, e.pinyin, e.meaning_en].every(complete)) errors.push("Hanzi, pinyin and English meaning are required.");
    const domains = new Set();
    for (const source of r?.sources || []) {
      let v = source;
      if (typeof v === "string" && v.startsWith("{")) {
        try { v = JSON.parse(v); } catch { continue; }
      }
      if (typeof v === "object" && v?.verified === false) continue;
      try {
        const u = new URL(typeof v === "string" ? v : v?.url || v?.reference);
        if (["http:", "https:"].includes(u.protocol)) domains.add(u.hostname.replace(/^www\./, ""));
      } catch {}
    }
    if (r?.verification_status !== "verified" || !complete(r.verified_origin_en) || domains.size < 2)
      errors.push("Verified history and two independent source URLs are required.");
    if (!complete(r?.formation_type)) errors.push("Record the character formation type.");
    if (!complete(e.mnemonic) || !["historical", "component", "invented"].includes(e.mnemonic_type))
      errors.push("Add a concrete memory trick and select its type.");
    const components = s.components.filter((x) => x.entry_id === entryId);
    if (!components.length && !r?.components_not_applicable) errors.push("Add verified components or explicitly mark decomposition not applicable.");
    for (const c of components) {
      const p = s.entries.find((x) => x.id === c.component_entry_id);
      if (c.verification_status !== "verified" || !["semantic","phonetic","both","visual_mnemonic"].includes(c.role) || ![p?.hanzi,p?.pinyin,p?.meaning_en,c.explanation_en].every(complete))
        errors.push("Each component needs verified role, Hanzi, pinyin, meaning and explanation.");
    }
    if (![e.example?.hanzi,e.example?.pinyin,e.example?.meaning].every(complete)) errors.push("Add a checked example sentence, pinyin and English translation.");
    return errors;
  }
  function researchPrompt(s, entryId) {
    const e = s.entries.find((x) => x.id === entryId);
    if (!e) throw Error("Choose a word.");
    return [
      "Research request ONLY — do not generate an image.",
      "Word: " + e.hanzi + " · " + e.pinyin + " · " + e.meaning_en,
      "Verify simplified/traditional forms, reading, meaning, formation type, historical origin, ancient forms and actual component roles. Cross-check at least two independent sources, prioritizing Outlier, CUHK, Dong Chinese, Chinese Etymology and Wiktionary. Give actual URLs and document uncertainty.",
      "Provide a vivid memory trick and label its type historical, component or invented; never confuse invention with history. Include a checked example sentence with pinyin and English. State explicitly when component decomposition is not applicable. Return research for manual review and entry in the local administration."
    ].join("\n");
  }
  function prompt(s, entryId) {
    const errors = promptErrors(s, entryId);
    if (errors.length) throw Error("Research Required: " + errors.join(" "));
    const e = s.entries.find((x) => x.id === entryId);
    const r = s.research.find((x) => x.entry_id === entryId);
    const components = s.components.filter((x) => x.entry_id === entryId).map(c => {
      const p = s.entries.find(x => x.id === c.component_entry_id);
      return { hanzi: p.hanzi, pinyin: p.pinyin, meaning: p.meaning_en, role: c.role, explanation: c.explanation_en };
    });
    return [
      "Create a DRAFT vocabulary card for " + e.hanzi + " (" + e.pinyin + "), meaning " + e.meaning_en + (e.meaning_fr ? "; French: " + e.meaning_fr : "") + ".",
      "Mandatory portrait orientation, 2:3 aspect ratio, target 1024 × 1536 pixels. Smartphone-readable vertical layout, very large correct Hanzi, tone-marked pinyin and meaning, generous margins and high contrast. No square or landscape cards.",
      "Formation type: " + r.formation_type,
      "Verified history: " + r.verified_origin_en,
      "Sources (research reference only; do not print lengthy URLs on artwork): " + JSON.stringify(r.sources),
      "Components: " + (components.length ? JSON.stringify(components) : "Decomposition not applicable."),
      "Memory trick (" + e.mnemonic_type + "; clearly separate from historical facts): " + e.mnemonic,
      "Example: " + e.example.hanzi + " · " + e.example.pinyin + " · " + e.example.meaning,
      "Vivid consistent watercolor illustration showing the memory trick. Use large component Hanzi, pinyin and meanings where relevant. Do not invent historical claims. Keep as Draft until explicit approval; never upload or publish automatically."
    ].join("\n");
  }
  const api = {
    norm,
    fold,
    numbered,
    displayPinyin,
    pinyinKey,
    filename,
    nextCardFilename,
    search,
    validate,
    CARD_BUCKET,
    LEGACY_CARD_BUCKET,
    BUNDLED_CARD,
    imageType,
    cardPromptLoader,
    cardFilenameMatches: (name, entry) => senseMatches(entry, filenameIdentity(name)),
    cardInventory,
    cardImageAvailable,
    reconcile,
    applyMatches,
    cardErrors,
    renderCard,
    prompt,
    promptErrors,
    researchPrompt,
  };
  if (typeof module !== "undefined") module.exports = api;
  else root.AdminCore = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
