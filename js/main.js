import * as THREE from 'three';
import { Painter, PAPER, DIGITS } from './paint.js';
import { CONFIG } from './config.js?v=4';
import { readLink, makeLink, baseUrl, whatsapp, copyText, clean, LIMITS } from './link.js';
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

/* ---------- the picture ---------- */
const camera = new THREE.PerspectiveCamera(60, 1, .3, 900);
let W = 1, H = 1, tall = false;
const paint = new Painter($('stage'));
function resize(w = innerWidth, h = innerHeight, scale) { W = Math.max(w, 1); H = Math.max(h, 1); paint.resize(W, H, scale); camera.aspect = W / H; camera.updateProjectionMatrix(); }
const placeName = () => paint.setName(player || '2027', W / H);
let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { resize(); if (st.form) placeName(); }, 120); });

/* ---------- the world ---------- */
const GATE_W = 5.2, GAP = 100, FIRST = -78, END = FIRST - GAP * 11 - 300, phase = d => d < .14 ? 0 : d < .42 ? 1 : d < .8 ? 2 : 3;
const gates = Array.from({ length: 12 }, () => ({ x: 0, y: 0, z: 0, lit: false, done: false, open: 0 })), door = { x: 0, y: 0, z: 0, open: 0, rise: 0, on: false, door: true, next: true, phase: 3 };
const digits = [...'2027'].map(ch => ({ ch, x: 0, y: 0, z: END })), zero = new THREE.Vector3();

// Towers standing in the clouds, recycled as you pass them.
const spot = k => ({ x: (Math.random() < .5 ? -1 : 1) * rnd(k ? 34 : 24, 130), y: rnd(-11, k ? -1 : 3), s: rnd(.8, 1.5) });
const towers = [0, 1].flatMap(k => { const n = k ? 22 : 34; return Array.from({ length: n }, (_, i) => ({ k, phase: 0, z: -(i / n) * 420 + 20, ...spot(k) })); });

function paintKite() {
  const parts = (player || '').split(/\s*&\s*/).filter(Boolean);
  const first = s => (window.Intl?.Segmenter ? [...new Intl.Segmenter().segment(s)][0]?.segment : Array.from(s)[0]) || '';
  paint.kite(parts.slice(0, 2).map(p => first(p).toLocaleUpperCase()).join('&'));
}

// The kites that join you, and the sky full of them at the end.
const FLOCK = 12, CROWD = 130;
const friends = Array.from({ length: FLOCK }, (_, i) => { const s = i % 2 ? 1 : -1, r = i >> 1; return { on: 0, p: new THREE.Vector3(), o: new THREE.Vector3(s * (2.6 + r * 1.15), 1.1 + (r % 3) * 1.1 - r * .25, -3 - r * 3.4), ph: i * 1.7 }; });
const crowd = Array.from({ length: CROWD }, () => ({ x: rnd(-90, 90), y: rnd(-8, 60), z: rnd(-150, -34), d: Math.random(), s: rnd(.8, 1.9), ph: rnd(0, 9) }));
const kites = Array.from({ length: FLOCK + CROWD }, (_, i) => ({ x: 0, y: 0, z: 0, s: 0, r: 0, c: i % PAPER.length, ph: i * 1.7 }));
const RIB = 34, ribbons = [-1, 1].map(side => ({ side, pts: Array.from({ length: RIB }, () => new THREE.Vector3()) }));
const SPARKS = 150, sparks = Array.from({ length: SPARKS }, () => ({ x: 0, y: 0, z: 0, on: false, s: Math.random() }));
const bursts = [];
function burst(x, y, z, r, col, late = 0) { bursts.push({ x, y, z, r, c: Math.max(0, PAPER.indexOf(col)), t: st.T + late }); if (bursts.length > 14) bursts.shift(); }

/* ---------- state ---------- */
const st = {}, lens = { shift: 0, x: 0, y: 0 }, sun = new THREE.Vector3(), name = new THREE.Vector3(), pose = { x: 0, y: 0, z: 0, roll: 0, pitch: 0 };
const WEAVE = [0, -.6, .55, .85, -.2, -.95, -.35, .75, 1, -.55, -1, .15];   // how far each gate sits from centre
function layout() {
  tall = camera.aspect < 1; paint.warmed = false;
  const rx = tall ? 9 : 11; st.rx = rx;
  gates.forEach((k, i) => { k.x = WEAVE[i] * rx; k.y = i ? 2.2 + Math.sin(i * 1.35) * 2.6 : 2; k.z = FIRST - i * GAP; k.lit = k.done = false; k.open = 0; k.phase = phase(.62 * (k.z / END) ** 1.25); });
  const w = DIGITS.w, [a, b, c, d] = digits, put = (o, x, y) => { o.x = x; o.y = y; };
  if (tall) { const r1 = w[2] + w[0], r2 = w[2] + w[7]; put(a, -r1 / 2, 32); put(b, -r1 / 2 + w[2], 32); put(c, -r2 / 2, -9); put(d, -r2 / 2 + w[2], -9); }   // phones get 20 above 27
  else { let x = -(w[2] * 2 + w[0] + w[7]) / 2; for (const o of digits) { put(o, x, -9); x += w[o.ch]; } }
  zero.set(b.x + DIGITS.zero, b.y + DIGITS.h / 2, END);
  // A trail of sparks leads from gate to gate, then up into the zero.
  const stops = [new THREE.Vector3(0, 2, -20), ...gates.map(k => new THREE.Vector3(k.x, k.y, k.z)), new THREE.Vector3(0, 6, FIRST - 11 * GAP - 110), zero.clone()];
  new THREE.CatmullRomCurve3(stops, false, 'centripetal').getSpacedPoints(SPARKS - 1).forEach((v, i) => Object.assign(sparks[i], { x: v.x, y: v.y, z: v.z, on: true }));
}
function reset() {
  Object.assign(st, { mode: 'intro', t: 0, T: 0, x: 0, y: 2, z: 0, vx: 0, vy: 0, tx: 0, ty: 2, v: 0, boost: 0, lit: 0, next: 0, dawn: 0, prog: 0, since: 0, count: 99, form: 0, exit: 0, shake: 0, shine: 0 });
  bursts.length = 0; friends.forEach(f => { f.on = 0; }); door.on = false; lens.shift = 0; $('flash').style.opacity = 0; towers.forEach((o, i) => { o.z = -((i % 28) / 28) * 420 + 10; Object.assign(o, spot(o.k)); });
  $('clock').textContent = '11:47'; [...$('kites').children].forEach(i => i.classList.remove('on')); $('month').classList.remove('show');
  layout(); ribbons.forEach(r => r.pts.forEach(p => p.set(st.x, st.y, st.z + 2)));
  camera.position.set(tall ? 2.6 : 5, 3.2, tall ? 9 : 8); look.set(0, 3, -20);
}
function draw() {
  const seen = gates.filter(k => !st.done && st.z - k.z > -14 && st.z - k.z < 330); if (door.on) seen.push(door);
  paint.render({ T: st.T, dawn: st.dawn, prog: st.prog, camera, ox: lens.x, oy: lens.y, sun, gates: seen, digits: st.z > END - 14 && st.z - END < 620 ? digits : [], towers, kites: kites.filter(k => k.s > .01), sparks, bursts, ribbons: ribbons.map(r => r.pts), kite: pose, boost: st.boost, shine: st.shine, form: st.exit ? Math.max(0, st.form - st.exit * 1.5) : st.form, name });
}

/* ---------- steering ---------- */
const keys = new Set(), drag = { id: null, x: 0, y: 0 };
const LOW = -3, TOP = 9.5;
$('view').addEventListener('pointerdown', e => { drag.id = e.pointerId; drag.x = e.clientX; drag.y = e.clientY; if (e.pointerType !== 'mouse') $('view').setPointerCapture(e.pointerId); });
addEventListener('pointermove', e => {
  if (st.mode !== 'fly') return;
  if (e.pointerType === 'mouse') { if (e.target.closest?.('button')) return; st.tx = clamp((e.clientX / innerWidth * 2 - 1) * st.rx * 1.7, -st.rx * 1.3, st.rx * 1.3); st.ty = lerp(TOP, LOW, clamp(e.clientY / innerHeight * 1.5 - .25, 0, 1)); return; }
  if (e.pointerId !== drag.id) return;
  const k = st.rx * 3.4 / Math.min(innerWidth, 520); st.tx = clamp(st.tx + (e.clientX - drag.x) * k, -st.rx * 1.3, st.rx * 1.3); st.ty = clamp(st.ty - (e.clientY - drag.y) * k * .8, LOW, TOP); drag.x = e.clientX; drag.y = e.clientY;
});
const drop = e => { if (e.pointerId === drag.id) drag.id = null; }; addEventListener('pointerup', drop); addEventListener('pointercancel', drop);
const ARROWS = { ArrowLeft: 'l', ArrowRight: 'r', ArrowUp: 'u', ArrowDown: 'd', a: 'l', d: 'r', w: 'u', s: 'd' };
addEventListener('keydown', e => { const k = ARROWS[e.key]; if (k && st.mode === 'fly') { keys.add(k); e.preventDefault(); } });
addEventListener('keyup', e => keys.delete(ARROWS[e.key])); addEventListener('blur', () => keys.clear());

/* ---------- one step of the world ---------- */
const look = new THREE.Vector3(), want = new THREE.Vector3(), eye = new THREE.Vector3();
const restart = (el, c) => { el.classList.remove(c); void el.offsetWidth; el.classList.add(c); };

function passGate(k, i) {
  k.done = true; st.next = i + 1; const min = 48 + i; $('clock').textContent = `11:${min}`; restart($('clock'), 'beat');
  const hit = Math.abs(st.x - k.x) < GATE_W && Math.abs(st.y - k.y) < 8;
  const [name, line] = CONFIG.months[i]; $('month').children[0].textContent = name; $('month').children[1].textContent = line; restart($('month'), 'show'); say(`${name}. ${line}`);
  if (!hit) return;
  k.lit = true; st.lit++; st.boost = 1; st.shake = 1; $('kites').children[i].classList.add('on'); score.gate(i);
  burst(k.x, k.y + 1, k.z - 4, 11, '#ffc24d'); burst(k.x, k.y + 1, k.z - 9, 7, PAPER[i % PAPER.length], .12);
  const f = friends[st.lit - 1]; f.on = .001; f.p.set(k.x + f.o.x * 3, k.y + 9, k.z - 12);
}

function cross() {
  st.mode = 'cross'; st.since = 0; st.boost = 1; $('flash').style.opacity = calm ? .35 : 1; score.midnight(); show(); say('Midnight. Happy New Year.');
  $('clock').textContent = '12:00'; navigator.vibrate?.([30, 60, 120]);
}

function finaleBeats(dt) {
  const t = st.since += dt, before = t - dt, at = s => before < s && t >= s;
  $('flash').style.opacity = clamp((calm ? .35 : 1) * (1 - t / 1.5), 0, 1);
  if (at(1.6)) { placeName(); score.release(); $('year-line').textContent = st.lit === 12 ? 'All twelve kites made it across with you.' : st.lit > 1 ? `${st.lit} kites made it across with you.` : 'You made it across.'; show('year'); }
  if (t > 1.6) st.form = Math.min(1, st.form + dt / 2.6);
  const every = t < 9 ? .55 : 2.1;
  if (t > .8 && Math.floor(t / every) !== Math.floor(before / every) && !st.exit) {
    const w = tall ? 24 : 58; burst(st.x + rnd(-w, w), st.y + rnd(12, 42), st.z - rnd(62, 105), rnd(12, 21), PAPER[Math.floor(Math.random() * PAPER.length)]); if (Math.random() < .7) score.boom(t < 9 ? .14 : .06);
  }
  if (at(7.5)) { st.mode = 'wish'; show('wish'); }
}

function update(dt) {
  const T = st.T += dt; st.t += dt;
  st.done = !['intro', 'fly'].includes(st.mode); const flying = st.mode === 'fly', done = !['intro', 'fly'].includes(st.mode);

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
    for (const s of sparks) if (s.on && Math.abs(s.z - st.z) < 2 && Math.hypot(s.x - st.x, s.y - st.y) < 3.2) { s.on = false; score.spark(); st.shine = 1; }
  } else if (st.mode === 'intro') {
    st.vx = Math.cos(T * .8) * .5; st.vy = Math.cos(T * 1.3) * .45; st.v = 0; st.x = Math.sin(T * .8) * .6; st.y = 2 + Math.sin(T * 1.3) * .35;
  } else {
    if (!st.exit) finaleBeats(dt);
    const home = { x: 0, y: 14 }, rate = st.exit ? 0 : .55; let tv = st.since < 1.2 ? 34 : st.since < 7 ? 9 : 4; if (door.on) tv = 0;
    if (st.exit) { st.exit += dt; tv = 70; home.x = door.x; home.y = door.y; st.vx = damp(st.vx, (home.x - st.x) * 3, 6, dt); st.vy = damp(st.vy, (home.y - st.y) * 3, 6, dt); }
    else { st.vx = damp(st.vx, clamp((home.x + Math.sin(T * .6) * 1.4 - st.x) * rate, -9, 9), 3, dt); st.vy = damp(st.vy, clamp((home.y + Math.sin(T * .9) * .8 - st.y) * rate, -14, 9), 3, dt); }
    st.v = damp(st.v, tv, st.exit ? 2.4 : 1.3, dt);
  }
  if (st.mode !== 'intro') { st.x += st.vx * dt; st.y += st.vy * dt; st.z -= st.v * dt; }

  // the night warms as you go
  const prog = clamp(st.z / END, 0, 1); st.dawn = done ? damp(st.dawn, 1, .9, dt) : .62 * prog ** 1.25;
  st.prog = prog; sun.set(tall ? .02 : .06, lerp(-.1, .085, smoothstep(st.dawn, .3, 1)), -1).normalize();
  gates.forEach((k, i) => { if (k.done) k.open = Math.min(1, k.open + dt * .9); k.next = i === st.next; });
  if (door.on) { door.rise = Math.min(1, door.rise + dt / 3.2); door.y = lerp(door.top - 52, door.top, 1 - (1 - door.rise) ** 3); }
  // towers slide past and are used again
  const ph = phase(st.dawn);
  for (const o of towers) { if (o.z > st.z + 14) { o.z -= 420; Object.assign(o, spot(o.k)); } else if (o.z < st.z - 420) o.z += 420; o.phase = ph; o.hide = Math.abs(o.z - END) < 34 && Math.abs(o.x) < 82 || done && Math.abs(o.x) < 40; }

  // kite, ribbons and friends
  st.shine = damp(st.shine, 0, 5, dt);
  Object.assign(pose, { x: st.x, y: st.y, z: st.z, pitch: -.5 + clamp(st.vy * .035, -.4, .4), roll: clamp(-st.vx * .055, -.75, .75) + Math.sin(T * 2.1) * .05 });
  ribbons.forEach(r => {
    r.acc = (r.acc || 0) + dt; const drift = st.mode === 'intro' ? 7 * dt : 0;
    if (r.acc > 1 / 60) { r.acc = 0; for (let i = RIB - 1; i > 0; i--) { r.pts[i].copy(r.pts[i - 1]); r.pts[i].z += drift; } }
    r.pts[0].set(st.x + r.side * 1.22 * Math.cos(pose.roll), st.y + r.side * 1.22 * Math.sin(pose.roll), st.z + .1);
  });
  friends.forEach((f, i) => {
    if (f.on) { f.on = Math.min(1, f.on + dt * .6); const k = 1.5 + f.on * 5; want.set(st.x * .8 + f.o.x + Math.sin(T * .9 + f.ph) * .7, st.y + f.o.y + Math.sin(T * 1.3 + f.ph) * .6, st.z + f.o.z); f.p.x = damp(f.p.x, want.x, k, dt); f.p.y = damp(f.p.y, want.y, k, dt); f.p.z = damp(f.p.z - st.v * dt, want.z, k, dt); }
    Object.assign(kites[i], { x: f.p.x, y: f.p.y, z: f.p.z, s: f.on ? .62 : 0, r: clamp(st.vx * .05, -.6, .6) + Math.sin(T * 2 + f.ph) * .14 });
  });
  crowd.forEach((c, i) => {
    const r = done ? clamp((st.since - 1 - c.d * 3) / 3.5, 0, 1) : 0, up = 1 - (1 - r) ** 3;
    Object.assign(kites[FLOCK + i], { x: c.x + Math.sin(T * .5 + c.ph) * 3, y: lerp(-40, c.y, up) + Math.sin(T * .7 + c.ph) * 1.6, z: st.z + c.z, s: r ? c.s : 0, r: Math.sin(T * 1.2 + c.ph) * .3 });
  });
  name.set(0, tall ? (W / H > .6 ? 36 : 40) : 41, st.z - 64);                                  // the name hangs ahead of you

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
  const wide = W >= 700 && W > H; lens.x = wide ? W * .19 * lens.shift : 0; lens.y = wide ? 0 : H * .2 * lens.shift;
  camera.updateMatrixWorld();
  score.tick(st.v, done ? 1 : prog);
}

/* ---------- loop, with sharpness that adapts to the device ---------- */
let last = 0, slow = 0, seen = 0, fast = false;
function frame(now) {
  requestAnimationFrame(frame);
  const raw = (now - last) / 1000; last = now; if (raw > 1) return;
  // 2x takes two normal steps, so steering and gates behave exactly the same. It ends with the journey.
  const dt = Math.min(raw, .05); update(dt); if (fast && (st.mode === 'fly' || st.mode === 'cross')) update(dt);
  if (document.body.dataset.mode !== st.mode) document.body.dataset.mode = st.mode; draw();
  if (++seen > 40 && raw > 0) { slow = lerp(slow, raw, .04); if (slow > 1 / 36 && paint.scale > .75) { paint.scale = Math.min(paint.scale, devicePixelRatio || 1) - .25; slow = 0; seen = 0; resize(); } }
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
  for (let i = 0; i < 6; i++) burst(st.x + Math.sin(i) * 1.5, st.y + 2 + i * 6, st.z - 8 - i * 9, 2.5 + i * .5, '#ffc24d', i * .16); burst(0, st.y + 34, st.z - 66, 26, '#ffc24d', 1.05); setTimeout(() => score.boom(.25), 1050);
  show('year'); $('year-line').textContent = made ? 'Your wish is up there now.' : 'The sky is holding a place for it.'; say($('year-line').textContent);
  setTimeout(() => {
    if (st.mode !== 'letter') return;
    Object.assign(door, { x: 0, top: tall ? 13 : 12, y: -40, z: st.z - (tall ? 62 : 66), rise: 0, on: true });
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

$('news').textContent = CONFIG.news;
$('speed').addEventListener('click', () => { fast = !fast; $('speed').setAttribute('aria-pressed', fast); document.body.classList.toggle('fast', fast); });
$('sound').addEventListener('click', () => { const m = $('sound').getAttribute('aria-pressed') !== 'true'; $('sound').setAttribute('aria-pressed', m); $('sound').setAttribute('aria-label', m ? 'Turn sound on' : 'Mute sound'); score.mute(m); });
document.addEventListener('visibilitychange', () => score.sleep(document.hidden));

// A story-sized picture of their own sky.
async function picture() {
  const w = 1080, h = 1920, keep = [W, H], was = [door.on, lens.x, lens.y, name.y], sky = bursts.splice(0); door.on = false; lens.x = lens.y = 0;
  resize(w / 2, h / 2, 2); placeName(); name.y = st.y + 24; draw();
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.drawImage(paint.cv, 0, 0, w, h);
  [door.on, lens.x, lens.y, name.y] = was; bursts.push(...sky); resize(...keep); placeName(); draw();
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

addEventListener('hashchange', () => { guest = readLink(location.hash); player = guest.to; paintKite(); greet(); reset(); show('intro'); });

/* ---------- begin ---------- */
greet(); resize(); reset(); show('intro');
Promise.race([Promise.all([document.fonts.load('40px "Rozha One"', player || 'A'), document.fonts.load('600 20px Mukta')]), new Promise(r => setTimeout(r, 2500))]).catch(() => {}).then(paintKite);
paintKite();
requestAnimationFrame(t => { last = t; requestAnimationFrame(frame); });

// Lets tests fast-forward without waiting on real time.
window.kite = { st, gates, update, picture, paint, render: draw };
