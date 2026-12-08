// Thin client for the Free Dictionary API (https://dictionaryapi.dev/)
// GET https://api.dictionaryapi.dev/api/v2/entries/en/<word>
(function () {
  const BASE = "https://api.dictionaryapi.dev/api/v2/entries/en/";
  const CACHE_KEY = "spellwise.cache.v1";
  const memory = new Map();
  let disk = {};
  try { disk = JSON.parse(localStorage.getItem(CACHE_KEY) || "{}"); } catch (_) { disk = {}; }

  function persist(word, data) {
    disk[word] = data;
    const keys = Object.keys(disk);
    if (keys.length > 300) delete disk[keys[0]]; // keep cache bounded
    try { localStorage.setItem(CACHE_KEY, JSON.stringify(disk)); } catch (_) { /* quota */ }
  }

  function fixAudio(url) {
    if (!url) return "";
    return url.startsWith("//") ? "https:" + url : url;
  }

  // Merge the API's array of entries into one friendly object.
  function normalize(entries) {
    const first = entries[0];
    const phonetics = entries.flatMap(e => e.phonetics || []);
    const audio = fixAudio((phonetics.find(p => p.audio && /-us\.mp3$/.test(p.audio)) ||
                            phonetics.find(p => p.audio) || {}).audio);
    const phonetic = first.phonetic || (phonetics.find(p => p.text) || {}).text || "";
    const meanings = [];
    entries.forEach(e => (e.meanings || []).forEach(m => {
      meanings.push({
        partOfSpeech: m.partOfSpeech,
        definitions: (m.definitions || []).map(d => ({
          definition: d.definition, example: d.example || "",
          synonyms: d.synonyms || [], antonyms: d.antonyms || []
        })),
        synonyms: m.synonyms || [], antonyms: m.antonyms || []
      });
    }));
    return {
      word: first.word, phonetic, audio, meanings,
      origin: first.origin || "",
      sourceUrls: [...new Set(entries.flatMap(e => e.sourceUrls || []))]
    };
  }

  class NotFoundError extends Error {}

  async function lookup(rawWord) {
    const word = String(rawWord || "").trim().toLowerCase();
    if (!word) throw new NotFoundError("Please enter a word.");
    if (memory.has(word)) return memory.get(word);
    if (disk[word]) { memory.set(word, disk[word]); return disk[word]; }

    let res;
    try {
      res = await fetch(BASE + encodeURIComponent(word));
    } catch (_) {
      throw new Error("Couldn't reach the dictionary. Check your internet connection.");
    }
    if (res.status === 404) {
      const body = await res.json().catch(() => ({}));
      throw new NotFoundError(body.message || `No definitions found for "${word}".`);
    }
    if (!res.ok) throw new Error(`Dictionary service error (${res.status}). Try again shortly.`);
    const data = normalize(await res.json());
    memory.set(word, data);
    persist(word, data);
    return data;
  }

  window.DictionaryAPI = { lookup, NotFoundError };
})();
