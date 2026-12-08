# SpellWise 🐝

A spelling study app powered by the free [Free Dictionary API](https://dictionaryapi.dev/).
Every word, definition, example sentence and pronunciation is pulled live from
`https://api.dictionaryapi.dev/api/v2/entries/en/<word>`. No API key needed.

## Features

**Four spelling games**
- 🐝 **Spelling Bee**: hear the word (real recorded audio from the API, with text-to-speech fallback), read the definition clue, and type the spelling. Optional hints cost XP.
- 🔍 **Spot the Spelling**: pick the correct spelling out of four, with realistic misspellings (dropped double letters, ie/ei swaps, -ance/-ence, etc.).
- 🔀 **Word Scramble**: rebuild the word from shuffled letter tiles (click or type).
- 🧩 **Missing Letters**: fill in the blanked-out letters.

**Study tools**
- **Look Up**: full dictionary entry with phonetics, audio, all meanings, examples, synonyms/antonyms (clickable), and origin.
- **My Words**: save any word to build a custom practice list.
- **Review Mistakes**: automatically replays words you've missed.
- **Progress**: XP, levels, accuracy, best streak, daily practice streak, mastered and tricky words, game history.

Clues hide the answer word inside definitions, and the app skips any word the API
doesn't have. Progress is stored in the browser's `localStorage`; there's no backend.

## Sign in with Google (Supabase)

Visitors can sign in with Google (via Supabase Auth) or continue as a guest. Once signed in,
the app greets them by name with their Google profile picture, and the header shows an
account menu with sign-out.

- Settings live in `js/config.js` (project URL + publishable key, which is safe to ship in browser code).
- The Supabase JS library is bundled at `js/vendor/supabase.js` (v2), so no CDN is needed.

**One-time setup in the Supabase dashboard** → *Authentication → URL Configuration*:
- Set **Site URL** to your Netlify URL (e.g. `https://your-site.netlify.app`).
- Add these to **Redirect URLs**: your Netlify URL, plus `http://localhost:8080` for local testing.

The Google provider must be enabled under *Authentication → Sign In / Providers → Google*, with
`https://vnxiikuxwmknxyyoikwm.supabase.co/auth/v1/callback` listed as an authorized redirect URI
in the Google Cloud OAuth client.

## Run locally

It's a plain static site with no build step:

```bash
python3 -m http.server 8080
```

Then open http://localhost:8080 (use a local server rather than opening the file directly, since Google sign-in needs an http(s) address).

## Deploy to Netlify

`netlify.toml` is included (publish directory `.`, no build command). Either:
- **Connect the GitHub repo** in Netlify → *Add new site → Import an existing project* → pick this repo, branch `main`. Leave the build command empty and set the publish directory to `.`.
- **Or drag and drop** the project folder onto https://app.netlify.com/drop.

## Project structure

```
index.html        App shell and views
css/styles.css    Styles (light and dark mode, mobile friendly)
js/words.js       Built-in Beginner / Intermediate / Advanced word lists
js/api.js         Free Dictionary API client (normalizing + caching)
js/storage.js     localStorage progress and saved words
js/app.js         Navigation, games, look-up, progress UI
js/config.js      Supabase project settings
js/auth.js        Google sign-in via Supabase Auth
js/auth-ui.js     Sign-in screen, account menu, greeting
js/vendor/        Bundled supabase-js
netlify.toml      Netlify config
```
