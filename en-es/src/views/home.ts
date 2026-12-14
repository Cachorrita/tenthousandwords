// Home: what's due today, and a way into the placement test the first time.
import { State } from 'ts-fsrs';
import { db, settings, words } from '../db';
import { overview } from '../session';
import { currentEngine } from '../speech';
import { voicePicker } from './voices';
import { backupDue, exportBackup, snoozeBackup } from '../backup';
import { h, mount, onKeys } from '../ui';

export async function homeView(root: HTMLElement, go: (route: string) => void) {
  const [ov, readCards, voices] = await Promise.all([overview(), db.cards.where('type').equals('read').toArray(), currentEngine()]);
  const remind = await backupDue();
  const known = readCards.filter(c => c.state === State.Review).length;
  const total = ov.due + ov.newLeft;

  const placement = !settings.placementDone ? h('div', { class: 'card highlight' },
    h('h3', {}, 'Already know some Spanish?'),
    h('p', {}, 'Take a 3-minute placement test so you don’t have to learn words you already know.'),
    h('div', { class: 'actions' },
      h('button', { class: 'btn primary', onclick: () => go('placement') }, 'Take the placement test'))) : null;

  const voiceWarning = voices.kind !== 'none' ? null : h('div', { class: 'card warn' },
    h('h3', {}, '🔊 Get a Spanish voice'),
    h('p', {}, 'Pick the accent you want to hear: Mexico, Spain or Argentina. Each voice is a one-time download, then it works offline.'),
    voicePicker(() => homeView(root, go)));

  const backupCard = !remind ? null : h('div', { class: 'card warn' },
    h('h3', {}, '💾 Time to back up your progress'),
    h('p', {}, settings.lastBackup
      ? `Your last backup was on ${new Date(settings.lastBackup).toLocaleDateString()}. Your progress lives only in this browser, so save a copy now and then. Keep the file somewhere safe (email it to yourself, Google Drive…).`
      : 'Your progress lives only in this browser. If the browser data gets cleared or you change phones, it’s gone. Save a copy and keep the file somewhere safe (email it to yourself, Google Drive…).'),
    h('div', { class: 'actions left' },
      h('button', { class: 'btn primary', onclick: async () => { await exportBackup(); homeView(root, go); } }, 'Save a backup'),
      h('button', { class: 'btn', onclick: async () => { await snoozeBackup(); homeView(root, go); } }, 'Remind me in a week')));

  mount(root,
    backupCard ?? h('span'),
    voiceWarning ?? h('span'),
    placement ?? h('span'),
    h('div', { class: 'card center' },
      h('div', { class: 'big-numbers' },
        h('div', {}, h('div', { class: 'num' }, String(ov.due)), h('div', { class: 'muted' }, 'reviews due')),
        h('div', {}, h('div', { class: 'num' }, String(ov.newLeft)), h('div', { class: 'muted' }, 'new words left today'))),
      ov.queued ? h('p', { class: 'muted small' }, `${ov.queued} word${ov.queued === 1 ? '' : 's'} you picked on the Words page come${ov.queued === 1 ? 's' : ''} first.`) : null,
      ov.dueTotal > ov.due ? h('p', { class: 'muted small' }, `${ov.dueTotal - ov.due} more are due but over today’s review limit.`) : null,
      h('div', { class: 'actions' },
        h('button', { class: 'btn primary big', disabled: total === 0, onclick: () => go('study') }, total ? 'Start studying' : 'All done for today 🎉')),
      h('p', { class: 'muted small' }, `Today: ${ov.today.reviews} reviews · ${ov.today.introduced} new words`),
    ),
    h('div', { class: 'card' },
      h('div', { class: 'row-between' },
        h('span', {}, `${known.toLocaleString()} of ${words.length.toLocaleString()} words known`),
        h('button', { class: 'link', onclick: () => go('stats') }, 'Progress →')),
      h('div', { class: 'bar' }, h('div', { class: 'fill', style: `width:${(known / words.length) * 100}%` }))),
  );
  onKeys(e => { if (e.key === 'Enter' && total) go('study'); });
}
