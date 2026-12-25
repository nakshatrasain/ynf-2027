// Draws the whole world on an ordinary 2D canvas, using artwork baked from the 3D models
// in /art. There is no WebGL anywhere, so there is no graphics context for a phone or an
// in-app browser to drop. Depth comes from real perspective: every piece has a place in
// 3D, is projected through the camera, and thick things are stacked from slices.
import * as THREE from 'three';

const { clamp, lerp, smoothstep: ss } = THREE.MathUtils;
const rgb = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const css = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const four = p => { const c = p.map(rgb); return t => t < .3 ? mix(c[0], c[1], t / .3) : t < .62 ? mix(c[1], c[2], (t - .3) / .32) : mix(c[2], c[3], (t - .62) / .38); };
const rand = s => { const x = Math.sin(s * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

// One set of colours for midnight, blue hour, rose and first light. Everything reads from it.
const ZEN = four(['#03141f', '#07203c', '#12264a', '#0a4a7c']), MID = four(['#0a3445', '#1f4a70', '#7d4767', '#d58d97']), HOR = four(['#1f6a72', '#5b86a8', '#f0805f', '#ffc896']);
const SHADE = four(['#06303c', '#1b3c5a', '#59406a', '#93a5bd']), LIGHT = four(['#3a8a95', '#8db2d0', '#ffa88c', '#fff4e4']), VEIL = four(['#1c8a90', '#3f7ba6', '#c95f63', '#ffb7a0']);
export const PAPER = ['#ff6b45', '#ffc24d', '#1fa39a', '#fff1d6', '#e8506a', '#3f8fb5', '#f28b30'];

const ART = ['gate0', 'gate1', 'gate2', 'gate3', 't00', 't01', 't02', 't03', 't10', 't11', 't12', 't13', 'd0', 'd2', 'd7'];
// world box of each picture: left, right, bottom, top
const BOX = { gate: [-9.4, 9.4, -24, 18], t0: [-3.4, 3.4, -14, 9], t1: [-7.4, 7.4, -14, 11] };
const DIGIT_W = { 0: 572 * .062, 2: 528 * .062, 7: 472 * .062 }, DIGIT_H = 587 * .062;
const CW = 110, CH = 34, ROW = 9, ROWS = 26, FOGS = 9, NAME_N = 7000;

export class Painter {
  constructor(canvas) {
    this.soft = false; this.scale = 1.5; this.art = {}; this.attach(canvas);
    this.ready = Promise.all(ART.map(n => new Promise(ok => { const i = new Image(); i.onload = () => { this.art[n] = i; ok(); }; i.onerror = ok; i.src = new URL(`../art/${n}.webp`, import.meta.url).href; }))).then(() => this.shadeArt());
    this.caches();
  }
  attach(canvas) {
    this.cv = canvas; this.g = canvas.getContext('2d', { alpha: false, willReadFrequently: this.soft });
    // If the browser ever drops even this, carry on with a canvas that lives in ordinary memory.
    canvas.addEventListener('contextlost', () => {
      if (this.cv !== canvas) return; this.soft = true; const n = canvas.cloneNode(false); canvas.replaceWith(n); this.attach(n); this.scale = 1; this.caches(); this.shadeArt(); this.kite(this.letterDraw); this.nameArt = null; this.resize(this.W, this.H); if (this.nameSpec) this.setName(...this.nameSpec);
    });
  }
  sheet(w, h, draw) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); const g = c.getContext('2d', { willReadFrequently: this.soft }); if (draw) draw(g, c); return c; }
  resize(W, H, scale) { this.W = W; this.H = H; this.k = scale || Math.min(devicePixelRatio || 1, this.scale); this.cv.width = Math.round(W * this.k); this.cv.height = Math.round(H * this.k); }

  /* ---------- things drawn once ---------- */
  glow(col, core = '#fff') { return this.sheet(64, 64, g => { const c = rgb(col), r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, core); r.addColorStop(.16, css(mix(c, [255, 255, 255], .45), .95)); r.addColorStop(.34, css(c, .4)); r.addColorStop(1, css(c, 0)); g.fillStyle = r; g.fillRect(0, 0, 64, 64); }); }
  caches() {
    this.warm = this.glow('#ffb04a'); this.dots = PAPER.map(c => this.glow(c));
    this.halo = this.sheet(256, 256, g => { const r = g.createRadialGradient(128, 128, 20, 128, 128, 128); r.addColorStop(0, 'rgba(255,165,80,.62)'); r.addColorStop(.45, 'rgba(255,140,60,.24)'); r.addColorStop(1, 'rgba(255,130,50,0)'); g.fillStyle = r; g.fillRect(0, 0, 256, 256); });
    this.sun = this.sheet(512, 512, g => { const r = g.createRadialGradient(256, 256, 0, 256, 256, 256); r.addColorStop(0, 'rgba(255,206,130,.6)'); r.addColorStop(.2, 'rgba(255,176,100,.24)'); r.addColorStop(.55, 'rgba(255,140,90,.07)'); r.addColorStop(1, 'rgba(255,140,90,0)'); g.fillStyle = r; g.fillRect(0, 0, 512, 512); });
    this.starArt = this.sheet(1100, 700, g => { for (let i = 0; i < 560; i++) { const y = rand(i) * 700, a = (.25 + .75 * rand(i + 900)) * Math.min(1, (700 - y) / 260), s = .5 + rand(i + 400) ** 4 * 1.5; g.fillStyle = `rgba(232,244,255,${a})`; g.beginPath(); g.arc(rand(i + 77) * 1100, y, s, 0, 7); g.fill(); } });
    this.streak = this.sheet(512, 128, g => { for (let i = 0; i < 26; i++) { const x = 90 + rand(i + 5) * 330, y = 64 + (rand(i + 50) - .5) * 44, w = 40 + rand(i + 9) * 90, h = 8 + rand(i + 3) * 18; g.save(); g.translate(x, y); g.scale(w, h); const r = g.createRadialGradient(0, 0, 0, 0, 0, 1); r.addColorStop(0, 'rgba(255,255,255,.2)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(-1, -1, 2, 2); g.restore(); } });
    this.streakTint = this.sheet(512, 128); this.streakAt = -1;
    this.paper = PAPER.map((c, i) => this.sheet(96, 96, g => {
      const base = rgb(c), dark = css(mix(base, [60, 24, 14], .3)); g.beginPath(); g.moveTo(48, 1); g.lineTo(95, 48); g.lineTo(48, 95); g.lineTo(1, 48); g.closePath(); g.clip();
      g.fillStyle = c; g.fillRect(0, 0, 96, 96); g.fillStyle = dark; g.fillRect(48, 0, 48, 48); g.fillRect(0, 48, 48, 48); g.strokeStyle = 'rgba(255,240,214,.95)'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(48, 20); g.lineTo(76, 48); g.lineTo(48, 76); g.lineTo(20, 48); g.closePath(); g.stroke();
      g.strokeStyle = 'rgba(70,26,14,.6)'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(48, 0); g.lineTo(48, 96); g.moveTo(0, 48); g.quadraticCurveTo(48, 40, 96, 48); g.stroke();
    }));
    // Two cloud banks, painted in grey so any light can tint them.
    this.banks = [0, 1].map(v => {
      const w = 660, h = 204, S = 6, puffs = [];
      // heaped cumulus: big soft heads with smaller ones piled on their shoulders
      for (let i = 0; i < 230; i++) { const x = rand(i + v * 500) * w, t = i / 230, ridge = 48 + 17 * Math.sin(x / w * 6.283 * 2 + v * 2) + 11 * Math.sin(x / w * 6.283 * 5 + v) + 7 * Math.sin(x / w * 6.283 * 9); puffs.push([x, ridge + t * 150 + (rand(i + 60 + v * 500) - .5) * 14, 9 + 27 * rand(i + 31 + v * 500) ** 1.6 + t * 12]); }
      const each = fn => { for (const [px, y, r] of puffs) for (const x of [px - w, px, px + w]) if (x + r > 0 && x - r < w) fn(x, y, r); };
      const soft = (g, x, y, r, c, a, hard) => { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, css(c, a)); q.addColorStop(hard, css(c, a)); q.addColorStop(1, css(c, 0)); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); };
      const mask = this.sheet(w, h, g => { each((x, y, r) => soft(g, x, y, r, [255, 255, 255], 1, .62)); const f = g.createLinearGradient(0, 112, 0, 150); f.addColorStop(0, 'rgba(255,255,255,0)'); f.addColorStop(1, '#fff'); g.fillStyle = f; g.fillRect(0, 112, w, h); });
      const tone = this.sheet(w, h, g => {
        g.fillStyle = '#7a7a7a'; g.fillRect(0, 0, w, h);
        each((x, y, r) => { const d = clamp((y - 30) / 190, 0, 1), hi = 255 - 105 * d, lo = 104 - 40 * d; soft(g, x, y, r, [lo, lo, lo], .7, .5); soft(g, x + r * .1, y - r * .3, r * .82, [hi, hi, hi], .8, .12); });
        const f = g.createLinearGradient(0, 90, 0, h); f.addColorStop(0, 'rgba(70,70,70,0)'); f.addColorStop(1, 'rgba(70,70,70,.8)'); g.fillStyle = f; g.fillRect(0, 0, w, h);
      });
      return { w, h, mask, tone, S };
    });
    this.tints = Array.from({ length: 2 * FOGS }, (_, i) => ({ v: i % 2, fog: (i >> 1) / FOGS, at: -9, c: this.sheet(660, 204) })); this.turn = 0;
    this.dirs = Array.from({ length: 120 }, (_, i) => { const u = rand(i) * 2 - 1, a = rand(i + 200) * 6.283, s = Math.sqrt(1 - u * u), l = i % 4 ? 1 : .55; return [Math.cos(a) * s * l, u * l, Math.sin(a) * s * l, rand(i + 700)]; });
    this.dust = Array.from({ length: 70 }, (_, i) => [rand(i) * 60, rand(i + 99) * 34, rand(i + 199) * 70, rand(i + 299)]);
    this.twinkle = Array.from({ length: 26 }, (_, i) => [rand(i + 11), rand(i + 57) * .8, rand(i + 91)]);
    this.scratch = this.sheet(375, 404);
  }
  shadeArt() { this.dark = {}; for (const n of ART) { const i = this.art[n]; if (!i || n[0] === 't') continue; this.dark[n] = this.sheet(i.width / 2, i.height / 2, (g, c) => { g.drawImage(i, 0, 0, c.width, c.height); g.globalCompositeOperation = 'source-atop'; g.fillStyle = n[0] === 'd' ? 'rgba(120,58,8,.62)' : 'rgba(40,10,14,.52)'; g.fillRect(0, 0, c.width, c.height); }); } }

  // The player's kite, with their initial painted on it.
  kite(letter) {
    this.letterDraw = letter;
    this.kiteArt = this.sheet(512, 512, x => {
      const tri = (col, ...p) => { x.fillStyle = col; x.beginPath(); p.forEach(([a, b], i) => i ? x.lineTo(a, b) : x.moveTo(a, b)); x.fill(); };
      tri('#ff5a36', [256, 2], [510, 256], [256, 510], [2, 256]); tri('#e2402c', [256, 256], [510, 256], [256, 510]); tri('#e2402c', [256, 256], [2, 256], [256, 2]);
      tri('#ffc24d', [256, 92], [420, 256], [256, 420], [92, 256]); tri('#fff1d6', [256, 118], [394, 256], [256, 394], [118, 256]);
      x.strokeStyle = '#5a1c14'; x.lineWidth = 5; x.beginPath(); x.moveTo(256, 4); x.lineTo(256, 118); x.moveTo(256, 394); x.lineTo(256, 508); x.moveTo(4, 256); x.lineTo(118, 256); x.moveTo(394, 256); x.lineTo(508, 256); x.stroke();
      const s = x.createLinearGradient(100, 100, 400, 420); s.addColorStop(0, 'rgba(255,255,255,.2)'); s.addColorStop(.5, 'rgba(255,255,255,0)'); s.addColorStop(1, 'rgba(60,0,20,.18)'); x.globalCompositeOperation = 'source-atop'; x.fillStyle = s; x.fillRect(0, 0, 512, 512); x.globalCompositeOperation = 'source-over';
      if (!letter) return; x.fillStyle = '#c22f22'; x.textAlign = 'center'; let z = 170; const font = () => `${z}px "Rozha One","Mukta",Georgia,serif`; x.font = font(); while (x.measureText(letter).width > 150 && z > 40) { z -= 6; x.font = font(); }
      const m = x.measureText(letter); x.fillText(letter, 256, 256 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
    });
  }

  // The name as thousands of points of light.
  setName(text, aspect) {
    this.nameSpec = [text, aspect]; let lines = [text]; const narrow = aspect < 1;
    if (text.includes('&')) { const [a, ...b] = text.split(/\s*&\s*/); if (narrow && text.length > 8) lines = [a, '& ' + b.join(' & ')]; }
    else if (text.length > (narrow ? 10 : 18) && text.includes(' ')) { const w = text.split(' '); let best = 1, d = 1e9; for (let i = 1; i < w.length; i++) { const k = Math.abs(w.slice(0, i).join(' ').length - w.slice(i).join(' ').length); if (k < d) { d = k; best = i; } } lines = [w.slice(0, best).join(' '), w.slice(best).join(' ')]; }
    const F = 200, font = `${F}px "Rozha One","Mukta","Noto Sans",Georgia,serif`; let w = 10; this.sheet(1, 1, x => { x.font = font; w = Math.max(w, ...lines.map(l => x.measureText(l).width)) + 40; });
    const h = F * 1.16 * lines.length + 60, k = Math.min(1, 1100 / w), c = document.createElement('canvas'); c.width = Math.ceil(w * k); c.height = Math.ceil(h * k); const x = c.getContext('2d', { willReadFrequently: true });
    x.scale(k, k); x.font = font; x.textAlign = 'center'; x.fillStyle = '#fff'; lines.forEach((l, i) => x.fillText(l, w / 2, F * (.92 + i * 1.16) + 10));
    const px = x.getImageData(0, 0, c.width, c.height).data, ok = []; for (let i = 3, n = 0; i < px.length; i += 4, n++) if (px[i] > 130) ok.push(n);
    const half = Math.tan(Math.PI / 6) * 74, u = Math.min(half * aspect * (narrow ? 1.72 : .95) / c.width, (narrow ? (lines.length > 1 ? 20 : 13) : 19) / c.height), dot = clamp(Math.sqrt(ok.length / NAME_N) * 1.05, .8, 2.6);
    const pts = []; if (ok.length) for (let i = 0; i < NAME_N; i++) { const n = ok[Math.floor(Math.random() * ok.length)]; pts.push([n % c.width + Math.random(), Math.floor(n / c.width) + Math.random(), Math.random()]); }
    this.nameArt = { u, w: c.width, h: c.height, pts, from: pts.slice(0, 1300).map((_, i) => { const a = rand(i) * 6.283, r = 14 + rand(i + 9) * 34; return [Math.cos(a) * r, Math.sin(a) * r * .8]; }),
      c: this.sheet(c.width, c.height, g => { g.globalAlpha = .34; g.drawImage(c, 0, 0); for (const [a, b, s] of pts) { g.globalAlpha = .55 + s * .45; g.fillStyle = s > .6 ? '#fffdf6' : '#ffeccb'; g.beginPath(); g.arc(a, b, dot * (.6 + s * .7), 0, 7); g.fill(); } }) };
  }

  /* ---------- every frame ---------- */
  cam(w) {
    const e = w.camera.matrixWorldInverse.elements; this.e = e; this.f = this.H / 2 / Math.tan(w.camera.fov * Math.PI / 360); this.cx = this.W / 2 - w.ox; this.cy = this.H / 2 - w.oy; this.roll = Math.atan2(e[4], e[5]);
  }
  at(x, y, z) { const e = this.e, d = -(e[2] * x + e[6] * y + e[10] * z + e[14]); const s = this.f / Math.max(d, .01); return { d, s, x: this.cx + (e[0] * x + e[4] * y + e[8] * z + e[12]) * s, y: this.cy - (e[1] * x + e[5] * y + e[9] * z + e[13]) * s }; }
  dir(x, y, z) { const e = this.e, d = -(e[2] * x + e[6] * y + e[10] * z), s = this.f / Math.max(d, .05); return [this.cx + (e[0] * x + e[4] * y + e[8] * z) * s, this.cy - (e[1] * x + e[5] * y + e[9] * z) * s]; }
  // draw a picture that covers a world box standing at (x, y, z)
  board(img, x, y, z, [l, r, b, t], size = 1, top = 1) {      // top: draw only this much of the picture, from the top
    const p = this.at(x, y, z); if (p.d < 1.2) return; const s = p.s * size, g = this.g; if (p.x + r * s * 1.3 < 0 || p.x + l * s * 1.3 > this.W || p.y - t * s > this.H || p.y - b * s < 0) return;
    g.setTransform(this.k * Math.cos(this.roll), this.k * Math.sin(this.roll), -this.k * Math.sin(this.roll), this.k * Math.cos(this.roll), p.x * this.k, p.y * this.k); g.drawImage(img, 0, 0, img.width, img.height * top, l * s, -t * s, (r - l) * s, (t - b) * s * top);
  }
  spot(img, x, y, r) { this.g.drawImage(img, x - r, y - r, r * 2, r * 2); }
  flat() { this.g.setTransform(this.k, 0, 0, this.k, 0, 0); }
  fog(d, k = 1) { return 1 - Math.exp(-((d / (185 * k)) ** 1.7)); }

  tint(dawn) {
    const all = this.tints; let done = 0;
    for (let n = 0; n < all.length && done < (this.warmed ? 2 : 99); n++) {
      const t = all[this.turn = (this.turn + 1) % all.length]; if (Math.abs(t.at - dawn) < .012) continue; done++; t.at = dawn;
      const b = this.banks[t.v], g = t.c.getContext('2d'), sh = SHADE(dawn), li = LIGHT(dawn), dif = li.map((v, i) => Math.max(0, v - sh[i]));
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.drawImage(b.tone, 0, 0); g.globalCompositeOperation = 'multiply'; g.fillStyle = css(dif); g.fillRect(0, 0, b.w, b.h); g.globalCompositeOperation = 'lighter'; g.fillStyle = css(sh); g.fillRect(0, 0, b.w, b.h);
      g.globalCompositeOperation = 'source-over'; g.fillStyle = css(HOR(dawn), t.fog); g.fillRect(0, 0, b.w, b.h); g.globalCompositeOperation = 'destination-in'; g.drawImage(b.mask, 0, 0);
    }
    this.warmed = true;
    if (Math.abs(this.streakAt - dawn) > .02) { this.streakAt = dawn; const g = this.streakTint.getContext('2d'); g.globalCompositeOperation = 'copy'; g.drawImage(this.streak, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = css(VEIL(dawn)); g.fillRect(0, 0, 512, 128); }
  }

  sky(w) {
    const g = this.g, { W, H } = this, D = w.dawn, T = w.T; this.flat(); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    const y0 = this.dir(0, 0, -1)[1], y1 = this.dir(0, .62, -.785)[1], gr = g.createLinearGradient(0, y0, 0, y1), hor = HOR(D), mid = MID(D), zen = ZEN(D);
    for (const h of [0, .04, .08, .12, .16, .2, .25, .31, .45, .62]) gr.addColorStop(clamp((this.dir(0, h, -Math.sqrt(1 - h * h))[1] - y0) / (y1 - y0), 0, 1), css(mix(mix(hor, mid, ss(h, 0, .2)), zen, ss(h, .1, .31))));
    g.fillStyle = gr; g.fillRect(0, 0, W, H); this.y0 = y0;
    g.globalAlpha = lerp(1, .3, D); const sw = Math.max(W, y0 * 1.5), sh = sw * 700 / 1100; g.drawImage(this.starArt, (W - sw) / 2 + this.roll * 40, y0 - sh, sw, sh);
    g.globalCompositeOperation = 'lighter';
    for (const [a, b, s] of this.twinkle) { g.globalAlpha = (.5 + .5 * Math.sin(T * (1 + s * 3) + s * 90)) * lerp(.9, .2, D); this.spot(this.dots[3], a * W, b * y0, 2.5 + s * 4); }
    const vx = this.cx, R = Math.max(W, H);
    for (let i = 0; i < 11; i++) { const a = -Math.PI * (.06 + .88 * ((i + .5) / 11 + .02 * Math.sin(T * .11 + i * 2))), r = R * (.34 + .3 * rand(i + 3)) + Math.sin(T * .16 + i) * 14, l = R * (.5 + .4 * rand(i + 40)); g.globalAlpha = (.42 + .3 * Math.sin(T * .3 + i * 1.7)) * lerp(1, .62, D) * (.5 + .5 * rand(i + 8)) * 1.1; g.save(); g.translate(vx + Math.cos(a) * r, y0 + Math.sin(a) * r * .8); g.rotate(a); g.drawImage(this.streakTint, -l / 2, -l * .11, l, l * .22); g.restore(); }
    const [sx, sy] = this.dir(w.sun.x, w.sun.y, w.sun.z), glow = (.12 + D * .88) ** 2, sr = this.f * 1.05; g.globalAlpha = Math.min(1, glow) * .85; this.spot(this.sun, sx, sy, sr);
    g.globalCompositeOperation = 'source-over'; const on = ss(D, .45, .8); if (on) { g.globalAlpha = on; g.fillStyle = '#fff6dc'; g.beginPath(); g.arc(sx, sy, this.f * .066, 0, 7); g.fill(); }
    g.globalAlpha = 1;
  }

  row(i, w) {
    const z = i * ROW, p = this.at(0, 0, z); if (p.d < 3) return; const g = this.g, h = rand(i * 1.37), v = h > .5 ? 1 : 0, f = this.fog(p.d), t = this.tints[Math.min(FOGS - 1, Math.round(f * FOGS)) * 2 + v];
    const x0 = (rand(i * 3.1 + 7) * CW + w.T * (.5 + h * .7)) % CW, y = -26.5 + (rand(i + 5) - .5) * 5 + Math.sin(w.T * .35 + i) * .35, s = p.s; g.globalAlpha = clamp((p.d - 3) / 8, 0, 1);
    const left = w.camera.position.x - (this.cx / s) - 12, right = w.camera.position.x + ((this.W - this.cx) / s) + 12; g.imageSmoothingEnabled = true;
    for (let n = Math.floor((left - x0) / CW); x0 + n * CW < right; n++) this.board(t.c, x0 + n * CW, y, z, [0, CW + .3, -CH / 2, CH / 2], 1, p.d > 32 ? .74 : 1);   // nearer banks hide the rest
    g.globalAlpha = 1;
  }

  gate(k, w) {
    const g = this.g, p = this.at(k.x, k.y, k.z); if (p.d < 1.5) return; const f = this.fog(p.d, 1.15), n = 'gate' + (k.phase ?? 0), img = this.art[n], dk = this.dark?.[n], near = clamp((p.d - 1.5) / 5, 0, 1); if (!img || !dk) return;
    const pulse = k.lit ? 1.25 : k.next ? .72 + .12 * Math.sin(w.T * 3) : .2;
    this.flat(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = clamp(pulse * (1 - f) * near * lerp(.9, .55, w.dawn), 0, 1); const r = 25 * p.s; g.drawImage(this.halo, p.x - r * .9, p.y - r * 1.05, r * 1.8, r * 2.3);
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = (1 - f) * near;
    const cuts = p.d < 45 ? 14 : 5; for (let i = cuts; i > 0; i--) this.board(dk, k.x, k.y, k.z - i * 2.8 / cuts, BOX.gate);   // its thickness
    this.board(img, k.x, k.y, k.z, BOX.gate);
    // the sheet of light inside
    if (!k.done && near === 1) { this.flat(); g.globalCompositeOperation = 'lighter'; for (let i = 0; i < 5; i++) { const y = Math.sin(w.T * 1.3 + i * 2.2) * 3 - 1, x = Math.sin(w.T * .7 + i * 1.9) * 2.4; g.globalAlpha = (k.next ? .17 : .06) * (1 - f) * (.7 + .3 * Math.sin(w.T * 2 + i)) * clamp((p.d - 8) / 14, 0, 1) * (k.door ? 1.8 : 1); g.drawImage(this.halo, p.x + (x - 2.6) * p.s, p.y - (y + 8) * p.s, 5.2 * p.s, 16 * p.s); } }
    if (k.lit && k.open < 1) { this.flat(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = (1 - k.open) * .8 * near; g.strokeStyle = '#ffd78a'; g.lineWidth = Math.max(1, .5 * p.s * (1 - k.open)); g.beginPath(); g.ellipse(p.x, p.y, (1 + k.open * 9) * p.s, (1.4 + k.open * 11) * p.s, 0, 0, 7); g.stroke(); }
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
  }

  digit(o, w) {
    const n = 'd' + o.ch, img = this.art[n], dk = this.dark?.[n], p = this.at(o.x, o.y, o.z); if (!img || !dk || p.d < 1.2) return; const g = this.g, f = this.fog(p.d, 1.5 + w.prog * 1.2), box = [-1, DIGIT_W[o.ch] + 1, -2, DIGIT_H + 2], near = clamp((p.d - 1.2) / 6, 0, 1);
    g.globalAlpha = (1 - f) * near; const cuts = p.d < 90 ? 14 : 7; for (let i = cuts; i > 0; i--) this.board(dk, o.x, o.y, o.z - i * 5.2 / cuts, box);
    const c = this.scratch, q = c.getContext('2d'); q.globalCompositeOperation = 'copy'; q.drawImage(img, 0, 0, c.width, c.height); q.globalCompositeOperation = 'source-atop';
    const s = ((w.T * .3 - o.x * .006) % 1.6 + 1.6) % 1.6 * 900 - 260, r = q.createLinearGradient(s, 0, s + 150, 70); r.addColorStop(0, 'rgba(255,250,220,0)'); r.addColorStop(.5, 'rgba(255,250,220,.75)'); r.addColorStop(1, 'rgba(255,250,220,0)'); q.fillStyle = r; q.fillRect(0, 0, c.width, c.height);
    this.board(p.s > 14 ? img : c, o.x, o.y, o.z, box); g.globalAlpha = 1;
  }

  smallKite(k, w) {
    const p = this.at(k.x, k.y, k.z); if (p.d < 2) return; const g = this.g, r = p.s * k.s; if (r < 1 || p.x < -r * 3 || p.x > this.W + r * 3 || p.y < -r * 4 || p.y > this.H + r * 4) return; const c = Math.cos(k.r + this.roll), s = Math.sin(k.r + this.roll);
    g.globalAlpha = (1 - this.fog(p.d, 1.5)) * clamp((p.d - 2) / 4, 0, 1); g.setTransform(c * r * this.k, s * r * this.k, -s * r * .9 * this.k, c * r * .9 * this.k, p.x * this.k, p.y * this.k);
    g.strokeStyle = PAPER[k.c]; g.lineWidth = .13; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, .95); for (let i = 1; i < 7; i++) { const t = i / 6; g.lineTo(Math.sin(w.T * 5 - t * 6 + k.ph) * t * .42, 1 + t * 2); } g.stroke(); g.drawImage(this.paper[k.c], -1, -1, 2, 2); g.globalAlpha = 1;
  }

  player(w) {
    const p = this.at(w.kite.x, w.kite.y, w.kite.z); if (p.d < 1.5) return; const g = this.g, r = p.s * 1.25 * (1 + w.shine * .06), a = -w.kite.roll + this.roll, c = Math.cos(a), s = Math.sin(a), q = Math.cos(w.kite.pitch);
    this.flat(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = .28 + w.shine * .35 + w.boost * .25; this.spot(this.halo, p.x, p.y, r * 2.7); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    g.setTransform(c * r * this.k, s * r * this.k, -s * r * q * this.k, c * r * q * this.k, p.x * this.k, p.y * this.k); g.lineCap = 'butt'; const N = 20; let x = 0, y = .97;
    for (let i = 1; i <= N; i++) { const t = i / N, X = Math.sin(w.T * 5 - t * 7) * t * .42, Y = 1 + t * 2.7; g.strokeStyle = i % 4 < 2 ? '#ff5a36' : '#ffd06a'; g.lineWidth = .17 * (1 - t * .7); g.beginPath(); g.moveTo(x, y); g.lineTo(X, Y + .02); g.stroke(); x = X; y = Y; }
    if (this.kiteArt) g.drawImage(this.kiteArt, -1, -1, 2, 2); this.flat();
  }

  ribbon(pts) {
    // one tapering ribbon, fading along its length
    const g = this.g, P = []; for (const v of pts) { const b = this.at(v.x, v.y, v.z); if (b.d < 2.5) break; P.push(b); } if (P.length < 3) return;
    const a = P[0], z = P[P.length - 1], n = P.length; this.flat(); g.globalCompositeOperation = 'lighter'; const c = g.createLinearGradient(a.x, a.y, z.x, z.y); c.addColorStop(0, 'rgba(255,214,130,.8)'); c.addColorStop(.35, 'rgba(255,150,80,.4)'); c.addColorStop(1, 'rgba(255,100,60,0)'); g.fillStyle = c;
    const side = (i, k) => { const p = P[i], q = P[Math.min(n - 1, i + 1)], o = P[Math.max(0, i - 1)], dx = q.x - o.x, dy = q.y - o.y, l = Math.hypot(dx, dy) || 1, t = Math.min(9, .05 * p.s * (1 - i / pts.length * .5)) * k; g.lineTo(p.x - dy / l * t, p.y + dx / l * t); };
    g.beginPath(); for (let i = 0; i < n; i++) side(i, 1); for (let i = n - 1; i >= 0; i--) side(i, -1); g.fill(); g.globalCompositeOperation = 'source-over';
  }

  burst(b, w) {
    const t0 = w.T - b.t; if (t0 < 0 || t0 > 2.7) return; const g = this.g; this.flat(); g.globalCompositeOperation = 'lighter';
    for (const [x, y, z, s] of this.dirs) { const k = t0 / (1.6 + s * 1.1); if (k >= 1) continue; const e = b.r * (1 - (1 - k) ** 3.5) * (.75 + s * .35), p = this.at(b.x + x * e, b.y + y * e - k * k * b.r * .32, b.z + z * e); if (p.d < 8) continue; g.globalAlpha = (1 - k) * (.65 + .35 * Math.sin(t0 * 24 + s * 80)) * clamp((p.d - 8) / 14, 0, 1); this.spot(k < .16 ? this.dots[3] : this.dots[b.c], p.x, p.y, Math.min(16, (.34 + b.r * .026) * p.s) * (.5 + .5 * Math.min(1, k * 8))); }
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
  }

  name(w) {
    const n = this.nameArt, F = w.form; if (!n || F <= 0) return; const g = this.g, p = this.at(w.name.x, w.name.y, w.name.z), s = p.s * n.u, X = p.x - n.w * s / 2, Y = p.y - n.h * s / 2; this.flat();
    g.globalAlpha = ss(F, .62, 1) * .97; if (g.globalAlpha) g.drawImage(n.c, X, Y, n.w * s, n.h * s);
    g.globalCompositeOperation = 'lighter';
    if (F < 1) n.from.forEach(([fx, fy], i) => { const [a, b, q] = n.pts[i], t = 1 - (1 - clamp(F * 1.7 - q * .7, 0, 1)) ** 3, r = (1 - t) * 2, c = Math.cos(r), d = Math.sin(r), x = (fx * c - fy * d) * p.s + p.x, y = (fx * d + fy * c) * p.s + p.y; g.globalAlpha = Math.min(1, F * 6) * (1 - ss(F, .85, 1)); this.spot(this.dots[3], lerp(x, X + a * s, t), lerp(y, Y + b * s, t), 1.6 + q * 2.4); });
    else for (let i = 0; i < 60; i++) { const [a, b, q] = n.pts[(i * 97) % n.pts.length] || [0, 0, 0], v = Math.sin(w.T * (1.2 + q * 2) + i * 5); if (v > .2) { g.globalAlpha = v * .8; this.spot(this.dots[3], X + a * s, Y + b * s, 3 + q * 5); } }
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
  }

  render(w) {
    const g = this.g; if (g.isContextLost?.()) return; this.cam(w); this.tint(w.dawn); this.sky(w);
    // everything solid, sorted far to near
    const cz = w.camera.position.z, L = [], put = (z, fn, a) => L.push([z, fn, a]), first = Math.floor((cz - 3) / ROW);
    for (let i = 0; i < ROWS; i++) put((first - i) * ROW, 'row', first - i);
    for (const t of w.towers) if (!t.hide && cz - t.z < 260 && cz - t.z > 2) put(t.z, 'tower', t); for (const k of w.gates) put(k.z, 'gate', k); for (const o of w.digits) put(o.z, 'digit', o); for (const k of w.kites) put(k.z, 'smallKite', k);
    for (const s of w.sparks) if (s.on && cz - s.z > 3 && cz - s.z < 190) put(s.z, 'spark', s); for (const b of w.bursts) if (w.T - b.t < 2.7) put(b.z, 'burst', b); put(w.kite.z, 'player', null);
    L.sort((a, b) => a[0] - b[0]);
    for (const [, fn, a] of L) fn === 'player' ? (w.ribbons.forEach(r => this.ribbon(r)), this.player(w)) : this[fn](a, w);
    this.flat(); g.globalCompositeOperation = 'lighter'; const c = w.camera.position, wrap = (v, m) => ((v % m) + m) % m;
    for (const [x, y, z, s] of this.dust) { const p = this.at(c.x + wrap(x + Math.sin(w.T * .4 + s * 30) - c.x, 60) - 30, c.y + wrap(y - c.y, 34) - 17, c.z - wrap(c.z - z, 70)); if (p.d < 3) continue; g.globalAlpha = clamp((p.d - 3) / 8, 0, 1) * (1 - ss(p.d, 35, 65)) * (.3 + s * .5); this.spot(this.warm, p.x, p.y, Math.min(7, (.09 + s * .12) * p.s)); }
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; this.name(w); this.flat();
  }
  tower(t, w) { const img = this.art[`t${t.k}${t.phase}`]; if (!img) return; const d = w.camera.position.z - t.z; this.g.globalAlpha = (1 - this.fog(d)) * clamp((d - 2) / 10, 0, 1); this.board(img, t.x, t.y, t.z, BOX['t' + t.k], t.s); this.g.globalAlpha = 1; }
  spark(s, w) { const p = this.at(s.x, s.y + Math.sin(w.T * 2 + s.s * 40) * .18, s.z), g = this.g; if (p.d < 3) return; this.flat(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = Math.exp(-p.d / 130) * clamp((p.d - 3) / 6, 0, 1); this.spot(this.warm, p.x, p.y, Math.max(2, Math.min(34, .72 * p.s * (1 + .2 * Math.sin(w.T * 6 + s.s * 60))))); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; }
}
export const DIGITS = { w: DIGIT_W, h: DIGIT_H, zero: 286 * .062 };
