// Google sign-in via Supabase Auth.
(function () {
  "use strict";
  const listeners = [];
  let user = null;
  let client = null;

  try {
    client = window.supabase.createClient(APP_CONFIG.supabaseUrl, APP_CONFIG.supabaseKey, {
      auth: { flowType: "pkce", detectSessionInUrl: true, persistSession: true, autoRefreshToken: true }
    });
  } catch (e) {
    console.error("Supabase failed to initialise", e);
  }

  function profile(u) {
    if (!u) return null;
    const m = u.user_metadata || {};
    const name = m.full_name || m.name || (u.email || "").split("@")[0] || "Friend";
    return {
      id: u.id,
      email: u.email || "",
      name,
      firstName: m.given_name || name.split(" ")[0],
      avatar: m.avatar_url || m.picture || ""
    };
  }

  function emit() { listeners.forEach(fn => fn(user)); }

  // Remove ?code= / #access_token= etc. from the address bar after the OAuth return.
  function cleanUrl() {
    const u = new URL(window.location.href);
    let dirty = false;
    ["code", "error", "error_code", "error_description", "state"].forEach(k => {
      if (u.searchParams.has(k)) { u.searchParams.delete(k); dirty = true; }
    });
    if (u.hash && /access_token|error/.test(u.hash)) { u.hash = ""; dirty = true; }
    if (dirty) history.replaceState(null, "", u.pathname + u.search + u.hash);
  }

  // Report errors Google/Supabase send back on the redirect.
  function readRedirectError() {
    const params = new URLSearchParams(window.location.search + "&" + window.location.hash.slice(1));
    const msg = params.get("error_description") || params.get("error");
    return msg ? msg.replace(/\+/g, " ") : null;
  }

  const Auth = {
    get user() { return user; },
    available: () => !!client,

    onChange(fn) { listeners.push(fn); fn(user); },

    async init() {
      const redirectError = readRedirectError();
      if (!client) return { error: "Sign-in is unavailable right now." };
      client.auth.onAuthStateChange((_event, session) => {
        const next = profile(session && session.user);
        if (JSON.stringify(next) !== JSON.stringify(user)) { user = next; emit(); }
      });
      const { data, error } = await client.auth.getSession();
      user = profile(data && data.session && data.session.user);
      emit();
      cleanUrl();
      return { error: redirectError || (error && error.message) || null };
    },

    async signInWithGoogle() {
      if (!client) throw new Error("Sign-in is unavailable right now.");
      const { error } = await client.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: window.location.origin + window.location.pathname,
          queryParams: { prompt: "select_account" }
        }
      });
      if (error) throw error;
    },

    async signOut() {
      if (client) await client.auth.signOut();
      user = null;
      emit();
    }
  };

  window.Auth = Auth;
})();
