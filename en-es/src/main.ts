import './style.css';
import { loadSettings, loadWords, settings, variantFlag } from './db';
import { makeScheduler } from './srs';
import { warmUp } from './speech';
import { h, mount, onKeys } from './ui';
import { homeView } from './views/home';
import { studyView } from './views/study';
import { placementView } from './views/placement';
import { statsView } from './views/stats';
import { wordsView } from './views/words';
import { settingsView } from './views/settings';

const app = document.querySelector<HTMLDivElement>('#app')!;
const NAV: [string, string][] = [['home', 'Study'], ['words', 'Words'], ['stats', 'Progress'], ['settings', 'Settings']];
const nav = h('nav', { class: 'nav' },
  // back to the Ten Thousand Words start page (one folder up from this course)
  h('a', { class: 'brand', href: '../', title: 'Back to Ten Thousand Words' }, h('span', { class: 'back' }, '←'), ' Español ', h('span', { class: 'brand-flag' }, '🇲🇽')),
  NAV.map(([route, label]) => h('a', { href: `#${route}`, 'data-route': route }, label)));
const main = h('main', {});
mount(app, nav, main);

const go = (route: string) => { location.hash = route; };

async function render() {
  onKeys(null);
  const route = location.hash.slice(1) || 'home';
  nav.querySelector('.brand-flag')!.textContent = variantFlag();
  for (const a of nav.querySelectorAll('a')) a.classList.toggle('active', a.dataset.route === route || (route === 'study' && a.dataset.route === 'home'));
  nav.classList.toggle('hidden', route === 'study' || route === 'placement');
  switch (route) {
    case 'study': return studyView(main, () => go('home'));
    case 'placement': return placementView(main, () => go('home'));
    case 'stats': return statsView(main);
    case 'words': return wordsView(main);
    case 'settings': return settingsView(main, () => { go('home'); render(); });
    default: return homeView(main, go);
  }
}

(async () => {
  mount(main, h('p', { class: 'muted center' }, 'Loading 10,000 words…'));
  await loadSettings();
  makeScheduler();
  await loadWords();
  warmUp();
  if (!settings.placementDone && !location.hash) location.hash = 'home';
  window.addEventListener('hashchange', render);
  render();
})();
