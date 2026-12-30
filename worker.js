// Runs the model away from the page so the page stays responsive.
import * as E from './engine.js';
import { MODEL } from './config.js';

let ort, sess, backend = '', loading = null;
const photos = new Map();                    // photo id -> prepared picture
let last = null;                             // last staged wound: { crop, feat, clf }

const say = (type, data) => postMessage({ type, ...data });

// Fetch one file into "into" from position "at"; gives the position after its last byte. Tries three times.
async function read(url, into, at, onBytes) {
  for (let k = 1; ; k++) {
    try {
      const r = await fetch(url);
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const rd = r.body.getReader();
      for (let n = at; ;) {
        const { done, value } = await rd.read();
        if (done) return n;
        if (n + value.length > into.length) { rd.cancel(); throw new Error('incomplete'); }
        into.set(value, n); n += value.length; onBytes(n);
      }
    } catch (e) { if (k === 3) throw e; await new Promise(r => setTimeout(r, k * 1000)); }
  }
}
const hex = b => Array.from(new Uint8Array(b), v => v.toString(16).padStart(2, '0')).join('');

// Each address is one whole file, or a list of pieces that are joined in order. If there are several, use the one that answers fastest.
async function fastest(urls) {
  if (urls.length < 2) return urls;
  const t = await Promise.all(urls.map(async u => {
    const t0 = performance.now(), c = new AbortController(), k = setTimeout(() => c.abort(), 6000);
    try {
      const r = await fetch([].concat(u)[0], { headers: { Range: 'bytes=0-524287' }, signal: c.signal, cache: 'no-store' });
      if (!r.ok) throw 0;
      const rd = r.body.getReader();
      let n = 0;
      while (n < 524288) { const { done, value } = await rd.read(); if (done) break; n += value.length; }
      c.abort();
      return n < 1000 ? Infinity : (performance.now() - t0) / n;
    } catch { return Infinity; } finally { clearTimeout(k); }
  }));
  return urls.map((u, i) => [t[i], u]).sort((a, b) => a[0] - b[0]).map(v => v[1]);
}

async function weights() {
  const key = new URL('./model-' + MODEL.sha256.slice(0, 12), self.location.href).href;
  let store = null;
  try { store = await caches.open('skin-b'); } catch { /* private window: no cache */ }
  if (store) {
    const hit = await store.match(key);
    if (hit) {
      const a = new Uint8Array(await hit.arrayBuffer());
      if (a.length === MODEL.bytes) return a;
      await store.delete(key);
    }
  }
  let err;
  for (const u of await fastest(MODEL.urls)) {
    try {
      const a = new Uint8Array(MODEL.bytes);
      let n = 0;
      for (const piece of [].concat(u)) n = await read(piece, a, n, v => say('download', { n: v, total: MODEL.bytes }));
      if (n !== MODEL.bytes || (crypto.subtle && hex(await crypto.subtle.digest('SHA-256', a)) !== MODEL.sha256)) throw new Error('incomplete');
      if (store) { try { await store.put(key, new Response(a.slice())); } catch { /* storage full: keep going */ } }
      return a;
    } catch (e) { err = e; }
  }
  throw err || new Error('network');
}

async function runtime(gpu) {
  const name = gpu ? 'ort.webgpu.min.mjs' : 'ort.wasm.min.mjs', core = gpu ? 'ort-wasm-simd-threaded.asyncify' : 'ort-wasm-simd-threaded';
  const lib = await import('./ort/' + name);
  const zip = await fetch(new URL('./ort/' + core + '.wasm.gz', import.meta.url));
  if (!zip.ok) throw new Error('HTTP ' + zip.status);
  let bin = new Uint8Array(await zip.arrayBuffer());
  if (bin[0] === 0x1f && bin[1] === 0x8b) bin = new Uint8Array(await new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  lib.env.wasm.wasmBinary = bin.buffer;
  lib.env.wasm.wasmPaths = { mjs: new URL('./ort/' + core + '.mjs', import.meta.url).href };
  lib.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(8, navigator.hardwareConcurrency || 1) : 1;
  lib.env.logLevel = 'error';
  return lib;
}

async function load(force) {
  let gpu = false;
  if (force !== 'cpu') { try { gpu = !!(navigator.gpu && await navigator.gpu.requestAdapter()); } catch { gpu = false; } }
  const w = await weights();
  say('starting', {});
  if (gpu) {
    try {
      ort = await runtime(true);
      sess = await ort.InferenceSession.create(w, { executionProviders: ['webgpu'], logSeverityLevel: 3 });
      const f = await run([new Float32Array(224 * 224 * 3).fill(0.5)]);          // a first pass; also proves the graphics path works
      if (!f[0].every(Number.isFinite)) throw new Error('graphics');
      backend = 'gpu';
      return;
    } catch (e) { say('note', { text: 'graphics path unavailable: ' + (e && e.message || e) }); sess = null; }
  }
  ort = await runtime(false);
  sess = await ort.InferenceSession.create(w, { executionProviders: ['wasm'], logSeverityLevel: 3 });
  backend = 'cpu';
}
const ready = force => loading || (loading = load(force).catch(e => { loading = null; throw e; }));

async function run(crops) {
  const n = crops.length, x = new Float32Array(n * 3 * 224 * 224);
  crops.forEach((c, i) => E.put(c, x, i * 3 * 224 * 224));
  const o = await sess.run({ x: new ort.Tensor('float32', x, [n, 3, 224, 224]) }), f = await o.feat.getData();
  const r = crops.map((_, i) => Float32Array.from(f.subarray(i * E.DIM, (i + 1) * E.DIM)));
  o.feat.dispose && o.feat.dispose();
  return r;
}

const jobs = {
  async load(m) { await ready(m.force); return { backend }; },
  async photo(m) { photos.clear(); photos.set(m.key, E.prepare(new Uint8Array(m.rgba), m.w, m.h)); return {}; },
  async feature(m) {                         // one staged example
    await ready();
    const [f] = await run([E.crop224(E.prepare(new Uint8Array(m.rgba), m.w, m.h), m.box)]);
    return { f };
  },
  async stage(m) {
    await ready();
    const t0 = performance.now(), im = photos.get(m.key);
    if (!im) throw new Error('photo');
    const crop = E.crop224(im, m.box), [feat] = await run([crop]);
    last = { crop, feat, clf: m.clf };
    return { p: E.softmax(E.logits(m.clf, feat)), ms: performance.now() - t0, backend };
  },
  async restage(m) {                         // same wound, other classifier
    if (!last) throw new Error('photo');
    last.clf = m.clf;
    return { p: E.softmax(E.logits(m.clf, last.feat)), backend };
  },
  // Hide one square at a time and see how far the score falls. The positions of each pass include those of the pass
  // before, so a rough map appears early and then sharpens. The last pass is skipped on slow devices.
  async map(m) {
    const { crop, feat, clf } = last, fall = new Map(), t0 = performance.now(), B = backend === 'gpu' ? 8 : 1;
    let side = 0;
    for (const step of [56, 28, 14]) {
      const all = E.hidePositions(step), rest = all.filter(p => !fall.has(p.join()));
      if (step === 14 && (performance.now() - t0) / fall.size * rest.length > 40000) break;
      for (let i = 0; i < rest.length; i += B) {
        if (stopped) return { stopped, side };
        const part = rest.slice(i, i + B), v = E.heatMap(clf, feat, await run(part.map(p => E.hide(crop, p))));
        part.forEach((p, k) => fall.set(p.join(), v[k]));
        say('map', { i: fall.size, n: all.length });
        await new Promise(r => setTimeout(r));
      }
      side = Math.sqrt(all.length);
      say('heat', { of: m.of, heat: all.map(p => fall.get(p.join())), side });
    }
    return { side, ms: performance.now() - t0 };
  },
  async train(m) {
    const t0 = performance.now(), clf = E.train(m.X, m.y), ms = performance.now() - t0;
    clf.counts = Array.from({ length: E.K }, (_, c) => m.y.filter(v => v === c).length);
    return { clf, ms, hat: E.selfCheck(m.X, m.y) };
  },
};

// One job at a time; "stop" is heard at once.
let queue = Promise.resolve(), stopped = false;
onmessage = ({ data: m }) => {
  if (m.job === 'stop' || m.job === 'map') stopped = m.job === 'stop';
  if (m.job === 'stop') { postMessage({ type: 'done', id: m.id }); return; }
  queue = queue.then(async () => {
    try { postMessage({ type: 'done', id: m.id, ...await jobs[m.job](m) }); }
    catch (e) { postMessage({ type: 'fail', id: m.id, text: String(e && e.message || e) }); }
  });
};
