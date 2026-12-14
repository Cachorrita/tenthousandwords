// Background worker that turns Spanish text into audio with a Piper neural voice.
// The voice model stays loaded between requests, so after the first word each one takes a fraction of a second.
import * as ort from 'onnxruntime-web/wasm';

type Config = { audio: { sample_rate: number }; espeak: { voice: string }; num_speakers?: number; inference: { noise_scale: number; length_scale: number; noise_w: number } };
type Msg =
  | { type: 'load'; voice: string; modelUrl: string; configUrl: string; base: string; sid?: number }
  | { type: 'synth'; id: number; text: string; speed: number };

let session: ort.InferenceSession | null = null;
let config: Config | null = null;
let loadedVoice = '';
let speaker = 0;   // which speaker, for voice files that hold several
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
  if (loadedVoice === msg.voice && session) return post({ type: 'loaded', voice: msg.voice });
  base = msg.base;
  ort.env.wasm.wasmPaths = new URL('ort/', base).href;
  ort.env.wasm.numThreads = 1;
  config = await (await fromCache(msg.configUrl)).json();
  const model = await (await fromCache(msg.modelUrl)).arrayBuffer();
  session = await ort.InferenceSession.create(model, { executionProviders: ['wasm'] });
  loadedVoice = msg.voice;
  speaker = msg.sid ?? 0;
  post({ type: 'loaded', voice: msg.voice });
}

async function phonemize(text: string): Promise<number[]> {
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
    }).then(m => m.callMain(['-l', config!.espeak.voice, '--input', JSON.stringify([{ text }]), '--espeak_data', '/espeak-ng-data']))
      .catch(reject);
  });
}

async function synth(msg: Extract<Msg, { type: 'synth' }>) {
  if (!session || !config) throw new Error('Voice not loaded');
  const ids = await phonemize(msg.text);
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
    else await synth(msg);
  } catch (err) {
    post({ type: 'error', id: 'id' in msg ? msg.id : -1, message: (err as Error).message });
  }
};
