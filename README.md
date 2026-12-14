# Ten Thousand Words · Diez mil palabras

Learn the 10,000 most common words of a language with spaced repetition (FSRS).

**Website:** https://cachorrita.github.io/tenthousandwords/

| Folder | What's in it |
|---|---|
| `docs/` | The published website, built automatically, served by GitHub Pages. Don't edit by hand. |
| `site-src/` | The start page. |
| `en-es/` | **English → Mexican Spanish** course (Vite + TypeScript, ts-fsrs, Dexie, Piper voices). See [en-es/README.md](en-es/README.md). |
| `wordlists/` | The word lists as spreadsheets: the 10,000 most common Spanish words (general and Mexico-weighted) and common phrases. |

## Updating the website

```powershell
cd en-es
npm install
npm run build:site
```

Then commit and push the changed `docs/` folder.

## Adding a course

Each course gets its own folder (for example `es-en/`) and is published at `/tenthousandwords/<folder>/`. Courses share one browser storage space, so each must use its own database and cache names (see the note in `en-es/README.md`).

## Credits

- Word frequencies: OpenSubtitles via hermitdave/FrequencyWords
- Mexican film lines: ACTIV-ES corpus
- Meanings: Wiktionary via doozan/spanish_data
- Example sentences: Tatoeba
- Voices: Piper (rhasspy/piper-voices)
- Scheduling: ts-fsrs

Full details are in each course's README and its Settings page.
