function createVocabularyCardLibrary(supabaseUrl, apiKey) {
  const headers = { apikey: apiKey, Authorization: "Bearer " + apiKey };
  const catalogKey = "mandarinVocabularyCardCatalog";
  const storagePrefix = supabaseUrl + "/storage/v1/object/";
  const memoryImages = new Map();
  let imageStore;
  let catalog = [];
  let catalogAvailable = false;
  try {
    const saved = JSON.parse(localStorage.getItem(catalogKey));
    if (Array.isArray(saved)) catalog = saved;
  } catch {}

  function openImageStore() {
    return imageStore ??= new Promise(resolve => {
      if (!globalThis.indexedDB) return resolve(null);
      const request = indexedDB.open("mandarinVocabularyCardImages", 1);
      request.onupgradeneeded = () => request.result.createObjectStore("images");
      request.onsuccess = () => resolve(request.result);
      request.onerror = request.onblocked = () => resolve(null);
    }).catch(() => null);
  }

  async function cacheImage(key, blob) {
    const store = await openImageStore();
    if (!store) return;
    return new Promise(resolve => {
      const tx = store.transaction("images", blob ? "readwrite" : "readonly");
      const images = tx.objectStore("images");
      const request = blob ? images.put(blob, key) : images.get(key);
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = tx.onerror = () => resolve();
    }).catch(() => undefined);
  }

  function cardUrl(card) {
    if (!card.storage_bucket) return card.vocabulary_card_path;
    const key = card.vocabulary_card_path.split("/").map(encodeURIComponent).join("/");
    return storagePrefix + "authenticated/" + encodeURIComponent(card.storage_bucket) + "/" + key;
  }

  // Also recognize paths saved by previous releases in local study records.
  function canonicalCardUrl(url) {
    if (typeof url !== "string" || !url.startsWith(storagePrefix)) return url;
    return url.split("?")[0].replace(
      /\/object\/(?:sign|public|authenticated)\//,
      "/object/authenticated/"
    );
  }

  async function imageUrl(card) {
    const url = cardUrl(card);
    if (url === "https://raw.githubusercontent.com/adedou2004-netizen/myCello/main/mandarin/memory-palace/hui.svg") {
      return "./memory-palace/hui.svg";
    }
    if (!card.storage_bucket && !/^https:\/\//i.test(url)) throw Error("Invalid card URL.");
    if (memoryImages.has(url)) return memoryImages.get(url);
    let blob = await cacheImage(url);
    if (!blob) {
      const options = { signal: AbortSignal.timeout(8000) };
      if (card.storage_bucket) options.headers = headers;
      const response = await fetch(url, options);
      if (!response.ok) throw Error("Card image request failed (" + response.status + ").");
      blob = await response.blob();
      if (!blob.type.startsWith("image/")) throw Error("Storage did not return an image.");
      await cacheImage(url, blob);
    }
    if (!memoryImages.has(url)) memoryImages.set(url, URL.createObjectURL(blob));
    return memoryImages.get(url);
  }

  let loading;
  function refresh() {
    if (loading) return loading;
    loading = (async () => {
      catalogAvailable = false;
      const rows = [];
      const query = new URLSearchParams({
        select: "id,subject_type,subject_text,pinyin,sense,storage_bucket,vocabulary_card_path,title,note",
        is_shared: "eq.true",
        review_status: "eq.approved",
        order: "id",
        limit: "500"
      });
      try {
        for (let offset = 0; ; offset += 500) {
          query.set("offset", offset);
          const result = await fetch(supabaseUrl + "/rest/v1/vocabulary_cards?" + query, {
            headers, signal: AbortSignal.timeout(5000)
          });
          if (!result.ok) return;
          const page = await result.json();
          if (!Array.isArray(page)) return;
          rows.push(...page);
          if (page.length < 500) break;
        }
        catalog = rows;
        catalogAvailable = true;
        localStorage.setItem(catalogKey, JSON.stringify(catalog));
      } catch {}
    })().finally(() => { loading = null; });
    return loading;
  }

  function cardsFor(entry) {
    const headword = entry.simplified.trim().normalize("NFC");
    const reading = entry.pinyin?.trim().normalize("NFC");
    const types = ["word", "expression"].includes(entry.type) ? ["word", "expression"] : [entry.type];
    return catalog.filter(card => card.subject_text === headword && types.includes(card.subject_type))
      .sort((a, b) => {
        const score = card => Number(Boolean(reading && card.pinyin === reading)) * 2
          + Number(card.storage_bucket === "man_vocabularyCard");
        return score(b) - score(a);
      });
  }

  return { refresh, cardsFor, imageUrl, cardUrl, canonicalCardUrl, isCurrent: () => catalogAvailable };
}
