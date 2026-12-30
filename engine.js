// Computation shared by the page and the tests. No page elements, no network.
// Each step mirrors the study code: crop (1.5 x the long side of the box) -> 256 px -> 224 px -> features -> standardise -> logistic regression.

export const K = 6;                       // I, II, III, IV, deep tissue injury, unstageable
export const DIM = 1536;
const MEAN = [0.485, 0.456, 0.406], STD = [0.229, 0.224, 0.225];
const CS = [1e-5, 1e-4, 1e-3, 1e-2, 1e-1, 1];

// ---------- resampling ----------
// Weights for one axis; same rule as Pillow and as PyTorch with antialias on.
function taps(n, m, support, f) {
  const scale = n / m, fs = Math.max(scale, 1), sup = support * fs, out = [];
  for (let i = 0; i < m; i++) {
    const c = (i + 0.5) * scale, lo = Math.max(0, Math.trunc(c - sup + 0.5)), hi = Math.min(n, Math.trunc(c + sup + 0.5));
    const w = new Float64Array(hi - lo);
    let s = 0;
    for (let j = lo; j < hi; j++) s += w[j - lo] = f((j + 0.5 - c) / fs);
    for (let j = 0; j < w.length; j++) w[j] /= s;
    out.push([lo, w]);
  }
  return out;
}
const triangle = x => Math.max(0, 1 - Math.abs(x));
const sinc = x => x === 0 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x);
const lanczos = x => Math.abs(x) < 3 ? sinc(x) * sinc(x / 3) : 0;

// OpenCV INTER_AREA weights (shrinking) and INTER_CUBIC weights (enlarging)
function tapsArea(n, m) {
  const scale = n / m, out = [];
  for (let i = 0; i < m; i++) {
    const a = i * scale, b = a + scale, cell = Math.min(scale, n - a);
    let x1 = Math.ceil(a), x2 = Math.min(Math.floor(b), n - 1);
    x1 = Math.min(x1, x2);
    const lo = x1 - a > 1e-3 ? x1 - 1 : x1, w = [];
    if (x1 - a > 1e-3) w.push((x1 - a) / cell);
    for (let j = x1; j < x2; j++) w.push(1 / cell);
    if (b - x2 > 1e-3) w.push(Math.min(Math.min(b - x2, 1), cell) / cell);
    out.push([lo, Float64Array.from(w)]);
  }
  return out;
}
function tapsCubic(n, m) {
  const scale = n / m, A = -0.75, out = [];
  for (let i = 0; i < m; i++) {
    const p = (i + 0.5) * scale - 0.5, k = Math.floor(p), x = p - k;
    const c0 = ((A * (x + 1) - 5 * A) * (x + 1) + 8 * A) * (x + 1) - 4 * A, c1 = ((A + 2) * x - (A + 3)) * x * x + 1;
    const c2 = ((A + 2) * (1 - x) - (A + 3)) * (1 - x) * (1 - x) + 1, w = new Map();
    [c0, c1, c2, 1 - c0 - c1 - c2].forEach((v, t) => { const j = Math.min(n - 1, Math.max(0, k - 1 + t)); w.set(j, (w.get(j) || 0) + v); });
    const lo = Math.min(...w.keys()), hi = Math.max(...w.keys()), a = new Float64Array(hi - lo + 1);
    for (const [j, v] of w) a[j - lo] = v;
    out.push([lo, a]);
  }
  return out;
}
// src: rows x cols x 3. roundMid / roundEnd reproduce the 8-bit steps of the libraries.
function resample(src, w, h, tx, ty, roundMid, roundEnd) {
  const W = tx.length, H = ty.length, mid = new Float32Array(W * h * 3), out = new Float32Array(W * H * 3);
  const q = v => Math.min(255, Math.max(0, Math.round(v)));
  let y0 = h, y1 = 0;
  for (const [lo, t] of ty) { y0 = Math.min(y0, lo); y1 = Math.max(y1, lo + t.length); }
  for (let y = y0; y < y1; y++) for (let i = 0; i < W; i++) {
    const [lo, t] = tx[i];
    let r = 0, g = 0, b = 0, p = (y * w + lo) * 3;
    for (let j = 0; j < t.length; j++, p += 3) { const v = t[j]; r += v * src[p]; g += v * src[p + 1]; b += v * src[p + 2]; }
    const o = (y * W + i) * 3;
    mid[o] = roundMid ? q(r) : r; mid[o + 1] = roundMid ? q(g) : g; mid[o + 2] = roundMid ? q(b) : b;
  }
  for (let i = 0; i < H; i++) {
    const [lo, t] = ty[i], o = i * W * 3;
    for (let j = 0; j < t.length; j++) { const v = t[j], p = (lo + j) * W * 3; for (let x = 0; x < W * 3; x++) out[o + x] += v * mid[p + x]; }
    if (roundEnd) for (let x = 0; x < W * 3; x++) out[o + x] = q(out[o + x]);
  }
  return out;
}

// RGBA pixels -> RGB with the long side at most 1280
export function prepare(rgba, w, h, long = 1280) {
  const a = new Uint8Array(w * h * 3);
  for (let i = 0, j = 0; j < a.length; i += 4, j += 3) { a[j] = rgba[i]; a[j + 1] = rgba[i + 1]; a[j + 2] = rgba[i + 2]; }
  const m = Math.max(w, h);
  if (m <= long) return { px: a, w, h };
  const W = Math.round(w * long / m), H = Math.round(h * long / m);
  return { px: Uint8Array.from(resample(a, w, h, taps(w, W, 3, lanczos), taps(h, H, 3, lanczos), true, true)), w: W, h: H };
}

// Square window around a box (x1, y1, x2, y2 as fractions of the photo)
export function windowOf(box, w, h) {
  const [x1, y1, x2, y2] = [box[0] * w, box[1] * h, box[2] * w, box[3] * h];
  const s = Math.round(1.5 * Math.max(x2 - x1, y2 - y1, 8));
  let x = Math.round((x1 + x2) / 2 - s / 2), y = Math.round((y1 + y2) / 2 - s / 2);
  if (s <= w) x = Math.min(Math.max(0, x), w - s);
  if (s <= h) y = Math.min(Math.max(0, y), h - s);
  return { x, y, s };
}

// One wound -> 224 x 224 x 3 values between 0 and 1
export function crop224(im, box) {
  const { x, y, s } = windowOf(box, im.w, im.h), a = new Uint8Array(s * s * 3);
  const c0 = Math.max(0, x), c1 = Math.min(im.w, x + s);
  for (let r = Math.max(0, y); r < Math.min(im.h, y + s); r++)
    a.set(im.px.subarray((r * im.w + c0) * 3, (r * im.w + c1) * 3), ((r - y) * s + c0 - x) * 3);
  const t = s > 256 ? tapsArea(s, 256) : tapsCubic(s, 256), b = resample(a, s, s, t, t, false, true);
  const u = taps(256, 224, 1, triangle), c = resample(b, 256, 256, u, u, false, false);
  for (let i = 0; i < c.length; i++) c[i] /= 255;
  return c;
}

// HWC 0..1 -> normalised CHW written into `out` at `at`
export function put(c, out, at) {
  const n = 224 * 224;
  for (let k = 0; k < 3; k++) for (let i = 0; i < n; i++) out[at + k * n + i] = (c[i * 3 + k] - MEAN[k]) / STD[k];
}

// ---------- classifier: { mu, sd, W (K x DIM), b (K), classes } ----------
export function logits(clf, f) {
  const z = new Float64Array(K).fill(-Infinity);
  for (const c of clf.classes) {
    let s = clf.b[c];
    for (let j = 0; j < DIM; j++) s += clf.W[c * DIM + j] * (f[j] - clf.mu[j]) / clf.sd[j];
    z[c] = s;
  }
  return z;
}
export function softmax(z) {
  const m = Math.max(...z), e = Array.from(z, v => Math.exp(v - m)), s = e.reduce((a, b) => a + b, 0);
  return e.map(v => v / s);
}

// ---------- which areas the prediction depends on ----------
// Hide a 56 px square (filled with the mean colour of the crop) at regular positions and record how far the score of the suggested stage drops.
export function hidePositions(step) {
  const p = [];
  for (let y = 0; y <= 168; y += step) for (let x = 0; x <= 168; x += step) p.push([y, x]);
  return p;
}
export function hide(c, [y0, x0]) {
  const o = c.slice(), m = [0, 0, 0];
  for (let i = 0; i < c.length; i++) m[i % 3] += c[i] / (224 * 224);
  for (let y = y0; y < y0 + 56; y++) for (let x = x0; x < x0 + 56; x++) for (let k = 0; k < 3; k++) o[(y * 224 + x) * 3 + k] = m[k];
  return o;
}
const margin = (z, cls, c) => z[c] - cls.reduce((s, k) => s + z[k], 0) / cls.length;
// One value per hidden square: how far the score fell. The page paints each value at the centre of its square.
export function heatMap(clf, f0, feats) {
  const z0 = logits(clf, f0), c = z0.indexOf(Math.max(...z0)), base = margin(z0, clf.classes, c);
  return feats.map(f => base - margin(logits(clf, f), clf.classes, c));
}

// ---------- training on a few staged photos ----------
// Multinomial logistic regression with balanced class weights, solved in the space spanned by the samples.
function gram(X) {
  const n = X.length, G = new Float64Array(n * n);
  for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) {
    let s = 0;
    for (let k = 0; k < X[i].length; k++) s += X[i][k] * X[j][k];
    G[i * n + j] = G[j * n + i] = s;
  }
  return G;
}
function cholesky(G, n) {                              // G = L L'; rows of L are the samples in rotated coordinates
  const L = new Float64Array(n * n), eps = 1e-9 * G.reduce((m, v, i) => i % (n + 1) ? m : Math.max(m, v), 0);
  for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) {
    let s = G[i * n + j] + (i === j ? eps : 0);
    for (let k = 0; k < j; k++) s -= L[i * n + k] * L[j * n + k];
    L[i * n + j] = i === j ? Math.sqrt(Math.max(s, eps)) : s / L[j * n + j];
  }
  return L;
}
// rows: sample indices; Z: n x r matrix; y: class of each sample. Returns { classes, w (k x r), b }
function fit(Z, r, rows, y, C) {
  const classes = [...new Set(rows.map(i => y[i]))].sort((a, b) => a - b), k = classes.length, n = rows.length;
  const at = new Map(classes.map((c, i) => [c, i])), cnt = new Float64Array(k), P = k * (r + 1);
  rows.forEach(i => cnt[at.get(y[i])]++);
  const sw = rows.map(i => n / (k * cnt[at.get(y[i])])), l2 = 1 / (C * n), z = new Float64Array(k);
  const f = (t, g) => {                                // mean loss + ridge penalty; g receives the gradient
    let v = 0;
    g.fill(0);
    for (let a = 0; a < n; a++) {
      const o = rows[a] * r, t0 = at.get(y[rows[a]]);
      let m = -Infinity, s = 0;
      for (let c = 0; c < k; c++) { let u = t[c * (r + 1) + r]; const q = c * (r + 1); for (let j = 0; j < r; j++) u += t[q + j] * Z[o + j]; z[c] = u; if (u > m) m = u; }
      for (let c = 0; c < k; c++) s += Math.exp(z[c] - m);
      const e = sw[a] / n;
      v += e * (Math.log(s) + m - z[t0]);
      for (let c = 0; c < k; c++) {
        const d = e * (Math.exp(z[c] - m) / s - (c === t0 ? 1 : 0)), q = c * (r + 1);
        for (let j = 0; j < r; j++) g[q + j] += d * Z[o + j];
        g[q + r] += d;
      }
    }
    for (let c = 0; c < k; c++) for (let j = 0; j < r; j++) { const q = c * (r + 1) + j; v += l2 / 2 * t[q] * t[q]; g[q] += l2 * t[q]; }
    return v;
  };
  const t = lbfgs(f, new Float64Array(P));
  const w = new Float64Array(k * r), b = new Float64Array(k);
  for (let c = 0; c < k; c++) { for (let j = 0; j < r; j++) w[c * r + j] = t[c * (r + 1) + j]; b[c] = t[c * (r + 1) + r]; }
  return { classes, w, b };
}
function lbfgs(f, x, tol = 1e-6, maxIter = 1500, m = 12) {
  const n = x.length, dot = (a, b) => { let s = 0; for (let i = 0; i < n; i++) s += a[i] * b[i]; return s; };
  let g = new Float64Array(n), v = f(x, g);
  const S = [], Y = [], R = [];
  for (let it = 0; it < maxIter; it++) {
    if (g.reduce((a, b) => Math.max(a, Math.abs(b)), 0) < tol) break;
    const d = Float64Array.from(g, u => -u), al = [];
    for (let i = S.length - 1; i >= 0; i--) { const a = al[i] = R[i] * dot(S[i], d); for (let j = 0; j < n; j++) d[j] -= a * Y[i][j]; }
    if (S.length) { const i = S.length - 1, q = 1 / (R[i] * dot(Y[i], Y[i])); for (let j = 0; j < n; j++) d[j] *= q; }
    for (let i = 0; i < S.length; i++) { const b = R[i] * dot(Y[i], d); for (let j = 0; j < n; j++) d[j] += S[i][j] * (al[i] - b); }
    let gd = dot(g, d);
    if (gd >= 0) { for (let j = 0; j < n; j++) d[j] = -g[j]; gd = -dot(g, g); S.length = Y.length = R.length = 0; }
    // line search: sufficient decrease and curvature, by bracketing
    let a = S.length ? 1 : Math.min(1, 1 / Math.sqrt(-gd)), lo = 0, hi = Infinity, nx, ng = new Float64Array(n), nv, ok = false;
    for (let q = 0; q < 40; q++) {
      nx = x.map((u, j) => u + a * d[j]);
      nv = f(nx, ng);
      if (nv > v + 1e-4 * a * gd) hi = a;
      else if (dot(ng, d) < 0.9 * gd) lo = a;
      else { ok = true; break; }
      a = hi === Infinity ? 2 * lo : (lo + hi) / 2;
    }
    if (!ok && !(nv < v)) break;
    const s = nx.map((u, j) => u - x[j]), y = ng.map((u, j) => u - g[j]), sy = dot(s, y);
    if (sy > 1e-14) { S.push(s); Y.push(y); R.push(1 / sy); if (S.length > m) { S.shift(); Y.shift(); R.shift(); } }
    if (v - nv < 1e-13 * Math.max(1, Math.abs(v))) { x = nx; break; }
    x = nx; g = ng; v = nv;
  }
  return x;
}
function predict(M, r, Z, i) {
  const o = new Float64Array(K), z = M.classes.map((_, c) => { let s = M.b[c]; for (let j = 0; j < r; j++) s += M.w[c * r + j] * Z[i * r + j]; return s; });
  softmax(z).forEach((p, c) => { o[M.classes[c]] = p; });
  return o;
}
function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export function folds(n, k, seed) {                    // random, equal-sized parts
  const r = mulberry(seed + 1), p = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
  const o = new Array(n);
  p.forEach((v, i) => { o[v] = i % k; });
  return o;
}

// X: array of feature vectors, y: stage index of each. Penalty strength chosen by four-fold cross-validation inside the given photos.
export function train(X, y, seed = 0, inner = null) {
  const n = X.length, mu = new Float64Array(DIM), sd = new Float64Array(DIM);
  for (const x of X) for (let j = 0; j < DIM; j++) mu[j] += x[j] / n;
  for (const x of X) for (let j = 0; j < DIM; j++) sd[j] += (x[j] - mu[j]) ** 2 / n;
  for (let j = 0; j < DIM; j++) sd[j] = Math.sqrt(sd[j]) + 1e-6;
  const A = X.map(x => Float64Array.from(x, (v, j) => (v - mu[j]) / sd[j])), Z = cholesky(gram(A), n);
  const part = inner || folds(n, 4, seed), all = Array.from({ length: n }, (_, i) => i), cnt = new Float64Array(K);
  y.forEach(c => cnt[c]++);
  let best = Infinity, C = CS[0];
  for (const c of CS) {
    let s = 0, w = 0;
    for (let q = 0; q < 4; q++) {
      const te = all.filter(i => part[i] === q), tr = all.filter(i => part[i] !== q);
      if (!te.length) continue;
      const M = fit(Z, n, tr, y, c);
      for (const i of te) { s -= Math.log(Math.min(1, Math.max(1e-6, predict(M, n, Z, i)[y[i]]))) / cnt[y[i]]; w += 1 / cnt[y[i]]; }
    }
    if (s / w < best - 1e-12) { best = s / w; C = c; }
  }
  const M = fit(Z, n, all, y, C), W = new Float64Array(K * DIM), b = new Float64Array(K);
  // back to feature space: w = A' alpha with Z' alpha = w_rotated
  M.classes.forEach((c, q) => {
    const al = new Float64Array(n);
    for (let i = n - 1; i >= 0; i--) { let s = M.w[q * n + i]; for (let j = i + 1; j < n; j++) s -= Z[j * n + i] * al[j]; al[i] = s / Z[i * n + i]; }
    for (let i = 0; i < n; i++) for (let j = 0; j < DIM; j++) W[c * DIM + j] += al[i] * A[i][j];
    b[c] = M.b[q];
  });
  return { mu, sd, W, b, classes: M.classes, C, n };
}

// Honest check with few photos: each photo is judged by a classifier trained without it (five parts).
export function selfCheck(X, y, seed = 0) {
  const n = X.length, part = folds(n, Math.min(5, n), seed + 7), hat = new Array(n);
  for (let q = 0; q < Math.min(5, n); q++) {
    const tr = [], te = [];
    for (let i = 0; i < n; i++) (part[i] === q ? te : tr).push(i);
    if (new Set(tr.map(i => y[i])).size < 2) { te.forEach(i => { hat[i] = -1; }); continue; }
    const M = train(tr.map(i => X[i]), tr.map(i => y[i]), seed);
    te.forEach(i => { const z = logits(M, X[i]); hat[i] = z.indexOf(Math.max(...z)); });
  }
  return hat;
}

// ---------- classifier files ----------
export function pack(clf) {                            // numbers only, no photos
  const f = a => { const u = new Uint8Array(Float32Array.from(a).buffer); let s = ''; for (let i = 0; i < u.length; i += 4096) s += String.fromCharCode(...u.subarray(i, i + 4096)); return btoa(s); };
  return { format: 'skin-b-classifier-1', classes: clf.classes, n: clf.n, counts: clf.counts, mu: f(clf.mu), sd: f(clf.sd), W: f(clf.W), b: Array.from(clf.b) };
}
export function unpack(o) {
  if (!o || o.format !== 'skin-b-classifier-1') throw new Error('format');
  const f = s => new Float32Array(Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer);
  const c = { classes: o.classes, n: o.n, counts: o.counts, mu: f(o.mu), sd: f(o.sd), W: f(o.W), b: Float64Array.from(o.b) };
  if (c.mu.length !== DIM || c.sd.length !== DIM || c.W.length !== K * DIM || c.b.length !== K) throw new Error('format');
  return c;
}
