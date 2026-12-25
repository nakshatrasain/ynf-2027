import * as THREE from 'three';

// One sky function lights the whole world: background, fog, cloud colour and the
// reflections in the gold all read from it, so everything shares one light source.
export const shared = {
  uTime: { value: 0 },
  uDawn: { value: 0 },                                   // 0 midnight, 1 first light
  uSun: { value: new THREE.Vector3(0, -0.1, -1).normalize() },
  uKite: { value: new THREE.Vector3() },                 // the kite is a small warm lamp
  uLamp: { value: new THREE.Vector3(0, 0, -100) },       // so is the next gate
  uLampOn: { value: 0 },
};

const c = hex => { const k = new THREE.Color(hex); return `vec3(${k.r.toFixed(4)},${k.g.toFixed(4)},${k.b.toFixed(4)})`; };

export const SKY = /* glsl */`
uniform float uTime, uDawn, uLampOn; uniform vec3 uSun, uKite, uLamp;
// midnight teal, blue hour, rose, first light
vec3 four(vec3 a, vec3 b, vec3 d, vec3 e, float t){ return t < .3 ? mix(a,b,t/.3) : t < .62 ? mix(b,d,(t-.3)/.32) : mix(d,e,(t-.62)/.38); }
vec3 tri(vec3 a, vec3 b, vec3 d, float t){ return t < .5 ? mix(a,b,t*2.) : mix(b,d,t*2.-1.); }
vec3 sky(vec3 d){
  float h = max(d.y, 0.);
  vec3 zen = four(${c('#03141f')}, ${c('#07203c')}, ${c('#12264a')}, ${c('#0a4a7c')}, uDawn);
  vec3 mid = four(${c('#0a3445')}, ${c('#1f4a70')}, ${c('#7d4767')}, ${c('#d58d97')}, uDawn);
  vec3 hor = four(${c('#1f6a72')}, ${c('#5b86a8')}, ${c('#f0805f')}, ${c('#ffc896')}, uDawn);
  vec3 col = mix(hor, mid, smoothstep(0., .2, h));
  col = mix(col, zen, smoothstep(.1, .31, h));
  float s = max(dot(normalize(d), uSun), 0.);
  float g = .12 + uDawn * .88;
  col += ${c('#ffb35c')} * (pow(s, 5.) * .22 + pow(s, 40.) * .5) * g * g;
  return col;
}
vec3 fogged(vec3 col, vec3 w, float k){
  vec3 v = w - cameraPosition; float d = length(v);
  float f = 1. - exp(-pow(d / (185. * k), 1.7));
  v /= d; v.y = max(v.y, .015);
  return mix(col, sky(v), f);
}
float lamp(vec3 w, vec3 p, float r){ vec3 v = w - p; return 1. / (1. + dot(v,v) / (r*r)); }
`;

export const NOISE = /* glsl */`
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
float billow(float n){ return pow(abs(n * 2. - 1.) + .0001, .72); }   // creased valleys, round tops
float cloudH(vec2 p){
  p.y -= uTime * .9;
  float a = vnoise(p * .018) * 9.;
  float b = billow(vnoise(p * .052 + 7.)) * 7.5;
  float d = billow(vnoise(p * .13 + 3.)) * 3.2;
  return a + b + d;
}`;

// Each material finishes its own colour and draws straight to the screen. There are no
// off-screen buffers on purpose: they are what makes phones and in-app browsers drop WebGL.
const FINISH = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}';
// Added light is mixed on screen, so it gets a gentler curve or it burns out to yellow.
const FINISH_LIGHT = '\n#include <tonemapping_fragment>\ngl_FragColor.rgb = pow(max(gl_FragColor.rgb, 0.), vec3(.8));\n}';
const mat = (o) => new THREE.ShaderMaterial({ ...o, uniforms: { ...shared, ...(o.uniforms || {}) },
  fragmentShader: o.fragmentShader.trimEnd().replace(/\}$/, o.blending === THREE.AdditiveBlending ? FINISH_LIGHT : FINISH) });

export const skyMaterial = () => mat({
  side: THREE.BackSide, depthWrite: false, depthTest: false,
  vertexShader: `varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position = p.xyww; }`,
  fragmentShader: SKY + NOISE + /* glsl */`
  varying vec3 vD;
  void main(){
    vec3 d = normalize(vD); vec3 col = sky(d);
    // stars, fading as the light comes up
    vec2 q = vec2(atan(d.x, -d.z), d.y) * 58.; vec2 id = floor(q); float r = hash(id);
    vec2 o = vec2(hash(id + 3.1), hash(id + 8.7)) * .7 + .15;
    float st = (1. - smoothstep(0., .11 * r + .001, length(fract(q) - o))) * step(.72, r);
    st *= .55 + .45 * sin(uTime * (1. + r * 3.) + r * 90.);
    float up = smoothstep(.04, .4, d.y);
    col += vec3(.9, .95, 1.) * st * up * mix(1.7, .35, uDawn);
    // slow high veils so the sky is never still
    float v = vnoise(vec2(d.x * 3. / (d.y + .25), 2. / (d.y + .25) + uTime * .03));
    v *= vnoise(vec2(d.x * 9. / (d.y + .25) + 4., 5. / (d.y + .25) - uTime * .02));
    col += four(${c('#1c7680')}, ${c('#3f7ba6')}, ${c('#c95f63')}, ${c('#ffb7a0')}, uDawn) * smoothstep(.22, .7, v) * smoothstep(.0, .25, d.y) * mix(.6, .3, uDawn);
    // the sun itself
    float s = dot(d, uSun);
    col += ${c('#ffe2a0')} * smoothstep(.9972, .9984, s) * 2.2 * smoothstep(.45, .8, uDawn) * .5;
    gl_FragColor = vec4(col, 1.);
  }`,
});

export const cloudMaterial = () => mat({
  uniforms: { uOff: { value: new THREE.Vector2() } },
  vertexShader: SKY + NOISE + /* glsl */`
  uniform vec2 uOff; varying vec3 vW; varying vec3 vN; varying float vH;
  void main(){
    vec3 p = position; p.xz += uOff; float e = 1.6;
    float h = cloudH(p.xz), hx = cloudH(p.xz + vec2(e,0)), hz = cloudH(p.xz + vec2(0,e));
    vN = normalize(vec3(h - hx, e, h - hz)); vH = h; p.y += h; vW = p;
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
  }`,
  fragmentShader: SKY + NOISE + /* glsl */`
  varying vec3 vW; varying vec3 vN; varying float vH;
  void main(){
    vec3 n = normalize(vN);
    vec2 q = vW.xz - vec2(0., uTime * .9); float puff = vnoise(q * .34) * .65 + vnoise(q * .9) * .35;
    n = normalize(n + vec3(vnoise(q * .5 + 9.) - .5, 0., vnoise(q * .5 + 31.) - .5) * .38);
    vec3 L = normalize(uSun + vec3(.25, .42, 0.));
    float lit = clamp(dot(n, L) * .6 + .45, 0., 1.);
    float crest = smoothstep(5., 14., vH + puff * 4.);
    vec3 shade = four(${c('#04202c')}, ${c('#12304c')}, ${c('#3c3459')}, ${c('#6d88a6')}, uDawn);
    vec3 light = four(${c('#2c7a86')}, ${c('#7aa3c6')}, ${c('#f59a80')}, ${c('#fff0dd')}, uDawn);
    vec3 col = mix(shade, light, lit * (.35 + .65 * crest));
    float rim = pow(clamp(1. - dot(n, normalize(cameraPosition - vW)), 0., 1.), 3.);
    col += light * rim * .22;
    col += ${c('#ff9a3c')} * lamp(vW, uKite, 6.) * .75;
    col += ${c('#ff8a4a')} * lamp(vW, uLamp, 11.) * uLampOn * .6;
    gl_FragColor = vec4(fogged(col, vW, 1.), 1.);
  }`,
});

// Stone, gold trim and lit windows, all from vertex attributes.
export const stoneMaterial = (o = {}) => mat({
  uniforms: { uLit: { value: o.lit ?? .5 }, uGold: { value: o.gold ?? 0 }, uFog: { value: o.fog ?? 1 } },
  vertexShader: /* glsl */`
  attribute vec3 aColor; attribute float aGlow;
  varying vec3 vW, vN, vC; varying float vG;
  void main(){
    vec4 p = vec4(position, 1.); vec3 n = normal;
    #ifdef USE_INSTANCING
      p = instanceMatrix * p; n = mat3(instanceMatrix) * n;
    #endif
    vec4 w = modelMatrix * p; vW = w.xyz; vN = mat3(modelMatrix) * n; vC = aColor; vG = aGlow;
    gl_Position = projectionMatrix * viewMatrix * w;
  }`,
  fragmentShader: SKY + /* glsl */`
  vec3 env0(vec3 r){ return sky(normalize(vec3(r.x, abs(r.y), r.z))); }
  uniform float uLit, uGold, uFog; varying vec3 vW, vN, vC; varying float vG;
  void main(){
    vec3 n = normalize(vN), v = normalize(vW - cameraPosition);
    vec3 fill = four(${c('#3f8b96')}, ${c('#6d94b4')}, ${c('#a98a98')}, ${c('#dcd2cc')}, uDawn);
    vec3 sun = ${c('#ffc27a')} * uDawn * 1.6;
    vec3 col = vC * (fill * (.34 + .3 * max(n.y, 0.) + .26 * max(n.z, 0.)) + sun * max(dot(n, normalize(uSun + vec3(.3,.35,0.))), 0.));
    col += vC * ${c('#ffa24a')} * (lamp(vW, uKite, 5.) * 1.8 + lamp(vW, uLamp, 8.) * uLampOn * min(uLit, 1.) * .8);
    float rim = pow(clamp(1. - dot(n, -v), 0., 1.), 3.5);
    col += sky(vec3(uSun.x, .05, uSun.z)) * rim * .55;
    if (uGold > 0.) {
      // polished metal: long diagonal reflections keep the flat faces alive
      float hp = vW.x * .1 + vW.y * .16; vec3 hn = normalize(n + vec3(0., sin(hp) * .16 + sin(hp * 2.3 + 1.) * .07, 0.));
      vec3 r = reflect(v, hn); float up = r.y * .5 + .5;
      vec3 deep = ${c('#c9741a')}, warm = ${c('#ffb637')}, pale = ${c('#fff0b8')};
      vec3 g = mix(deep, warm, smoothstep(.3, .62, up)); g = mix(g, pale, smoothstep(.62, .82, up) * .7);
      g *= .62 + uDawn * .5; g += env0(r) * .18;
      float sweep = fract((vW.x + vW.y * .5) * .009 - uTime * .16); g += pale * (1. - smoothstep(0., .06, abs(sweep - .5))) * .8;
      g += warm * pow(max(1. - abs(n.z), 0.), 1.5) * .7 + warm * lamp(vW, uKite, 9.) * 1.1;
      col = mix(col, g, uGold);
    }
    col = mix(col, vC * (.35 + uLit * 2.6), vG);
    gl_FragColor = vec4(fogged(col, vW, uFog), 1.);
  }`,
});

// The sheet of light hanging inside a gate.
export const veilMaterial = () => mat({
  uniforms: { uOpen: { value: 0 }, uPower: { value: 1 } },
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  vertexShader: `varying vec3 vP, vW; void main(){ vP = position; vec4 w = modelMatrix * vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: SKY + NOISE + /* glsl */`
  uniform float uOpen, uPower; varying vec3 vP, vW;
  void main(){
    float r = length(vP.xy * vec2(1., .72));
    float w = .5 + .25 * sin(vP.x * 1.7 + sin(vP.y * .5 - uTime * 1.3) * 1.4) + .25 * sin(vP.y * .8 - uTime * 1.9 + vP.x);
    float k = (r - uOpen * 9.) * .8, ring = exp(-k * k) * step(.001, uOpen) * (1. - uOpen) * 3.;
    float a = (.05 + w * w * .2 + smoothstep(3., 6., abs(vP.x) + max(vP.y - 1.5, 0.) * .5) * .16) * (1. - uOpen) + ring;
    float dist = distance(vW, cameraPosition), far = exp(-dist / 170.) * smoothstep(5., 20., dist);   // melts away before the camera reaches it
    gl_FragColor = vec4(mix(${c('#ff9d4d')}, ${c('#ffe3a6')}, w + ring) * a * uPower * far, 1.);
  }`,
});

// Soft halo of lamplight around a gate.
export const haloMaterial = () => mat({
  uniforms: { uLit: { value: .4 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  vertexShader: `varying vec2 vP; varying float vD; void main(){ vP = position.xy; vec4 m = modelViewMatrix * vec4(position, 1.); vD = -m.z; gl_Position = projectionMatrix * m; }`,
  fragmentShader: `uniform float uLit; varying vec2 vP; varying float vD; void main(){
    vec2 q = vec2(max(abs(vP.x) - 6., 0.), max(abs(vP.y) - 9., 0.)); float g = exp(-length(q) * .3) * (1. - smoothstep(12., 24., length(q)));
    gl_FragColor = vec4(${c('#ff9a45')} * g * .32 * min(uLit, 1.3) * exp(-vD / 150.) * smoothstep(6., 30., vD), 1.); }`,
});

// Paper kites. The tail waves in the vertex shader, sunlight glows through the paper.
export const kiteMaterial = (map) => mat({
  uniforms: { uMap: { value: map || null }, uUseMap: { value: map ? 1 : 0 }, uGlow: { value: map ? 1 : 0 } },
  side: THREE.DoubleSide,
  vertexShader: /* glsl */`
  attribute vec3 aTail; varying vec2 vUv; varying vec3 vC, vW, vN; varying float vT; uniform float uTime;
  void main(){
    vec3 p = position; vec3 col = vec3(1.); float ph = 0.;
    #ifdef USE_INSTANCING_COLOR
      col = instanceColor;
    #endif
    #ifdef USE_INSTANCING
      ph = instanceMatrix[3].x * .7 + instanceMatrix[3].y;
    #endif
    float t = aTail.x;
    p.x += sin(uTime * 5. - t * 7. + ph) * t * .42; p.z += cos(uTime * 4. - t * 6. + ph) * t * .5;
    p.z -= (1. - t) * step(t, .001) * .16 * sin(uTime * 7. + p.x * 2. + ph) * abs(p.x);
    vec4 w = vec4(p, 1.);
    #ifdef USE_INSTANCING
      w = instanceMatrix * w;
    #endif
    w = modelMatrix * w; vW = w.xyz; vUv = uv; vC = col; vT = t; vN = normal;
    gl_Position = projectionMatrix * viewMatrix * w;
  }`,
  fragmentShader: SKY + /* glsl */`
  uniform sampler2D uMap; uniform float uUseMap, uGlow; varying vec2 vUv; varying vec3 vC, vW; varying float vT;
  void main(){
    vec3 base = vC;
    if (vT <= 0.) {
      vec2 q = vUv - .5; float dia = abs(q.x) + abs(q.y);
      base = mix(base, base * .62 + vec3(.2, .13, .05), step(0., q.x * q.y));
      base = mix(base, vec3(1., .93, .8), (1. - smoothstep(0., .012, abs(dia - .3))));
      base = mix(base, vec3(.12, .06, .04), (1. - smoothstep(.004, .012, min(abs(q.x), abs(q.y)))) * .7);
      if (uUseMap > .5) base = texture2D(uMap, vUv).rgb;
    }
    else if (uUseMap > .5) base = mix(${c('#ff5a36')}, ${c('#ffd06a')}, step(.5, fract(vT * 8.)));
    vec3 light = tri(${c('#5fa3ab')}, ${c('#d8a596')}, ${c('#ffe0b8')}, uDawn);
    vec3 col = base * (light * .75 + .12 + uGlow * .22) + base * ${c('#ffb35c')} * uDawn * .35;
    gl_FragColor = vec4(fogged(col, vW, 1.3), 1.);
  }`,
});

export const ribbonMaterial = () => mat({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  vertexShader: `varying vec2 vUv; varying float vN; void main(){ vUv = uv; vN = smoothstep(3., 9., -(viewMatrix * vec4(position,1.)).z); gl_Position = projectionMatrix * viewMatrix * vec4(position,1.); }`,
  fragmentShader: `varying vec2 vUv; varying float vN; void main(){ float e = 1. - abs(vUv.y*2.-1.); float a = pow(clamp(1.-vUv.x, 0., 1.), 1.6) * e;
    gl_FragColor = vec4(mix(${c('#ff6a3c')}, ${c('#ffd98a')}, clamp(1.-vUv.x, 0., 1.)) * a * vN * 1.1, 1.); }`,
});

// Soft round sprites. Used for sparks to collect, drifting dust and the name in the sky.
const SPRITE = `float r = length(gl_PointCoord - .5) * 2.; if (r > 1.) discard; float a = pow(1. - r, 2.2) + (1. - smoothstep(.1, .32, r)) * .9;`;

export const sparkMaterial = () => mat({
  uniforms: { uPx: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  vertexShader: `attribute float aOn; attribute float aSeed; uniform float uTime, uPx; varying float vA;
  void main(){ vec3 p = position; p.y += sin(uTime * 2. + aSeed * 40.) * .18; vec4 m = viewMatrix * vec4(p,1.);
    float d = -m.z; vA = aOn * smoothstep(4., 9., d) * exp(-d / 120.);
    gl_PointSize = aOn * uPx * (1. + .25 * sin(uTime * 6. + aSeed * 60.)) * 900. / max(d, 1.); gl_Position = projectionMatrix * m; }`,
  fragmentShader: `varying float vA; void main(){ ${SPRITE} gl_FragColor = vec4(${c('#ffc56b')} * a * vA * 1.7, 1.); }`,
});

export const dustMaterial = () => mat({
  uniforms: { uPx: { value: 1 }, uSpeed: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  vertexShader: `attribute float aSeed; uniform float uTime, uPx, uDawn; varying float vA;
  void main(){ vec3 b = vec3(60., 34., 90.); vec3 p = position * b; p += vec3(sin(uTime * .4 + aSeed * 30.), cos(uTime * .5 + aSeed * 50.), 0.) * 1.5;
    p = mod(p - cameraPosition + b * .5, b) - b * .5 + cameraPosition; vec4 m = viewMatrix * vec4(p, 1.); float d = -m.z;
    vA = smoothstep(1., 8., d) * (1. - smoothstep(20., 45., d)) * (.35 + .65 * aSeed);
    gl_PointSize = uPx * (90. + 120. * aSeed) / max(d, 1.); gl_Position = projectionMatrix * m; }`,
  fragmentShader: `varying float vA; void main(){ ${SPRITE} gl_FragColor = vec4(${c('#ffd9a0')} * a * vA * .5, 1.); }`,
});

export const nameMaterial = () => mat({
  uniforms: { uPx: { value: 1 }, uForm: { value: 0 }, uSize: { value: 1 } }, transparent: true, depthWrite: false, depthTest: false,
  vertexShader: `attribute vec3 aFrom; attribute float aSeed; uniform float uTime, uPx, uForm, uSize; varying float vA;
  void main(){ float t = clamp(uForm * 1.7 - aSeed * .7, 0., 1.); t = 1. - pow(1. - t, 3.);
    vec3 a = aFrom; float s = (1. - t); a.xz = mat2(cos(s*2.), sin(s*2.), -sin(s*2.), cos(s*2.)) * a.xz;
    vec3 p = mix(a, position, t); p += vec3(sin(uTime * 1.3 + aSeed * 90.), cos(uTime * 1.1 + aSeed * 70.), 0.) * .035;
    vec4 m = modelViewMatrix * vec4(p, 1.); vA = smoothstep(0., .12, uForm) * (.72 + .28 * sin(uTime * 3. + aSeed * 120.));
    gl_PointSize = uPx * uSize * (.75 + aSeed * .6) / max(-m.z, 1.); gl_Position = projectionMatrix * m; }`,
  fragmentShader: `varying float vA; void main(){ ${SPRITE} gl_FragColor = vec4(${c('#fffaf0')} * 1.15, min(a * 1.3, 1.) * vA); }`,
});

export const BURSTS = 14;
export const burstMaterial = () => mat({
  uniforms: {
    uPx: { value: 1 },
    uAt: { value: Array.from({ length: BURSTS }, () => new THREE.Vector4(0, 0, 0, -99)) },   // xyz, start time
    uCol: { value: Array.from({ length: BURSTS }, () => new THREE.Vector4(1, 1, 1, 10)) },   // rgb, radius
  },
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  vertexShader: `attribute float aSeed; attribute float aId; uniform float uTime, uPx; uniform vec4 uAt[${BURSTS}]; uniform vec4 uCol[${BURSTS}];
  varying vec3 vC;
  void main(){ int i = int(aId + .5); vec4 at = uAt[i], co = uCol[i]; float t = uTime - at.w, life = 1.6 + aSeed * 1.1; float k = clamp(t / life, 0., 1.);
    vec3 p = at.xyz + position * co.w * (1. - pow(1. - k, 3.5)) * (.75 + aSeed * .35); p.y -= k * k * co.w * .32;
    float a = step(0., t) * (1. - k) * (.6 + .4 * sin(t * 24. + aSeed * 80.)); vC = mix(vec3(1., .95, .82), co.rgb, smoothstep(0., .3, k)) * a * 2.;
    vec4 m = viewMatrix * vec4(p, 1.); vC *= smoothstep(9., 26., -m.z); gl_PointSize = step(9., -m.z) * step(.004, a) * smoothstep(0., .07, k) * uPx * (12. + co.w * 1.1) * 26. / max(-m.z, 1.); gl_Position = projectionMatrix * m; }`,
  fragmentShader: `varying vec3 vC; void main(){ ${SPRITE} gl_FragColor = vec4(vC * a, 1.); }`,
});
