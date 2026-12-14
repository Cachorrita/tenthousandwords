// Background worker that turns Spanish text into audio with a Piper neural voice.
// The voice model stays loaded between requests, so after the first word each one takes a fraction of a second.
import * as ort from 'onnxruntime-web/wasm';

type Config = { audio: { sample_rate: number }; espeak: { voice: string }; num_speakers?: number; inference: { noise_scale: number; length_scale: number; noise_w: number } };
type Msg =
  | { type: 'load'; voice: string; modelUrl: string; configUrl: string; base: string; sid?: number; keep?: number }
  | { type: 'unload'; voice: string }
  | { type: 'synth'; id: number; voice: string; text: string; speed: number };

// Loaded voices, most recently used last. speaker: which speaker, for voice files that hold several.
type Loaded = { session: ort.InferenceSession; config: Config; speaker: number };
const voices = new Map<string, Loaded>();
let base = '';   // absolute URL of the app's folder, sent by the page
let createPhonemize: ((m: object) => Promise<{ callMain: (args: string[]) => void }>) | null = null;

const post = (m: object, transfer: Transferable[] = []) => (self as unknown as Worker).postMessage(m, transfer);

async function fromCache(url: string) {
  const cache = await caches.open('piper-voices');
  const hit = await cache.match(url);
  if (!hit) throw new Error('Voice not downloaded yet');
  return hit;
}

async function load(msg: Extract<Msg, { type: 'load' }>) {
  if (voices.has(msg.voice)) return post({ type: 'loaded', voice: msg.voice });
  base = msg.base;
  ort.env.wasm.wasmPaths = new URL('ort/', base).href;
  ort.env.wasm.numThreads = 1;
  const config: Config = await (await fromCache(msg.configUrl)).json();
  const model = await (await fromCache(msg.modelUrl)).arrayBuffer();
  const session = await ort.InferenceSession.create(model, { executionProviders: ['wasm'] });
  voices.set(msg.voice, { session, config, speaker: msg.sid ?? 0 });
  while (voices.size > (msg.keep ?? 1)) unload(voices.keys().next().value!);
  post({ type: 'loaded', voice: msg.voice });
}

function unload(voice: string) {
  const v = voices.get(voice);
  if (!v) return;
  voices.delete(voice);
  v.session.release().catch(() => undefined);
}

async function phonemize(text: string, espeakVoice: string): Promise<number[]> {
  if (!createPhonemize) {
    // piper_phonemize.js is a classic script that defines createPiperPhonemize
    const code = await (await fetch(new URL('piper/piper_phonemize.js', base))).text();
    createPhonemize = new Function(`${code}\nreturn createPiperPhonemize;`)();
  }
  return new Promise((resolve, reject) => {
    createPhonemize!({
      print: (line: string) => { try { resolve(JSON.parse(line).phoneme_ids); } catch (e) { reject(e); } },
      printErr: (line: string) => reject(new Error(line)),
      locateFile: (f: string) => new URL(`piper/${f}`, base).href,
    }).then(m => m.callMain(['-l', espeakVoice, '--input', JSON.stringify([{ text }]), '--espeak_data', '/espeak-ng-data']))
      .catch(reject);
  });
}

async function synth(msg: Extract<Msg, { type: 'synth' }>) {
  const v = voices.get(msg.voice);
  if (!v) throw new Error('Voice not loaded');
  voices.delete(msg.voice); voices.set(msg.voice, v);   // most recently used
  const { session, config, speaker } = v;
  const ids = await phonemize(msg.text, config.espeak.voice);
  const { noise_scale, length_scale, noise_w } = config.inference;
  const feeds: Record<string, ort.Tensor> = {
    input: new ort.Tensor('int64', BigInt64Array.from(ids.map(BigInt)), [1, ids.length]),
    input_lengths: new ort.Tensor('int64', BigInt64Array.from([BigInt(ids.length)]), [1]),
    scales: new ort.Tensor('float32', Float32Array.from([noise_scale, length_scale / msg.speed, noise_w]), [3]),
  };
  if ((config.num_speakers ?? 1) > 1) feeds.sid = new ort.Tensor('int64', BigInt64Array.from([BigInt(speaker)]), [1]);
  const out = await session.run(feeds);
  const samples = new Float32Array(out.output.data as Float32Array);
  post({ type: 'audio', id: msg.id, samples, sampleRate: config.audio.sample_rate }, [samples.buffer]);
}

self.onmessage = async (e: MessageEvent<Msg>) => {
  const msg = e.data;
  try {
    if (msg.type === 'load') await load(msg);
    else if (msg.type === 'unload') unload(msg.voice);
    else await synth(msg);
  } catch (err) {
    post({ type: 'error', id: 'id' in msg ? msg.id : -1, voice: 'voice' in msg ? msg.voice : '', message: (err as Error).message });
  }
};
