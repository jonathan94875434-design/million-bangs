import * as THREE from 'three';
import { N_FLASH, N_PUFF } from './post.js';

// 火花、火光、紙屑、小煙、火焰、煙團。粒子的位置全部由顯示卡從「出生時間＋初速」算出來，CPU 只負責寫入新的一顆。
const PAPER = [[0.42, 0.03, 0.025], [0.30, 0.02, 0.018], [0.74, 0.66, 0.5], [0.62, 0.54, 0.38], [0.03, 0.055, 0.16], [0.40, 0.25, 0.11], [0.28, 0.16, 0.06], [0.06, 0.055, 0.05]];   // 碎紙：紅、白、藍、牛皮紙、焦掉的
export const STARS = [[1, 0.16, 0.08], [0.95, 0.88, 0.72], [0.16, 0.34, 1], [1, 0.62, 0.12], [0.3, 1, 0.28], [0.85, 0.22, 1]];
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), rnd = (a, b) => a + Math.random() * (b - a);
class Ring {
  constructor(n, names) { this.n = n; this.i = 0; this.from = -1; this.k = 0; this.g = new THREE.InstancedBufferGeometry(); this.g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)); this.g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3)); this.g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); this.g.setIndex([0, 1, 2, 0, 2, 3]); this.g.instanceCount = n; this.a = names.map((s) => { const b = new THREE.InstancedBufferAttribute(new Float32Array(n * 4).fill(s === 'aP' ? -1e4 : 0), 4); b.setUsage(THREE.DynamicDrawUsage); this.g.setAttribute(s, b); return b; }); }
  put(...v) { const o = this.i * 4; for (let j = 0; j < v.length; j++) this.a[(j / 4) | 0].array[o + (j & 3)] = v[j]; if (this.from < 0) this.from = this.i; this.k++; this.i = (this.i + 1) % this.n; }
  flush() { if (this.from < 0) return; for (const b of this.a) { b.clearUpdateRanges(); if (this.k >= this.n || this.from + this.k > this.n) b.addUpdateRange(0, this.n * 4); else b.addUpdateRange(this.from * 4, this.k * 4); b.needsUpdate = true; } this.from = -1; this.k = 0; }
}
const VS = `attribute vec4 aP, aV, aC, aM; uniform float uT; varying vec2 vQ; varying vec4 vC; varying vec3 vM;
void main() {
  float age = uT - aP.w, k = age / aV.w; if (k < 0. || k >= 1.) { gl_Position = vec4(2., 2., 2., 1.); return; }
  float dr = aM.z > 0. ? (1. - exp(-aM.z * age)) / aM.z : age; vec3 p = aP.xyz + aV.xyz * dr - vec3(0., .5 * aM.y * age * age, 0.); p.y = max(p.y, .015); vec4 q = viewMatrix * vec4(p, 1.); vec2 c = position.xy; float s = aC.w; vQ = uv * 2. - 1.; vM = vec3(aM.x, k, aM.w); vC = vec4(aC.rgb, 1.);
  if (aM.x > .5 && aM.x < 1.5) { vec3 v = (viewMatrix * vec4(aV.xyz * exp(-aM.z * age) - vec3(0., aM.y * age, 0.), 0.)).xyz; float l = length(v.xy); vec2 d = l > .01 ? v.xy / l : vec2(0., 1.); q.xy += d * c.y * (s * 1.6 + l * .022) + vec2(-d.y, d.x) * c.x * s; }
  else { float g = aM.x < .5 ? s * (.55 + .7 * k) : aM.x < 2.5 ? s * (.35 + 1.1 * k) : s * (.35 + 1.5 * sqrt(k)), a = aM.w * 6.283 + (aM.x > 2.5 ? k * .7 : 0.), cs = cos(a), sn = sin(a); q.xy += vec2(c.x * cs - c.y * sn, c.x * sn + c.y * cs) * g; }
  gl_Position = projectionMatrix * q;
}`;
const NOI = 'float h2(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); } float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1., 0.)), f.x), mix(h2(i + vec2(0., 1.)), h2(i + vec2(1., 1.)), f.x), f.y); }';
// 會發光的：0 = 爆開的火光、1 = 火花、2 = 火焰。火焰會擋住後面一點，疊再多層也看得出火舌，不會變成一團白
const FA = `varying vec2 vQ; varying vec4 vC; varying vec3 vM; uniform float uDim; ${NOI}
void main() { float k = vM.y, r = length(vQ), al = 0.; vec3 c;
  if (vM.x < .5) { float a = atan(vQ.y, vQ.x), sp = pow(abs(cos(a * 3. + vM.z * 40.)) * .55 + abs(cos(a * 5.5 + vM.z * 17.)) * .45, 3.); float core = smoothstep(.42, 0., r), ray = smoothstep(.25 + sp * .75, 0., r) * .8; c = (vec3(1., .93, .78) * core * core * 9. + vC.rgb * ray * 3.2) * (1. - k) * (1. - k) * uDim; }
  else if (vM.x < 1.5) { float w = smoothstep(1., .1, abs(vQ.x)) * smoothstep(1., .3, abs(vQ.y)); c = mix(vec3(1., .82, .5), vC.rgb, smoothstep(0., .35, k)) * w * 5. * (1. - k * k); al = min(.8, w * (1. - k * k)); }
  else { float n = n2(vQ * 2.4 + vec2(vM.z * 30., -k * 3.)) * .65 + n2(vQ * 5.5 + vec2(vM.z * 70., -k * 5.)) * .35, f = smoothstep(1., .1, r + (n - .5) * 1.1) ; vec3 col = mix(vec3(1., .60, .20) * 2.8, vec3(1., .25, .035) * 1.6, smoothstep(.05, .6, k + r * .3)); float q = f * (1. - k) * smoothstep(0., .08, k); c = col * q * min(vC.r, 2.); al = min(.66, q * .75 * vC.g); }
  gl_FragColor = vec4(c, al); }`;
// 小煙：半透明、灰白
const FS = `varying vec2 vQ; varying vec4 vC; varying vec3 vM; uniform vec3 uL; ${NOI}
void main() { float k = vM.y, r = length(vQ), n = n2(vQ * 2.1 + vM.z * 40.) * .6 + n2(vQ * 4.7 + vM.z * 90.) * .4, a = smoothstep(1., .15, r + (n - .45) * .9) * (1. - k) * (1. - k) * smoothstep(0., .06, k); gl_FragColor = vec4(uL * vC.rgb * (.75 + .5 * n + vQ.y * .12), a * .34); }`;

export class Fx {
  constructor(scene, world, post, parts = 1) {
    this.s = scene; this.w = world; this.post = post; this.t = 0; this.parts = parts; this.dim = 1; this.uT = { value: 0 }; this.uL = { value: new THREE.Color(0.62, 0.55, 0.48) }; this.uDim = { value: 1 };
    const o = { uniforms: { uT: this.uT, uDim: this.uDim, uL: this.uL }, vertexShader: VS, transparent: true, depthWrite: false };
    this.add = new Ring(9000, ['aP', 'aV', 'aC', 'aM']); const a = new THREE.Mesh(this.add.g, new THREE.ShaderMaterial({ ...o, fragmentShader: FA, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, toneMapped: false })); this.smk = new Ring(1100, ['aP', 'aV', 'aC', 'aM']); const b = new THREE.Mesh(this.smk.g, new THREE.ShaderMaterial({ ...o, fragmentShader: FS, toneMapped: false })); a.frustumCulled = b.frustumCulled = false; a.renderOrder = 6; b.renderOrder = 5; scene.add(b, a);
    this.conf = new Ring(Math.round(2600 + 15000 * parts), ['aP', 'aV', 'aC', 'aM']); const m = new THREE.MeshStandardMaterial({ roughness: 0.75, side: THREE.DoubleSide });       // aM = (落在多高的地方, 飄的亂數, 大小, 金紙)
    m.onBeforeCompile = (s) => { s.uniforms.uT = this.uT; s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
attribute vec4 aP, aV, aC, aM; uniform float uT; varying vec3 vPc;`).replace('#include <beginnormal_vertex>', `float age = max(0., uT - aP.w), kd = 2.6, vt = .9 + aM.y * .7, ex = 1. - exp(-kd * age), yy = aP.y + (aV.y + vt) / kd * ex - vt * age, gy = aM.x + .006 + aM.y * .012; float land = smoothstep(.0, .12, yy - gy), an = aM.y * 40. + age * (5. + aM.y * 9.) * land, tl = (sin(aM.y * 91.) * 1.2 + age * 6. * (aM.y - .3)) * land + (1. - land) * (1.42 + aM.y * .3);
  if (yy <= gy) an = aM.y * 40.; vec3 X = vec3(cos(an), 0., sin(an)), N0 = normalize(vec3(-sin(an) * cos(tl), sin(tl), cos(an) * cos(tl))), Y0 = cross(N0, X); vPc = aC.rgb; vec3 objectNormal = N0;`).replace('#include <begin_vertex>', `vec3 transformed = vec3(aP.x + aV.x * ex / kd + sin(age * 3. + aM.y * 50.) * .10 * land, max(yy, gy), aP.z + aV.z * ex / kd + cos(age * 2.6 + aM.y * 70.) * .10 * land) + (X * position.x * 1.5 + Y0 * position.y * (.6 + aM.y * .5)) * aM.z * step(0., uT - aP.w) * step(-900., aP.w);`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vPc;').replace('#include <map_fragment>', 'diffuseColor.rgb = vPc;'); };
    const c = new THREE.Mesh(this.conf.g, m); c.frustumCulled = false; c.receiveShadow = true; scene.add(c);
    this.land = new Float32Array(this.conf.n * 2).fill(1e6);
    this.fl = Array.from({ length: N_FLASH }, () => ({ x: 0, y: -5, z: 0, i: 0, k: 20, c: [1, 0.72, 0.4] })); this.puffs = []; this.ground = () => 0;
  }
  // 亮一下：找最暗的一盞燈來用
  light(x, y, z, i, k = 18, c = [1, 0.72, 0.4]) { let b = null, m = 1e9; for (const f of this.fl) { const d = (f.x - x) ** 2 + (f.y - y) ** 2 + (f.z - z) ** 2, s = d < 1.2 ? f.i - i * 2 : f.i; if (s < m) { m = s; b = f; } } if (b.i > i * 1.5 && m > 0) return; b.i = Math.max(i, b.i * 0.5); b.x = x; b.y = y; b.z = z; b.k = k; b.c = c; }
  spark(x, y, z, vx, vy, vz, s = 0.014, life = 0.5, c = [1, 0.45, 0.12]) { this.add.put(x, y, z, this.t, vx, vy, vz, life, c[0], c[1], c[2], s, 1, 9.8, 1.4, Math.random()); }
  flash(x, y, z, s, c = [1, 0.6, 0.25], life = 0.08) { this.add.put(x, y, z, this.t, 0, 0, 0, life, c[0], c[1], c[2], s, 0, 0, 0, Math.random()); }
  fire(x, y, z, vx, vy, vz, s, life, k = 1, ab = Math.min(1, k)) { this.add.put(x, y, z, this.t, vx, vy, vz, life, k, ab, k, s, 2, -1.6, 1.5, Math.random()); }
  smoke(x, y, z, s, life = 1.6, v = 0.6, k = 1, c = null, sx = 0, sz = 0) { this.smk.put(x, y, z, this.t, rnd(-0.3, 0.3) + sx, v, rnd(-0.3, 0.3) + sz, life, c ? c[0] * k : k, c ? c[1] * k : k, c ? c[2] * k : k, s, 3, -0.12, 0.8, Math.random()); }
  paper(x, y, z, n, v = 2.4) {
    n = n * this.parts; n = Math.floor(n) + (Math.random() < n % 1 ? 1 : 0);
    for (let i = 0; i < n; i++) { const a = rnd(0, 6.283), s = v * Math.sqrt(Math.random()), vx = Math.cos(a) * s, vz = Math.sin(a) * s, vy = rnd(0.3, 1.5) * v, X = x + vx / 2.6, Z = z + vz / 2.6 , ci = this.conf.i, c = PAPER[(Math.random() * PAPER.length) | 0]; this.conf.put(x, y, z, this.t, vx, vy, vz, 1, c[0], c[1], c[2], 1, this.ground(X, Z, y), Math.random(), rnd(0.02, 0.05), 0); this.land[ci * 2] = X; this.land[ci * 2 + 1] = Z; this.w.litter(X, Z, 3); }
  }
  // 下面的盒子沒了 → 停在上面的紙屑跟著掉下去
  settle(x, z, hx, hz, top) { const L = this.land, a = this.conf.a[3], A = a.array; let ch = false; for (let i = 0; i < this.conf.n; i++) if (Math.abs(L[i * 2] - x) < hx && Math.abs(L[i * 2 + 1] - z) < hz && A[i * 4] > top + 0.01) { A[i * 4] = top; ch = true; } if (ch) this.confAll = true; }
  puff(x, y, z, r, d, life = 7) { for (const p of this.puffs) if ((p.x - x) ** 2 + (p.y - y) ** 2 + (p.z - z) ** 2 < p.r * p.r * 0.35) { p.d = Math.min(3.2, p.d + d * 0.45); p.r = Math.min(4.5, p.r + r * 0.12); p.a = Math.min(p.a, p.life * 0.25); return; } if (this.puffs.length >= N_PUFF) { let m = 0; for (let i = 1; i < this.puffs.length; i++) if (this.puffs[i].a / this.puffs[i].life > this.puffs[m].a / this.puffs[m].life) m = i; this.puffs.splice(m, 1); } this.puffs.push({ x, y, z, r, d, a: 0, life }); }

  // 沙子揚起來
  dust(x, z, r, k = 1) { const n = Math.round(9 * r * (0.4 + this.parts * 0.6)); for (let i = 0; i < n; i++) { const a = rnd(0, 6.283), s = rnd(1.5, 4.2) * r; this.smoke(x + Math.cos(a) * r * 0.3, rnd(0.1, 0.5), z + Math.sin(a) * r * 0.3, rnd(0.8, 1.7) * r, rnd(1.4, 3), rnd(0.3, 1.1), k, [1.0, 0.70, 0.46], Math.cos(a) * s, Math.sin(a) * s); } }
  // 煙火：在空中開一朵。c = 顏色、kind 0 = 圓的、1 = 柳樹、2 = 環
  shell(x, y, z, c, r = 7, kind = 0) { this.flash(x, y, z, r * 0.5, c, 0.16); this.light(x, y - 2, z, 60, 3.2, c); const n = Math.round((kind === 2 ? 70 : 150) * (0.4 + this.parts * 0.6)), c2 = STARS[(Math.random() * STARS.length) | 0]; for (let i = 0; i < n; i++) { const u = rnd(-1, 1), a = rnd(0, 6.283), q = kind === 2 ? 0.12 * u : u, h = Math.sqrt(1 - q * q), s = r * (kind === 1 ? rnd(0.7, 1.3) : rnd(1.5, 1.75)), d = kind !== 1 && i % 4 === 0 ? c2 : c; this.add.put(x, y, z, this.t, Math.cos(a) * h * s, q * s + (kind === 1 ? 1.5 : 0.6), Math.sin(a) * h * s, kind === 1 ? rnd(1.6, 2.6) : rnd(0.9, 1.7), d[0], d[1], d[2], rnd(0.09, 0.17), 1, kind === 1 ? 3.2 : 1.8, 1.7, Math.random()); } const q = c.map((v) => 0.22 + v * 0.95); for (let i = 0; i < 20; i++) { const u = rnd(-1, 1), a = rnd(0, 6.283), h = Math.sqrt(1 - u * u), s = r * 0.42; this.smoke(x + Math.cos(a) * h * s * 0.4, y + u * s * 0.4, z + Math.sin(a) * h * s * 0.4, r * rnd(0.3, 0.5), rnd(1.8, 3), u * s, 1.3, q, Math.cos(a) * h * s, Math.sin(a) * h * s); } }
  // 大結局的蘑菇雲（一層一層往上翻）
  mushroom(x, z, k) { for (let i = 0; i < 26; i++) { const a = rnd(0, 6.283), up = Math.random(); this.fire(x + Math.cos(a) * rnd(0, 6) * (0.4 + up), rnd(0, 4) + up * 14 * k, z + Math.sin(a) * rnd(0, 6) * (0.4 + up), Math.cos(a) * rnd(1, 5), rnd(6, 15), Math.sin(a) * rnd(1, 5), rnd(4, 9) * (0.6 + k * 0.4), rnd(0.8, 1.9), 1.5); } for (let i = 0; i < 22; i++) { const a = rnd(0, 6.283), up = Math.random(); this.smoke(x + Math.cos(a) * rnd(1, 9), 2 + up * 22 * k, z + Math.sin(a) * rnd(1, 9), rnd(8, 15), rnd(3, 6), rnd(3, 8), 1, [0.62, 0.46, 0.36], Math.cos(a) * 3 * up, Math.sin(a) * 3 * up); } this.light(x, 14, z, 130, 1.6, [1, 0.55, 0.22]); }

  // 火從門口、屋頂的縫噴出來
  jet(x, y, z, vx, vy, vz, s = 2.4, n = 12) { for (let i = 0; i < n; i++) { const k = rnd(0.35, 1.1); this.fire(x + rnd(-0.6, 0.6), y + rnd(-0.5, 0.5), z, vx * k + rnd(-2, 2), vy * k + rnd(-1, 2), vz * k + rnd(-2, 2), rnd(0.6, 1.3) * s, rnd(0.35, 0.9), 1.3); } for (let i = 0; i < 4; i++) this.smoke(x, y + 0.5, z, rnd(1.4, 2.6) * s, rnd(1.6, 3), 2.2, 0.55, [0.8, 0.6, 0.46], vx * 0.6, vz * 0.6); this.light(x, y, z + vz * 0.12, 60, 7, [1, 0.5, 0.2]); }
  // 燒剩的骨架：一直有火和黑煙
  ember(dt, W2, D2) { if (Math.random() < dt * 46) { const x = rnd(-1, 1) * W2, z = rnd(-1, 1) * D2; this.fire(x, rnd(0.2, 2.5), z, rnd(-0.6, 0.6), rnd(2.5, 6), rnd(-0.6, 0.6), rnd(1.4, 3.4), rnd(0.6, 1.3), 1.2); } if (Math.random() < dt * 13) this.smoke(rnd(-0.8, 0.8) * W2, rnd(5, 13), rnd(-0.8, 0.8) * D2, rnd(5, 10), rnd(3.5, 6), rnd(4, 7), 0.26, null, 2.4, 0.4); if (Math.random() < dt * 2.4) this.light(rnd(-0.7, 0.7) * W2, 2.5, rnd(-0.5, 0.9) * D2, 34, 1.8, [1, 0.45, 0.16]); }

  // 一發響
  pop(x, y, z, k = 1) {
    this.flash(x, y, z, rnd(0.22, 0.42) * k); this.light(x, y, z, 7 * k, 26); const n = Math.round(3 * k * (0.5 + this.parts / 2)); for (let i = 0; i < n; i++) { const a = rnd(0, 6.283), e = rnd(-0.4, 1), s = rnd(2, 6.5); this.spark(x, y, z, Math.cos(a) * s, e * s * 0.8 + 1, Math.sin(a) * s, rnd(0.008, 0.016), rnd(0.18, 0.5)); }
    if (Math.random() < 0.65) this.smoke(x, y, z, rnd(0.28, 0.6) * k, rnd(1, 2)); this.paper(x, y, z, 1.5 * k, 2.2);
  }
  // 大爆炸：r = 半徑（公尺）
  blast(x, y, z, r) {
    this.flash(x, y, z, r * 0.95, [0.8, 0.30, 0.07], 0.12); this.flash(x, y, z, r * 0.42, [1, 0.62, 0.28], 0.07); this.light(x, y + 0.3, z, 12 * r, 11); if (r > 0.6) this.post.shock(x, y, z, r); this.puff(x, y + r * 0.2, z, r * 0.85, 1.25);
    const n = Math.round((10 + 10 * r) * (0.35 + this.parts * 0.65)); for (let i = 0; i < n; i++) { const a = rnd(0, 6.283), e = rnd(-0.2, 1), s = rnd(3, 10) * Math.sqrt(r); this.spark(x, y, z, Math.cos(a) * s * (1 - e * 0.4), e * s, Math.sin(a) * s * (1 - e * 0.4), rnd(0.012, 0.024), rnd(0.35, 1.1)); }
    for (let i = 0; i < 7 * r; i++) this.fire(x + rnd(-0.3, 0.3) * r, y + rnd(-0.1, 0.3) * r, z + rnd(-0.3, 0.3) * r, rnd(-1.6, 1.6) * r, rnd(0.4, 2.4) * r, rnd(-1.6, 1.6) * r, rnd(0.5, 1.1) * r, rnd(0.16, 0.4), 1.2);
    for (let i = 0; i < 3; i++) this.smoke(x + rnd(-0.3, 0.3), y + rnd(0, 0.4), z + rnd(-0.3, 0.3), rnd(0.9, 1.5) * r, rnd(1.2, 2.4), 0.8); this.paper(x, y + 0.15, z, 16 * r, 3.6 * Math.sqrt(r));
  }
  update(dt, amb) {
    this.t += dt; this.uT.value = this.t; this.uDim.value = this.dim; this.add.flush(); this.smk.flush(); this.conf.flush(); if (this.confAll) { this.confAll = false; const b = this.conf.a[3]; b.clearUpdateRanges(); b.addUpdateRange(0, this.conf.n * 4); b.needsUpdate = true; } if (amb) this.uL.value.copy(amb);
    const L = this.w.flash, U = this.post.vu; this.fl.forEach((f, i) => { f.i *= Math.exp(-dt * f.k); if (f.i < 0.02) f.i = 0; const l = L[i], v = f.i * this.dim; l.distance = f.i > 30 ? 60 : 16; l.intensity = v * 4.2; l.position.set(f.x, f.y, f.z); l.color.setRGB(...f.c); U.uFlash.value[i].set(f.x, f.y, f.z, v * 0.55); U.uFlashC.value[i].set(...f.c); });
    this.puffs = this.puffs.filter((p) => (p.a += dt) < p.life); this.puffs.forEach((p, i) => { const k = p.a / p.life; p.y += dt * 0.28 * (1 - k); U.uPuff.value[i].set(p.x, p.y, p.z, p.r * (0.75 + 0.9 * Math.sqrt(k))); U.uPd.value[i] = p.d * (1 - k) * (1 - k) * Math.min(1, p.a * 12); }); U.uNP.value = this.puffs.length;
  }
}

// 導爆索：一條橘色的線把箱子串起來，火花沿著它跑
export class Cords {
  constructor(scene, fx) { this.s = scene; this.fx = fx; this.m = new Map(); const c = document.createElement('canvas'); c.width = 32; c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#e2601a'; x.fillRect(0, 0, 32, 64); x.strokeStyle = '#2a1a10'; x.lineWidth = 5; for (let i = -2; i < 5; i++) { x.beginPath(); x.moveTo(0, i * 21); x.lineTo(32, i * 21 + 24); x.stroke(); } const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; this.mat = new THREE.MeshStandardMaterial({ map: t, roughness: 0.7, emissive: 0x5a1c04, emissiveIntensity: 0.8 }); }
  _geo(p) { const pts = []; for (let i = 0; i < p.length; i++) { pts.push(V(...p[i])); if (i < p.length - 1) { const a = V(...p[i]), b = V(...p[i + 1]), m = a.clone().lerp(b, 0.5); m.y += Math.max(0.02, a.distanceTo(b) * 0.10); pts.push(m); } } const cu = new THREE.CatmullRomCurve3(pts, false, 'centripetal'), g = new THREE.TubeGeometry(cu, Math.max(2, (p.length - 1) * 6), 0.012, 5); g.userData.cu = cu; { const n = p.length - 1, l = cu.getLengths(n * 8), t = l[l.length - 1] || 1; g.userData.L = Array.from({ length: n + 1 }, (_, i) => l[i * 8] / t); } const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setX(i, u.getX(i) * p.length * 6); return g; }
  // n = [[c, lv, x, y, z] 或 null …]
  set(id, n, lit = 0, a = 0, b = 0) { this.del(id); const p = n.map((q) => (q ? [q[2], q[3] + 0.015, q[4]] : null)), last = p.findLast((q) => q); if (!last) return; for (let i = 0, pr = p.find((q) => q); i < p.length; i++) { if (!p[i]) p[i] = pr; else pr = p[i]; } const o = { n, p, lit, a, b, ta: a, tb: b }; this.m.set(id, o); this._mesh(o); }
  _mesh(o) { if (o.g) { this.s.remove(o.x, o.y); o.g.dispose(); if (o.g2) o.g2.dispose(); } o.g = this._geo(o.p); o.x = new THREE.Mesh(o.g, this.mat); o.g2 = o.g.clone(); o.y = new THREE.Mesh(o.g2, this.mat); o.x.castShadow = o.y.castShadow = true; o.y.visible = false; this.s.add(o.x, o.y); }
  del(id) { const o = this.m.get(id); if (!o) return; this.s.remove(o.x, o.y); o.g.dispose(); o.g2.dispose(); this.m.delete(id); }
  light(id, at) { const o = this.m.get(id); if (o) { o.lit = 1; o.a = o.b = at; } }
  drop(id, i) { const o = this.m.get(id); if (o) o.n[i] = null; }
  // 柱子往下掉一格 → 上面的引線跟著往下
  fall(c, lv, dy) { for (const o of this.m.values()) { let ch = false; o.n.forEach((q, i) => { if (q && q[0] === c) { if (q[1] > lv) { q[1]--; q[3] -= dy; o.p[i] = [o.p[i][0], o.p[i][1] - dy, o.p[i][2]]; ch = true; } else if (q[1] === lv) o.n[i] = null; } }); if (ch && !o.lit) this._mesh(o); } }
  clear() { for (const id of [...this.m.keys()]) this.del(id); }
  // at(id) → [往左燒到第幾盒, 往右燒到第幾盒]（可以有小數）
  update(dt, prog) { for (const [id, o] of this.m) { if (!o.lit) continue; const s = prog(id, o); if (!s) continue; const seg = o.p.length - 1, tot = o.g.index.count, L = o.g.userData.L, at = (q) => { q = Math.min(seg, Math.max(0, q)); const i = Math.min(seg - 1, Math.floor(q)); return L[i] + (L[i + 1] - L[i]) * (q - i); }; o.x.geometry.setDrawRange(0, Math.floor((at(s[0]) * tot) / 30) * 30); o.y.visible = true; const f = Math.floor((at(s[1]) * tot) / 30) * 30; o.y.geometry.setDrawRange(f, Math.max(0, tot - f)); for (const [q, on] of [[s[0], s[0] > 0], [s[1], s[1] < seg]]) if (on) { const v = o.g.userData.cu.getPointAt(Math.min(1, at(q))); this.fx.flash(v.x, v.y, v.z, 0.16, [1, 0.7, 0.3], 0.05); this.fx.light(v.x, v.y + 0.1, v.z, 2.2, 20); for (let i = 0; i < 2; i++) this.fx.spark(v.x, v.y, v.z, rnd(-1.6, 1.6), rnd(0.4, 2.6), rnd(-1.6, 1.6), 0.008, 0.25); } } }
}
