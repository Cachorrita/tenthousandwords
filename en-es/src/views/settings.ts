// Settings, voice choice, backup/restore and personal FSRS parameters.
import { default_w } from 'ts-fsrs';
import { db, settings, saveSettings, applyExplicit, DEFAULT_SETTINGS, VARIANTS, PACES, type Pace } from '../db';
import { makeScheduler } from '../srs';
import { voicePicker } from './voices';
import { exportBackup, requestPersistence } from '../backup';
import { h, mount, onKeys } from '../ui';

export async function settingsView(root: HTMLElement, refresh: () => void) {
  onKeys(null);
  const save = async (patch: Partial<typeof settings>) => { await saveSettings(patch); makeScheduler(); flash('Saved'); };
  const status = h('span', { class: 'muted small' });
  const flash = (msg: string) => { status.textContent = msg; setTimeout(() => (status.textContent = ''), 1500); };

  const num = (label: string, key: 'newPerDay' | 'maxReviews', min: number, max: number, help: string) =>
    h('label', { class: 'field' }, h('span', {}, label),
      h('input', { type: 'number', min, max, value: settings[key], onchange: (e: Event) => save({ [key]: Math.max(min, Math.min(max, +(e.target as HTMLInputElement).value || 0)) }) }),
      h('small', { class: 'muted' }, help));
  const check = (label: string, value: boolean, onchange: (v: boolean) => void, help: string | Node = '', locked = false) =>
    h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: value, disabled: locked, onchange: (e: Event) => onchange((e.target as HTMLInputElement).checked) }), h('span', {}, label), help ? h('small', { class: 'muted' }, help) : null);

  // Pace: when English → Spanish and fill-in-the-sentence cards unlock. The help lines follow the choice.
  const PACE_HELP: Record<Pace, { produce: string; cloze: string }> = {
    gentle: { produce: 'Unlocks once a word is well remembered, usually after 2–3 correct reviews.', cloze: 'Unlocks once you can produce the word reliably, usually 2–3 weeks in.' },
    standard: { produce: 'Unlocks after you get the word right once.', cloze: 'Unlocks after a review or two more, alongside English → Spanish.' },
    fast: { produce: 'Unlocks as soon as you’ve seen the word.', cloze: 'Unlocks as soon as you’ve seen the word.' },
  };
  const produceHelp = h('span', {}, PACE_HELP[settings.pace].produce), clozeHelp = h('span', {}, PACE_HELP[settings.pace].cloze);
  const paceHelp = h('small', { class: 'muted' }, PACES.find(p => p.id === settings.pace)!.help);
  const pace = h('select', {
    onchange: async (e: Event) => {
      const v = (e.target as HTMLSelectElement).value as Pace;
      await save({ pace: v });
      produceHelp.textContent = PACE_HELP[v].produce; clozeHelp.textContent = PACE_HELP[v].cloze;
      paceHelp.textContent = PACES.find(p => p.id === v)!.help;
    },
  }, PACES.map(p => h('option', { value: p.id, selected: p.id === settings.pace }, p.label + (p.id === 'standard' ? ' (recommended)' : ''))));

  // Vulgar words: the extra file is fetched here, the moment the box is ticked. If that fails, the box goes back.
  const toggleExplicit = async (on: boolean) => {
    try { await applyExplicit(on); await save({ includeVulgar: on }); }
    catch { explicitBox.querySelector('input')!.checked = false; alert('Couldn’t download the vulgar words. Check your connection and try again.'); }
  };
  const explicitBox = check('Vulgar words and slurs', settings.includeVulgar, toggleExplicit,
    'Off unless you switch it on. Adds the swear words and slurs you’ll hear in films and on the street, with notes on how strong they are and who they hurt, plus film lines that contain swearing. If you switch it off again, your progress on them is kept.');

  const retention = h('input', { type: 'range', min: 0.8, max: 0.97, step: 0.01, value: settings.retention });
  const retLabel = h('span', {}, `${Math.round(settings.retention * 100)}%`);
  retention.addEventListener('input', () => (retLabel.textContent = `${Math.round(+retention.value * 100)}%`));
  retention.addEventListener('change', () => save({ retention: +retention.value }));

  const rate = h('input', { type: 'range', min: 0.6, max: 1.2, step: 0.05, value: settings.rate, onchange: (e: Event) => save({ rate: +(e.target as HTMLInputElement).value }) });

  const params = h('textarea', { rows: 3, placeholder: 'Paste the parameters printed by “npm run optimize” here' });
  params.value = settings.w ? JSON.stringify(settings.w) : '';
  const saveParams = async () => {
    const txt = params.value.trim();
    if (!txt) { await save({ w: null }); return flash('Using default parameters'); }
    try {
      const w = JSON.parse(txt);
      if (!Array.isArray(w) || w.length !== default_w.length || w.some(x => typeof x !== 'number')) throw new Error();
      await save({ w });
    } catch { flash(`That doesn't look right: expected a list of ${default_w.length} numbers`); }
  };

  const persistLine = h('p', { class: 'small muted' });
  const showPersist = (ok: boolean) => {
    persistLine.textContent = ok
      ? '🛡️ This browser has agreed to keep your progress, even when the device is low on space.'
      : '⚠️ This browser may clear your progress if the device runs low on space, or (on iPhone) after about a week without use. Adding the app to your Home Screen helps; backups are the safe bet.';
  };
  requestPersistence().then(showPersist);
  const importInput = h('input', { type: 'file', accept: '.json,application/json', style: 'display:none' });
  importInput.addEventListener('change', async () => {
    const file = importInput.files?.[0]; if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      if (data.app !== 'spanish-fsrs') throw new Error('not a backup');
      if (!confirm(`Replace your current progress with this backup (${data.cards.length} cards, ${data.logs.length} reviews)?`)) return;
      await db.transaction('rw', db.cards, db.logs, db.meta, async () => {
        await db.cards.clear(); await db.logs.clear();
        await db.cards.bulkPut(data.cards); await db.logs.bulkAdd(data.logs.map((l: { id?: number }) => { const { id: _id, ...rest } = l; return rest; }));
      });
      await saveSettings({ ...DEFAULT_SETTINGS, ...data.settings });
      await applyExplicit(settings.includeVulgar);   // the backup's own words, and vulgar words if it had them on
      makeScheduler(); refresh();
    } catch (e) { alert(`Couldn't read that file: ${(e as Error).message}`); }
  });
  const reset = async () => {
    if (!confirm('Delete ALL progress (cards, review history and settings)? This cannot be undone. Export a backup first if you might want it back.')) return;
    await db.delete(); location.reload();
  };

  const variantCard = h('div', { class: 'card form' },
    h('h3', {}, 'Which Spanish?'),
    h('p', { class: 'muted small' }, 'Reorders the word list by how common each word is in that region, so you learn its everyday words first. Words you’ve already started keep their progress.'),
    VARIANTS.map(v => h('label', { class: 'check radio' },
      h('input', { type: 'radio', name: 'variant', value: v.id, checked: settings.variant === v.id,
        onchange: async () => { await save({ variant: v.id }); document.querySelector('.brand-flag')!.textContent = v.flag; const y = scrollY; await settingsView(root, refresh); scrollTo(0, y); } }),
      h('span', {}, `${v.flag} ${v.label}`), h('small', { class: 'muted' }, v.help))));

  mount(root,
    variantCard,
    h('div', { class: 'card form' },
      h('div', { class: 'row-between' }, h('h3', {}, 'Daily study'), status),
      num('New words per day', 'newPerDay', 0, 100, 'Each new word adds roughly 5–8 reviews over the following weeks.'),
      num('Maximum reviews per day', 'maxReviews', 10, 2000, 'Extra due cards wait until tomorrow.'),
      h('label', { class: 'field' }, h('span', {}, 'Target memory: ', retLabel), retention,
        h('small', { class: 'muted' }, 'Chance you remember a word when it comes back. Higher means more reviews. 90% is the usual sweet spot.')),
      settings.variant === 'es' ? null : check('Skip Spain-only words (vosotros, coche, vale…)', settings.skipSpain, v => save({ skipSpain: v })),
      settings.variant === 'mx' ? null : check('Skip Mexican-only words (güey, órale, ahorita…)', settings.skipMexico, v => save({ skipMexico: v })),
      settings.variant === 'ar' ? null : check('Skip Rioplatense-only words (vos, che, pibe…)', settings.skipRio, v => save({ skipRio: v })),
      h('small', { class: 'muted' }, 'Skipped regional words don’t come up as new words or in reviews. Your progress on them is kept if you turn a skip off again.'),
      explicitBox,
    ),
    h('div', { class: 'card form' },
      h('h3', {}, 'Exercises'),
      h('p', { class: 'muted small' }, 'Every word starts with Spanish → English (you see the Spanish and recall the meaning), which is always on. The others unlock for each word as you learn it.'),
      check('Spanish → English', true, () => {}, 'Always on: it’s how every word starts.', true),
      check('Listen → write', settings.types.listen, v => save({ types: { ...settings.types, listen: v } }), 'Starts as soon as you meet a word.'),
      check('English → Spanish', settings.types.produce, v => save({ types: { ...settings.types, produce: v } }), produceHelp),
      check('Fill in the sentence', settings.types.cloze, v => save({ types: { ...settings.types, cloze: v } }), clozeHelp),
      h('label', { class: 'field' }, h('span', {}, 'Pace'), pace, paceHelp),
    ),
    h('div', { class: 'card form' },
      h('h3', {}, 'Audio'),
      voicePicker(),
      h('label', { class: 'field' }, h('span', {}, 'Speed'), rate),
      check('Play words automatically', settings.autoplay, v => save({ autoplay: v })),
      check('Regional words in their own accent', settings.regionVoices, v => save({ regionVoices: v }),
        'Mexican words (🇲🇽) are read by a Mexican voice, Spain words (🇪🇸) by a Spain voice and Rioplatense words (🇦🇷) by an Argentine voice, when you have one downloaded. Other words use your main voice, or the mix.'),
    ),
    h('div', { class: 'card form' },
      h('h3', {}, 'Personal FSRS parameters'),
      h('p', { class: 'muted small' }, 'After about 1,000 reviews: export a backup, run “npm run optimize -- path\\to\\backup.json” in the project folder, and paste the result here. Leave empty for the defaults.'),
      params,
      h('div', { class: 'actions' }, h('button', { class: 'btn', onclick: saveParams }, 'Save parameters')),
    ),
    h('div', { class: 'card form' },
      h('h3', {}, 'Backup'),
      h('p', { class: 'muted small' }, 'Your progress is saved in this browser only. Export a backup now and then, or to move to another device.'),
      h('p', { class: 'small' }, settings.lastBackup ? `Last backup: ${new Date(settings.lastBackup).toLocaleDateString()}` : 'Last backup: never'),
      persistLine,
      h('div', { class: 'actions left' },
        h('button', { class: 'btn', onclick: async () => { await exportBackup(); refresh(); } }, 'Export backup'),
        h('button', { class: 'btn', onclick: () => importInput.click() }, 'Import backup'), importInput,
        h('button', { class: 'btn danger', onclick: reset }, 'Reset everything')),
    ),
    h('div', { class: 'card small muted' },
      h('p', {}, 'Credits: word meanings from Wiktionary (via doozan/spanish_data, CC BY-SA). Example sentences from Tatoeba (CC BY 2.0 FR). Mexican film lines from the ACTIV-ES corpus. Word frequencies from OpenSubtitles (hermitdave/FrequencyWords). Scheduling by FSRS (ts-fsrs). Voices: Piper (rhasspy/piper-voices) run with onnxruntime-web: “claude” (Apache-2.0) and “ald” (Unlicense) from Mexico; “davefx” (CC0) and “sharvard” (Sharvard corpus, CC BY 3.0) from Spain; “daniela” (Argentine Spanish recordings from OpenSLR 61, CC BY-SA 4.0).')),
  );
}
