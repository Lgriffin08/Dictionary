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

## Run locally

It's a plain static site with no build step:

```bash
python3 -m http.server 8080
```

Then open http://localhost:8080 (or just open `index.html` directly).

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
netlify.toml      Netlify config
```
