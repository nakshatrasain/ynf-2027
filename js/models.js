import * as THREE from 'three';
import { mergeGeometries } from './../vendor/addons/utils/BufferGeometryUtils.js';
import { DIGITS } from './digits.js';

const STONE = '#c4654a', STONE_DARK = '#8f4238', CREAM = '#f0c9a0', GOLD = '#f2a93b', LIGHT = '#ffc46a';

function part(geo, color, glow = 0, x = 0, y = 0, z = 0) {
  let g = geo.index ? geo.toNonIndexed() : geo;
  g.translate(x, y, z);
  const n = g.attributes.position.count, c = new THREE.Color(color);
  const col = new Float32Array(n * 3), gl = new Float32Array(n).fill(glow);
  for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aGlow', new THREE.BufferAttribute(gl, 1));
  g.deleteAttribute('uv');
  return g;
}
const box = (w, h, d, ...r) => part(new THREE.BoxGeometry(w, h, d), ...r);

// Rajasthani onion dome with its finial.
function dome(r, x, y, z, color = CREAM, seg = 14) {
  const pts = [[1.12, 0], [1.12, .08], [.92, .12], [1.02, .34], [1.0, .6], [.8, .92], [.48, 1.18], [.16, 1.38], [.06, 1.62], [.11, 1.72], [.05, 1.84], [0, 2.15]]
    .map(p => new THREE.Vector2(p[0] * r, p[1] * r));
  return part(new THREE.LatheGeometry(pts, seg), color, 0, x, y, z);
}

// Small pillared pavilion.
function chhatri(s, x, y, z) {
  const out = [box(2.5 * s, .22 * s, 2.5 * s, STONE, 0, x, y, z), box(2.7 * s, .2 * s, 2.7 * s, STONE_DARK, 0, x, y + 1.75 * s, z), dome(1.05 * s, x, y + 1.85 * s, z)];
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) out.push(box(.2 * s, 1.6 * s, .2 * s, CREAM, 0, x + a * s, y + .9 * s, z + b * s));
  out.push(part(new THREE.SphereGeometry(.3 * s, 8, 6), LIGHT, 1, x, y + .8 * s, z));
  return out;
}

// Scalloped (cusped) arch outline, from right foot, over the top, to left foot.
export function cusped(w, spring, rise, lobes = 9, depth = .55, steps = 12) {
  const base = t => {
    const s = t < .5 ? 1 : -1, u = t < .5 ? t * 2 : 2 - t * 2;      // u: 0 at foot, 1 at apex
    const a = u * Math.PI / 2;
    return new THREE.Vector2(s * w / 2 * Math.pow(Math.cos(a), .86), spring + rise * Math.pow(Math.sin(a), .92) + rise * .12 * u * u * u);
  };
  const pts = [], n = lobes * steps;
  for (let i = 0; i <= n; i++) {
    const t = i / n, p = base(t), e = .004;
    const a = base(Math.max(0, t - e)), b = base(Math.min(1, t + e)), d = b.sub(a).normalize();
    const bulge = Math.sin(Math.PI * ((t * lobes) % 1 || 0)) * depth;
    pts.push(new THREE.Vector2(p.x + d.y * bulge, p.y - d.x * bulge));
  }
  return pts;
}

export const GATE = { halfW: 5.2, low: -7, top: 8.4 };

export function gateGeometry() {
  // Local origin is the centre of the opening.
  const arch = cusped(10, 1.6, 5.6), foot = -46, hw = 8.2, roof = 11;
  const s = new THREE.Shape([new THREE.Vector2(-hw, foot), new THREE.Vector2(hw, foot), new THREE.Vector2(hw, roof), new THREE.Vector2(-hw, roof)]);
  s.holes.push(new THREE.Path([new THREE.Vector2(5, foot + .5), ...arch, new THREE.Vector2(-5, foot + .5)]));
  const parts = [part(new THREE.ExtrudeGeometry(s, { depth: 2.4, bevelEnabled: true, bevelSize: .12, bevelThickness: .12, bevelSegments: 1, curveSegments: 4 }), STONE, 0, 0, 0, -1.2)];

  // glowing gold line that traces the scallops
  const line = [new THREE.Vector3(5, foot + 2, 0), ...arch.map(p => new THREE.Vector3(p.x, p.y, 0)), new THREE.Vector3(-5, foot + 2, 0)];
  const curve = new THREE.CatmullRomCurve3(line, false, 'catmullrom', .1);
  parts.push(part(new THREE.TubeGeometry(curve, 260, .16, 5), LIGHT, 1, 0, 0, 1.4));

  // cornices, niches and crown
  parts.push(box(17.6, .5, 3.6, CREAM, 0, 0, roof, 0), box(16.9, .3, 3.1, STONE_DARK, 0, 0, roof - .9, 0), box(16.6, 1.5, 2.6, STONE, 0, 0, roof + 1, 0), box(17.8, .35, 3.7, GOLD, 0, 0, roof + 1.9, 0));
  for (let i = -5; i <= 5; i++) parts.push(part(new THREE.CircleGeometry(.36, 8), LIGHT, .8, i * 1.42, roof + 1, 1.34));
  for (const sx of [-1, 1]) for (const [y, h] of [[-3.4, 2.6], [1.2, 2.6], [5.8, 2.2]]) {
    const n = new THREE.Shape([new THREE.Vector2(-.62, 0), new THREE.Vector2(.62, 0), ...cusped(1.24, h * .55, h * .4, 5, .08, 4), ]);
    parts.push(part(new THREE.ShapeGeometry(n), LIGHT, .85, sx * 6.65, y, 1.36), box(1.7, .16, .5, CREAM, 0, sx * 6.65, y - .12, 1.4));
  }
  parts.push(...chhatri(1.05, -6.9, roof + 2.1, 0), ...chhatri(1.05, 6.9, roof + 2.1, 0), ...chhatri(1.5, 0, roof + 2.1, 0), dome(.85, -3.6, roof + 2.05, 0), dome(.85, 3.6, roof + 2.05, 0));
  return mergeGeometries(parts);
}
export function veilGeometry() {
  const s = new THREE.Shape([new THREE.Vector2(5, -34), ...cusped(10, 1.6, 5.6), new THREE.Vector2(-5, -34)]);
  return new THREE.ShapeGeometry(s);
}

// Two kinds of tower that stand in the clouds like a drowned Jaipur.
export function towerGeometry(kind) {
  const p = [];
  if (kind === 0) {
    p.push(box(5, 40, 5, STONE, 0, 0, -20, 0), box(5.8, .5, 5.8, CREAM, 0, 0, 0, 0), ...chhatri(1.7, 0, .2, 0));
    for (let r = 0; r < 4; r++) for (const x of [-1.4, 0, 1.4]) p.push(box(.62, 1.2, .1, LIGHT, r === 1 && x === 0 ? .15 : .75, x, -2.6 - r * 2.8, 2.52));
  } else {
    p.push(box(13, 40, 4, STONE, 0, 0, -21, 0), box(9, 4, 3.6, STONE, 0, 0, 1, 0), box(5, 4, 3.2, STONE, 0, 0, 5, 0), box(13.6, .4, 4.6, CREAM, 0, 0, -1, 0), box(9.6, .4, 4.2, CREAM, 0, 0, 3, 0), box(5.6, .4, 3.8, GOLD, 0, 0, 7, 0));
    p.push(dome(1.2, 0, 7.2, 0, CREAM, 10), dome(.8, -3.6, 3.2, 0, CREAM, 10), dome(.8, 3.6, 3.2, 0, CREAM, 10), dome(.8, -5.6, -.8, 0, CREAM, 10), dome(.8, 5.6, -.8, 0, CREAM, 10));
    for (const [y, xs] of [[5, [-1.4, 0, 1.4]], [1, [-3.4, -1.7, 0, 1.7, 3.4]], [-3, [-5, -3, -1, 1, 3, 5]], [-6, [-5, -3, -1, 1, 3, 5]]])
      for (const x of xs) p.push(box(.85, 1.5, .1, LIGHT, (x * 7 + y * 3) % 5 === 0 ? .2 : .7, x, y, y > 3 ? 1.62 : y > 0 ? 1.82 : 2.02));
  }
  return mergeGeometries(p);
}

// 2027 from the real letterforms. The counter of the 0 is the door into the new year.
const SCALE = .062;
export function digit(ch) {
  const path = new THREE.ShapePath(); let x = 0, y = 0;
  for (const [t, ...a] of DIGITS[ch].cmds) {
    const v = a.map(n => n * SCALE);
    if (t === 'M') path.moveTo(v[0], v[1]); else if (t === 'L') path.lineTo(v[0], v[1]);
    else if (t === 'Q') path.quadraticCurveTo(...v); else if (t === 'C') path.bezierCurveTo(...v);
  }
  // Largest outline is the glyph, anything else is a hole in it.
  const subs = path.subPaths.map(s => ({ s, a: Math.abs(THREE.ShapeUtils.area(s.getPoints())) })).sort((a, b) => b.a - a.a);
  const shape = new THREE.Shape(); shape.curves = subs[0].s.curves; shape.holes = subs.slice(1).map(o => { const h = new THREE.Path(); h.curves = o.s.curves; return h; });
  const g = new THREE.ExtrudeGeometry(shape, { depth: 5, bevelEnabled: true, bevelSize: .35, bevelThickness: .5, bevelSegments: 4, curveSegments: 20 });
  return part(g, GOLD, 0, 0, 0, -2.5);
}
export const digitWidth = ch => DIGITS[ch].w * SCALE;
export const digitHeight = 587 * SCALE;
export const zeroCentre = 286 * SCALE;

// Patang: a gently bowed paper diamond with a fluttering tail.
export function kiteGeometry(big) {
  const pos = [], uv = [], tail = [], idx = []; const N = big ? 8 : 3;
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
    const u = i / N, v = j / N, x = (u - v), y = (u + v - 1);
    pos.push(x, y, -.22 * x * x + (y < 0 ? .1 * y : 0)); uv.push(x / 2 + .5, y / 2 + .5); tail.push(0, 0, 0);
  }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i; idx.push(a, a + 1, a + N + 2, a, a + N + 2, a + N + 1); }
  const M = big ? 18 : 7, base = pos.length / 3, len = big ? 2.6 : 2;
  for (let i = 0; i <= M; i++) { const t = i / M, w = .085 * (1 - t * .7); for (const s of [-1, 1]) { pos.push(s * w, -1 - t * len, -.1 + t * .5); uv.push(.5, .5); tail.push(Math.max(t, .01), 0, 0); } }
  for (let i = 0; i < M; i++) { const a = base + i * 2; idx.push(a, a + 1, a + 3, a, a + 3, a + 2); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aTail', new THREE.Float32BufferAttribute(tail, 3));
  g.setIndex(idx); g.computeVertexNormals(); return g;
}

// Paint the player's initial on their kite.
export function kiteTexture(letter) {
  const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d');
  x.fillStyle = '#ff5a36'; x.fillRect(0, 0, 512, 512);
  const tri = (col, ...p) => { x.fillStyle = col; x.beginPath(); p.forEach(([a, b], i) => i ? x.lineTo(a, b) : x.moveTo(a, b)); x.fill(); };
  tri('#e23d2c', [256, 256], [512, 256], [256, 512]); tri('#e23d2c', [256, 256], [0, 256], [256, 0]);
  tri('#ffc24d', [256, 92], [420, 256], [256, 420], [92, 256]);
  tri('#fff1d6', [256, 118], [394, 256], [256, 394], [118, 256]);
  x.strokeStyle = '#5a1c14'; x.lineWidth = 5; x.beginPath(); x.moveTo(256, 0); x.lineTo(256, 118); x.moveTo(256, 394); x.lineTo(256, 512); x.moveTo(0, 256); x.lineTo(118, 256); x.moveTo(394, 256); x.lineTo(512, 256); x.stroke();
  x.fillStyle = '#c22f22'; x.textAlign = 'center'; x.textBaseline = 'alphabetic';
  let size = 170; const font = () => `${size}px "Rozha One", "Mukta", Georgia, serif`; x.font = font();
  while (x.measureText(letter).width > 150 && size > 40) { size -= 6; x.font = font(); }
  const m = x.measureText(letter); x.fillText(letter, 256, 256 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
