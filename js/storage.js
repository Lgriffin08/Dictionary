// Local progress + word list persistence (browser localStorage only).
(function () {
  const KEY = "spellwise.state.v1";
  const today = () => new Date().toISOString().slice(0, 10);

  const fresh = () => ({
    myWords: [], xp: 0, gamesPlayed: 0, correct: 0, attempts: 0, bestStreak: 0,
    wordStats: {}, history: [], day: { last: null, count: 0 }
  });

  let state;
  try { state = Object.assign(fresh(), JSON.parse(localStorage.getItem(KEY) || "{}")); }
  catch (_) { state = fresh(); }

  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (_) {} };

  const Store = {
    get state() { return state; },

    hasWord: w => state.myWords.includes(w.toLowerCase()),
    addWord(w) {
      w = w.toLowerCase();
      if (!state.myWords.includes(w)) { state.myWords.unshift(w); save(); return true; }
      return false;
    },
    removeWord(w) { state.myWords = state.myWords.filter(x => x !== w.toLowerCase()); save(); },

    recordAnswer(word, ok) {
      word = word.toLowerCase();
      const s = state.wordStats[word] || (state.wordStats[word] = { right: 0, wrong: 0, last: null });
      ok ? s.right++ : s.wrong++;
      s.last = today();
      state.attempts++;
      if (ok) state.correct++;
      save();
    },

    reviewWords() {
      return Object.entries(state.wordStats)
        .filter(([, s]) => s.wrong > 0 && s.wrong >= s.right)
        .map(([w]) => w);
    },

    finishGame({ mode, score, total, xp, streak }) {
      state.gamesPlayed++;
      state.xp += xp;
      state.bestStreak = Math.max(state.bestStreak, streak);
      state.history.unshift({ date: new Date().toISOString(), mode, score, total, xp });
      state.history = state.history.slice(0, 30);
      // daily practice streak
      const t = today();
      if (state.day.last !== t) {
        const y = new Date(Date.now() - 864e5).toISOString().slice(0, 10);
        state.day.count = state.day.last === y ? state.day.count + 1 : 1;
        state.day.last = t;
      }
      save();
    },

    reset() { state = fresh(); save(); }
  };

  window.Store = Store;
})();
