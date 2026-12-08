/* SpellWise: spelling games powered by the Free Dictionary API */
(function () {
  "use strict";
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const rand = n => Math.floor(Math.random() * n);

  /* ---------------- Game modes ---------------- */
  const MODES = {
    bee:      { name: "Spelling Bee",     icon: "🐝", desc: "Hear the word, read the clue, type the spelling." },
    choose:   { name: "Spot the Spelling", icon: "🔍", desc: "Pick the correctly spelled word out of four." },
    scramble: { name: "Word Scramble",    icon: "🔀", desc: "Unscramble the letter tiles to match the clue." },
    missing:  { name: "Missing Letters",  icon: "🧩", desc: "Fill in the blanks to complete the word." }
  };

  let selectedMode = "bee";
  let selectedSource = "beginner";

  /* ---------------- Audio ---------------- */
  let currentAudio = null;
  function speak(text) {
    if (!("speechSynthesis" in window)) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "en-US"; u.rate = 0.85;
    const v = speechSynthesis.getVoices().find(v => v.lang === "en-US");
    if (v) u.voice = v;
    speechSynthesis.speak(u);
  }
  function pronounce(entry) {
    if (currentAudio) { currentAudio.pause(); currentAudio = null; }
    if (entry.audio) {
      currentAudio = new Audio(entry.audio);
      currentAudio.play().catch(() => speak(entry.word));
    } else {
      speak(entry.word);
    }
  }

  /* ---------------- Helpers on API data ---------------- */
  // Hide the answer (and its inflections) inside clues.
  function mask(text, word) {
    if (!text) return "";
    const w = word.toLowerCase();
    const stem = w.length > 4 ? w.replace(/(e|y|ies|es|s)$/, "") : w;
    const re = new RegExp("\\b" + stem.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\w*", "gi");
    return text.replace(re, "_____");
  }
  function bestClue(entry) {
    for (const m of entry.meanings) {
      for (const d of m.definitions) {
        if (d.definition && d.definition.length > 12) {
          return { pos: m.partOfSpeech, def: mask(d.definition, entry.word), example: mask(d.example, entry.word) };
        }
      }
    }
    const m = entry.meanings[0] || { partOfSpeech: "", definitions: [{ definition: "" }] };
    return { pos: m.partOfSpeech, def: mask(m.definitions[0].definition, entry.word), example: "" };
  }

  // Plausible misspellings for "Spot the Spelling".
  function misspellings(word, count = 3) {
    const w = word.toLowerCase();
    const out = new Set();
    const vowels = "aeiou";
    const rules = [
      s => s.replace(/(.)\1/, "$1"),                               // drop a double letter
      s => { const i = 1 + rand(s.length - 2); return /[a-z]/.test(s[i]) && !vowels.includes(s[i]) ? s.slice(0, i) + s[i] + s.slice(i) : s; }, // double a consonant
      s => s.includes("ie") ? s.replace("ie", "ei") : s.replace("ei", "ie"),
      s => { const i = rand(s.length - 1); return s.slice(0, i) + s[i + 1] + s[i] + s.slice(i + 2); }, // swap neighbours
      s => { const idx = [...s].map((c, i) => vowels.includes(c) ? i : -1).filter(i => i > 0); if (!idx.length) return s;
             const i = idx[rand(idx.length)]; const r = vowels.replace(s[i], ""); return s.slice(0, i) + r[rand(r.length)] + s.slice(i + 1); },
      s => s.replace(/ance$/, "ence").replace(/ible$/, "able").replace(/ant$/, "ent") !== s ? s.replace(/ance$/, "ence").replace(/ible$/, "able").replace(/ant$/, "ent")
           : s.replace(/ence$/, "ance").replace(/able$/, "ible").replace(/ent$/, "ant"),
      s => { const i = 1 + rand(s.length - 2); return s.slice(0, i) + s.slice(i + 1); }, // drop a letter
      s => s.replace(/c/, "s").replace(/ph/, "f")
    ];
    let guard = 0;
    while (out.size < count && guard++ < 200) {
      let s = rules[rand(rules.length)](w);
      if (Math.random() < 0.25) s = rules[rand(rules.length)](s);
      if (s && s !== w && s.length > 1) out.add(s);
    }
    return [...out];
  }

  /* ---------------- Toast ---------------- */
  let toastTimer;
  function toast(msg) {
    const t = $("#toast");
    t.textContent = msg; t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (t.hidden = true), 2200);
  }

  /* ---------------- Navigation ---------------- */
  function show(view) {
    $$(".tab").forEach(t => t.classList.toggle("active", t.dataset.view === view));
    $$(".view").forEach(v => v.classList.toggle("active", v.id === "view-" + view));
    if (view === "words") renderMyWords();
    if (view === "progress") renderProgress();
    if (view === "play" && $("#game").hidden && $("#results").hidden) renderSetup();
  }
  $$(".tab").forEach(t => t.addEventListener("click", () => show(t.dataset.view)));
  function updateXP() { $("#xp-total").textContent = Store.state.xp; }

  /* ---------------- Setup screen ---------------- */
  function sources() {
    const list = Object.entries(WORD_LISTS).map(([id, l]) => ({ id, name: l.name, blurb: l.blurb, words: l.words }));
    list.push({ id: "mine", name: "My Words", blurb: `${Store.state.myWords.length} saved words`, words: Store.state.myWords });
    const review = Store.reviewWords();
    list.push({ id: "review", name: "Review Mistakes", blurb: `${review.length} words to retry`, words: review });
    return list;
  }

  function renderSetup() {
    $("#mode-grid").innerHTML = Object.entries(MODES).map(([id, m]) => `
      <button class="option ${id === selectedMode ? "selected" : ""}" data-mode="${id}">
        <span class="opt-icon">${m.icon}</span><b>${m.name}</b><small>${m.desc}</small>
      </button>`).join("");
    $("#source-grid").innerHTML = sources().map(s => `
      <button class="option compact ${s.id === selectedSource ? "selected" : ""}" data-source="${s.id}" ${s.words.length < 4 ? "disabled" : ""}>
        <b>${esc(s.name)}</b><small>${esc(s.words.length < 4 && (s.id === "mine" || s.id === "review") ? (s.id === "mine" ? "Save at least 4 words first" : "No mistakes yet. Nice!") : s.blurb)}</small>
      </button>`).join("");
    $$("[data-mode]").forEach(b => b.onclick = () => { selectedMode = b.dataset.mode; renderSetup(); });
    $$("[data-source]").forEach(b => b.onclick = () => { selectedSource = b.dataset.source; renderSetup(); });
  }

  $("#start-btn").addEventListener("click", () => {
    const src = sources().find(s => s.id === selectedSource);
    if (!src || src.words.length < 4) { selectedSource = "beginner"; return startGame(WORD_LISTS.beginner.words); }
    startGame(src.words);
  });

  /* ---------------- Game engine ---------------- */
  let G = null;

  function startGame(words) {
    G = {
      mode: selectedMode, pool: shuffle(words), poolIdx: 0,
      total: Number($("#rounds").value), round: 0, score: 0, streak: 0, bestStreak: 0, xp: 0,
      missed: [], current: null, answered: false, hints: 0, prefetch: null
    };
    G.total = Math.min(G.total, words.length);
    $("#setup").hidden = true; $("#results").hidden = true; $("#game").hidden = false;
    nextRound();
  }

  // Get the next word from the pool that the API actually knows.
  async function fetchNextEntry() {
    while (G && G.poolIdx < G.pool.length) {
      const w = G.pool[G.poolIdx++];
      try {
        const e = await DictionaryAPI.lookup(w);
        if (e.meanings.length) return e;
      } catch (err) {
        if (!(err instanceof DictionaryAPI.NotFoundError)) throw err;
      }
    }
    return null;
  }

  async function nextRound() {
    if (!G) return;
    if (G.round >= G.total) return endGame();
    G.round++; G.answered = false; G.hints = 0;
    updateGameHead();
    $("#game-card").innerHTML = `<div class="loading">Loading word…</div>`;
    try {
      const entry = await (G.prefetch || fetchNextEntry());
      G.prefetch = null;
      if (!G) return;
      if (!entry) { G.total = G.round - 1; return endGame(); }
      G.current = entry;
      G.prefetch = fetchNextEntry().catch(() => null); // warm up the next word
      renderRound();
    } catch (err) {
      $("#game-card").innerHTML = `<p class="error">${esc(err.message)}</p>
        <button class="btn primary" id="retry-btn">Try again</button>`;
      $("#retry-btn").onclick = () => { G.round--; nextRound(); };
    }
  }

  function updateGameHead() {
    $("#g-score").textContent = G.score;
    $("#g-streak").textContent = G.streak;
    $("#progress-fill").style.width = ((G.round - 1) / G.total * 100) + "%";
  }

  function clueHTML(clue, { listen = true } = {}) {
    return `
      <div class="round-meta">Word ${G.round} of ${G.total} · ${MODES[G.mode].icon} ${MODES[G.mode].name}</div>
      ${listen ? `<button class="btn listen" id="listen-btn" title="Hear the word">🔊 Hear it</button>` : ""}
      <div class="clue">
        ${clue.pos ? `<span class="pos">${esc(clue.pos)}</span>` : ""}
        <p class="def">${esc(clue.def)}</p>
        ${clue.example ? `<p class="example">“${esc(clue.example)}”</p>` : ""}
      </div>`;
  }

  function renderRound() {
    const e = G.current, word = e.word.toLowerCase(), clue = bestClue(e), card = $("#game-card");

    if (G.mode === "bee") {
      card.innerHTML = clueHTML(clue) + `
        <form id="answer-form" class="answer">
          <input id="answer" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Type the spelling…" />
          <button class="btn primary" type="submit">Check</button>
        </form>
        <div class="hint-row">
          <button class="btn ghost small" id="hint-len">Letter count (−2 XP)</button>
          <button class="btn ghost small" id="hint-first">First letter (−2 XP)</button>
          <button class="btn ghost small" id="skip-btn">Skip</button>
        </div>
        <p class="hint" id="hint-out"></p>`;
      $("#answer").focus();
      $("#answer-form").onsubmit = ev => { ev.preventDefault(); const v = $("#answer").value.trim(); if (v) check(v); };
      $("#hint-len").onclick = () => { G.hints++; $("#hint-len").disabled = true; addHint(`${word.length} letters: ${"_ ".repeat(word.length)}`); };
      $("#hint-first").onclick = () => { G.hints++; $("#hint-first").disabled = true; addHint(`Starts with “${word[0].toUpperCase()}”`); };
      $("#skip-btn").onclick = () => check("");
      setTimeout(() => pronounce(e), 250);
    }

    else if (G.mode === "choose") {
      const opts = shuffle([word, ...misspellings(word)]);
      card.innerHTML = clueHTML(clue) + `<div class="choices">${opts.map(o => `<button class="choice" data-v="${esc(o)}">${esc(o)}</button>`).join("")}</div>`;
      $$(".choice").forEach(b => b.onclick = () => check(b.dataset.v, b));
    }

    else if (G.mode === "scramble") {
      let letters = shuffle([...word].map((c, i) => ({ c, i })));
      if (letters.map(l => l.c).join("") === word && word.length > 1) letters = letters.reverse();
      const picked = [];
      card.innerHTML = clueHTML(clue) + `
        <div class="slots" id="slots"></div>
        <div class="tiles" id="tiles">${letters.map((l, k) => `<button class="tile" data-k="${k}">${esc(l.c.toUpperCase())}</button>`).join("")}</div>
        <div class="hint-row">
          <button class="btn ghost small" id="undo-btn">⌫ Undo</button>
          <button class="btn ghost small" id="clear-btn">Clear</button>
          <button class="btn ghost small" id="skip-btn">Skip</button>
          <button class="btn primary" id="submit-btn" disabled>Check</button>
        </div>`;
      const draw = () => {
        $("#slots").innerHTML = [...word].map((_, i) => `<span class="slot ${picked[i] !== undefined ? "filled" : ""}">${picked[i] !== undefined ? esc(letters[picked[i]].c.toUpperCase()) : ""}</span>`).join("");
        $$(".tile").forEach(t => t.disabled = picked.includes(+t.dataset.k));
        $("#submit-btn").disabled = picked.length !== word.length;
      };
      $$(".tile").forEach(t => t.onclick = () => { picked.push(+t.dataset.k); draw(); if (picked.length === word.length) check(picked.map(k => letters[k].c).join("")); });
      $("#undo-btn").onclick = () => { picked.pop(); draw(); };
      $("#clear-btn").onclick = () => { picked.length = 0; draw(); };
      $("#skip-btn").onclick = () => check("");
      $("#submit-btn").onclick = () => check(picked.map(k => letters[k].c).join(""));
      G.keyHandler = ev => {
        if (G.answered) return;
        if (ev.key === "Backspace") { picked.pop(); draw(); return; }
        const k = letters.findIndex((l, idx) => l.c.toLowerCase() === ev.key.toLowerCase() && !picked.includes(idx));
        if (k >= 0) { picked.push(k); draw(); if (picked.length === word.length) check(picked.map(i => letters[i].c).join("")); }
      };
      draw();
    }

    else if (G.mode === "missing") {
      const letterIdx = [...word].map((c, i) => /[a-z]/i.test(c) ? i : -1).filter(i => i >= 0);
      const nBlank = Math.max(1, Math.min(letterIdx.length - 1, Math.round(word.length * 0.35)));
      const blanks = new Set(shuffle(letterIdx).slice(0, nBlank));
      card.innerHTML = clueHTML(clue) + `
        <form id="answer-form">
          <div class="missing">${[...word].map((c, i) => blanks.has(i)
            ? `<input class="blank" maxlength="1" data-i="${i}" autocomplete="off" autocapitalize="off" spellcheck="false" />`
            : `<span class="given">${esc(c.toUpperCase())}</span>`).join("")}</div>
          <div class="hint-row">
            <button class="btn ghost small" type="button" id="skip-btn">Skip</button>
            <button class="btn primary" type="submit">Check</button>
          </div>
        </form>`;
      const inputs = $$(".blank");
      inputs.forEach((inp, n) => {
        inp.addEventListener("input", () => { inp.value = inp.value.replace(/[^a-z'-]/gi, ""); if (inp.value && inputs[n + 1]) inputs[n + 1].focus(); });
        inp.addEventListener("keydown", ev => { if (ev.key === "Backspace" && !inp.value && inputs[n - 1]) inputs[n - 1].focus(); });
      });
      inputs[0].focus();
      $("#answer-form").onsubmit = ev => {
        ev.preventDefault();
        const chars = [...word];
        inputs.forEach(inp => (chars[+inp.dataset.i] = inp.value.toLowerCase() || "?"));
        check(chars.join(""));
      };
      $("#skip-btn").onclick = () => check("");
    }

    const lb = $("#listen-btn");
    if (lb) lb.onclick = () => pronounce(e);
  }

  function addHint(t) { const h = $("#hint-out"); h.textContent = (h.textContent ? h.textContent + " · " : "") + t; $("#answer")?.focus(); }

  function check(guess, choiceBtn) {
    if (G.answered) return;
    G.answered = true;
    G.keyHandler = null;
    const e = G.current, word = e.word.toLowerCase();
    const ok = guess.toLowerCase().trim() === word;
    Store.recordAnswer(word, ok);

    if (ok) {
      G.score++; G.streak++; G.bestStreak = Math.max(G.bestStreak, G.streak);
      const gained = Math.max(2, 10 - G.hints * 2 + Math.min(G.streak - 1, 5));
      G.xp += gained;
    } else {
      G.streak = 0;
      G.missed.push(word);
    }
    updateGameHead();

    if (choiceBtn) {
      $$(".choice").forEach(b => { b.disabled = true; if (b.dataset.v === word) b.classList.add("right"); });
      if (!ok) choiceBtn.classList.add("wrong");
    }
    $$("#game-card input, #game-card .tile, #game-card form button, .hint-row button").forEach(x => (x.disabled = true));

    const firstDef = e.meanings[0]?.definitions[0];
    const fb = document.createElement("div");
    fb.className = "feedback " + (ok ? "good" : "bad");
    fb.innerHTML = `
      <div class="fb-title">${ok ? "✅ Correct!" : guess ? "❌ Not quite" : "⏭ Skipped"}</div>
      ${!ok && guess ? `<div class="yours">You wrote: <s>${esc(guess)}</s></div>` : ""}
      <div class="reveal">
        <span class="big-word">${spellOut(word)}</span>
        ${e.phonetic ? `<span class="phon">${esc(e.phonetic)}</span>` : ""}
        <button class="btn ghost small" id="fb-listen">🔊</button>
      </div>
      ${firstDef ? `<p class="fb-def"><i>${esc(e.meanings[0].partOfSpeech)}</i>: ${esc(firstDef.definition)}</p>` : ""}
      <div class="hint-row">
        ${Store.hasWord(word) ? "" : `<button class="btn ghost small" id="fb-save">☆ Save to My Words</button>`}
        <button class="btn primary" id="next-btn">${G.round >= G.total ? "See results" : "Next word →"}</button>
      </div>`;
    $("#game-card").appendChild(fb);
    $("#fb-listen").onclick = () => pronounce(e);
    const sv = $("#fb-save");
    if (sv) sv.onclick = () => { Store.addWord(word); sv.textContent = "★ Saved"; sv.disabled = true; };
    $("#next-btn").onclick = nextRound;
    $("#next-btn").focus();
    if (!ok) pronounce(e);
  }

  // Show the word with letters spaced so learners see each letter.
  const spellOut = w => [...w].map(c => `<span>${esc(c)}</span>`).join("");

  function endGame() {
    const g = G; G = null;
    if (!g) return;
    Store.finishGame({ mode: g.mode, score: g.score, total: g.total, xp: g.xp, streak: g.bestStreak });
    updateXP();
    $("#game").hidden = true;
    const pct = g.total ? Math.round(g.score / g.total * 100) : 0;
    const msg = pct === 100 ? "Perfect round! 🏆" : pct >= 80 ? "Excellent spelling! 🌟" : pct >= 50 ? "Good work. Keep practicing! 💪" : "Every mistake is a lesson. Try again! 📚";
    const r = $("#results");
    r.hidden = false;
    r.innerHTML = `
      <div class="card results">
        <h1>${msg}</h1>
        <div class="big-stats">
          <div><b>${g.score}/${g.total}</b><small>correct</small></div>
          <div><b>${pct}%</b><small>accuracy</small></div>
          <div><b>+${g.xp}</b><small>XP earned</small></div>
          <div><b>${g.bestStreak}</b><small>best streak</small></div>
        </div>
        ${g.missed.length ? `
          <h3>Words to review</h3>
          <div class="chip-list">${g.missed.map(w => `<span class="chip">${esc(w)}</span>`).join("")}</div>
          <button class="btn ghost" id="save-missed">☆ Save these to My Words</button>` : ""}
        <div class="setup-row">
          <button class="btn ghost" id="back-setup">Change game</button>
          ${g.missed.length >= 1 ? `<button class="btn ghost" id="retry-missed">Retry missed words</button>` : ""}
          <button class="btn primary" id="play-again">Play again</button>
        </div>
      </div>`;
    $("#back-setup").onclick = () => { r.hidden = true; $("#setup").hidden = false; renderSetup(); };
    $("#play-again").onclick = () => startGame(g.pool);
    const rm = $("#retry-missed");
    if (rm) rm.onclick = () => { $("#rounds").value = String(g.missed.length >= 15 ? 15 : g.missed.length >= 10 ? 10 : 5); startGameExact(g.missed, g.mode); };
    const sm = $("#save-missed");
    if (sm) sm.onclick = () => { g.missed.forEach(w => Store.addWord(w)); sm.textContent = "★ Saved"; sm.disabled = true; };
  }

  function startGameExact(words, mode) {
    selectedMode = mode;
    startGame(words);
    if (G) G.total = words.length;
  }

  $("#quit-btn").addEventListener("click", () => {
    if (!G) return;
    if (G.round > 1 || G.answered) { G.total = G.answered ? G.round : G.round - 1; endGame(); }
    else { G = null; $("#game").hidden = true; $("#setup").hidden = false; renderSetup(); }
  });

  document.addEventListener("keydown", ev => {
    if (G && G.keyHandler && !ev.metaKey && !ev.ctrlKey && document.activeElement.tagName !== "INPUT") G.keyHandler(ev);
    if (G && G.answered && ev.key === "Enter" && document.activeElement.id !== "next-btn") { ev.preventDefault(); nextRound(); }
  });

  /* ---------------- Look Up ---------------- */
  function entryHTML(e) {
    return `
      <div class="card entry">
        <div class="entry-head">
          <div>
            <h2 class="entry-word">${esc(e.word)}</h2>
            ${e.phonetic ? `<span class="phon">${esc(e.phonetic)}</span>` : ""}
          </div>
          <div class="entry-actions">
            <button class="btn listen" id="lk-listen">🔊 Listen</button>
            <button class="btn ${Store.hasWord(e.word) ? "ghost" : "primary"}" id="lk-save">${Store.hasWord(e.word) ? "★ Saved" : "☆ Save word"}</button>
          </div>
        </div>
        <div class="spelled">${spellOut(e.word.toLowerCase())} <small>${e.word.length} letters</small></div>
        ${e.meanings.map(m => `
          <div class="meaning">
            <span class="pos">${esc(m.partOfSpeech)}</span>
            <ol>${m.definitions.slice(0, 5).map(d => `<li>${esc(d.definition)}${d.example ? `<div class="example">“${esc(d.example)}”</div>` : ""}</li>`).join("")}</ol>
            ${m.synonyms.length ? `<div class="related"><b>Synonyms:</b> ${m.synonyms.slice(0, 8).map(s => `<a href="#" class="xref" data-w="${esc(s)}">${esc(s)}</a>`).join(", ")}</div>` : ""}
            ${m.antonyms.length ? `<div class="related"><b>Antonyms:</b> ${m.antonyms.slice(0, 8).map(s => `<a href="#" class="xref" data-w="${esc(s)}">${esc(s)}</a>`).join(", ")}</div>` : ""}
          </div>`).join("")}
        ${e.origin ? `<p class="origin"><b>Origin:</b> ${esc(e.origin)}</p>` : ""}
        ${e.sourceUrls.length ? `<p class="source">Source: ${e.sourceUrls.map(u => /^https?:/.test(u) ? `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(u)}</a>` : "").join(" ")}</p>` : ""}
      </div>`;
  }

  async function doLookup(word) {
    const out = $("#lookup-result");
    $("#lookup-input").value = word;
    out.innerHTML = `<div class="loading">Searching…</div>`;
    try {
      const e = await DictionaryAPI.lookup(word);
      out.innerHTML = entryHTML(e);
      $("#lk-listen").onclick = () => pronounce(e);
      $("#lk-save").onclick = ev => {
        if (Store.addWord(e.word)) { ev.target.textContent = "★ Saved"; ev.target.className = "btn ghost"; toast(`Saved “${e.word}” to My Words`); }
      };
      $$(".xref", out).forEach(a => a.onclick = ev => { ev.preventDefault(); doLookup(a.dataset.w); });
    } catch (err) {
      const nf = err instanceof DictionaryAPI.NotFoundError;
      out.innerHTML = `<div class="card"><p class="error">${nf ? "🤔 " : "⚠️ "}${esc(err.message)}</p>
        ${nf ? `<p class="sub">Check the spelling. That's what this app is for! 😉</p>` : ""}</div>`;
    }
  }
  $("#lookup-form").addEventListener("submit", ev => { ev.preventDefault(); doLookup($("#lookup-input").value); });

  /* ---------------- My Words ---------------- */
  function renderMyWords() {
    const words = Store.state.myWords;
    $("#my-words-list").innerHTML = words.length
      ? words.map(w => `<span class="chip"><a href="#" data-look="${esc(w)}">${esc(w)}</a><button title="Remove" data-rm="${esc(w)}">×</button></span>`).join("")
      : `<p class="sub">No saved words yet.</p>`;
    $$("[data-rm]").forEach(b => b.onclick = () => { Store.removeWord(b.dataset.rm); renderMyWords(); });
    $$("[data-look]").forEach(a => a.onclick = ev => { ev.preventDefault(); show("lookup"); doLookup(a.dataset.look); });
    $("#my-words-actions").innerHTML = words.length >= 4
      ? `<button class="btn primary" id="play-mine">Practice My Words ▶</button>`
      : `<small class="sub">Save ${4 - words.length} more word${4 - words.length === 1 ? "" : "s"} to practice them in games.</small>`;
    const pm = $("#play-mine");
    if (pm) pm.onclick = () => { selectedSource = "mine"; show("play"); };
  }
  $("#add-word-form").addEventListener("submit", async ev => {
    ev.preventDefault();
    const inp = $("#add-word-input"), err = $("#add-word-error");
    const w = inp.value.trim();
    err.hidden = true;
    try {
      const e = await DictionaryAPI.lookup(w); // validate against the API
      Store.addWord(e.word) ? toast(`Added “${e.word}”`) : toast(`“${e.word}” is already saved`);
      inp.value = "";
      renderMyWords();
    } catch (e) {
      err.textContent = e instanceof DictionaryAPI.NotFoundError ? `“${w}” isn't in the dictionary. Check the spelling.` : e.message;
      err.hidden = false;
    }
  });

  /* ---------------- Progress ---------------- */
  function renderProgress() {
    const s = Store.state;
    const acc = s.attempts ? Math.round(s.correct / s.attempts * 100) : 0;
    const level = Math.floor(s.xp / 100) + 1;
    const ws = Object.entries(s.wordStats);
    const mastered = ws.filter(([, v]) => v.right >= 2 && v.right > v.wrong * 2).map(([w]) => w);
    const tricky = ws.filter(([, v]) => v.wrong > 0).sort((a, b) => b[1].wrong - a[1].wrong).slice(0, 15);
    $("#progress-content").innerHTML = `
      <div class="big-stats">
        <div><b>Lv ${level}</b><small>${s.xp % 100}/100 XP to next</small></div>
        <div><b>${s.gamesPlayed}</b><small>games played</small></div>
        <div><b>${acc}%</b><small>accuracy (${s.correct}/${s.attempts})</small></div>
        <div><b>${s.bestStreak}</b><small>best streak</small></div>
        <div><b>${s.day.count}</b><small>day practice streak</small></div>
        <div><b>${mastered.length}</b><small>words mastered</small></div>
      </div>
      <div class="level-bar"><div style="width:${s.xp % 100}%"></div></div>
      ${tricky.length ? `<h3>Trickiest words</h3>
        <div class="chip-list">${tricky.map(([w, v]) => `<span class="chip bad">${esc(w)} <small>✗${v.wrong} ✓${v.right}</small></span>`).join("")}</div>` : ""}
      ${mastered.length ? `<h3>Mastered</h3><div class="chip-list">${mastered.map(w => `<span class="chip good">${esc(w)}</span>`).join("")}</div>` : ""}
      ${s.history.length ? `<h3>Recent games</h3>
        <table class="history"><thead><tr><th>When</th><th>Game</th><th>Score</th><th>XP</th></tr></thead><tbody>
        ${s.history.slice(0, 10).map(h => `<tr><td>${new Date(h.date).toLocaleString([], { dateStyle: "short", timeStyle: "short" })}</td><td>${MODES[h.mode]?.icon || ""} ${esc(MODES[h.mode]?.name || h.mode)}</td><td>${h.score}/${h.total}</td><td>+${h.xp}</td></tr>`).join("")}
        </tbody></table>` : `<p class="sub">Play a game to start tracking your progress!</p>`}
      <div class="setup-row"><button class="btn ghost small danger" id="reset-btn">Reset all progress</button></div>`;
    $("#reset-btn").onclick = () => { if (confirm("Erase all progress and saved words?")) { Store.reset(); updateXP(); renderProgress(); } };
  }

  /* ---------------- Init ---------------- */
  if ("speechSynthesis" in window) speechSynthesis.getVoices(); // preload voices
  updateXP();
  renderSetup();
})();
