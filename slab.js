// The result chart: six bars standing on one strip of skin. Below each bar, the strip shows how deep that category goes.
const S = 150, X = i => 50 + i * 100;                     // skin surface; column centres
const NS = 'http://www.w3.org/2000/svg';
const wave = (y, a) => { let d = `M0 ${y}`; for (let x = 0; x < 600; x += 50) d += ` q12.5 ${-a} 25 0 t25 0`; return d; };
const band = (y, a, to, c) => `<path d="${wave(y, a)} V${to} H0 Z" fill="${c}"/>`;
const LAYERS = () => `<rect x="0" y="${S}" width="600" height="12" fill="var(--skin)"/>${band(S + 7, 2, S + 40, 'var(--dermis)')}${band(S + 32, 2.5, S + 76, 'var(--fat)')}${band(S + 70, 2.5, S + 104, 'var(--muscle)')}${band(S + 98, 1.5, S + 122, 'var(--bone)')}`;
const crater = (x, top, bottom, depth, bed, extra = '') => `<path d="M${x - top} ${S - 1} C${x - top + 5} ${S + depth * .55} ${x - bottom - 3} ${S + depth * .8} ${x - bottom} ${S + depth} Q${x} ${S + depth + 4} ${x + bottom} ${S + depth} C${x + bottom + 3} ${S + depth * .8} ${x + top - 5} ${S + depth * .55} ${x + top} ${S - 1} Z" fill="${bed[0]}" stroke="${bed[1]}" stroke-width="3"/>${extra}`;
const AIR = '#fbeeea', RED = '#b8382f';
const WOUND = [
  x => `<ellipse cx="${x}" cy="${S + 8}" rx="33" ry="12" fill="#d4473a" opacity=".62"/>`,
  x => crater(x, 27, 18, 20, [AIR, RED]),
  x => crater(x, 31, 21, 56, [AIR, RED]),
  x => crater(x, 34, 23, 98, [AIR, RED]),
  x => `<path d="M${x - 38} ${S + 84} C${x - 40} ${S + 40} ${x - 26} ${S + 8} ${x} ${S + 7} C${x + 26} ${S + 8} ${x + 40} ${S + 40} ${x + 38} ${S + 84} C${x + 24} ${S + 97} ${x - 24} ${S + 97} ${x - 38} ${S + 84} Z" fill="#57285f" opacity=".8"/>`,
  x => crater(x, 32, 23, 60, ['#3d2c27', '#3d2c27'], `<path d="M${x - 22} ${S + 7} q9 8 18 2 t20 4 q-6 12 -18 9 t-20 -15Z" fill="#c9ad62"/><path d="M${x - 24} ${S + 66} v28 M${x + 24} ${S + 66} v28" stroke="#fff" stroke-width="2.2" stroke-dasharray="4 4"/><text x="${x}" y="${S + 91}" text-anchor="middle" style="fill:#fff;font-size:19px;font-weight:700">?</text>`),
];
const cut = `<path d="${'M0 ' + S + ' H600'}" stroke="#a8735f" stroke-width="1.6"/>`;

// p: six values or null; t: texts of the current language
export function drawSlab(host, p, t) {
  const top = p ? p.indexOf(Math.max(...p)) : -1, H = 122, small = host.clientWidth && host.clientWidth < 460, z = small ? 1.55 : 1;   // larger lettering on phones
  let s = '';
  t.short.forEach((n, i) => {
    const v = p ? p[i] : 0, h = Math.max(p ? 2 : 0, v * 118);
    s += `<rect class="bar" x="${X(i) - 24}" y="${S - h}" width="48" height="${h}" fill="${i === top ? 'var(--drape)' : 'var(--rest)'}"/>`;
    if (p) s += `<text x="${X(i)}" y="${S - h - 7}" text-anchor="middle" style="font-size:${15 * z}px;font-weight:${i === top ? 700 : 450}">${v < .01 ? '&lt;1' : Math.round(v * 100)}%</text>`;
    s += `<text x="${X(i)}" y="${S + H + (small ? 29 : 21)}" text-anchor="middle" style="font-size:${n.length > 3 && /[^\x00-\x7f]/.test(n) ? (small ? 21 : 14.5) : 16 * z}px;font-weight:${i === top ? 700 : 450}">${n}</text>`;
  });
  const names = small ? '' : [24, 55, 87, 112].map((y, i) => `<text class="soft" x="607" y="${S + y + 4}" style="font-size:12.5px">${t.layers[i]}</text>`).join('');
  const label = p ? t.stages.map((n, i) => `${n} ${Math.round(p[i] * 100)}%`).join(', ') : t.scale;
  host.innerHTML = `<svg xmlns="${NS}" viewBox="0 ${p ? 0 : 118} ${small ? 600 : 650} ${(p ? S + H + 30 : 184) + (small ? 10 : 0)}" role="img" aria-label="${label}"><defs><clipPath id="slabClip"><rect x="0" y="${S - 2}" width="600" height="${H + 2}" rx="3"/></clipPath></defs><g clip-path="url(#slabClip)">${LAYERS()}${cut}${WOUND.map((f, i) => f(X(i))).join('')}</g>${names}${s}</svg>`;
}
export function icon(i) {
  return `<svg xmlns="${NS}" viewBox="${i * 100} ${S - 12} 100 136" width="74" aria-hidden="true"><g>${LAYERS()}${cut}${WOUND[i](X(i))}</g></svg>`;
}
