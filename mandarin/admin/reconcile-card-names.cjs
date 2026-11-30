"use strict";

const { createHash, randomUUID } = require("node:crypto");
const { spawnSync } = require("node:child_process");
const path = require("node:path");
const Core = require("./core.js");
const { loadStorageKey } = require("./server.cjs");

const project = "https://dbqrenlvinqheyjppxby.supabase.co";
const bucket = Core.CARD_BUCKET;
const plan = [
  ["apple_ping2guo3.png", "apple_ping2-guo3.png"],
  ["beginner_chu1xue2zhe3.png", "beginner_chu1-xue2-zhe3.png"],
  ["front_qian.png", "front_qian2.png", "前"],
  ["green_lu4.png", "green_lv4.png"],
  ["me_wo3.png", "i_wo3.png"],
  ["meet_jian4.webp", "meet_jian4.png"],
  ["meet_jian4mian4.png", "meet_jian4-mian4.png"],
  ["mouth_zui3ba.png", "mouth_zui3-ba5.png"],
  ["possessive-particle_de.png", "possessive-particle_de5.png"],
  ["strawberry_cao3mei2.png", "strawberry_cao3-mei2.png"],
  ["sunrise_ri4chu1.png", "sunrise_ri4-chu1.png"],
  ["two+er4.png", "two_er4.png", "二"],
  ["watermelon_xi1gua1.png", "watermelon_xi1-gua1.png"],
];
const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
const isPng = (bytes) => bytes.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex"));
const endpoint = (name, read = true) =>
  "/storage/v1/object/" + (read ? "authenticated/" : "") + bucket + "/" + encodeURIComponent(name);
const table = (name, query) => "/rest/v1/" + name + "?" + new URLSearchParams(query);

function headersFor(key) {
  if (key?.startsWith("sb_secret_")) return { apikey: key };
  try {
    if (JSON.parse(Buffer.from(key.split(".")[1], "base64url")).role === "service_role")
      return { apikey: key, Authorization: "Bearer " + key };
  } catch {}
  throw Error("Set MYCELLO_SUPABASE_KEY in mandarin/admin/.data/.env.local before applying.");
}

function convertWebp(bytes) {
  const env = { ...process.env };
  for (const name of ["MYCELLO_SUPABASE_KEY", "SUPABASE_SERVICE_ROLE_KEY", "SUPABASE_SECRET_KEY"]) delete env[name];
  const python = process.env.MYCELLO_CARD_PYTHON || path.join(__dirname, "../local-card-generator/.venv/Scripts/python.exe");
  const code = [
    "from io import BytesIO",
    "from PIL import Image",
    "import sys",
    "source = Image.open(BytesIO(sys.stdin.buffer.read()))",
    "assert source.format == 'WEBP' and getattr(source, 'n_frames', 1) == 1",
    "source = source.convert('RGBA')",
    "output = BytesIO()",
    "source.save(output, format='PNG')",
    "decoded = Image.open(output).convert('RGBA')",
    "assert decoded.size == source.size and decoded.tobytes() == source.tobytes()",
    "sys.stdout.buffer.write(output.getvalue())",
  ].join("\n");
  const result = spawnSync(python, ["-c", code], { input: bytes, env, maxBuffer: 50 * 1024 * 1024 });
  if (result.status !== 0 || !isPng(result.stdout))
    throw Error("WebP conversion failed. Configure MYCELLO_CARD_PYTHON with a Python interpreter that has Pillow.");
  return result.stdout;
}

async function reconcile({ cloud, readLocal, saveLocal, convert = convertWebp, log = console.log }) {
  const { snapshot, tag } = await readLocal();
  const entries = new Map();
  const images = [];

  async function download(name, optional = false) {
    const response = await cloud(endpoint(name));
    if (optional && (response.status === 404 ||
      (response.status === 400 && Number((await response.clone().json().catch(() => ({}))).statusCode) === 404))) return null;
    if (!response.ok) throw Error("Storage read failed for " + name + " (HTTP " + response.status + ").");
    return Buffer.from(await response.arrayBuffer());
  }
  async function rows(route, options) {
    const response = await cloud(route, options);
    if (!response.ok) throw Error("Vocabulary database request failed (HTTP " + response.status + ").");
    return response.json();
  }

  // Check every source, conversion, destination, and approved association before writing.
  for (const [original, corrected, hanzi] of plan) {
    const source = await download(original);
    const bytes = original.endsWith(".webp") ? convert(source) : source;
    if (!isPng(bytes)) throw Error("Source is not a PNG: " + original);
    const existing = await download(corrected, true);
    const digest = hash(bytes);
    if (existing && hash(existing) !== digest) throw Error("Different artwork already exists at " + corrected);
    if (hanzi) {
      const candidates = await rows(table("man_entries", { select: "id,hanzi,pinyin,meaning_en", hanzi: "eq." + hanzi }));
      const tone = corrected.split("_")[1].split(".")[0];
      const matching = candidates.filter((entry) =>
        Core.pinyinKey(entry.pinyin) === Core.pinyinKey(tone) &&
        entry.meaning_en.toLowerCase().split(/[;,/]/).some((sense) => sense.trim() === corrected.split("_")[0]),
      );
      if (matching.length !== 1 || !snapshot.entries.some((entry) => entry.id === matching[0].id))
        throw Error("Association is no longer unambiguous in the live catalog and local snapshot: " + corrected);
      entries.set(corrected, matching[0]);
    }
    const records = await rows(table("vocabulary_cards", {
      storage_bucket: "eq." + bucket, vocabulary_card_path: "in.(" + original + "," + corrected + ")",
      select: "id,entry_id,review_status,is_shared,vocabulary_card_path",
    }));
    if (new Set(records.map((row) => row.entry_id)).size !== records.length)
      throw Error("Card records already compete for the same entry and path: " + corrected);
    if (hanzi && records.some((row) => row.entry_id && row.entry_id !== entries.get(corrected).id))
      throw Error("Existing record has a different entry: " + corrected);
    images.push({ original, corrected, bytes, digest, existing, records });
  }

  const holds = snapshot.card_reconciliation_holds ??= {};
  const hold = (name, reason) => {
    if (holds[name] === reason) return 0;
    holds[name] = reason;
    return 1;
  };
  let created = 0, updated = 0, linked = 0, localChanges = 0;
  for (const name of ["possessive-particle_de5.png", "to-be-at_zai4.png", "younger-sister_mei4.png"])
    localChanges += hold(name, "Duplicate of approved legacy artwork");
  for (const { original, corrected, bytes, digest, existing, records } of images) {
    if (!existing) {
      const response = await cloud(endpoint(corrected, false), {
        method: "POST", headers: { "Content-Type": "image/png", "x-upsert": "false" }, body: bytes,
      });
      if (!response.ok) throw Error("Storage create failed for " + corrected + " (HTTP " + response.status + ").");
      created++;
    }
    if (hash(await download(corrected)) !== digest) throw Error("Destination integrity check failed for " + corrected);
    const entry = entries.get(corrected);
    for (const record of records) {
      const patch = {};
      if (record.vocabulary_card_path === original) patch.vocabulary_card_path = corrected;
      if (!record.entry_id && entry) patch.entry_id = entry.id;
      if (!Object.keys(patch).length) continue;
      const [saved] = await rows(table("vocabulary_cards", {
        id: "eq." + record.id, storage_bucket: "eq." + bucket, vocabulary_card_path: "eq." + record.vocabulary_card_path,
        review_status: "eq." + record.review_status, is_shared: "eq." + record.is_shared,
        entry_id: record.entry_id ? "eq." + record.entry_id : "is.null",
      }), {
        method: "PATCH", headers: { "Content-Type": "application/json", Prefer: "return=representation" },
        body: JSON.stringify(patch),
      });
      if (!saved || saved.vocabulary_card_path !== corrected || saved.review_status !== record.review_status ||
        saved.is_shared !== record.is_shared || saved.entry_id !== (patch.entry_id || record.entry_id))
        throw Error("Could not verify the updated card record for " + corrected);
      updated++;
    }
    if (entry && !records.length) {
      const [saved] = await rows(table("vocabulary_cards", { select: "id,entry_id,vocabulary_card_path,review_status,is_shared" }), {
        method: "POST", headers: { "Content-Type": "application/json", Prefer: "return=representation" },
        body: JSON.stringify({
          entry_id: entry.id, subject_text: entry.hanzi, subject_type: "character", pinyin: entry.pinyin,
          sense: corrected.split("_")[0], storage_bucket: bucket, vocabulary_card_path: corrected,
          review_status: "pending", is_shared: false,
        }),
      });
      if (saved?.entry_id !== entry.id || saved.vocabulary_card_path !== corrected || saved.review_status !== "pending" || saved.is_shared)
        throw Error("Could not verify the new Draft association for " + corrected);
      linked++;
    }

    if (!snapshot.objects.some((item) => item.bucket_id === bucket && item.name === corrected)) {
      snapshot.objects.push({ bucket_id: bucket, name: corrected });
      localChanges++;
    }
    localChanges += hold(original, "Preserved original of " + corrected);
    const local = snapshot.cards.filter((card) => card.storage_bucket === bucket &&
      [original, corrected].includes(card.vocabulary_card_path));
    for (const card of local) {
      if (card.vocabulary_card_path === original) {
        card.vocabulary_card_path = corrected;
        localChanges++;
      }
      if (entry && !card.entry_id) {
        card.entry_id = entry.id;
        localChanges++;
      }
    }
    if (entry && !local.length) {
      snapshot.cards.push({
        id: randomUUID(), entry_id: entry.id, subject_text: entry.hanzi, pinyin: entry.pinyin,
        sense: corrected.split("_")[0], storage_bucket: bucket, vocabulary_card_path: corrected,
        review_status: "pending", is_shared: false,
      });
      localChanges++;
    }
    log(original + " → " + corrected + " · PNG and SHA-256 verified");
  }
  if (localChanges) await saveLocal(Core.validate(snapshot), tag);
  const previewCards = snapshot.cards.filter((card) =>
    card.storage_bucket === bucket && images.some((image) => image.corrected === card.vocabulary_card_path),
  );
  return { created, updated, linked, localChanges, previewCards };
}

async function main() {
  if (process.argv[2] !== "--apply") {
    for (const [source, target] of plan) console.log(source + " → " + target);
    return;
  }
  const headers = headersFor(await loadStorageKey());
  const local = "http://127.0.0.1:" + Number(process.env.MYCELLO_ADMIN_PORT || 8765);
  async function verifyPreview(card) {
    const response = await fetch(local + "/api/card-image?id=" + encodeURIComponent(card.id), { signal: AbortSignal.timeout(25000) });
    if (!response.ok || !isPng(Buffer.from(await response.arrayBuffer())))
      throw Error("Local admin preview failed for " + card.vocabulary_card_path + " (HTTP " + response.status + ").");
  }
  const result = await reconcile({
    cloud: (route, options) => fetch(project + route, {
      ...options, headers: { ...headers, ...options?.headers }, signal: AbortSignal.timeout(60000), redirect: "error",
    }),
    async readLocal() {
      const response = await fetch(local + "/api/data");
      if (!response.ok) throw Error("Start the local admin with its installed snapshot first.");
      const snapshot = Core.validate(await response.json());
      for (const [storageBucket, name] of [[bucket, "drink_he1.png"], [Core.LEGACY_CARD_BUCKET, "drink_he.png"]]) {
        const sample = snapshot.cards.find((card) => card.storage_bucket === storageBucket && card.vocabulary_card_path === name);
        if (!sample) throw Error("The installed snapshot is missing the expected preview sample: " + name);
        await verifyPreview(sample);
      }
      return { snapshot, tag: response.headers.get("etag") };
    },
    async saveLocal(snapshot, tag) {
      const response = await fetch(local + "/api/data", {
        method: "PUT", headers: { "Content-Type": "application/json", "If-Match": tag }, body: JSON.stringify(snapshot),
      });
      if (!response.ok) throw Error("Local save failed (HTTP " + response.status + "). Rerun to reconcile the local snapshot.");
    },
  });
  const { previewCards, ...counts } = result;
  for (const card of previewCards) await verifyPreview(card);
  console.log({ ...counts, previewsVerified: previewCards.length });
}

if (require.main === module) main().catch((error) => { console.error(error.message); process.exitCode = 1; });
module.exports = { reconcile, convertWebp, plan };
