// Voice picker: download neural voices from Mexico, Spain or Argentina, choose one, or use a system voice.
import { saveSettings, settings } from '../db';
import { NEURAL, currentEngine, deleteVoice, downloadVoice, isDownloaded, spanishVoices, speak, speakAs, warmUp, type NeuralId, type VoiceRegion } from '../speech';
import { h } from '../ui';

// A test sentence in each region's own style
const SAMPLES: Record<VoiceRegion, string> = {
  MX: '¿Qué onda? Ahorita vengo, no te muevas.',
  ES: '¿Qué tal? Vale, ahora vengo, no te muevas.',
  AR: '¿Qué hacés, che? Ya vengo, no te muevas.',
};
const REGIONS: { id: VoiceRegion; flag: string; label: string }[] = [
  { id: 'MX', flag: '🇲🇽', label: 'Mexico' },
  { id: 'ES', flag: '🇪🇸', label: 'Spain' },
  { id: 'AR', flag: '🇦🇷', label: 'Argentina and Uruguay' },
];
const sampleFor = (key: string) => {
  const v = NEURAL.find(n => `piper:${n.id}` === key);
  return SAMPLES[v?.region ?? 'MX'];
};

/** Regions in the order to show them: the kind of Spanish chosen in Settings first. */
const regionOrder = () => {
  const first: VoiceRegion = settings.variant === 'es' ? 'ES' : settings.variant === 'ar' ? 'AR' : 'MX';
  return [...REGIONS].sort((a, b) => (b.id === first ? 1 : 0) - (a.id === first ? 1 : 0));
};

export function voicePicker(onChange?: () => void) {
  const box = h('div', { class: 'voices' });

  const render = async () => {
    const [engine, sys] = await Promise.all([currentEngine(), spanishVoices()]);
    const activeKey = engine.kind === 'neural' ? `piper:${engine.id}` : engine.kind === 'system' ? engine.voice.voiceURI : '';
    const rows: HTMLElement[] = [];

    for (const region of regionOrder()) {
    rows.push(h('div', { class: 'voice-region small muted' }, `${region.flag} ${region.label}`));
    for (const v of NEURAL.filter(n => n.region === region.id)) {
      const SAMPLE = SAMPLES[v.region];
      const have = await isDownloaded(v.id);
      const key = `piper:${v.id}`;
      const status = h('span', { class: 'small muted' });
      const bar = h('div', { class: 'bar thin hidden' }, h('div', { class: 'fill', style: 'width:0%' }));
      const download = async (btn: HTMLButtonElement) => {
        btn.disabled = true; bar.classList.remove('hidden');
        try {
          await downloadVoice(v.id as NeuralId, (loaded, total) => {
            const p = total ? loaded / total : 0;
            (bar.firstChild as HTMLElement).style.width = `${p * 100}%`;
            status.textContent = `Downloading… ${(loaded / 1e6).toFixed(0)} / ${(total / 1e6 || v.mb).toFixed(0)} MB`;
          });
          // first voice downloaded becomes the active one
          if (!settings.voiceURI.startsWith('piper:') || !(await isDownloaded(settings.voiceURI.slice(6) as NeuralId))) await saveSettings({ voiceURI: key });
          status.textContent = 'Loading voice…';
          await warmUp();
          await speakAs(v.id, SAMPLE);   // hear the voice that was just downloaded
        } catch (e) {
          status.textContent = `Download failed: ${(e as Error).message}. Check your internet connection and try again.`;
          btn.disabled = false; return;
        }
        await render(); onChange?.();
      };
      const use = async () => { await saveSettings({ voiceURI: key }); await warmUp(); await render(); speakAs(v.id, SAMPLE); onChange?.(); };
      const mixed = settings.mixVoices.includes(v.id);
      const setMix = async (on: boolean) => {
        const others = settings.mixVoices.filter(id => id !== v.id);
        await saveSettings({ mixVoices: on ? [...others, v.id] : others });
        render();
        warmUp();
      };
      const remove = async () => {
        if (!confirm(`Delete the ${v.name} voice from this browser? You can download it again later (${v.mb} MB).`)) return;
        await deleteVoice(v.id as NeuralId);
        await saveSettings({ mixVoices: settings.mixVoices.filter(id => id !== v.id), ...(settings.voiceURI === key ? { voiceURI: '' } : {}) });
        await render(); onChange?.();
      };
      const active = activeKey === key;
      const dlBtn: HTMLButtonElement = h('button', { class: 'btn primary', onclick: () => download(dlBtn) }, `Download (${v.mb} MB)`);
      rows.push(h('div', { class: `voice ${active ? 'active' : ''}` },
        h('div', { class: 'voice-info' },
          h('strong', {}, `${region.flag} ${v.name}`, active ? h('span', { class: 'chip mx' }, 'In use') : null),
          h('div', { class: 'small muted' }, v.desc),
          have ? h('label', { class: 'mix-check small', title: 'Each card is read by a random voice from the ones ticked here' },
            h('input', { type: 'checkbox', checked: mixed, onchange: (e: Event) => setMix((e.target as HTMLInputElement).checked) }),
            ' 🔀 Mix this voice into my cards') : null,
          status, bar),
        h('div', { class: 'voice-actions' },
          have
            ? [!active ? h('button', { class: 'btn', onclick: use }, 'Use this voice') : h('button', { class: 'btn', onclick: () => speakAs(v.id, SAMPLE) }, '🔊 Test'),
               h('button', { class: 'link small danger', onclick: remove }, 'Delete')]
            : dlBtn)));
    }
    }

    if (sys.length) rows.push(h('div', { class: 'voice-region small muted' }, '💻 Installed on this device'));
    for (const v of sys) {
      const active = activeKey === v.voiceURI;
      rows.push(h('div', { class: `voice ${active ? 'active' : ''}` },
        h('div', { class: 'voice-info' },
          h('strong', {}, `${v.name}`, active ? h('span', { class: 'chip mx' }, 'In use') : null),
          h('div', { class: 'small muted' }, `Installed on this computer · ${v.lang}`)),
        h('div', { class: 'voice-actions' },
          active ? h('button', { class: 'btn', onclick: () => speak(sampleFor('')) }, '🔊 Test')
            : h('button', { class: 'btn', onclick: async () => { await saveSettings({ voiceURI: v.voiceURI }); await render(); speak(sampleFor('')); onChange?.(); } }, 'Use this voice'))));
    }

    const mixCount = settings.mixVoices.length;
    if (mixCount) rows.push(h('p', { class: 'small muted' }, mixCount === 1
      ? '🔀 Only one voice is ticked for the mix. Tick another to have them take turns.'
      : `🔀 ${mixCount} voices take turns: each card is read by one of them at random.`));

    box.replaceChildren(...rows,
      engine.kind === 'none' ? h('p', { class: 'small warn-text' }, 'No Spanish voice yet, so audio is off. Download one of the voices above.') : h('span'));
  };
  render();
  return box;
}
