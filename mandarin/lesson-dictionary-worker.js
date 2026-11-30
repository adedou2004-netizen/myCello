"use strict";

// CC-CEDICT by the CC-CEDICT contributors, published by MDBG, CC BY-SA 4.0.
// https://www.mdbg.net/chinese/dictionary?page=cc-cedict
// https://creativecommons.org/licenses/by-sa/4.0/
const dictionaryURL = "https://raw.githubusercontent.com/liamsaliba/cc-cedict-stardict/99cabc3c8d7f9f65e4fe815a123d328bed2607b6/data/cedict_ts.u8";
const cacheName = "mycello-lesson-dictionary-v1";
let dictionary;
let latestRequest=0;

async function loadDictionary() {
  const cache = await self.caches?.open(cacheName).catch(() => null);
  const cached = await cache?.match(dictionaryURL).catch(() => null);
  if (cached) return (await cached.text()).split("\n");
  const response = await fetch(dictionaryURL, {
    credentials: "omit",
    referrerPolicy: "no-referrer",
    signal: AbortSignal.timeout?.(25000)
  });
  if (!response.ok) throw Error("Dictionary download failed.");
  const text = await response.text();
  if (!text.startsWith("# CC-CEDICT")) throw Error("Invalid dictionary download.");
  await cache?.put(dictionaryURL, new Response(text)).catch(() => {});
  return text.split("\n");
}

const numberedKey = value => value.toLowerCase().replace(/ü|u:/g, "v")
  .replace(/[\s'’_-]/g, "").replace(/5(?=[a-z]|$)/g, "");
const lettersOnly = value => value.replace(/[1-5]/g, "");
const englishKey = value => (value.toLowerCase().match(/[a-z0-9]+/g) || []).join(" ");
const entryFormat = /^(\S+) (\S+) \[([^\]]+)\] \/(.+)\/\s*$/;
const resultLimit = 20;

function searchDictionary(lines, {query, pinyinKey, explicitTone}) {
  const chinese = /\p{Script=Han}/u.test(query);
  const english = englishKey(query);
  const firstEnglishWord = english.split(" ")[0];
  const paddedEnglish = " " + english + " ";
  const untoned = pinyinKey && lettersOnly(pinyinKey);
  const matches = [];
  const nearbyReadings = [];

  for (const line of lines) {
    if (line.startsWith("#") || (chinese && !line.startsWith(query + " ") && !line.includes(" " + query + " ["))) continue;
    const fields = entryFormat.exec(line);
    if (!fields) continue;
    const [, traditional, simplified, pinyin, definition] = fields;
    const reading = numberedKey(pinyin);
    const sameSyllables = untoned && lettersOnly(reading) === untoned;
    const senses = definition.split("/");
    let rank = chinese || (sameSyllables && (!explicitTone || reading === pinyinKey)) ? 0 : Infinity;
    if (!chinese && !explicitTone && english && definition.toLowerCase().includes(firstEnglishWord)) {
      for (const sense of senses) {
        const gloss = englishKey(sense).replace(/^to /, "");
        if (gloss === english) rank = 0;
        else if ((" " + gloss + " ").includes(paddedEnglish)) rank = Math.min(rank, 1);
      }
    }
    if (rank === Infinity && (!explicitTone || !sameSyllables)) continue;
    const word = {
      id: "cedict:" + traditional + ":" + simplified + ":" + reading,
      simplified, traditional, pinyin, meaning: senses.slice(0, 4).join("; "),
      type: [...simplified].length === 1 ? "character" : "expression",
      status: "new", source: "CC-CEDICT", srsEligible: false
    };
    if (rank === Infinity) nearbyReadings.push({word, rank: 0});
    else matches.push({word, rank});
  }

  const approximateTones = !matches.length && nearbyReadings.length > 0;
  const candidates = approximateTones ? nearbyReadings : matches;
  candidates.sort((a, b) => a.rank - b.rank || a.word.simplified.length - b.word.simplified.length);
  const words = new Map();
  for (const {word} of candidates) {
    if (!words.has(word.id)) words.set(word.id, word);
    if (words.size > resultLimit) break;
  }
  return {words: [...words.values()].slice(0, resultLimit), approximateTones, more: words.size > resultLimit};
}

self.onmessage = async ({data}) => {
  latestRequest=data.request;
  try {
    if (!dictionary) dictionary = loadDictionary().catch(error => {
      dictionary = null;
      throw error;
    });
    const lines=await dictionary;
    if(data.request===latestRequest) self.postMessage({request:data.request,...searchDictionary(lines,data)});
  } catch {
    if(data.request===latestRequest) self.postMessage({request:data.request,unavailable:true});
  }
};
