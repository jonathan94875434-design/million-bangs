import * as THREE from 'three';
import { NX, NZ, NI, LV, CX, CZ, BH, cellX, cellZ, inZone } from './data.js';
import { BOX, boxCanvas } from './tex.js';

// 貨堆：一萬箱只畫看得到的那幾千箱（最上面、側面露出來的），一次畫完。箱子的位置全部從「每一柱幾箱」算出來，kind 記每一箱是什麼貨。
const BW = 0.6, BHH = 0.392, BD = 0.5, MAX = 10400;
const hash = (a, b) => { let h = Math.imul(a + 11, 73856093) ^ Math.imul(b + 7, 19349663); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

export function boxGeo() {
  const g = new THREE.BoxGeometry(BW, BHH, BD), u = g.attributes.uv, f = [['s', 0], ['s', 1], ['t', 2], ['t', 3], ['f', 4], ['f', 5]];
  for (const [k, i] of f) for (let j = 0; j < 4; j++) { const v = i * 4 + j; u.setXY(v, (BOX[k][0] + u.getX(v) * (BOX[k][1] - 2) + 1) / BOX.W, u.getY(v)); } return g;
}
// 箱子的材質。aB = (哪一種箱子, 燒了多少 0..1, 縫隙多暗, 亂數)
export function boxMat(tex) {
  const [c, b] = boxCanvas(), m = new THREE.MeshStandardMaterial({ map: tex.canvas(c), normalMap: tex.bump(b, 1.6), roughness: 0.62, metalness: 0 });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aB; varying vec4 vB; varying vec3 vLp;').replace('#include <uv_vertex>', `#include <uv_vertex>\nvB = aB; vLp = position; { float q = 1. - (aB.x + 1. - clamp(uv.y, .002, .998)) / ${BOX.n.toFixed(1)}; vMapUv.y = q; vNormalMapUv.y = q; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec4 vB; varying vec3 vLp; float emb;
float bh(vec3 p) { p = fract(p * .1031 + .13); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float bn(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(mix(bh(i), bh(i + vec3(1., 0., 0.)), f.x), mix(bh(i + vec3(0., 1., 0.)), bh(i + vec3(1., 1., 0.)), f.x), f.y), mix(mix(bh(i + vec3(0., 0., 1.)), bh(i + vec3(1., 0., 1.)), f.x), mix(bh(i + vec3(0., 1., 1.)), bh(i + vec3(1., 1., 1.)), f.x), f.y), f.z); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
  { vec3 e = vec3(${BW / 2}, ${BHH / 2}, ${BD / 2}) - abs(vLp); float ed = max(min(e.x, e.y), min(max(e.x, e.y), e.z)); float n = bn(vLp * 60. + vB.w * 90.), n2 = bn(vLp * 13. + vB.w * 50.);
    diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.42, .30, .19), vec3(1., .74, .28), step(5.5, vB.x)) * (.7 + .5 * n), smoothstep(.013, .003, ed - .006 * n2) * .75 * n);        // 邊角磨到露出紙板
    diffuseColor.rgb *= (.80 + .34 * n2) * (.84 + .3 * vB.w); diffuseColor.rgb *= vB.z;
    float b = vB.y * 1.35, q = n2 * .75 + n * .25 + (vLp.y / ${BHH} + .5) * .25; emb = 0.; if (vB.y > 0.) { float ch = smoothstep(q - .02, q + .10, b); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.018, .014, .012) * (.6 + n), ch); emb = (smoothstep(q - .05, q + .02, b) - smoothstep(q + .02, q + .14, b)) * (.6 + .8 * n); } }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nif (vB.x > 5.5) roughnessFactor = .24; else if (vB.x > 4.5) roughnessFactor = .38; else if (vB.x > 3.5) roughnessFactor = .85;').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nif (vB.x > 5.5) metalnessFactor = .85 * (1. - step(.3, vB.y));')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(5.5, 1.25, .18) * emb; if (vB.x > 5.5) totalEmissiveRadiance += vec3(.30, .19, .04) * (1. - vB.y);');
  }; return m;
}
export const loadKind = (i) => [0, 1, 0, 2, 0, 0, 4, 3][i % 8];                         // 選單和朋友車上不知道是什麼貨時隨便挑

export class Pile {
  constructor(scene, tex) {
    this.count = new Uint8Array(NX * NZ); this.kind = new Uint8Array(NX * NZ * LV); this.geo = boxGeo(); this.aB = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); this.aB.setUsage(THREE.DynamicDrawUsage); this.geo.setAttribute('aB', this.aB); this.mat = boxMat(tex);
    const m = this.mesh = new THREE.InstancedMesh(this.geo, this.mat, MAX); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.count = 0; scene.add(m); this.dirty = true; this.drops = new Map(); this.burn = new Map(); this.solidH = null;
    // 目前瞄準的那一盒：一圈亮框
    const e = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(BW + 0.012, BHH + 0.012, BD + 0.012)), new THREE.LineBasicMaterial({ color: new THREE.Color(3.2, 2.2, 0.9), transparent: true, opacity: 0.9 })); e.visible = false; scene.add(e); this.sel = e;
  }
  set(c, n, k = -1) { if (k >= 0) this.kind[c * LV + n - 1] = k; if (this.count[c] === n) return; this.count[c] = n; this.dirty = true; }
  load(u8, k) { this.count.set(u8); if (k) this.kind.set(k); this.drops.clear(); this.dirty = true; }
  k(c, lv) { return this.kind[c * LV + lv]; }
  // 第 lv 盒沒了，上面的往下掉一格
  remove(c, lv, n) { for (let l = lv; l < n; l++) this.kind[c * LV + l] = this.kind[c * LV + l + 1]; this.count[c] = n; this.dirty = true; if (lv < n) { const d = this.drops.get(c) || []; for (const q of d) if (q.lv > lv) q.lv--; d.push({ lv, y: BH, v: 0 }); this.drops.set(c, d); } }
  top(c) { return Math.max(this.count[c] * BH, this.solidH ? this.solidH[c] : 0); }
  drop(c, lv) { const d = this.drops.get(c); let y = 0; if (d) for (const q of d) if (lv >= q.lv) y += q.y; return y; }
  update(dt) {
    if (this.drops.size) { this.dirty = true; for (const [c, d] of this.drops) { for (const q of d) { q.v += 14 * dt; q.y -= q.v * dt; } const k = d.filter((q) => q.y > 0); if (k.length) this.drops.set(c, k); else this.drops.delete(c); } }
    if (this.burn.size) this.dirty = true; if (!this.dirty) return; this.dirty = false;
    const M = this.mesh.instanceMatrix.array, B = this.aB.array, C = this.count; let n = 0; const at = (i, k) => (i < 0 || k < 0 || i >= NX || k >= NZ ? 0 : C[k * NX + i]);
    for (let k = 0; k < NZ; k++) for (let i = 0; i < NX; i++) {
      const c = k * NX + i, h = C[c]; if (!h) continue; const a = at(i - 1, k), b = at(i + 1, k), d = at(i, k - 1), e = at(i, k + 1), a2 = at(i - 1, k + 1), b2 = at(i + 1, k + 1), lo = Math.min(a, b, d, e, h - 1), dr = this.drops.has(c), sh = inZone(c) ? 0.5 : 1;
      for (let lv = lo; lv < h && n < MAX; lv++, n++) {
        const r = hash(c, lv), r2 = hash(c + 999, lv), bu = this.burn.size ? this.burn.get(c * 32 + lv) : undefined; let yaw = (r - 0.5) * 0.05 * (lv === h - 1 ? 2.2 : 1), x = cellX(i) + (r2 - 0.5) * 0.012, y = lv * BH + BHH / 2 + (dr ? this.drop(c, lv) : 0), z = cellZ(k) + (r - 0.5) * 0.012 * sh; if (bu > 0) { x += (Math.random() - 0.5) * 0.012; y += Math.random() * 0.008; yaw += (Math.random() - 0.5) * 0.02; }
        const o = n * 16, cs = Math.cos(yaw), sn = Math.sin(yaw); M[o] = cs; M[o + 1] = 0; M[o + 2] = -sn; M[o + 3] = 0; M[o + 4] = 0; M[o + 5] = 1; M[o + 6] = 0; M[o + 7] = 0; M[o + 8] = sn; M[o + 9] = 0; M[o + 10] = cs; M[o + 11] = 0; M[o + 12] = x; M[o + 13] = y; M[o + 14] = z; M[o + 15] = 1;
        const oc = Math.min(1, Math.max(0, (a - lv) / 3)) + Math.min(1, Math.max(0, (b - lv) / 3)) + Math.min(1, Math.max(0, (e - lv) / 3)) * 1.4 + Math.min(1, Math.max(0, (a2 - lv) / 3)) * 0.6 + Math.min(1, Math.max(0, (b2 - lv) / 3)) * 0.6, q = n * 4; B[q] = this.kind[c * LV + lv]; B[q + 1] = bu || 0; B[q + 2] = 1 - Math.min(0.6, oc * 0.15); B[q + 3] = r2;
      }
    }
    this.mesh.count = n; this.mesh.instanceMatrix.clearUpdateRanges(); this.mesh.instanceMatrix.addUpdateRange(0, n * 16); this.mesh.instanceMatrix.needsUpdate = true; this.aB.clearUpdateRanges(); this.aB.addUpdateRange(0, n * 4); this.aB.needsUpdate = true;
  }
  // 視線打到哪一盒（或地板、櫃台）。回傳 { c, lv, x, y, z, d, box }
  ray(o, d, max) {
    let i = Math.floor(o.x / CX + NX / 2), k = Math.floor(o.z / CZ + NI / 2), t = 0; const si = d.x > 0 ? 1 : -1, sk = d.z > 0 ? 1 : -1, tx = Math.abs(d.x) > 1e-9 ? CX / Math.abs(d.x) : 1e9, tz = Math.abs(d.z) > 1e-9 ? CZ / Math.abs(d.z) : 1e9; let nx = Math.abs(d.x) > 1e-9 ? (((d.x > 0 ? i + 1 : i) - NX / 2) * CX - o.x) / d.x : 1e9, nz = Math.abs(d.z) > 1e-9 ? (((d.z > 0 ? k + 1 : k) - NI / 2) * CZ - o.z) / d.z : 1e9;
    for (let g = 0; g < 300 && t <= max; g++) {
      const e = Math.min(nx, nz, max); if (i >= 0 && k >= 0 && i < NX && k < NZ) { const c = k * NX + i, h = this.top(c), y0 = o.y + d.y * t, y1 = o.y + d.y * e; if (h > 0 && Math.min(y0, y1) < h) { let q = t; if (y0 > h) q = (h - o.y) / d.y; const y = o.y + d.y * q, n = this.count[c], box = y < n * BH + 1e-3 && n > 0; if (y > -0.01) return { c, lv: box ? Math.min(n - 1, Math.max(0, Math.floor(y / BH - (y0 > h ? 1e-4 : 0)))) : -1, x: o.x + d.x * q, y, z: o.z + d.z * q, d: q, box, top: y0 > h }; } if (y1 <= 0) { const q = -o.y / d.y; return { c, lv: -1, x: o.x + d.x * q, y: 0, z: o.z + d.z * q, d: q, box: false, top: true }; } }
      if (nx < nz) { t = nx; nx += tx; i += si; } else { t = nz; nz += tz; k += sk; }
    } return null;
  }
  mark(c, lv, on) { const e = this.sel; if (!on || c < 0) { e.visible = false; return; } e.visible = true; e.position.set(cellX(c % NX), lv * BH + BHH / 2, cellZ((c / NX) | 0)); }
}
