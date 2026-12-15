# Español mexicano · FSRS

A spaced-repetition trainer for the 10,000 most common words in Mexican Spanish, scheduled with FSRS.

## Run it

```powershell
npm install
npm run dev
```

Then open http://localhost:5173. Your progress is saved in that browser (IndexedDB). Use **Settings → Export backup** now and then.

## How it works

- **Vulgar words and slurs** are in their own file, `public/data/words-explicit.json`, fetched only when the setting is on (off by default). `scripts/split-explicit.mjs` makes the split and stops the build if something explicit is left in `words.json`. Never put ads on the page while `settings.includeVulgar` is true.
- **Words** come from `public/data/words.json`: rank, English, Mexican/Spain labels, the conjugated forms that belong to each word, example sentences with English, and real lines from Mexican films.
- **Exercises.** Each exercise type is its own FSRS card, because recognising a word, hearing it and producing it are separate skills:
  - *Read → English* (self-graded): every word starts here.
  - *Listen → write*: added when you first meet the word.
  - *English → Spanish*: unlocks once the reading card is stable for about 3 days.
  - *Fill in the sentence*: unlocks once you can produce the word for about a week.
- **Grading typed answers** (`src/grading.ts`):
  - Exact answer: Good (or Easy if fast).
  - Missing accent, one-letter typo in a word of 5+ letters, or the right word in the wrong form: Hard.
  - An accent that changes the meaning (*si/sí*), a typo that makes another real word (*pero/perro*), n for ñ, or the wrong word: Again.
  - "I was right, count it" overrides a grade.
- **Scheduling** (`src/srs.ts`): [ts-fsrs](https://github.com/open-spaced-repetition/ts-fsrs) (FSRS-6), target retention 90% by default, learning steps 1 min / 10 min. Due cards are shown least-likely-remembered first. New words come in strictly by rank, 15 a day by default.
- **Placement test**: samples 8 words per rank band. A band you know about 85%+ of is marked known with high stability, so those words come back only as spot checks.

## Tune FSRS to your memory

After about 1,000 reviews:

```powershell
npm run optimize -- C:\path\to\spanish-fsrs-backup.json
```

Paste the printed numbers into **Settings → Personal FSRS parameters**. This uses the official optimizer, `@open-spaced-repetition/binding`.

## Audio

Two Mexican neural voices from the [Piper](https://github.com/rhasspy/piper) project run inside the app:

- **Claude** (high quality, Apache-2.0)
- **Ald** (medium quality, a different speaker, Unlicense)

Download one in **Settings → Audio**. Each is a one-time download of about 63 MB from Hugging Face, saved in the browser's cache, and works offline after that. Speech is generated in a background worker with `onnxruntime-web`. The files it needs are served from `public/ort/` and `public/piper/`.

Each word takes about 0.2–0.4 s to generate. A card's example sentences are prepared while you look at it, and replays are instant.

If no neural voice is downloaded, the app uses a Spanish voice installed on your computer (es-MX preferred). It never reads Spanish with an English voice.

## Rebuilding the data

Raw sources are in `data-src/` (about 120 MB, not needed to run the app).

```powershell
npm run rebuild-wordlist
```

This recounts dialect usage, re-ranks the word list and regenerates `public/data/words.json`. To only regenerate the app data from the existing ranking, run `npm run prepare-data`.

## Data sources and licences

- Word frequencies: OpenSubtitles 2018 via [hermitdave/FrequencyWords](https://github.com/hermitdave/FrequencyWords) (CC BY-SA 4.0)
- Mexico / Spain weighting and film lines: [ACTIV-ES corpus](https://github.com/francojc/activ-es) (GPL-2.0)
- Lemmas: [michmech/lemmatization-lists](https://github.com/michmech/lemmatization-lists) (ODbL), [Fred Jehle verb database](https://github.com/ghidinelli/fred-jehle-spanish-verbs), Hunspell es dictionary via [wooorm/dictionaries](https://github.com/wooorm/dictionaries)
- English meanings: Wiktionary via [doozan/spanish_data](https://github.com/doozan/spanish_data) (CC BY-SA)
- Example sentences: [Tatoeba](https://tatoeba.org) (CC BY 2.0 FR), each with its sentence IDs in `words.json`

## Website layout (GitHub Pages)

The site is published at `https://cachorrita.github.io/tenthousandwords/`:

- `/tenthousandwords/`: start page (source in `../site-src/`)
- `/tenthousandwords/en-es/`: this app (English → Mexican Spanish)
- `/tenthousandwords/es-en/`: planned (Spanish → English)

To build the whole site into `../docs/` (the folder GitHub Pages serves), run:

```powershell
npm run build:site
```

**Note for new courses:** browsers keep saved data per website (`cachorrita.github.io`), not per folder, so every course shares one storage space. Give each course its own names:

- This app uses the database `spanish-fsrs` and the voice cache `piper-voices`.
- A new course must use different names, for example `english-fsrs` and `piper-voices-en`, or it will mix up or overwrite this one's progress.
