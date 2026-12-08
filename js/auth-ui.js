// Header account menu, sign-in screen and personal greeting.
(function () {
  "use strict";
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const GUEST_KEY = "spellwise.guest";
  const GOOGLE_ICON = document.querySelector("[data-google-signin] svg").outerHTML;

  function initials(name) {
    return name.split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0].toUpperCase()).join("") || "?";
  }

  // Google profile photo, falling back to initials if it can't load.
  function avatar(u, cls) {
    const fallback = `<span class="avatar ${cls} initials">${esc(initials(u.name))}</span>`;
    if (!u.avatar) return fallback;
    return `<img class="avatar ${cls}" src="${esc(u.avatar)}" alt="${esc(u.name)}" referrerpolicy="no-referrer"
      onerror="this.outerHTML=this.dataset.fallback" data-fallback="${esc(fallback)}" />`;
  }

  function timeGreeting() {
    const h = new Date().getHours();
    return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
  }

  async function startGoogle(btn) {
    const err = $("#welcome-error");
    err.hidden = true;
    btn.disabled = true;
    btn.lastChild.textContent = " Redirecting to Google…";
    try {
      await Auth.signInWithGoogle(); // browser navigates away on success
    } catch (e) {
      btn.disabled = false;
      btn.lastChild.textContent = " Sign in with Google";
      err.textContent = e.message || "Couldn't start Google sign-in.";
      err.hidden = false;
      showWelcome(true);
    }
  }

  function showWelcome(show) { $("#welcome").hidden = !show; document.body.classList.toggle("locked", show); }

  function render(user) {
    const area = $("#auth-area");
    const greet = $("#greeting");

    if (user) {
      localStorage.removeItem(GUEST_KEY);
      showWelcome(false);
      area.innerHTML = `
        <button class="account-btn" id="account-btn" aria-haspopup="true" aria-expanded="false" title="${esc(user.name)}">
          ${avatar(user, "sm")}<span class="account-name">${esc(user.firstName)}</span>
        </button>
        <div class="account-menu" id="account-menu" hidden>
          ${avatar(user, "md")}
          <div class="who"><b>${esc(user.name)}</b><small>${esc(user.email)}</small></div>
          <button class="btn ghost small" id="signout-btn">Sign out</button>
        </div>`;
      const btn = $("#account-btn"), menu = $("#account-menu");
      btn.onclick = e => { e.stopPropagation(); menu.hidden = !menu.hidden; btn.setAttribute("aria-expanded", String(!menu.hidden)); };
      $("#signout-btn").onclick = async () => { await Auth.signOut(); toast("Signed out. See you soon! 👋"); };

      greet.hidden = false;
      greet.innerHTML = `
        ${avatar(user, "lg")}
        <div>
          <div class="greet-title">${timeGreeting()}, ${esc(user.firstName)}! 👋</div>
          <div class="greet-sub">${greetLine()}</div>
        </div>`;
    } else {
      greet.hidden = true;
      area.innerHTML = Auth.available()
        ? `<button class="btn google small" id="header-signin">${GOOGLE_ICON} Sign in</button>` : "";
      const hs = $("#header-signin");
      if (hs) hs.onclick = () => startGoogle(hs);
      showWelcome(Auth.available() && !localStorage.getItem(GUEST_KEY));
    }
  }

  function greetLine() {
    const s = Store.state;
    if (!s.gamesPlayed) return "Ready for your first spelling game?";
    if (s.day.count > 1) return `You're on a ${s.day.count}-day practice streak. Keep it going! 🔥`;
    return `You've earned ${s.xp} XP so far. Let's add some more!`;
  }

  function toast(msg) {
    const t = $("#toast"); t.textContent = msg; t.hidden = false;
    setTimeout(() => (t.hidden = true), 2400);
  }

  document.addEventListener("click", () => { const m = $("#account-menu"); if (m) m.hidden = true; });
  document.querySelector("[data-google-signin]").onclick = e => startGoogle(e.currentTarget);
  $("#guest-btn").onclick = () => { localStorage.setItem(GUEST_KEY, "1"); showWelcome(false); };

  Auth.onChange(render);
  Auth.init().then(({ error }) => {
    if (error) {
      const err = $("#welcome-error");
      err.textContent = "Sign-in failed: " + error;
      err.hidden = false;
      showWelcome(true);
    } else if (Auth.user && sessionStorage.getItem("spellwise.justSignedIn") !== Auth.user.id) {
      sessionStorage.setItem("spellwise.justSignedIn", Auth.user.id);
      toast(`Welcome, ${Auth.user.firstName}! 🎉`);
    }
  });
})();
