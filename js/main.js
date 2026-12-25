import * as THREE from 'three';
import { CONFIG } from './config.js';
import { readLink, makeLink, baseUrl, whatsapp, copyText, clean, LIMITS } from './link.js';
import * as M from './models.js';
import * as S from './shaders.js';
import { Score } from './audio.js';

const $ = id => document.getElementById(id);
const { clamp, lerp, smoothstep, damp } = THREE.MathUtils;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const framed = window.top !== window;
const rnd = (a, b) => a + Math.random() * (b - a);

/* ---------- who is this for ---------- */
let guest = readLink(location.hash);
let player = guest.to;
const score = new Score();

/* ---------- interface ---------- */
const LAYERS = ['intro', 'hud', 'year', 'wish', 'letter', 'share', 'look'];
const show = (...on) => LAYERS.forEach(l => { $(l).classList.toggle('on', on.includes(l)); $(l).inert = !on.includes(l); });
const say = t => { $('say').textContent = t; };
$('kites').innerHTML = '<i></i>'.repeat(12);
$('site').href = CONFIG.website;
if (framed) $('save').hidden = true;
if (matchMedia('(pointer: fine)').matches) $('tip').textContent = 'Steer with your mouse or arrow keys. Sound on.';

function greet() {
  $('hello').textContent = player ? `${player}, your ${player.includes('&') ? 'kites are' : 'kite is'} ready.` : 'Your kite is ready.';
  $('name-field').hidden = !!player;
}

/* ---------- renderer ---------- */
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, 1, .3, 900);
const coarse = matchMedia('(pointer: coarse)').matches;
let renderer = null, W = 1, H = 1, tall = false, quality = 2, drops = 0, broken = false;
const pixelMats = [];

function makeRenderer() {
  const canvas = $('stage');
  renderer = new THREE.WebGLRenderer({ canvas, antialias: quality > 0, powerPreference: quality > 0 ? 'high-performance' : 'default' });
  renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.05;
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); rescue(); });
}
// If the graphics chip drops us, swap in a fresh canvas with lighter settings and keep flying.
function rescue() {
  if (broken) return; broken = true; drops++; quality = Math.max(0, quality - 1);
  const old = $('stage'), fresh = old.cloneNode(false); fresh.removeAttribute('style'); fresh.removeAttribute('width'); fresh.removeAttribute('height');
  try { renderer.dispose(); } catch { /* it is already gone */ }
  old.replaceWith(fresh);
  if (drops > 4) { giveUp(); return; }
  setTimeout(() => { try { makeRenderer(); resize(); broken = false; } catch { broken = false; if (drops > 3) giveUp(); else rescue(); } }, 250 * drops);
}
function giveUp() { broken = true; score.mute(true); fallback(); }
function draw() {
  if (broken) return;
  if (renderer.getContext().isContextLost()) { rescue(); return; }
  renderer.render(scene, camera);
}
try { makeRenderer(); } catch { fallback(); throw new Error('WebGL is not available'); }

function resize(w = innerWidth, h = innerHeight, dprForced) {
  W = Math.max(w, 1); H = Math.max(h, 1);
  const dpr = dprForced || Math.min(devicePixelRatio || 1, [1, 1.25, coarse ? 1.6 : 1.75][quality]);
  renderer.setPixelRatio(dpr); renderer.setSize(W, H, false);
  camera.aspect = W / H; camera.updateProjectionMatrix();
  pixelMats.forEach(m => { m.uniforms.uPx.value = H * dpr / 900; });
}
let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { if (!broken) resize(); placeName(); }, 120); });

/* ---------- the world ---------- */
const add = (o, order) => { o.frustumCulled = false; if (order) o.renderOrder = order; scene.add(o); return o; };
const sky = add(new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), S.skyMaterial())); sky.renderOrder = -10;

const CELL = 3.2, CLOUD_Y = -26;
const cloudGeo = new THREE.PlaneGeometry(CELL * 150, CELL * 150, 150, 150).rotateX(-Math.PI / 2).translate(0, 0, -CELL * 62);
const clouds = add(new THREE.Mesh(cloudGeo, S.cloudMaterial())); clouds.position.y = 0; cloudGeo.translate(0, CLOUD_Y, 0);

// Path: twelve gates, then the long approach to 2027.
const GAP = 100, FIRST = -78, gates = [], gateGeo = M.gateGeometry(), veilGeo = M.veilGeometry(), haloGeo = new THREE.PlaneGeometry(60, 66);
for (let i = 0; i < 13; i++) {
  const g = new THREE.Group(), mat = S.stoneMaterial({ lit: .45 }), veil = S.veilMaterial(), halo = new THREE.Mesh(haloGeo, S.haloMaterial());
  halo.position.z = -1.6; halo.material.uniforms.uLit = mat.uniforms.uLit;
  g.add(new THREE.Mesh(gateGeo, mat), new THREE.Mesh(veilGeo, veil), halo); scene.add(g);
  gates.push({ g, mat, veil, lit: false, done: false, open: 0 });
}
const door = gates.pop();                         // the 13th belongs to YNF
door.g.visible = false;

const digits = new THREE.Group(), gold = S.stoneMaterial({ gold: 1, fog: 2.1 }); scene.add(digits);
['2', '0', '2', '7'].forEach(c => digits.add(new THREE.Mesh(M.digit(c), gold)));
const zero = new THREE.Vector3();
const END = FIRST - GAP * 11 - 300;

// Towers standing in the clouds, recycled as you pass them.
const towers = [0, 1].map(k => {
  const n = k ? 22 : 34, m = add(new THREE.InstancedMesh(M.towerGeometry(k), S.stoneMaterial({ lit: .42 }), n));
  m.userData = Array.from({ length: n }, (_, i) => ({ z: -(i / n) * 420 + 20, ...spot(k), }));
  return m;
});
function spot(k) { const s = Math.random() < .5 ? -1 : 1; return { x: s * rnd(k ? 34 : 24, 130), y: rnd(-11, k ? -1 : 3), s: rnd(.8, 1.5), r: rnd(-.35, .35) }; }

// Your kite
const kite = new THREE.Group(); scene.add(kite);
const kiteMat = S.kiteMaterial(M.kiteTexture('')); const kiteMesh = new THREE.Mesh(M.kiteGeometry(true), kiteMat); kiteMesh.scale.setScalar(1.25); kite.add(kiteMesh);
function paintKite() {
  const parts = (player || '').split(/\s*&\s*/).filter(Boolean);
  const first = s => (window.Intl?.Segmenter ? [...new Intl.Segmenter().segment(s)][0]?.segment : Array.from(s)[0]) || '';
  kiteMat.uniforms.uMap.value.dispose(); kiteMat.uniforms.uMap.value = M.kiteTexture(parts.slice(0, 2).map(p => first(p).toLocaleUpperCase()).join('&'));
}

// The kites that join you, and the sky full of them at the end.
const FLOCK = 12, CROWD = 150, PAPER = ['#ff6b45', '#ffc24d', '#1fa39a', '#fff1d6', '#e8506a', '#3f8fb5', '#f28b30'];
const flock = add(new THREE.InstancedMesh(M.kiteGeometry(false), S.kiteMaterial(), FLOCK + CROWD));
for (let i = 0; i < FLOCK + CROWD; i++) flock.setColorAt(i, new THREE.Color(PAPER[i % PAPER.length]));
const friends = Array.from({ length: FLOCK }, (_, i) => { const s = i % 2 ? 1 : -1, r = i >> 1; return { on: 0, p: new THREE.Vector3(), o: new THREE.Vector3(s * (2.6 + r * 1.15), 1.1 + (r % 3) * 1.1 - r * .25, -3 - r * 3.4), ph: i * 1.7 }; });
const crowd = Array.from({ length: CROWD }, () => ({ x: rnd(-90, 90), y: rnd(-8, 60), z: rnd(-150, -34), d: Math.random(), s: rnd(.8, 1.9), ph: rnd(0, 9) }));

// Ribbons of light off each wing
const RIB = 34, ribbons = [-1, 1].map(side => {
  const g = new THREE.BufferGeometry(), uv = new Float32Array(RIB * 4), ix = [];
  for (let i = 0; i < RIB; i++) { uv.set([i / (RIB - 1), 0, i / (RIB - 1), 1], i * 4); if (i) { const a = i * 2 - 2; ix.push(a, a + 1, a + 3, a, a + 3, a + 2); } }
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(RIB * 6), 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(ix);
  return { side, pts: Array.from({ length: RIB }, () => new THREE.Vector3()), mesh: add(new THREE.Mesh(g, S.ribbonMaterial()), 4) };
});

const points = (n, mat, attrs, order = 5) => {
  const g = new THREE.BufferGeometry(); for (const k in attrs) g.setAttribute(k, new THREE.BufferAttribute(attrs[k][0], attrs[k][1]));
  g.setDrawRange(0, n); if (mat.uniforms.uPx) pixelMats.push(mat); return add(new THREE.Points(g, mat), order);
};
const seeds = n => Float32Array.from({ length: n }, Math.random);
const SPARKS = 150;
const sparks = points(SPARKS, S.sparkMaterial(), { position: [new Float32Array(SPARKS * 3), 3], aOn: [new Float32Array(SPARKS), 1], aSeed: [seeds(SPARKS), 1] });
points(420, S.dustMaterial(), { position: [Float32Array.from({ length: 1260 }, Math.random), 3], aSeed: [seeds(420), 1] });

const PER = 190, bn = S.BURSTS * PER, bp = new Float32Array(bn * 3), bi = new Float32Array(bn);
for (let i = 0; i < bn; i++) { const v = new THREE.Vector3().randomDirection().multiplyScalar(Math.random() < .75 ? 1 : .55); v.toArray(bp, i * 3); bi[i] = Math.floor(i / PER); }
const bursts = points(bn, S.burstMaterial(), { position: [bp, 3], aSeed: [seeds(bn), 1], aId: [bi, 1] }); let nextBurst = 0;
function burst(x, y, z, r, col, late = 0) {
  const i = nextBurst++ % S.BURSTS, k = new THREE.Color(col); bursts.material.uniforms.uAt.value[i].set(x, y, z, S.shared.uTime.value + late); bursts.material.uniforms.uCol.value[i].set(k.r, k.g, k.b, r);
}

// The name, written in light
const NAME = 9000, nameMat = S.nameMaterial(), nameFrom = new Float32Array(NAME * 3);
for (let i = 0; i < NAME; i++) new THREE.Vector3().randomDirection().multiplyScalar(rnd(14, 46)).toArray(nameFrom, i * 3);
const namePts = points(NAME, nameMat, { position: [new Float32Array(NAME * 3), 3], aFrom: [nameFrom, 3], aSeed: [seeds(NAME), 1] }, 6); namePts.visible = false;
function placeName() {
  const text = player || '2027', cv = document.createElement('canvas'), x = cv.getContext('2d', { willReadFrequently: true });
  let lines = [text];
  if (text.includes('&')) { const [a, ...b] = text.split(/\s*&\s*/); if (camera.aspect < 1 && text.length > 8) lines = [a, '& ' + b.join(' & ')]; }
  else if (text.length > (camera.aspect < 1 ? 10 : 18) && text.includes(' ')) {
    const w = text.split(' '); let best = 1, d = 1e9; for (let i = 1; i < w.length; i++) { const k = Math.abs(w.slice(0, i).join(' ').length - w.slice(i).join(' ').length); if (k < d) { d = k; best = i; } } lines = [w.slice(0, best).join(' '), w.slice(best).join(' ')];
  }
  const F = 200, font = `${F}px "Rozha One","Mukta","Noto Sans",Georgia,serif`; x.font = font;
  const w = Math.max(...lines.map(l => x.measureText(l).width), 10) + 40, h = F * 1.16 * lines.length + 60, k = Math.min(1, 1800 / w);
  cv.width = Math.ceil(w * k); cv.height = Math.ceil(h * k); x.scale(k, k); x.font = font; x.textAlign = 'center'; x.fillStyle = '#fff'; lines.forEach((l, i) => x.fillText(l, w / 2, F * (.92 + i * 1.16) + 10));
  const px = x.getImageData(0, 0, cv.width, cv.height).data, ok = []; for (let i = 3, n = 0; i < px.length; i += 4, n++) if (px[i] > 130) ok.push(n);
  // Fit the free sky above the message on every screen shape.
  const halfH = Math.tan(camera.fov * Math.PI / 360) * 74, maxW = halfH * camera.aspect * (camera.aspect < 1 ? 1.72 : .95), maxH = camera.aspect < 1 ? 21 : 19, u = Math.min(maxW / cv.width, maxH / cv.height), a = namePts.geometry.attributes.position;
  if (ok.length) for (let i = 0; i < NAME; i++) { const n = ok[Math.floor(Math.random() * ok.length)]; a.setXYZ(i, ((n % cv.width) + Math.random() - cv.width / 2) * u, (cv.height / 2 - Math.floor(n / cv.width) - Math.random()) * u, rnd(-.25, .25)); }
  a.needsUpdate = true; nameMat.uniforms.uSize.value = clamp(Math.sqrt(ok.length * u * u / NAME) * 2350, 90, 460);
}

/* ---------- state ---------- */
const st = {}; const lens = { shift: 0 };
const WEAVE = [0, -.6, .55, .85, -.2, -.95, -.35, .75, 1, -.55, -1, .15];   // how far each gate sits from centre
function layout() {
  tall = camera.aspect < .9;
  const rx = tall ? 9 : 11; st.rx = rx;
  gates.forEach((k, i) => {
    k.x = WEAVE[i] * rx; k.y = 2.2 + Math.sin(i * 1.35) * 2.6; k.z = FIRST - i * GAP; if (!i) k.y = 2;
    k.g.position.set(k.x, k.y, k.z); k.g.rotation.y = clamp(-k.x * .018, -.2, .2); k.lit = k.done = false; k.open = 0; k.g.visible = true;
  });
  const w = M.digitWidth, [a, b, c, d] = digits.children; digits.position.set(0, 0, END);
  if (tall) {                                     // phones get 20 above 27, so it towers
    const r1 = w('2') + w('0'), r2 = w('2') + w('7'); a.position.set(-r1 / 2, 32, 0); b.position.set(-r1 / 2 + w('2'), 32, 0); c.position.set(-r2 / 2, -9, 0); d.position.set(-r2 / 2 + w('2'), -9, 0);
  } else {
    const all = w('2') * 2 + w('0') + w('7'); let x = -all / 2; for (const [m, ch] of [[a, '2'], [b, '0'], [c, '2'], [d, '7']]) { m.position.set(x, -9, 0); x += w(ch); }
  }
  digits.visible = true; zero.set(b.position.x + M.zeroCentre, b.position.y + M.digitHeight / 2, END);

  // A trail of sparks leads from gate to gate, then up into the zero.
  const stops = [new THREE.Vector3(0, 2, -20), ...gates.map(k => new THREE.Vector3(k.x, k.y, k.z)), new THREE.Vector3(0, 6, FIRST - 11 * GAP - 110), zero.clone()];
  const path = new THREE.CatmullRomCurve3(stops, false, 'centripetal'), p = sparks.geometry.attributes.position, on = sparks.geometry.attributes.aOn;
  path.getSpacedPoints(SPARKS - 1).forEach((v, i) => { p.setXYZ(i, v.x, v.y, v.z); on.setX(i, 1); }); p.needsUpdate = on.needsUpdate = true;
}
function reset() {
  Object.assign(st, { mode: 'intro', t: 0, x: 0, y: 2, z: 0, vx: 0, vy: 0, tx: 0, ty: 2, v: 0, boost: 0, lit: 0, next: 0, dawn: 0, since: 0, count: 99, form: 0, wished: 0, exit: 0, shake: 0 });
  S.shared.uTime.value = 0; bursts.material.uniforms.uAt.value.forEach(v => { v.w = -99; });
  friends.forEach(f => { f.on = 0; }); namePts.visible = false; door.g.visible = false; lens.shift = 0; $('flash').style.opacity = 0;
  $('clock').textContent = '11:47'; [...$('kites').children].forEach(i => i.classList.remove('on')); $('month').classList.remove('show');
  layout(); ribbons.forEach(r => r.pts.forEach(p => p.set(st.x, st.y, st.z + 2)));
  camera.position.set(tall ? 2.6 : 5, 3.2, tall ? 9 : 8); look.set(0, 3, -20);
}

/* ---------- steering ---------- */
const keys = new Set(), drag = { id: null, x: 0, y: 0 };
const LOW = -3, TOP = 9.5;
$('view').addEventListener('pointerdown', e => { drag.id = e.pointerId; drag.x = e.clientX; drag.y = e.clientY; if (e.pointerType !== 'mouse') $('view').setPointerCapture(e.pointerId); });
addEventListener('pointermove', e => {
  if (st.mode !== 'fly') return;
  if (e.pointerType === 'mouse') { st.tx = clamp((e.clientX / innerWidth * 2 - 1) * st.rx * 1.7, -st.rx * 1.3, st.rx * 1.3); st.ty = lerp(TOP, LOW, clamp(e.clientY / innerHeight * 1.5 - .25, 0, 1)); return; }
  if (e.pointerId !== drag.id) return;
  const k = st.rx * 3.4 / Math.min(innerWidth, 520); st.tx = clamp(st.tx + (e.clientX - drag.x) * k, -st.rx * 1.3, st.rx * 1.3); st.ty = clamp(st.ty - (e.clientY - drag.y) * k * .8, LOW, TOP); drag.x = e.clientX; drag.y = e.clientY;
});
const drop = e => { if (e.pointerId === drag.id) drag.id = null; }; addEventListener('pointerup', drop); addEventListener('pointercancel', drop);
const ARROWS = { ArrowLeft: 'l', ArrowRight: 'r', ArrowUp: 'u', ArrowDown: 'd', a: 'l', d: 'r', w: 'u', s: 'd' };
addEventListener('keydown', e => { const k = ARROWS[e.key]; if (k && st.mode === 'fly') { keys.add(k); e.preventDefault(); } });
addEventListener('keyup', e => keys.delete(ARROWS[e.key])); addEventListener('blur', () => keys.clear());

/* ---------- one step of the world ---------- */
const look = new THREE.Vector3(), want = new THREE.Vector3(), eye = new THREE.Vector3(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e3 = new THREE.Euler(), v3 = new THREE.Vector3(), s3 = new THREE.Vector3();
const restart = (el, c) => { el.classList.remove(c); void el.offsetWidth; el.classList.add(c); };

function passGate(k, i) {
  k.done = true; st.next = i + 1; const min = 48 + i; $('clock').textContent = `11:${min}`; restart($('clock'), 'beat');
  const hit = Math.abs(st.x - k.x) < M.GATE.halfW && Math.abs(st.y - k.y) < 8;
  const [name, line] = CONFIG.months[i]; $('month').children[0].textContent = name; $('month').children[1].textContent = line; restart($('month'), 'show'); say(`${name}. ${line}`);
  if (!hit) return;
  k.lit = true; st.lit++; st.boost = 1; st.shake = 1; $('kites').children[i].classList.add('on'); score.gate(i);
  burst(k.x, k.y + 1, k.z - 4, 11, '#ffb04a'); burst(k.x, k.y + 1, k.z - 9, 7, PAPER[i % PAPER.length], .12);
  const f = friends[st.lit - 1]; f.on = .001; f.p.set(k.x + f.o.x * 3, k.y + 9, k.z - 12);
}

function cross() {
  st.mode = 'cross'; st.since = 0; st.boost = 1; $('flash').style.opacity = calm ? .35 : 1; score.midnight(); show(); say('Midnight. Happy New Year.');
  $('clock').textContent = '12:00'; navigator.vibrate?.([30, 60, 120]);
}

function finaleBeats(dt) {
  const t = st.since += dt, before = t - dt, at = s => before < s && t >= s;
  $('flash').style.opacity = clamp((calm ? .35 : 1) * (1 - t / 1.5), 0, 1);
  if (at(1.6)) { placeName(); namePts.visible = true; score.release(); $('year-line').textContent = st.lit === 12 ? 'All twelve kites made it across with you.' : st.lit > 1 ? `${st.lit} kites made it across with you.` : 'You made it across.'; show('year'); }
  if (t > 1.6) st.form = Math.min(1, st.form + dt / 2.6);
  const every = t < 9 ? .55 : 2.1;
  if (t > .8 && Math.floor(t / every) !== Math.floor(before / every) && !st.exit) {
    const w = tall ? 24 : 58; burst(st.x + rnd(-w, w), st.y + rnd(12, 42), st.z - rnd(62, 105), rnd(12, 21), PAPER[Math.floor(Math.random() * PAPER.length)]); if (Math.random() < .7) score.boom(t < 9 ? .14 : .06);
  }
  if (at(7.5)) { st.mode = 'wish'; show('wish'); }
}

function update(dt) {
  const T = S.shared.uTime.value += dt; st.t += dt;
  const flying = st.mode === 'fly', done = !['intro', 'fly'].includes(st.mode);

  if (flying) {
    const step = 17 * dt; if (keys.has('l')) st.tx -= step; if (keys.has('r')) st.tx += step; if (keys.has('u')) st.ty += step * .8; if (keys.has('d')) st.ty -= step * .8;
    st.tx = clamp(st.tx, -st.rx * 1.3, st.rx * 1.3); st.ty = clamp(st.ty, LOW, TOP);
    let gx = st.tx, gy = st.ty; const k = gates[st.next];
    if (k) {                                      // a kind wind near each gate: nobody clips a wall
      const d = st.z - k.z, near = smoothstep(46 - d, 0, 34), off = st.tx - k.x, inside = Math.abs(off) < 6.4; const pull = near * (inside ? .5 : 0);
      gx = lerp(gx, k.x, pull); gy = lerp(gy, k.y, pull);
      if (d < 18) gx = inside ? clamp(gx, k.x - 3.4, k.x + 3.4) : k.x + Math.sign(off) * Math.max(Math.abs(off), 11);   // through it, or cleanly around it
      if (d <= 0) passGate(k, st.next);
    } else {
      const left = st.z - END, a = smoothstep(250 - left, 0, 200); gx = lerp(gx, zero.x, a); gy = lerp(gy, zero.y - 1, a);
      const n = Math.ceil(left / 29); if (n < st.count && n <= 10 && n > 0) { st.count = n; $('clock').textContent = `11:59:${60 - n}`; restart($('clock'), 'beat'); score.tickTock(); }
      if (left <= 0) cross();
    }
    st.vx = damp(st.vx, (gx - st.x) * 5, 9, dt); st.vy = damp(st.vy, (gy - st.y) * 5, 9, dt);
    st.boost = Math.max(0, st.boost - dt * .75); st.v = damp(st.v, 25 + st.boost * 15 + (k ? 0 : 5), 3, dt);
    // collect sparks
    const p = sparks.geometry.attributes.position, on = sparks.geometry.attributes.aOn;
    for (let i = 0; i < SPARKS; i++) if (on.array[i] === 1 && Math.abs(p.array[i * 3 + 2] - st.z) < 2 && Math.hypot(p.array[i * 3] - st.x, p.array[i * 3 + 1] - st.y) < 3.2) { on.array[i] = 0; on.needsUpdate = true; score.spark(); st.shine = 1; }
  } else if (st.mode === 'intro') {
    st.vx = Math.cos(T * .8) * .5; st.vy = Math.cos(T * 1.3) * .45; st.v = 0; st.x = Math.sin(T * .8) * .6; st.y = 2 + Math.sin(T * 1.3) * .35;
  } else {
    if (!st.exit) finaleBeats(dt);
    const home = { x: 0, y: 14 }, rate = st.exit ? 0 : .55; let tv = st.since < 1.2 ? 34 : st.since < 7 ? 9 : 4; if (door.g.visible) tv = 0;
    if (st.exit) { st.exit += dt; tv = 70; home.x = door.x; home.y = door.y; st.vx = damp(st.vx, (home.x - st.x) * 3, 6, dt); st.vy = damp(st.vy, (home.y - st.y) * 3, 6, dt); }
    else { st.vx = damp(st.vx, clamp((home.x + Math.sin(T * .6) * 1.4 - st.x) * rate, -9, 9), 3, dt); st.vy = damp(st.vy, clamp((home.y + Math.sin(T * .9) * .8 - st.y) * rate, -14, 9), 3, dt); }
    st.v = damp(st.v, tv, st.exit ? 2.4 : 1.3, dt);
  }
  if (st.mode !== 'intro') { st.x += st.vx * dt; st.y += st.vy * dt; st.z -= st.v * dt; }

  // the night warms as you go
  const prog = clamp(st.z / END, 0, 1); st.dawn = done ? damp(st.dawn, 1, .9, dt) : .62 * prog ** 1.25;
  S.shared.uDawn.value = st.dawn; S.shared.uSun.value.set(tall ? .02 : .06, lerp(-.1, .085, smoothstep(st.dawn, .3, 1)), -1).normalize();
  S.shared.uKite.value.set(st.x, st.y, st.z);
  gold.uniforms.uFog.value = 1.5 + prog * 1.2;

  // gates
  let lampZ = null;
  gates.forEach((k, i) => {
    if (k.done) k.open = Math.min(1, k.open + dt * .9);
    k.veil.uniforms.uOpen.value = k.lit ? k.open : 0; k.veil.uniforms.uPower.value = k.done && !k.lit ? .25 : .75;
    k.mat.uniforms.uLit.value = damp(k.mat.uniforms.uLit.value, k.lit ? 1.5 : i === st.next ? .75 : .38, 6, dt); k.g.visible = !done && st.z - k.z > -30 && st.z - k.z < 420;
    if (i === st.next) lampZ = k;
  });
  if (door.g.visible) {
    door.rise = Math.min(1, door.rise + dt / 3.2); door.g.position.set(door.x, lerp(door.y - 52, door.y, 1 - (1 - door.rise) ** 3), door.z); door.mat.uniforms.uLit.value = .9 + .25 * Math.sin(T * 2); door.veil.uniforms.uPower.value = 1.3; lampZ = door;
  }
  if (lampZ) S.shared.uLamp.value.copy(lampZ.g.position); S.shared.uLampOn.value = lampZ ? 1 : 0;
  digits.visible = st.z > END - 30;

  // clouds and towers slide under you
  clouds.material.uniforms.uOff.value.set(Math.round(st.x / CELL) * CELL, Math.round(st.z / CELL) * CELL);
  towers.forEach((m, k) => {
    m.userData.forEach((o, i) => {
      if (o.z > st.z + 26) { o.z -= 420; Object.assign(o, spot(k)); } else if (o.z < st.z - 420) o.z += 420;
      const clear = Math.abs(o.z - END) < 34 && Math.abs(o.x) < 82 || done && Math.abs(o.x) < 40;
      m.setMatrixAt(i, m4.compose(v3.set(o.x, clear ? -80 : o.y, o.z), q.setFromEuler(e3.set(0, o.r, 0)), s3.setScalar(o.s)));
    }); m.instanceMatrix.needsUpdate = true;
  });

  // kite, ribbons and friends
  kite.position.set(st.x, st.y, st.z); kite.rotation.set(-.5 + clamp(st.vy * .035, -.4, .4), clamp(-st.vx * .02, -.3, .3), clamp(-st.vx * .055, -.75, .75) + Math.sin(T * 2.1) * .05); kite.updateMatrixWorld();
  st.shine = damp(st.shine || 0, 0, 5, dt); kiteMat.uniforms.uGlow.value = 1 + st.shine * 1.4 + st.boost * .8; kiteMesh.scale.setScalar(1.25 + st.shine * .08);
  ribbons.forEach(r => {
    r.acc = (r.acc || 0) + dt; const tip = v3.set(r.side * 1.22, -.02, -.2).applyMatrix4(kite.matrixWorld);
    const drift = st.mode === 'intro' ? 7 * dt : 0; if (r.acc > 1 / 60) { r.acc = 0; for (let i = RIB - 1; i > 0; i--) { r.pts[i].copy(r.pts[i - 1]); r.pts[i].z += drift; } } r.pts[0].copy(tip);
    const a = r.mesh.geometry.attributes.position; r.pts.forEach((p, i) => { const w = .06 * (1 - i / RIB) + .01; a.setXYZ(i * 2, p.x - w, p.y + w, p.z); a.setXYZ(i * 2 + 1, p.x + w, p.y - w, p.z); }); a.needsUpdate = true;
  });
  friends.forEach((f, i) => {
    if (f.on) { f.on = Math.min(1, f.on + dt * .6); const k = 1.5 + f.on * 5; want.set(st.x * .8 + f.o.x + Math.sin(T * .9 + f.ph) * .7, st.y + f.o.y + Math.sin(T * 1.3 + f.ph) * .6, st.z + f.o.z); f.p.x = damp(f.p.x, want.x, k, dt); f.p.y = damp(f.p.y, want.y, k, dt); f.p.z = damp(f.p.z - st.v * dt, want.z, k, dt); }
    flock.setMatrixAt(i, m4.compose(f.p, q.setFromEuler(e3.set(-.5, 0, clamp(-st.vx * .05, -.6, .6) + Math.sin(T * 2 + f.ph) * .14)), s3.setScalar(f.on ? .62 : .0001)));
  });
  crowd.forEach((c, i) => {
    const r = done ? clamp((st.since - 1 - c.d * 3) / 3.5, 0, 1) : 0, up = 1 - (1 - r) ** 3; v3.set(c.x + Math.sin(T * .5 + c.ph) * 3, lerp(-40, c.y, up) + Math.sin(T * .7 + c.ph) * 1.6, st.z + c.z);
    flock.setMatrixAt(FLOCK + i, m4.compose(v3, q.setFromEuler(e3.set(-.35, Math.sin(T * .4 + c.ph) * .5, Math.sin(T * 1.2 + c.ph) * .3)), s3.setScalar(r ? c.s : .0001)));
  }); flock.instanceMatrix.needsUpdate = true;

  // the name hangs ahead of you
  nameMat.uniforms.uForm.value = st.exit ? Math.max(0, st.form - st.exit * 1.5) : st.form; namePts.position.set(0, tall ? 40 : 41, st.z - 64);

  // camera
  const back = tall ? 11.5 : 10; st.shake = Math.max(0, st.shake - dt * 2.2);
  if (st.mode === 'intro') { const s = Math.sin(T * .22); eye.set((tall ? 1.1 : 4.4) + s * (tall ? .6 : 1.4), 3 + Math.sin(T * .3) * .5, tall ? 9.5 : 8); want.set(tall ? -.5 : .4, tall ? 2.9 : 3.6, -14); }
  else if (!done) { eye.set(st.x * .9, st.y + 2.3, st.z + back); want.set(st.x * .92, st.y + 1.6, st.z - 26); }
  else { eye.set(st.x * .7, st.y + 1.5, st.z + back); want.set(0, st.y + (st.exit ? 0 : tall ? 9 : 7), st.z - 50); }
  const follow = st.mode === 'intro' ? 1.4 : done ? 2.2 : 6; const dz = st.mode === 'intro' ? 0 : -st.v * dt;
  camera.position.set(damp(camera.position.x, eye.x, follow, dt), damp(camera.position.y, eye.y, follow, dt), damp(camera.position.z + dz, eye.z, follow, dt));
  look.set(damp(look.x, want.x, follow, dt), damp(look.y, want.y, follow, dt), damp(look.z + dz, want.z, follow, dt));
  camera.up.set(calm ? 0 : clamp(st.vx * .006, -.09, .09), 1, 0); camera.lookAt(look);
  if (!calm && st.shake) camera.rotation.z += Math.sin(T * 50) * st.shake * .004;
  const fov = 60 + (calm ? 0 : clamp((st.v - 25) * .55, 0, 12)); if (Math.abs(fov - camera.fov) > .05) { camera.fov = fov; camera.updateProjectionMatrix(); }
  // slide the picture up when a message sits over the bottom of it
  const sheet = ['wish', 'letter', 'share'].find(l => $(l).classList.contains('on')); lens.shift = damp(lens.shift, sheet && !st.exit ? 1 : 0, 2.5, dt);   // up on phones, to the left on wide screens
  if (lens.shift > .001) { const wide = W >= 700 && W > H; camera.setViewOffset(W, H, wide ? W * .19 * lens.shift : 0, wide ? 0 : H * .2 * lens.shift, W, H); } else if (camera.view) camera.clearViewOffset();
  camera.updateMatrixWorld();
  score.tick(st.v, done ? 1 : prog);
}

/* ---------- loop, with quality that adapts to the phone ---------- */
let last = 0, slow = 0, seen = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const raw = (now - last) / 1000; last = now; if (raw > 1) return;
  if (broken) return;                             // hold the world still while we recover
  update(Math.min(raw, .05)); draw();
  if (++seen > 40 && raw > 0) { slow = lerp(slow, raw, .04); if (slow > 1 / 38 && quality > 0 && !broken) { quality--; slow = 0; seen = 0; resize(); } }
}

/* ---------- the journey ---------- */
$('start').addEventListener('submit', e => {
  e.preventDefault(); if (st.mode !== 'intro') return;
  if (!player) { player = clean($('name').value, LIMITS.to); if (!player) { $('name-error').hidden = false; $('name').focus(); return; } paintKite(); }
  document.activeElement?.blur?.(); score.start(); layout(); st.mode = 'fly'; st.tx = st.x; st.ty = st.y; show('hud');
});
$('wish-form').addEventListener('submit', e => {
  e.preventDefault(); if (st.mode !== 'wish') return; document.activeElement?.blur?.();
  const made = clean($('wish-text').value, 120); $('wish-text').value = ''; st.mode = 'letter'; score.release();
  // the wish climbs off the kite and opens above the name
  for (let i = 0; i < 6; i++) burst(st.x + Math.sin(i) * 1.5, st.y + 2 + i * 6, st.z - 8 - i * 9, 2.5 + i * .5, '#ffd98a', i * .16); burst(0, st.y + 34, st.z - 66, 26, '#ffc24d', 1.05); setTimeout(() => score.boom(.25), 1050);
  show('year'); $('year-line').textContent = made ? 'Your wish is up there now.' : 'The sky is holding a place for it.'; say($('year-line').textContent);
  setTimeout(() => {
    if (st.mode !== 'letter') return;
    Object.assign(door, { x: 0, y: tall ? 13 : 12, z: st.z - (tall ? 62 : 66), rise: 0, open: 0 }); door.g.rotation.y = 0; door.g.visible = true;
    $('letter-title').textContent = player ? `Dear ${player},` : 'Dear friend,'; $('note').textContent = guest.note || CONFIG.defaultNote; $('sign').textContent = guest.from ? `With love, ${guest.from}` : `With love, ${CONFIG.defaultFrom}`;
    show('letter');
  }, 2600);
});

// Fly through the 13th gate, then open the website. Any special click just opens the link normally.
$('site').addEventListener('click', e => {
  if (framed || e.metaKey || e.ctrlKey || e.shiftKey || e.button || st.exit) return;
  e.preventDefault(); st.exit = .001; st.shake = 1; show(); score.gate(4); score.release();
  setTimeout(() => { $('flash').style.transition = 'opacity .7s'; $('flash').style.opacity = 1; }, 900); setTimeout(() => { location.href = CONFIG.website; }, 1700);
});
addEventListener('pageshow', e => { if (e.persisted && st.exit) { $('flash').style.transition = ''; reset(); show('intro'); } });

$('again').addEventListener('click', () => { reset(); show('intro'); $('go').focus({ preventScroll: true }); });
$('hide').addEventListener('click', () => show('look')); $('unhide').addEventListener('click', () => show('letter'));
$('to-share').addEventListener('click', () => { show('share'); link(); $('to').focus({ preventScroll: true }); }); $('back').addEventListener('click', () => show('letter'));

const base = baseUrl(CONFIG.publicUrl);
function link() {
  const to = clean($('to').value, LIMITS.to), url = to ? makeLink(base, { to, note: $('msg').value, from: player }) : '';
  $('out').value = url; $('copy').disabled = !url; $('copy').textContent = 'Copy link'; if (url) $('wa').href = whatsapp(url, to); else $('wa').removeAttribute('href'); $('wa').style.opacity = url ? 1 : .45;
}
$('to').addEventListener('input', link); $('msg').addEventListener('input', link); $('share-form').addEventListener('submit', e => e.preventDefault());
$('wa').addEventListener('click', e => { if (!$('out').value) { e.preventDefault(); $('to').focus(); } });
$('copy').addEventListener('click', async () => { $('copy').textContent = await copyText($('out').value, $('out')) ? 'Copied' : 'Selected, now copy'; });

$('sound').addEventListener('click', () => { const m = $('sound').getAttribute('aria-pressed') !== 'true'; $('sound').setAttribute('aria-pressed', m); $('sound').setAttribute('aria-label', m ? 'Turn sound on' : 'Mute sound'); score.mute(m); });
document.addEventListener('visibilitychange', () => score.sleep(document.hidden));

// A story-sized picture of their own sky.
async function picture() {
  const w = 1080, h = 1920, wasDoor = door.g.visible, keep = [W, H]; door.g.visible = false; camera.clearViewOffset(); lens.shift = 0; resize(w / 2, h / 2, 2); const wasTall = tall; placeName();
  const py = namePts.position.y; namePts.position.y = st.y + 24; bursts.visible = false; draw(); bursts.visible = true;
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.drawImage(renderer.domElement, 0, 0, w, h);
  door.g.visible = wasDoor; tall = wasTall; namePts.position.y = py; resize(...keep); placeName();
  x.textAlign = 'center'; x.fillStyle = '#fff1d6'; x.shadowColor = 'rgba(4,26,38,.6)'; x.shadowBlur = 30; x.font = '112px "Rozha One", serif'; x.fillText('Happy New Year', w / 2, 250); x.font = '64px "Rozha One", serif'; x.fillText('2027', w / 2, 340);
  x.shadowBlur = 0; x.fillStyle = '#5a1c14'; x.font = '600 36px Mukta, sans-serif'; x.fillText(`Your Next Filter · ${CONFIG.websiteLabel}`, w / 2, h - 110);
  return new Promise(r => c.toBlob(r, 'image/jpeg', .92));
}
$('save').addEventListener('click', async () => {
  const b = $('save'); try {
    const file = new File([await picture()], 'my-2027-sky.jpg', { type: 'image/jpeg' });
    if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file] });
    else { const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); b.textContent = 'Saved'; }
  } catch (err) { if (err.name !== 'AbortError') b.textContent = 'Could not save, take a screenshot'; }
});

function fallback() {                             // no 3D on this device: they still get the wish
  greet(); $('hello').textContent = `Happy New Year${player ? `, ${player}` : ''}`; document.querySelector('#intro .sub').textContent = guest.note || CONFIG.defaultNote; $('start').innerHTML = `<a class="btn main" href="${CONFIG.website}">See what we have made</a>`; show('intro');
}
addEventListener('hashchange', () => { guest = readLink(location.hash); player = guest.to; paintKite(); greet(); reset(); show('intro'); });

/* ---------- begin ---------- */
greet(); resize(); reset(); show('intro');
Promise.race([Promise.all([document.fonts.load('40px "Rozha One"', player || 'A'), document.fonts.load('600 20px Mukta')]), new Promise(r => setTimeout(r, 2500))]).catch(() => {}).then(paintKite);
requestAnimationFrame(t => { last = t; requestAnimationFrame(frame); });

// Lets tests fast-forward without waiting on real time.
window.kite = { st, gates, update, picture, render: draw, setQuality: n => { quality = n; resize(); } };
