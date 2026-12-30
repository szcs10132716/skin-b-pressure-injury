import { T } from './text.js';
import { drawSlab, icon } from './slab.js';
import { pack, unpack, windowOf, K } from './engine.js';
import { MIRRORS } from './config.js';
import { open, pixels, start } from './photo.js';

const $ = id => document.getElementById(id), LIMIT = 300;
const fill = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => v[k]);
let lang = 'en', t = T.en, builtin = null, own = null;
try { if (localStorage.getItem('lang') === 'zh') { lang = 'zh'; t = T.zh; } } catch { /* storage blocked */ }

// ---------- worker ----------
const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' }), wait = new Map();
let seq = 0, busy = null;
function ask(job, data = {}, move = []) {
  return new Promise((ok, no) => { const id = ++seq; wait.set(id, [ok, no]); worker.postMessage({ id, job, ...data }, move); });
}
worker.onmessage = ({ data: m }) => {
  if (m.type === 'done' || m.type === 'fail') { const w = wait.get(m.id); wait.delete(m.id); w && (m.type === 'done' ? w[0](m) : w[1](new Error(m.text))); return; }
  if (m.type === 'download') showBusy('downloading', { a: Math.round(m.n / 1e6), b: Math.round(m.total / 1e6) }, m.n / m.total);
  if (m.type === 'starting') showBusy('starting', {});
  if (m.type === 'map') showBusy('mapping', { i: m.i, n: m.n }, m.i / m.n);
  if (m.type === 'heat' && m.of === turn && result) { boxer.heat = m.heat; boxer.side = m.side; boxer.draw(); show(); }
  if (m.type === 'note') console.info(m.text);
};
worker.onerror = e => { for (const w of wait.values()) w[1](new Error(e.message || 'worker')); wait.clear(); };
function showBusy(key, v = {}, f) {
  busy = key ? [key, v, f] : null;
  $('busy').hidden = !key;
  if (!key) return;
  $('busyText').textContent = fill(t[key], v);
  if (f === undefined) $('bar').removeAttribute('value'); else $('bar').value = f;
  if (!$('view-teach').hidden) $('teachMsg').textContent = $('busyText').textContent;
}
const fault = key => { $('fault').hidden = !key; $('fault').textContent = key ? t[key] : ''; $('fault').dataset.key = key || ''; };
const why = e => /HTTP|network|incomplete|fetch/i.test(e.message) ? 'errNet' : 'errRun';

// ---------- boxing the wound ----------
// A canvas on which the wound can be boxed. onBox is called when a box has been drawn or changed.
class Boxer {
  constructor(canvas, onBox) {
    Object.assign(this, { c: canvas, onBox, box: null, pic: null, heat: null, drag: null });
    canvas.addEventListener('pointerdown', e => this.down(e));
    canvas.addEventListener('pointermove', e => this.move(e));
    for (const k of ['pointerup', 'pointercancel']) canvas.addEventListener(k, e => this.up(e));
    canvas.addEventListener('keydown', e => this.key(e));
    new ResizeObserver(() => this.draw()).observe(canvas);
  }
  set(pic, box) { this.pic = pic; this.box = box; this.heat = null; this.draw(); }
  at(e) { const r = this.c.getBoundingClientRect(); return [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)), r]; }
  down(e) {
    if (!this.pic) return;
    const [x, y, r] = this.at(e), b = this.box, near = 16;
    this.c.setPointerCapture(e.pointerId);
    this.before = b && b.slice();
    if (b) for (const [i, j] of [[0, 1], [2, 1], [0, 3], [2, 3]])
      if (Math.abs(x - b[i]) * r.width < near && Math.abs(y - b[j]) * r.height < near) { this.drag = { kind: 'new', x: b[2 - i], y: b[4 - j] }; return; }
    this.drag = b && x > b[0] && x < b[2] && y > b[1] && y < b[3] ? { kind: 'shift', x, y, b: b.slice() } : { kind: 'new', x, y };
  }
  move(e) {
    if (!this.drag) return;
    const [x, y] = this.at(e), d = this.drag;
    d.moved = true;
    if (d.kind === 'new') this.box = [Math.min(d.x, x), Math.min(d.y, y), Math.max(d.x, x), Math.max(d.y, y)];
    else { const w = d.b[2] - d.b[0], h = d.b[3] - d.b[1], u = Math.min(1 - w, Math.max(0, d.b[0] + x - d.x)), v = Math.min(1 - h, Math.max(0, d.b[1] + y - d.y)); this.box = [u, v, u + w, v + h]; }
    this.heat = null; this.draw();
  }
  up() {
    if (!this.drag) return;
    const moved = this.drag.moved;
    this.drag = null;
    if (!moved) return;
    const b = this.box;
    if ((b[2] - b[0]) * this.pic.width < 12 || (b[3] - b[1]) * this.pic.height < 12) { this.box = this.before; this.draw(); return; }
    this.draw(); this.onBox(b);
  }
  key(e) {
    const s = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key], b = this.box;
    if (!s || !b) return;
    e.preventDefault();
    const q = .02;
    if (e.shiftKey) { b[2] = Math.min(1, Math.max(b[0] + .04, b[2] + s[0] * q)); b[3] = Math.min(1, Math.max(b[1] + .04, b[3] + s[1] * q)); }
    else { const u = Math.min(1 - b[2], Math.max(-b[0], s[0] * q)), v = Math.min(1 - b[3], Math.max(-b[1], s[1] * q)); b[0] += u; b[2] += u; b[1] += v; b[3] += v; }
    this.heat = null; this.draw(); clearTimeout(this.k); this.k = setTimeout(() => this.onBox(b), 500);
  }
  draw() {
    const { c, pic: p } = this;
    if (!p || !c.clientWidth) return;
    const r = p.height / p.width, room = innerHeight * .68, w = Math.min(c.parentElement.clientWidth, room / r), dpr = Math.min(2, devicePixelRatio || 1);
    c.style.width = w + 'px'; c.style.height = w * r + 'px';
    const W = c.width = Math.round(w * dpr), H = c.height = Math.round(w * r * dpr), x = c.getContext('2d');
    x.drawImage(p, 0, 0, W, H);
    const b = this.box;
    if (!b) return;
    const q = windowOf(b, p.width, p.height), k = W / p.width, [a, d, s] = [q.x * k, q.y * k, q.s * k];
    if (this.heat) this.paint(x, a, d, s);
    x.fillStyle = 'rgba(12,40,37,.5)';                       // outside the area the model reads
    x.beginPath(); x.rect(0, 0, W, H); x.rect(a, d, s, s); x.fill('evenodd');
    x.strokeStyle = 'rgba(255,255,255,.85)'; x.lineWidth = 1.2 * dpr; x.setLineDash([5 * dpr, 4 * dpr]); x.strokeRect(a, d, s, s); x.setLineDash([]);
    const B = [b[0] * W, b[1] * H, (b[2] - b[0]) * W, (b[3] - b[1]) * H];
    x.lineWidth = 4.5 * dpr; x.strokeStyle = 'rgba(8,60,55,.9)'; x.strokeRect(...B);
    x.lineWidth = 2 * dpr; x.strokeStyle = '#fff'; x.strokeRect(...B);
    x.fillStyle = '#fff';
    for (const [u, v] of [[B[0], B[1]], [B[0] + B[2], B[1]], [B[0], B[1] + B[3]], [B[0] + B[2], B[1] + B[3]]]) { x.beginPath(); x.arc(u, v, 4.5 * dpr, 0, 7); x.fill(); }
  }
  paint(x, a, d, s) {                                        // grey photo with the heat on top
    const n = 168, m = document.createElement('canvas'), g = this.side, v = this.heat, top = Math.max(1e-9, ...v), step = 168 / (g - 1);
    const x0 = Math.max(0, Math.floor(a)), y0 = Math.max(0, Math.floor(d)), w = Math.min(x.canvas.width, Math.ceil(a + s)) - x0, h = Math.min(x.canvas.height, Math.ceil(d + s)) - y0;
    const q = x.getImageData(x0, y0, w, h);
    for (let i = 0; i < q.data.length; i += 4) q.data[i] = q.data[i + 1] = q.data[i + 2] = .299 * q.data[i] + .587 * q.data[i + 1] + .114 * q.data[i + 2];
    x.putImageData(q, x0, y0);
    m.width = m.height = n;
    const y = m.getContext('2d'), o = y.createImageData(n, n), at = (i, j) => v[Math.min(g - 1, Math.max(0, i)) * g + Math.min(g - 1, Math.max(0, j))];
    const cubic = (p, q, r, t, u) => q + .5 * u * (r - p + u * (2 * p - 5 * q + 4 * r - t + u * (3 * (q - r) + t - p)));
    const edge = k => { const q = (k + .5) / n * 224; return Math.min(1, Math.max(0, 1 - Math.max(28 - q, q - 196) / 24)); };   // no square is centred in the outermost strip: fade out
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {  // values belong to the centres of the hidden squares; smooth in between
      const [r, c] = [i, j].map(k => Math.min(g - 1, Math.max(0, ((k + .5) / n * 224 - 28) / step))), i0 = Math.floor(r), j0 = Math.floor(c), u = c - j0;
      const e = Math.min(1, Math.max(0, cubic(...[-1, 0, 1, 2].map(k => cubic(at(i0 + k, j0 - 1), at(i0 + k, j0), at(i0 + k, j0 + 1), at(i0 + k, j0 + 2), u)), r - i0) / top)), k = (i * n + j) * 4;
      o.data.set([...ramp(e), 255 * Math.min(.78, e * 1.25) * edge(i) * edge(j)], k);
    }
    y.putImageData(o, 0, 0);
    x.imageSmoothingQuality = 'high'; x.drawImage(m, a, d, s, s);
  }
}
const RAMP = [[0, [246, 226, 140]], [.38, [246, 210, 81]], [.7, [238, 123, 44]], [1, [179, 19, 31]]];
function ramp(h) { let i = 1; while (i < RAMP.length - 1 && h > RAMP[i][0]) i++; const [a, p] = RAMP[i - 1], [b, q] = RAMP[i], f = Math.min(1, Math.max(0, (h - a) / (b - a))); return p.map((v, k) => v + (q[k] - v) * f); }

// ---------- staging ----------
let pic = null, sent = 0, result = null, mapping = false, turn = 0;
const boxer = new Boxer($('canvas'), stage), current = () => own && document.querySelector('[name=clf][value=own]').checked ? own : builtin;

async function take(file, box) {
  if (!file) return;
  fault('');
  try { pic = await open(file); } catch { fault('errPhoto'); return; }
  $('empty').hidden = true; $('stage').hidden = false;
  sent = 0; result = null; turn++; if (mapping) ask('stop'); show();
  boxer.set(pic, box || null);
  if (box) stage(); else ask('load').then(() => busy && busy[0] !== 'working' && showBusy(null)).catch(e => { showBusy(null); fault(why(e)); });
}
async function stage() {
  const me = ++turn;
  if (mapping) ask('stop');
  fault(''); $('map').hidden = true; $('legend').hidden = true;
  if (!busy) showBusy('working');
  try {
    if (!sent) { sent = 1; const a = pixels(pic); await ask('photo', { key: 1, rgba: a, w: pic.width, h: pic.height }, [a]); }
    const r = await ask('stage', { key: 1, box: boxer.box, clf: current() });
    if (me !== turn) return;
    result = r; showBusy(null); show();
  } catch (e) { if (me === turn) { showBusy(null); fault(why(e)); console.error(e); } }
}
function show() {
  const p = result && result.p;
  drawSlab($('slab'), p, t);
  $('answerLabel').textContent = p ? t.suggested : t.scale;
  const o = p ? p.map((v, i) => [v, i]).sort((a, b) => b[0] - a[0]) : null;
  $('answerStage').textContent = p ? t.stages[o[0][1]] : '';
  $('answerMore').textContent = p ? fill(t.more1, { p: Math.round(o[0][0] * 100), s: t.stages[o[1][1]], q: Math.round(o[1][0] * 100) }) : '';
  $('answer').style.minHeight = p ? '' : '0';
  $('map').hidden = !p;
  $('hint').classList.toggle('now', !boxer.box); $('hint').classList.toggle('read', !!p);
  $('map').textContent = mapping ? t.stopMap : boxer.heat ? t.hideMap : t.showMap;
  $('legend').hidden = !boxer.heat;
  if (boxer.heat) $('mapNote').textContent = fill(t.mapNote, { n: boxer.side ** 2, stage: t.stages[o[0][1]] });
  $('clfBuiltin').textContent = t.builtin;
  $('clfOwn').textContent = own ? fill(t.own, { n: own.n }) : t.ownNone;
  document.querySelector('[name=clf][value=own]').disabled = !own;
}
$('map').onclick = async () => {
  if (mapping) { ask('stop'); return; }
  if (boxer.heat) { boxer.heat = null; boxer.draw(); show(); return; }
  const me = turn;
  mapping = true; show();
  try { await ask('map', { of: me }); } catch (e) { if (me === turn) fault(why(e)); }
  mapping = false;
  if (me === turn) showBusy(null);
  show();
};
$('whole').onclick = () => {
  const w = pic.width, h = pic.height, m = Math.max(w, h) / 1.5, u = Math.min(1, m / w) / 2, v = Math.min(1, m / h) / 2;
  boxer.box = [.5 - u, .5 - v, .5 + u, .5 + v]; boxer.heat = null; boxer.draw(); stage();
};
for (const r of document.querySelectorAll('[name=clf]')) r.onchange = async () => {
  if (!result) return;
  if (mapping) ask('stop');
  const me = ++turn, r2 = await ask('restage', { clf: current() });
  if (me === turn) { result = r2; boxer.heat = null; boxer.draw(); showBusy(null); show(); }
};
$('back').onclick = () => {                                   // to the start, where the sample photos are
  turn++; if (mapping) ask('stop');
  pic = result = null; fault(''); boxer.set(null, null); $('stage').hidden = true; $('empty').hidden = false; show();
  ask('load').catch(() => {}).then(() => { if (!pic) showBusy(null); });
};
for (const id of ['file', 'file2']) $(id).onchange = e => { take(e.target.files[0]); e.target.value = ''; };
const zone = $('view-stage');
zone.addEventListener('dragover', e => { e.preventDefault(); $('empty').classList.add('over'); });
zone.addEventListener('dragleave', () => $('empty').classList.remove('over'));
zone.addEventListener('drop', e => { e.preventDefault(); $('empty').classList.remove('over'); take(e.dataTransfer.files[0]); });
addEventListener('paste', e => { const f = [...(e.clipboardData?.files || [])].find(f => f.type.startsWith('image/')); if (f && !$('view-stage').hidden) take(f); });

let samples = [];
fetch('./samples/index.json').then(r => r.ok ? r.json() : []).catch(() => []).then(a => { samples = a; listSamples(); $('elsewhere').hidden = a.length > 0; });
function listSamples() {
  $('samples').hidden = $('back').hidden = !samples.length;
  $('samples').querySelector('.row').replaceChildren(...samples.map((s, i) => {
    const b = document.createElement('button'), m = new Image();
    b.type = 'button'; b.setAttribute('aria-label', fill(t.sample, { i: i + 1 })); m.alt = ''; m.src = './samples/' + s.file; b.append(m);
    b.onclick = async () => take(await (await fetch('./samples/' + s.file)).blob(), s.box);
    return b;
  }));
}

// ---------- teaching ----------
let shots = [], editing = null, message = null;
const editor = new Boxer($('editCanvas'), b => { if (editing) { editing.box = b; editing.f = null; } });
function listStages() {
  $('stages').replaceChildren(...t.stages.map((n, c) => {
    const li = document.createElement('li'), mine = shots.filter(s => s.c === c);
    li.innerHTML = `<div class="top">${icon(c)}<div><h3>${n}</h3><p>${t.about6[c]}</p></div></div><div class="row"><label class="button"><span>${t.add}</span><input type="file" accept="image/*" multiple></label><span class="hint">${mine.length ? fill(mine.length === 1 ? t.count1 : t.count, { n: mine.length }) : ''}</span></div><div class="shots"></div>`;
    li.querySelector('input').onchange = e => add(c, [...e.target.files]);
    li.querySelector('.shots').append(...mine.map(s => { const b = document.createElement('button'), m = new Image(); b.type = 'button'; b.setAttribute('aria-label', n); b.className = s.bad ? 'bad' : ''; m.alt = ''; m.src = s.url; b.append(m); b.onclick = () => edit(s); return b; }));
    return li;
  }));
  $('clear').hidden = !shots.length;
}
const tell = (key, v = {}) => { message = key ? [key, v] : null; $('teachMsg').textContent = key ? fill(t[key], v) : ''; };
function add(c, files) {
  const room = LIMIT - shots.length;
  for (const f of files.slice(0, room)) shots.push({ c, file: f, url: URL.createObjectURL(f), box: null, f: null });
  tell(files.length > room ? 'tooMany' : null); listStages();
}
async function edit(s) {
  try { const b = await open(s.file); editing = s; $('edit').showModal(); editor.set(b, s.box ? s.box.slice() : start(b)); } catch { s.bad = true; listStages(); tell('errPhoto'); }
}
$('editOk').onclick = () => { $('edit').close(); };
$('edit').onclose = () => { editing = null; };
$('editDel').onclick = () => { URL.revokeObjectURL(editing.url); shots = shots.filter(s => s !== editing); $('edit').close(); listStages(); };
$('clear').onclick = () => { shots.forEach(s => URL.revokeObjectURL(s.url)); shots = []; tell(null); listStages(); };
$('train').onclick = async () => {
  const n = Array.from({ length: K }, (_, c) => shots.filter(s => s.c === c && !s.bad).length);
  if (n.filter(v => v >= 3).length < 2) { tell('need'); return; }
  $('train').disabled = true;
  try {
    await ask('load'); showBusy(null);
    const ok = shots.filter(s => !s.bad);
    for (let i = 0; i < ok.length; i++) {
      const s = ok[i];
      if (s.f) continue;
      tell('reading', { i: i + 1, n: ok.length });
      try { const b = await open(s.file), a = pixels(b); s.f = (await ask('feature', { rgba: a, w: b.width, h: b.height, box: s.box || start(b) }, [a])).f; b.close(); }
      catch (e) { if (/HTTP|graphics/.test(e.message)) throw e; s.bad = true; }
    }
    const use = shots.filter(s => s.f && n[s.c] >= 3);
    tell('training');
    const r = await ask('train', { X: use.map(s => s.f), y: use.map(s => s.c) }), k = r.hat.filter((h, i) => h === use[i].c).length;
    own = r.clf; own.n = use.length; own.note = { n: use.length, t: Math.max(.01, r.ms / 1000).toFixed(2), k, p: Math.round(k / use.length * 100) };
    tell(shots.some(s => s.bad) ? 'skipped' : null); trained();
  } catch (e) { showBusy(null); tell(why(e)); console.error(e); }
  $('train').disabled = false; listStages();
};
function trained() {
  $('trained').hidden = !own;
  if (own) $('trainedText').textContent = own.note ? fill(t.trained, own.note) : fill(t.opened, { n: own.n });
  show();
}
$('use').onclick = () => { document.querySelector('[name=clf][value=own]').checked = true; go('stage'); if (result) stage(); };
$('save').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(pack(own))], { type: 'application/json' })); a.download = 'skin-b-classifier.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
$('openClf').onchange = async e => { try { own = unpack(JSON.parse(await e.target.files[0].text())); tell(null); trained(); } catch { tell('badFile'); } e.target.value = ''; };

// ---------- page ----------
let width = innerWidth;
addEventListener('resize', () => { if (innerWidth !== width) { width = innerWidth; show(); } });
function go(k) { for (const v of ['stage', 'teach', 'about']) { $('view-' + v).hidden = v !== k; $('tab-' + v).setAttribute('aria-selected', v === k); $('tab-' + v).tabIndex = v === k ? 0 : -1; } if (k === 'stage') boxer.draw(); }
for (const v of ['stage', 'teach', 'about']) {
  $('tab-' + v).onclick = () => go(v);
  $('tab-' + v).onkeydown = e => { const L = ['stage', 'teach', 'about'], i = L.indexOf(v) + ({ ArrowRight: 1, ArrowLeft: 2 }[e.key] || 0); if (i !== L.indexOf(v)) { go(L[i % 3]); $('tab-' + L[i % 3]).focus(); } };
}
function speak() {
  document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
  document.title = t.title;
  for (const e of document.querySelectorAll('[data-t]')) e.textContent = t[e.dataset.t];
  $('lang').textContent = t.other; $('lang').lang = t.otherLang;
  $('view-about').innerHTML = t.about; $('elsewhere').innerHTML = t.elsewhere;
  $('canvas').setAttribute('aria-label', t.hintBox);
  $('mirrors').hidden = !MIRRORS.length;
  $('mirrors').replaceChildren(t.mirrors + ' ', ...MIRRORS.flatMap((m, i) => { const a = document.createElement('a'); a.href = m.url; a.textContent = m.name; a.target = '_blank'; a.rel = 'noopener'; return i ? [', ', a] : [a]; }));
  if ($('fault').dataset.key) fault($('fault').dataset.key);
  if (busy) showBusy(...busy);
  if (message) tell(...message);
  listStages(); listSamples(); trained();
}
$('lang').onclick = () => { lang = lang === 'en' ? 'zh' : 'en'; t = T[lang]; try { localStorage.setItem('lang', lang); } catch { /* storage blocked */ } speak(); };
speak(); go('stage');
fetch('./builtin.json').then(r => r.json()).then(o => { builtin = unpack(o); }).catch(() => fault('errNet'));
