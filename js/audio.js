// The whole score is synthesised live, so the music follows how you fly.
// Notes come from Raag Bhupali (Sa Re Ga Pa Dha), which cannot sound wrong in any order.
const SA = 146.83, BHUP = [0, 2, 4, 7, 9], hz = n => SA * 2 ** ((BHUP[((n % 5) + 5) % 5] + 12 * Math.floor(n / 5)) / 12);

export class Score {
  constructor() { this.muted = false; this.lift = 0; this.step = 0; }
  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const x = this.ctx = new AC(); x.resume();
    this.out = x.createGain(); this.out.gain.value = this.muted ? 0 : .8;
    const comp = x.createDynamicsCompressor(); this.out.connect(comp).connect(x.destination);
    const ir = x.createBuffer(2, x.sampleRate * 3.2, x.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2.8; }
    this.verb = x.createConvolver(); this.verb.buffer = ir; const wet = x.createGain(); wet.gain.value = .55; this.verb.connect(wet).connect(this.out);
    this.noise = x.createBuffer(1, x.sampleRate * 2, x.sampleRate); const nd = this.noise.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;

    // wind
    const w = x.createBufferSource(); w.buffer = this.noise; w.loop = true; this.windF = x.createBiquadFilter(); this.windF.type = 'bandpass'; this.windF.frequency.value = 400; this.windF.Q.value = .6;
    this.windG = x.createGain(); this.windG.gain.value = .05; w.connect(this.windF).connect(this.windG).connect(this.out); w.start();

    // warm pad, opened up by progress
    this.padF = x.createBiquadFilter(); this.padF.type = 'lowpass'; this.padF.frequency.value = 380; const pg = x.createGain(); pg.gain.value = .05; this.padF.connect(pg); pg.connect(this.out); pg.connect(this.verb);
    this.pads = [0, 3, 5, 7].flatMap(n => [-5, 5].map(det => { const o = x.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(n); o.detune.value = det; o.connect(this.padF); o.start(); return o; }));
    this.next = x.currentTime + .1; this.beat = 0;
  }
  // call every frame
  tick(speed, lift) {
    if (!this.ctx) return; const x = this.ctx, t = x.currentTime; this.lift = lift;
    this.windF.frequency.setTargetAtTime(260 + speed * 22, t, .2); this.windG.gain.setTargetAtTime(.02 + speed * .0022, t, .3);
    this.padF.frequency.setTargetAtTime(380 + lift * 1900, t, .8);
    if (this.next < t - .5) this.next = t;
    while (this.next < t + .15) {
      const b = this.beat++, tan = [3, 5, 5, 0][b % 4];                       // tanpura: Pa Sa Sa low-Sa
      this.pluck(hz(tan - 5), this.next, .11);
      if (b % 16 === 0) { const ch = [[0, 3, 5, 7], [-2, 3, 4, 6], [1, 3, 6, 8], [0, 4, 5, 7]][(b / 16) % 4]; this.pads.forEach((o, i) => o.frequency.setTargetAtTime(hz(ch[i >> 1]), this.next, .5)); }
      if (lift > .25 && b % 2) this.bell(hz(5 + [0, 2, 3, 4, 7, 4, 3, 2][(b >> 1) % 8]), this.next, .035);
      this.next += .56;
    }
  }
  tone(type, f, t, g, len, dest) { const x = this.ctx, o = x.createOscillator(), a = x.createGain(); o.type = type; o.frequency.value = f; a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(g, t + .006); a.gain.exponentialRampToValueAtTime(.0001, t + len); o.connect(a); for (const d of dest) a.connect(d); o.start(t); o.stop(t + len + .05); }
  pluck(f, t, g) { for (let h = 1; h <= 5; h++) this.tone('sine', f * h * (1 + h * .0004), t + h * .012, g / h ** 1.1, 2.6 / h ** .4, [this.out, this.verb]); }
  bell(f, t, g) { for (const [r, a, l] of [[1, 1, 1.6], [2.76, .35, .7], [5.4, .14, .35]]) this.tone('sine', f * r, t, g * a, l, [this.out, this.verb]); }
  spark() { if (this.ctx) this.bell(hz(7 + [0, 1, 2, 3, 4, 5, 4, 3, 2, 3][this.step++ % 10]), this.ctx.currentTime, .1); }
  hush(t, from, to, g, len) { const x = this.ctx, n = x.createBufferSource(), f = x.createBiquadFilter(), a = x.createGain(); n.buffer = this.noise; f.type = 'lowpass'; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + len); a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(.0001, t + len); n.connect(f).connect(a); a.connect(this.out); a.connect(this.verb); n.start(t, Math.random()); n.stop(t + len); }
  gate(i) { if (!this.ctx) return; const t = this.ctx.currentTime; [0, 2, 3, 5, 7].forEach((n, k) => this.bell(hz(5 + n + (i % 3)), t + k * .07, .11)); this.hush(t, 3000, 200, .16, 1.1); this.tone('sine', 73.4, t, .4, 1.2, [this.out]); }
  tickTock() { if (this.ctx) { const t = this.ctx.currentTime; this.tone('sine', 1174, t, .08, .12, [this.out, this.verb]); this.tone('sine', 73.4, t, .35, .5, [this.out]); } }
  boom(g = .3) { if (this.ctx) { const t = this.ctx.currentTime; this.hush(t, 900, 60, g, 1.6); this.hush(t + .25, 9000, 3000, g * .12, 1.1); } }
  midnight() { if (!this.ctx) return; const t = this.ctx.currentTime; this.boom(.7); [0, 5, 8, 10, 12, 13, 15, 18, 20].forEach((n, k) => this.bell(hz(n), t + k * .1, .16)); this.tone('sine', 36.7, t, .7, 4, [this.out]); this.tone('sine', 73.4, t, .5, 4, [this.out]); }
  release() { if (this.ctx) { const t = this.ctx.currentTime; for (let k = 0; k < 14; k++) this.bell(hz(5 + k), t + k * .09, .08); } }
  mute(m) { this.muted = m; if (this.ctx) this.out.gain.setTargetAtTime(m ? 0 : .8, this.ctx.currentTime, .05); }
  sleep(s) { if (this.ctx) s ? this.ctx.suspend() : this.ctx.resume(); }
}
