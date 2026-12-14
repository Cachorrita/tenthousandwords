// Speech: neural voices from Mexico, Spain and Argentina (Piper, run in a worker), with the system's voices as a fallback.
import { settings, type Word } from './db';

// ---------------- neural voices ----------------
// repo: the Hugging Face mirror to download from (the Mexican voices keep their original address, so voices
// people already downloaded stay valid). sid: speaker number, for models that hold more than one speaker.
export const NEURAL = [
  { id: 'es_MX-claude-high', region: 'MX', name: 'Claude', desc: 'Mexican Spanish · male · high quality', path: 'es/es_MX/claude/high/', mb: 63, repo: 'diffusionstudio' },
  { id: 'es_MX-ald-medium', region: 'MX', name: 'Ald', desc: 'Mexican Spanish · male · medium quality', path: 'es/es_MX/ald/medium/', mb: 63, repo: 'diffusionstudio' },
  { id: 'es_ES-davefx-medium', region: 'ES', name: 'Davefx', desc: 'Spain Spanish · male · medium quality', path: 'es/es_ES/davefx/medium/', mb: 63, repo: 'rhasspy' },
  { id: 'es_ES-sharvard-medium', region: 'ES', name: 'Sharvard', desc: 'Spain Spanish · female · medium quality', path: 'es/es_ES/sharvard/medium/', mb: 77, repo: 'rhasspy', sid: 1 },
  { id: 'es_AR-daniela-high', region: 'AR', name: 'Daniela', desc: 'Rioplatense Spanish (Argentina) · female · high quality', path: 'es/es_AR/daniela/high/', mb: 114, repo: 'rhasspy' },
] as const;
export type VoiceRegion = (typeof NEURAL)[number]['region'];
export type NeuralId = (typeof NEURAL)[number]['id'];
const urls = (id: NeuralId) => {
  const v = NEURAL.find(n => n.id === id)!;
  const hf = `https://huggingface.co/${v.repo}/piper-voices/resolve/main/`;
  return { model: `${hf}${v.path}${id}.onnx`, config: `${hf}${v.path}${id}.onnx.json` };
};
const CACHE = 'piper-voices';

export async function isDownloaded(id: NeuralId) {
  if (!('caches' in window)) return false;
  const c = await caches.open(CACHE), u = urls(id);
  return !!(await c.match(u.model)) && !!(await c.match(u.config));
}
export async function downloadedVoices() {
  const out: NeuralId[] = [];
  for (const v of NEURAL) if (await isDownloaded(v.id)) out.push(v.id);
  return out;
}

/** Download a voice once (about 63 MB) into the browser's cache. */
export async function downloadVoice(id: NeuralId, onProgress: (loaded: number, total: number) => void) {
  const c = await caches.open(CACHE), u = urls(id);
  const cfg = await fetch(u.config);
  if (!cfg.ok) throw new Error(`Couldn't download the voice settings (${cfg.status})`);
  const res = await fetch(u.model);
  if (!res.ok || !res.body) throw new Error(`Couldn't download the voice (${res.status})`);
  const total = +(res.headers.get('content-length') || 0);
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let loaded = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value); loaded += value.length; onProgress(loaded, total);
  }
  await c.put(u.config, cfg);
  await c.put(u.model, new Response(new Blob(chunks as BlobPart[]), { headers: { 'content-type': 'application/octet-stream' } }));
}
export async function deleteVoice(id: NeuralId) {
  const c = await caches.open(CACHE), u = urls(id);
  await c.delete(u.model); await c.delete(u.config);
  const i = loadedVoices.indexOf(id); if (i >= 0) loadedVoices.splice(i, 1);
  worker?.postMessage({ type: 'unload', voice: id });
}

let worker: Worker | null = null;
let nextId = 1;
const pending = new Map<number, { resolve: (a: Clip) => void; reject: (e: Error) => void }>();
type Clip = { samples: Float32Array; sampleRate: number };

function getWorker() {
  if (worker) return worker;
  worker = new Worker(new URL('./tts.worker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = (e: MessageEvent) => {
    const m = e.data;
    if (m.type === 'audio') { pending.get(m.id)?.resolve({ samples: m.samples, sampleRate: m.sampleRate }); pending.delete(m.id); }
    else if (m.type === 'error' && m.id >= 0) { pending.get(m.id)?.reject(new Error(m.message)); pending.delete(m.id); }
  };
  return worker;
}

// The worker keeps a few voices in memory at once, so mixing voices doesn't reload a model on every card.
const KEEP = 3;
const loadedVoices: NeuralId[] = [];   // most recently used last
const loadingVoices = new Map<NeuralId, Promise<void>>();
function loadNeural(id: NeuralId) {
  if (loadedVoices.includes(id)) { loadedVoices.splice(loadedVoices.indexOf(id), 1); loadedVoices.push(id); return Promise.resolve(); }
  const busyLoad = loadingVoices.get(id);
  if (busyLoad) return busyLoad;
  const w = getWorker(), u = urls(id);
  const p = new Promise<void>((resolve, reject) => {
    const onMsg = (e: MessageEvent) => {
      if (e.data.type === 'loaded' && e.data.voice === id) {
        w.removeEventListener('message', onMsg);
        loadedVoices.push(id);
        while (loadedVoices.length > KEEP) loadedVoices.shift();
        resolve();
      } else if (e.data.type === 'error' && e.data.id === -1 && e.data.voice === id) { w.removeEventListener('message', onMsg); reject(new Error(e.data.message)); }
    };
    w.addEventListener('message', onMsg);
    const sid = (NEURAL.find(n => n.id === id) as { sid?: number }).sid ?? 0;
    w.postMessage({ type: 'load', voice: id, modelUrl: u.model, configUrl: u.config, sid, keep: KEEP, base: new URL(import.meta.env.BASE_URL, location.href).href });
  }).finally(() => loadingVoices.delete(id));
  loadingVoices.set(id, p);
  return p;
}

// One request at a time. A word you're waiting to hear jumps ahead of background prefetches.
// Finished clips are remembered so replays are instant.
const clips = new Map<string, Promise<Clip>>();
type Job = { id: NeuralId; text: string; speed: number; resolve: (c: Clip) => void; reject: (e: Error) => void };
const queue: Job[] = [];
const queued = new Map<string, Job>();
let busy = false;

async function pump() {
  if (busy) return;
  const job = queue.shift();
  if (!job) return;
  busy = true;
  queued.delete(`${job.id}|${job.speed}|${job.text}`);
  try {
    await loadNeural(job.id);
    job.resolve(await new Promise<Clip>((resolve, reject) => {
      const reqId = nextId++;
      pending.set(reqId, { resolve, reject });
      getWorker().postMessage({ type: 'synth', id: reqId, voice: job.id, text: job.text, speed: job.speed });
    }));
  } catch (e) { job.reject(e as Error); }
  busy = false;
  pump();
}

function synth(id: NeuralId, text: string, speed: number, urgent: boolean): Promise<Clip> {
  const key = `${id}|${speed}|${text}`;
  const hit = clips.get(key);
  if (hit) {
    const job = queued.get(key);   // still waiting behind prefetches: move it to the front
    if (urgent && job) { queue.splice(queue.indexOf(job), 1); queue.unshift(job); }
    return hit;
  }
  const p = new Promise<Clip>((resolve, reject) => {
    const job: Job = { id, text, speed, resolve, reject };
    queued.set(key, job);
    if (urgent) queue.unshift(job); else queue.push(job);
  });
  clips.set(key, p);
  p.catch(() => clips.delete(key));
  if (clips.size > 500) clips.delete(clips.keys().next().value!);
  pump();
  return p;
}

let ctx: AudioContext | null = null;
const unlock = () => {
  ctx ??= new AudioContext();
  if (ctx.state === 'suspended') ctx.resume().catch(() => undefined);
};
window.addEventListener('pointerdown', unlock, { once: true, capture: true });
window.addEventListener('keydown', unlock, { once: true, capture: true });
let current: AudioBufferSourceNode | null = null;
let playToken = 0;
async function play(clip: Clip, token: number) {
  ctx ??= new AudioContext();
  if (ctx.state === 'suspended') await ctx.resume();
  if (token !== playToken) return;   // a newer request came in while this one was being made
  const buf = ctx.createBuffer(1, clip.samples.length, clip.sampleRate);
  buf.copyToChannel(clip.samples as Float32Array<ArrayBuffer>, 0);
  current?.stop();
  const src = ctx.createBufferSource();
  src.buffer = buf; src.connect(ctx.destination);
  current = src;
  await new Promise<void>(res => { src.onended = () => res(); src.start(); });
}

// ---------------- system voices ----------------
let sysVoices: SpeechSynthesisVoice[] = [];
const sysReady = new Promise<void>(resolve => {
  if (!('speechSynthesis' in window)) return resolve();
  const load = () => { sysVoices = speechSynthesis.getVoices(); if (sysVoices.length) resolve(); };
  load();
  speechSynthesis.addEventListener('voiceschanged', load);
  setTimeout(resolve, 1500);
});
export async function spanishVoices() {
  await sysReady;
  const rank = (v: SpeechSynthesisVoice) => {
    const l = v.lang.toLowerCase().replace('_', '-');
    return l === 'es-mx' ? 0 : l === 'es-us' ? 1 : l === 'es-419' ? 2 : l.startsWith('es') ? 3 : 9;
  };
  return sysVoices.filter(v => rank(v) < 9).sort((a, b) => rank(a) - rank(b));
}

// ---------------- choosing a voice ----------------
export type Engine = { kind: 'neural'; id: NeuralId } | { kind: 'system'; voice: SpeechSynthesisVoice } | { kind: 'none' };

/** The voice in Settings if it's available; otherwise the first downloaded voice. */
export async function currentEngine(): Promise<Engine> {
  const sel = settings.voiceURI;
  const neural = await downloadedVoices();
  if (sel.startsWith('piper:') && neural.includes(sel.slice(6) as NeuralId)) return { kind: 'neural', id: sel.slice(6) as NeuralId };
  const sys = await spanishVoices();
  const chosenSys = sys.find(v => v.voiceURI === sel);
  if (chosenSys) return { kind: 'system', voice: chosenSys };
  if (neural.length) return { kind: 'neural', id: neural[0] };
  if (sys.length) return { kind: 'system', voice: sys[0] };
  return { kind: 'none' };
}

// ---------------- a voice for each card ----------------
/** Which downloaded voice reads this word: its own region's voice (if that setting is on), else one of the
 *  voices picked for the mix, else the main voice. The choice sticks for the whole card. */
const REGION_OF: Record<string, VoiceRegion> = { MX: 'MX', ES: 'ES', AR: 'AR' };
type VoiceWord = Pick<Word, 'r' | 'd'>;
let picked: { r: number; id: NeuralId } | null = null;
// with three or more voices, never the same one twice in a row
const randomOf = (ids: NeuralId[], avoid?: NeuralId) => {
  const pool = ids.length > 2 && avoid ? ids.filter(i => i !== avoid) : ids;
  return pool[Math.floor(Math.random() * pool.length)];
};
export async function engineFor(word?: VoiceWord): Promise<Engine> {
  const main = await currentEngine();
  if (!word) return main;
  const have = await downloadedVoices();
  if (picked?.r === word.r && have.includes(picked.id)) return { kind: 'neural', id: picked.id };
  const mix = settings.mixVoices.filter(id => have.includes(id as NeuralId)) as NeuralId[];
  const mainId = main.kind === 'neural' ? main.id : undefined;
  let choice: NeuralId | undefined;
  const region = settings.regionVoices ? REGION_OF[word.d] : undefined;
  if (region) {
    const own = have.filter(id => NEURAL.find(n => n.id === id)!.region === region);
    const ownMix = own.filter(id => mix.includes(id));
    if (ownMix.length) choice = randomOf(ownMix, picked?.id);
    else if (mainId && own.includes(mainId)) choice = mainId;
    else if (own.length) choice = own[0];
  }
  if (!choice && mix.length) choice = randomOf(mix, picked?.id);
  if (!choice) return main;
  picked = { r: word.r, id: choice };
  return { kind: 'neural', id: choice };
}

/** Say something. Pass the word so it's read by that card's voice (mixing and region voices). */
export async function speak(text: string, slow = false, word?: VoiceWord) {
  return speakWith(await engineFor(word), text, slow);
}
/** Say something with one particular downloaded voice (the Test buttons). */
export async function speakAs(id: NeuralId, text: string) {
  return speakWith({ kind: 'neural', id }, text, false);
}

async function speakWith(engine: Engine, text: string, slow: boolean) {
  const token = ++playToken;
  const speed = slow ? settings.rate * 0.65 : settings.rate;
  if (engine.kind === 'neural') {
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    try { await play(await synth(engine.id, text, speed, true), token); } catch (e) { console.warn('Neural voice failed', e); }
    return;
  }
  current?.stop();
  if (engine.kind === 'none' || !('speechSynthesis' in window)) return;   // never read Spanish with an English voice
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.voice = engine.voice; u.lang = engine.voice.lang; u.rate = speed;
  return new Promise<void>(res => { u.onend = () => res(); u.onerror = () => res(); speechSynthesis.speak(u); });
}

/** Get audio ready ahead of time (e.g. the example sentences on a card) so it plays instantly. */
export async function prefetch(texts: string[], word?: VoiceWord) {
  const engine = await engineFor(word);
  if (engine.kind !== 'neural') return;
  for (const t of texts) synth(engine.id, t, settings.rate, false).catch(() => undefined);
}

/** Load the main voice in the background so the first word doesn't wait, then the mixed-in voices. */
export async function warmUp() {
  const engine = await currentEngine();
  const mainId = engine.kind === 'neural' ? engine.id : '';
  if (mainId) await loadNeural(mainId).catch(() => undefined);
  const have = await downloadedVoices();
  const extra = settings.mixVoices.filter(id => have.includes(id as NeuralId) && id !== mainId).slice(0, KEEP - 1);
  for (const id of extra) await loadNeural(id as NeuralId).catch(() => undefined);
}
