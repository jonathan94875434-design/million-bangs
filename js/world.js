import * as THREE from 'three';
import { NX, NZ, CX, CZ, W, D, H, ZONE, SHOP, FANS, cellX, cellZ, cellOf } from './data.js';
import { cv, signCanvas, paperCanvas } from './tex.js';
import { N_LAMP, N_FLASH } from './post.js';

// 倉庫本身：地板、牆、屋頂、窗戶、吊燈、鐵捲門、電子看板、採購櫃台、排風扇、雜物。鞭炮山在 pile.js。
const HX = W / 2, HZ = D / 2, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// 把一堆方塊、圓柱併成一個模型，貼圖座標用公尺算（貼圖才不會被拉長）
export class Geo {
  constructor(s = 0.5) { this.p = []; this.n = []; this.u = []; this.s = s; }
  quad(a, b, c, d, n, uw, uh, u0 = 0, v0 = 0) { const s = this.s; for (const [q, u, v] of [[a, 0, 0], [b, uw, 0], [c, uw, uh], [a, 0, 0], [c, uw, uh], [d, 0, uh]]) { this.p.push(q.x, q.y, q.z); this.n.push(n.x, n.y, n.z); this.u.push((u + u0) * s, (v + v0) * s); } }
  // 中心、大小、（可以斜著放）
  box(x, y, z, w, h, d, q = null) {
    const o = V(x, y, z), t = (a, b, c) => { const v = V(a * w / 2, b * h / 2, c * d / 2); if (q) v.applyQuaternion(q); return v.add(o); }, N = (a, b, c) => { const v = V(a, b, c); return q ? v.applyQuaternion(q) : v; };
    const f = (a, b, c, d2, n, uw, uh, u0, v0) => this.quad(t(...a), t(...b), t(...c), t(...d2), N(...n), uw, uh, u0, v0);
    f([-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1], [0, 0, 1], w, h, x - w / 2, y - h / 2); f([1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1], [0, 0, -1], w, h, -x - w / 2, y - h / 2);
    f([1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1], [1, 0, 0], d, h, -z - d / 2, y - h / 2); f([-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1], [-1, 0, 0], d, h, z - d / 2, y - h / 2);
    f([-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1], [0, 1, 0], w, d, x - w / 2, -z - d / 2); f([-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1], [0, -1, 0], w, d, x - w / 2, z - d / 2); return this;
  }
  beam(a, b, w, h = w) { const d = V().subVectors(b, a), l = d.length(), q = new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), d.normalize()); return this.box((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, w, h, l, q); }
  cyl(x, y, z, r, h, axis = 'y', seg = 16, r2 = r) { const g = new THREE.CylinderGeometry(r2, r, h, seg).toNonIndexed(); if (axis === 'x') g.rotateZ(Math.PI / 2); if (axis === 'z') g.rotateX(Math.PI / 2); g.translate(x, y, z); const p = g.attributes.position.array, n = g.attributes.normal.array, u = g.attributes.uv.array; for (let i = 0; i < p.length; i++) { this.p.push(p[i]); this.n.push(n[i]); } for (let i = 0; i < u.length; i += 2) this.u.push(u[i] * r * 6.28 * this.s, u[i + 1] * h * this.s); return this; }
  build() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); return g; }
}

export class World {
  constructor(scene, renderer) { this.s = scene; this.r = renderer; this.g = new THREE.Group(); scene.add(this.g); this.solidH = new Float32Array(NX * NZ); this.fans = []; this.lamps = []; this.doorT = 0; this.door = 0; this.t = 0; this.shown = -1; }

  async build(tex) {
    const [conc, wall, sheet, metal, wood, rust, plas] = await Promise.all([tex.photo('concrete'), tex.photo('wall'), tex.photo('sheet', 0.25), tex.photo('metal', 0.5), tex.photo('wood'), tex.photo('conttop', 0.2), tex.photo('plaster')]);
    const M = (t, o = {}) => new THREE.MeshStandardMaterial({ ...t, metalness: 1, roughness: 1, ...o }); this.M = { conc: M(conc, { color: 0xb9b2a8 }), wall: M(wall, { color: 0xffffff }), sheet: M(sheet, { color: 0xd8d2c6, side: THREE.DoubleSide }), metal: M(metal), wood: M(wood, { color: 0xffffff }), rust: M(rust, { color: 0x9aa39a }), plas: M(plas), yellow: M(metal, { color: 0xffc21c, metalness: 0.2 }), red: M(metal, { color: 0xff3020, metalness: 0.2 }), dark: new THREE.MeshStandardMaterial({ color: 0x1b1c1e, roughness: 0.55, metalness: 0.4 }) };
    const add = (geo, mat, cast = true, recv = true) => { const m = new THREE.Mesh(geo.build ? geo.build() : geo, mat); m.castShadow = cast; m.receiveShadow = recv; m.matrixAutoUpdate = false; this.g.add(m); return m; };
    this.add = add; this._floor(conc, tex); this._shell(add); this._light(add); this._zone(add, tex); this._fans(add); this._shop(add, tex); this._board(add, tex); this._door(add, tex); this._props(add, tex);
  }

  // 地板：水泥＋一層會越積越厚的紅紙屑＋燒黑的痕跡。uMask：r = 紙屑多厚、g = 燻黑多少，一格一個值
  _floor(conc, tex) {
    this.maskD = new Uint8Array(NX * NZ * 4); const t = this.mask = new THREE.DataTexture(this.maskD, NX, NZ); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
    const paper = tex.canvas(paperCanvas(), true, true), m = new THREE.MeshStandardMaterial({ ...conc, metalness: 0, roughness: 0.85, color: 0x9c958b });
    m.onBeforeCompile = (s) => { s.uniforms.tMask = { value: t }; s.uniforms.tPaper = { value: paper }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vFl;').replace('#include <begin_vertex>', `#include <begin_vertex>\nvFl = position.xz;`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vFl; uniform sampler2D tMask, tPaper; float pk;').replace('#include <map_fragment>', `#include <map_fragment>
  vec4 mk = texture2D(tMask, vFl / vec2(${W.toFixed(3)}, ${D.toFixed(3)}) + .5); vec4 p1 = texture2D(tPaper, vFl * .62), p2 = texture2D(tPaper, vFl.yx * .47 + .37); float big = texture2D(map, vFl * .021).g * 2.6;
  diffuseColor.rgb *= mix(1., .72, smoothstep(.25, .8, big)); diffuseColor.rgb *= mix(vec3(1.), vec3(.20, .17, .15), mk.g * .85);
  float th = mk.r * 1.5; float a1 = p1.a * smoothstep(.0, .35, th - (1. - p1.a) - .25 * fract(p1.r * 37.)), a2 = p2.a * smoothstep(.4, .9, th); pk = max(a1, a2);
  diffuseColor.rgb = mix(diffuseColor.rgb, p1.rgb, a1); diffuseColor.rgb = mix(diffuseColor.rgb, p2.rgb * .92, a2 * (1. - a1 * .5));`).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .82, pk);'); };
    const g = new THREE.PlaneGeometry(W, D).rotateX(-Math.PI / 2), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * W * 0.3, u.getY(i) * D * 0.3); this.add(g, m, false);
  }
  // 紙屑落在這裡、這裡被燻黑
  litter(x, z, paper, soot = 0) { const c = cellOf(x, z); if (c < 0) return; const d = this.maskD; if (paper) d[c * 4] = Math.min(255, d[c * 4] + paper); if (soot) d[c * 4 + 1] = Math.min(255, d[c * 4 + 1] + soot); this.maskDirty = true; }
  maskSave() { let s = ''; const d = this.maskD; for (let c = 0; c < NX * NZ; c++) s += String.fromCharCode(((d[c * 4] >> 4) << 4) | (d[c * 4 + 1] >> 4)); return btoa(s); }
  maskLoad(b) { try { const s = atob(b); for (let c = 0; c < NX * NZ && c < s.length; c++) { const v = s.charCodeAt(c); this.maskD[c * 4] = (v >> 4) * 17; this.maskD[c * 4 + 1] = (v & 15) * 17; } this.maskDirty = true; } catch { /* 壞掉的存檔就當作乾淨的地板 */ } }

  _shell(add) {
    const low = 2.6, lo = new Geo(0.3), up = new Geo(0.5), fr = new Geo(0.5), T = 0.3, y0 = 4.9, y1 = 8.9;
    lo.box(0, low / 2, -HZ - T / 2, W + 2 * T, low, T); lo.box(-HX - T / 2, low / 2, 0, T, low, D); lo.box(HX + T / 2, low / 2, 0, T, low, D); for (const s of [-1, 1]) lo.box(s * (HX + 4.4) / 2, low / 2, HZ + T / 2, HX - 4.4, low, T);
    up.box(0, (H + low) / 2, -HZ - 0.1, W + 0.4, H - low, 0.12); up.box(HX + 0.1, (H + low) / 2, 0, 0.12, H - low, D); for (const s of [-1, 1]) up.box(s * (HX + 4.4) / 2, (H + low) / 2, HZ + 0.1, HX - 4.4, H - low, 0.12); up.box(0, (H + 5.2) / 2, HZ + 0.1, 8.8, H - 5.2, 0.12);
    up.box(-HX - 0.1, (low + y0) / 2, 0, 0.12, y0 - low, D); up.box(-HX - 0.1, (y1 + H) / 2, 0, 0.12, H - y1, D);                                   // 左牆：中間一整條窗戶
    const bays = 7, bw = D / bays; for (let i = 0; i <= bays; i++) up.box(-HX - 0.1, (y0 + y1) / 2, Math.max(-HZ + 0.35, Math.min(HZ - 0.35, -HZ + i * bw)), 0.14, y1 - y0, 0.7);
    for (let i = 0; i < bays; i++) { const z = -HZ + (i + 0.5) * bw, w = bw - 0.7; for (let j = 0; j <= 4; j++) fr.box(-HX - 0.08, (y0 + y1) / 2, z - w / 2 + (j * w) / 4, 0.09, y1 - y0, 0.055); for (let j = 0; j <= 3; j++) fr.box(-HX - 0.08, y0 + (j * (y1 - y0)) / 3, z, 0.09, 0.055, w); }
    // 屋頂：浪板，留兩條長長的天窗
    const sky = [[-15.6, -12.4], [-4.2, -1.0]], xs = [-HX - 0.3, ...sky.flat(), HX + 0.3]; for (let i = 0; i < xs.length; i += 2) up.box((xs[i] + xs[i + 1]) / 2, H + 0.06, 0, xs[i + 1] - xs[i], 0.1, D + 0.6);
    for (const [a, b] of sky) { up.box((a + b) / 2, H + 0.06, -HZ + 1, b - a, 0.1, 2.6); up.box((a + b) / 2, H + 0.06, HZ - 1, b - a, 0.1, 2.6); for (let z = -HZ + 3.4; z < HZ - 2.6; z += 2.1) fr.box((a + b) / 2, H + 0.02, z, b - a, 0.08, 0.09); fr.box((a + b) / 2, H + 0.02, 0, 0.08, 0.08, D - 4); }
    add(lo, this.M.wall); add(up, this.M.sheet); add(fr, this.M.dark);
    // 玻璃：外面是傍晚的天空，髒髒的
    const [c, x] = cv(512, 512); { const g = x.createLinearGradient(0, 0, 0, 512); g.addColorStop(0, '#ffe2b0'); g.addColorStop(0.55, '#ffc98a'); g.addColorStop(1, '#f7a869'); x.fillStyle = g; x.fillRect(0, 0, 512, 512); for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(70,45,25,${Math.random() * 0.07})`; x.beginPath(); x.arc(Math.random() * 512, Math.random() * 512, 3 + Math.random() * 26, 0, 7); x.fill(); } }
    const gt = new THREE.CanvasTexture(c); gt.colorSpace = THREE.SRGBColorSpace; gt.wrapS = gt.wrapT = THREE.RepeatWrapping; const glass = this.glass = new THREE.MeshBasicMaterial({ map: gt, color: new THREE.Color(3.0, 2.75, 2.5) }), gl = new Geo(0.2); gl.box(-HX - 0.18, (y0 + y1) / 2, 0, 0.02, y1 - y0, D - 0.6); for (const [a, b] of sky) gl.box((a + b) / 2, H + 0.16, 0, b - a, 0.02, D - 4); add(gl, glass, false, false);
    // 鋼骨：牆邊的柱子、屋架
    const st = new Geo(0.6), zs = [-HZ + 0.3, -10.9, -3.6, 3.6, 10.9, HZ - 0.3]; for (const z of zs) { for (const s of [-1, 1]) { st.box(s * (HX - 0.12), H / 2, z, 0.24, H, 0.035); for (const q of [-1, 1]) st.box(s * (HX - 0.12) + q * 0.11, H / 2, z, 0.03, H, 0.22); }
      st.box(0, 9.5, z, W - 0.4, 0.14, 0.14); st.box(0, 10.75, z, W - 0.4, 0.16, 0.14); const n = 14; for (let i = 0; i < n; i++) { const a = -HX + 0.3 + (i * (W - 0.6)) / n, b = a + (W - 0.6) / n; st.beam(V(a, i % 2 ? 9.55 : 10.7, z), V(b, i % 2 ? 10.7 : 9.55, z), 0.08); } }
    for (const x of [-18, -9, 0, 9, 18]) st.box(x, 10.85, 0, 0.12, 0.14, D); add(st, this.M.rust);
    const pipe = new Geo(0.5); pipe.cyl(HX - 0.35, 8.6, 0, 0.11, D - 0.4, 'z', 12); pipe.cyl(HX - 0.62, 8.6, 0, 0.06, D - 0.4, 'z', 10); pipe.cyl(0, 9.1, -HZ + 0.3, 0.09, W - 1, 'x', 12); add(pipe, this.M.red);
  }

  _light(add) {
    this.sunD = V(-0.80, 0.60, 0.26).normalize(); const sun = this.sun = new THREE.DirectionalLight(new THREE.Color(1, 0.76, 0.48), 7.5); sun.position.copy(this.sunD).multiplyScalar(45); sun.castShadow = true; const c = sun.shadow.camera; c.left = -27; c.right = 27; c.top = 24; c.bottom = -24; c.near = 5; c.far = 90; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03; this.s.add(sun, sun.target);
    this.hemi = new THREE.HemisphereLight(new THREE.Color(1, 0.86, 0.7), new THREE.Color(0.42, 0.28, 0.22), 0.55); this.s.add(this.hemi);
    const sh = new Geo(0.5), bulb = new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 7.4, 5) }), cab = new Geo(1); this.lampPos = [];
    for (const z of [-7.2, 7.2]) for (const x of [-12.5, 0, 12.5]) { const y = 7.3; this.lampPos.push(V(x, y, z)); sh.cyl(x, y + 0.2, z, 0.46, 0.3, 'y', 28, 0.13); sh.cyl(x, y + 0.42, z, 0.12, 0.16, 'y', 16); cab.cyl(x, (y + 9.5) / 2 + 0.24, z, 0.012, 9.5 - y - 0.48, 'y', 6); const b = new THREE.Mesh(new THREE.CircleGeometry(0.38, 28).rotateX(Math.PI / 2), bulb); b.position.set(x, y + 0.045, z); this.g.add(b);
      const l = new THREE.SpotLight(new THREE.Color(1, 0.82, 0.58), 150, 24, 1.12, 0.75, 1.9); l.position.set(x, y, z); l.target.position.set(x, 0, z); this.s.add(l, l.target); this.lamps.push(l); }
    const smat = new THREE.MeshStandardMaterial({ color: 0x23382f, roughness: 0.4, metalness: 0.5, side: THREE.DoubleSide }); add(sh, smat, false); add(cab, this.M.dark, false);
    this.flash = Array.from({ length: N_FLASH }, () => { const l = new THREE.PointLight(0xffc070, 0, 16, 1.7); l.position.set(0, -5, 0); this.s.add(l); return l; });
  }

  _zone(add, tex) {
    const x0 = cellX(ZONE.i0) - CX / 2, x1 = cellX(ZONE.i1) + CX / 2, z0 = cellZ(ZONE.k0) - CZ / 2, z1 = cellZ(ZONE.k1) + CZ / 2; this.zone = { x0, x1, z0, z1 };
    const [c, x] = cv(256, 64); x.fillStyle = '#d9a514'; x.fillRect(0, 0, 256, 64); x.fillStyle = '#17140f'; for (let i = -1; i < 5; i++) { x.beginPath(); x.moveTo(i * 64, 64); x.lineTo(i * 64 + 32, 64); x.lineTo(i * 64 + 96, 0); x.lineTo(i * 64 + 64, 0); x.fill(); } x.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 420; i++) { x.globalAlpha = Math.random() * 0.8; x.fillRect(Math.random() * 256, Math.random() * 64, 1 + Math.random() * 7, 1 + Math.random() * 3); } x.globalAlpha = 1;
    const t = tex.canvas(c, true, true), m = new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.75, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), g = new Geo(1), w = 0.22, y = 0.004, up = V(0, 1, 0), q = (ax, az, bx, bz, len, flip) => (flip ? g.quad(V(ax, y, bz), V(ax, y, az), V(bx, y, az), V(bx, y, bz), up, len, 1) : g.quad(V(ax, y, bz), V(bx, y, bz), V(bx, y, az), V(ax, y, az), up, len, 1));
    q(x0 - w, z0 - w, x1 + w, z0, (x1 - x0) / 0.88); q(x0 - w, z1, x1 + w, z1 + w, (x1 - x0) / 0.88); q(x0 - w, z0, x0, z1, (z1 - z0) / 0.88, true); q(x1, z0, x1 + w, z1, (z1 - z0) / 0.88, true); const mm = add(g, m, false); mm.renderOrder = 1;
    const [c2, x2] = cv(1024, 384); x2.fillStyle = '#e2b32a'; x2.textAlign = 'center'; x2.textBaseline = 'middle'; x2.font = '900 210px "Noto Sans TC","PingFang TC",sans-serif'; x2.fillText('試放區', 512, 150); x2.font = '900 82px "Noto Sans TC","PingFang TC",sans-serif'; x2.fillText('每發三倍　限高六箱', 512, 308); x2.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 2600; i++) { x2.globalAlpha = Math.random() * 0.75; x2.fillRect(Math.random() * 1024, Math.random() * 384, 1 + Math.random() * 12, 1 + Math.random() * 4); }
    const p = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 2.1).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: tex.canvas(c2), transparent: true, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); p.position.set((x0 + x1) / 2, y, (z0 + z1) / 2); p.receiveShadow = true; p.renderOrder = 1; this.g.add(p);
  }

  _fans(add) {
    const cage = new THREE.MeshStandardMaterial({ color: 0x3a3f42, roughness: 0.5, metalness: 0.7 }), bl = new THREE.MeshStandardMaterial({ color: 0x8c9499, roughness: 0.35, metalness: 0.85, side: THREE.DoubleSide }), x = HX - 0.02, y = 4.6;
    FANS.forEach((z, i) => {
      const f = { i, z, on: false, jam: false, sp: 0, g: new THREE.Group(), pos: V(x, 1.4, z), hub: V(x - 0.5, y, z) }; f.g.position.set(x, y, z);
      const fr = new Geo(0.6); for (const s of [-1, 1]) { fr.box(-0.22, s * 1.02, 0, 0.44, 0.09, 2.13); fr.box(-0.22, 0, s * 1.02, 0.44, 2.13, 0.09); } for (let a = 0; a < 5; a++) fr.box(-0.44, -0.8 + a * 0.4, 0, 0.02, 0.018, 2); for (let a = 0; a < 5; a++) fr.box(-0.44, 0, -0.8 + a * 0.4, 0.02, 2, 0.018); const cg = new THREE.Mesh(fr.build(), cage); cg.castShadow = false; f.g.add(cg);
      const hole = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateY(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.15, 0.8) })); hole.position.x = -0.02; f.g.add(hole);
      f.rot = new THREE.Group(); f.rot.position.x = -0.24; const bg = new Geo(1); bg.cyl(0, 0, 0, 0.16, 0.2, 'x', 18); for (let k = 0; k < 6; k++) { const q = new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), (k / 6) * 6.283).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), 0.55)); const c = V(0, 0.54, 0).applyAxisAngle(V(1, 0, 0), (k / 6) * 6.283); bg.box(c.x, c.y, c.z, 0.015, 0.78, 0.34, q); } f.rot.add(new THREE.Mesh(bg.build(), bl)); f.g.add(f.rot);
      const bx = new Geo(1); bx.box(-0.09, 1.45 - y, 0, 0.18, 0.46, 0.34); bx.box(-0.05, (1.68 + 3.5) / 2 - y, 0.0, 0.05, 1.86, 0.05); f.g.add(new THREE.Mesh(bx.build(), cage)); f.led = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 8), new THREE.MeshBasicMaterial({ color: 0x222222 })); f.led.position.set(-0.19, 1.56 - y, 0); f.g.add(f.led); this.g.add(f.g);
      const pl = new Geo(0.55); for (let k = 0; k < 5; k++) pl.box(-0.05, -0.84 + k * 0.42, (k % 2) * 0.05 - 0.02, 0.05, 0.38, 2.15); f.plank = new THREE.Mesh(pl.build(), this.M.wood); f.plank.castShadow = true; f.plank.receiveShadow = true; f.plank.position.x = -0.46; f.g.add(f.plank); this.fans.push(f);
    });
  }
  setFan(i, have, jam) { const f = this.fans[i]; if (!f) return; f.have = have; f.jam = jam; f.plank.visible = !have; f.led.material.color.setRGB(...(!have ? [0.05, 0.05, 0.05] : jam ? [6, 0.5, 0.2] : [0.4, 4, 0.9])); }

  _shop(add, tex) {
    const x0 = cellX(SHOP.i0) - CX / 2, x1 = cellX(SHOP.i1) + CX / 2, z0 = cellZ(SHOP.k0) - CZ / 2, z1 = cellZ(SHOP.k1) + CZ / 2, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; this.shop = V(cx, 1.1, cz); this._solid(x0, z0, x1, z1, 1.05);
    const w = new Geo(0.55), m = new Geo(0.6), d = new Geo(1); w.box(cx, 1.0, cz, x1 - x0 + 0.1, 0.07, z1 - z0 + 0.1); w.box(cx, 0.48, z0 + 0.06, x1 - x0, 0.96, 0.06); for (const s of [x0 + 0.05, x1 - 0.05]) w.box(s, 0.48, cz, 0.06, 0.96, z1 - z0 - 0.06); add(w, this.M.wood);
    for (const s of [x0 + 0.05, x1 - 0.05]) m.box(s, 1.95, z1 - 0.05, 0.07, 1.9, 0.07); m.box(cx, 2.9, z1 - 0.05, x1 - x0, 0.07, 0.07); add(m, this.M.metal);
    const s = new THREE.Mesh(new THREE.PlaneGeometry(3.3, 0.78), new THREE.MeshStandardMaterial({ map: tex.canvas(signCanvas(1056, 250, '#7d0e12', '#f3c65a', '採 購 處', '工具 · 裝備 · 倉庫設備', { serif: true, fs: 128, fs2: 36 })), roughness: 0.6 })); s.position.set(cx, 2.55, z0 + 0.4); s.rotation.y = Math.PI; s.castShadow = true; this.g.add(s); const sb = s.clone(); sb.rotation.y = 0; sb.position.z += 0.01; this.g.add(sb);
    d.box(cx + 0.5, 1.33, cz + 0.02, 0.62, 0.48, 0.42); d.box(cx + 0.5, 1.07, cz, 0.4, 0.06, 0.34); d.box(cx + 0.5, 1.05, cz - 0.32, 0.5, 0.03, 0.17); d.box(cx - 0.9, 1.15, cz, 0.42, 0.22, 0.38); add(d, new THREE.MeshStandardMaterial({ color: 0xb9ad97, roughness: 0.6 }));
    const [c, x] = cv(512, 384); x.fillStyle = '#03150a'; x.fillRect(0, 0, 512, 384); x.fillStyle = '#6dffa0'; x.textAlign = 'center'; x.font = '900 118px "Noto Sans TC","PingFang TC",sans-serif'; x.fillText('採購', 256, 170); x.font = '700 44px "Noto Sans TC","PingFang TC",sans-serif'; x.fillText('按 B 開啟', 256, 270); x.fillStyle = 'rgba(0,0,0,.28)'; for (let i = 0; i < 384; i += 4) x.fillRect(0, i, 512, 2);
    const sc = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.38), new THREE.MeshBasicMaterial({ map: tex.canvas(c), color: new THREE.Color(1.9, 1.9, 1.9) })); sc.position.set(cx + 0.5, 1.34, cz - 0.195); sc.rotation.y = Math.PI; this.g.add(sc);
  }

  // 牆上的電子看板：剩下幾發
  _board(add, tex) {
    const w = 15, h = 2.7, y = 7.5, z = -HZ + 0.42, fr = new Geo(0.6); fr.box(0, y, z - 0.12, w + 0.4, h + 0.4, 0.28); for (const x of [-5, 5]) fr.box(x, (y + h / 2 + 9.5) / 2, z - 0.12, 0.08, 9.5 - y - h / 2, 0.08); add(fr, this.M.dark);
    const [c, x] = cv(1500, 270); this.bc = c; this.bx = x; this.bt = tex.canvas(c); this.bt.generateMipmaps = true; const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: this.bt, color: new THREE.Color(2.7, 2.7, 2.7) })); m.position.set(0, y, z + 0.03); this.g.add(m); this.board(1e6, 0);
    const mk = (cv2, W2, H2, X, Y, Z, ry) => { const s = new THREE.Mesh(new THREE.PlaneGeometry(W2, H2), new THREE.MeshStandardMaterial({ map: tex.canvas(cv2), roughness: 0.55, side: THREE.DoubleSide })); s.position.set(X, Y, Z); s.rotation.y = ry; s.castShadow = true; s.receiveShadow = true; this.g.add(s); };
    mk(signCanvas(1000, 420, '#c8161a', '#fff3da', '嚴禁煙火', 'NO SMOKING · NO OPEN FLAME'), 3.8, 1.6, 14.2, 7.6, -HZ + 0.12, 0); mk(signCanvas(1000, 420, '#156a3b', '#f4f1e4', '安全第一', '本倉庫已連續 0 天無事故'), 3.8, 1.6, -14.2, 7.6, -HZ + 0.12, 0); mk(signCanvas(900, 420, '#e7e0cf', '#8d1014', '每發必試', '品管守則第一條：沒響過的不准出貨', { serif: true, fs: 170, fs2: 40 }), 3.2, 1.5, 9.8, 3.2, HZ - 0.06, Math.PI);
    mk(signCanvas(1000, 420, '#c8161a', '#fff3da', '嚴禁煙火', '違者開除'), 2.6, 1.1, -9.2, 3.4, HZ - 0.06, Math.PI); mk(signCanvas(1000, 420, '#c8161a', '#fff3da', '嚴禁煙火', '真的'), 2.2, 0.92, HX - 0.03, 2.6, 15.6, -Math.PI / 2);
  }
  board(n, rate) {
    if (n === this.shown && rate === this.shR) return; this.shown = n; this.shR = rate; const x = this.bx, W2 = 1500, H2 = 270; x.fillStyle = '#080302'; x.fillRect(0, 0, W2, H2); const S = ['abcdef', 'bc', 'abged', 'abgcd', 'fgbc', 'afgcd', 'afgedc', 'abc', 'abcdefg', 'abcdfg'], on = '#ff5a24', off = '#1f0703';
    const dig = (X, ch) => { const w = 96, h = 196, t = 22, Y = 40, s = ch === ' ' ? '' : S[+ch], seg = (k, ax, ay, bx, by) => { x.fillStyle = s.includes(k) ? on : off; const hz = ay === by; x.beginPath(); if (hz) { x.moveTo(ax, ay); x.lineTo(ax + t / 2, ay - t / 2); x.lineTo(bx - t / 2, ay - t / 2); x.lineTo(bx, ay); x.lineTo(bx - t / 2, ay + t / 2); x.lineTo(ax + t / 2, ay + t / 2); } else { x.moveTo(ax, ay); x.lineTo(ax + t / 2, ay + t / 2); x.lineTo(ax + t / 2, by - t / 2); x.lineTo(ax, by); x.lineTo(ax - t / 2, by - t / 2); x.lineTo(ax - t / 2, ay + t / 2); } x.fill(); }, g = 3, m = Y + h / 2; seg('a', X + g, Y, X + w - g, Y); seg('b', X + w, Y + g, X + w, m - g); seg('c', X + w, m + g, X + w, Y + h - g); seg('d', X + g, Y + h, X + w - g, Y + h); seg('e', X, m + g, X, Y + h - g); seg('f', X, Y + g, X, m - g); seg('g', X + g, m, X + w - g, m); };
    const s = String(Math.max(0, n)).padStart(7, ' '); let X = 330; [...s].forEach((ch, i) => { dig(X, ch); X += 132; if ((i === 0 && s[0] !== ' ') || (i === 3 && n >= 1000)) { x.fillStyle = on; x.fillRect(X - 26, 222, 16, 24); } if (i === 0 || i === 3) X += 22; });
    x.fillStyle = on; x.textAlign = 'left'; x.textBaseline = 'middle'; x.font = '900 92px "Noto Sans TC","PingFang TC",sans-serif'; x.fillText('剩餘', 62, 96); x.font = '700 40px "Noto Sans TC","PingFang TC",sans-serif'; x.fillText(rate > 0 ? `每秒 ${rate.toLocaleString('en-US')}` : '待試放', 66, 196); x.font = '900 72px "Noto Sans TC","PingFang TC",sans-serif'; x.fillText('發', 1370, 204);
    x.fillStyle = 'rgba(0,0,0,.34)'; for (let i = 0; i < W2; i += 5) x.fillRect(i, 0, 1.6, H2); for (let i = 0; i < H2; i += 5) x.fillRect(0, i, W2, 1.6); this.bt.needsUpdate = true;
  }

  _door(add, tex) {
    const g = new Geo(0.5), n = 26, h = 5.2 / n; this.slats = new THREE.Group(); for (let i = 0; i < n; i++) { g.box(0, (i + 0.5) * h, 0, 8.7, h - 0.018, 0.05 + (i % 2) * 0.012); } const m = new THREE.Mesh(g.build(), this.M.metal); m.castShadow = m.receiveShadow = true; this.slats.add(m); this.slats.position.set(0, 0, HZ + 0.05); this.g.add(this.slats);
    const s = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 1.35), new THREE.MeshStandardMaterial({ map: tex.canvas(signCanvas(960, 360, '#d7a013', '#17120b', '點完才開', '剩餘 0 發時自動開啟', { fs: 170, fs2: 48 })), roughness: 0.6 })); s.position.set(0, 2.5, -0.06); s.rotation.y = Math.PI; this.slats.add(s);
    const f = new Geo(0.6); for (const q of [-1, 1]) f.box(q * 4.42, 2.65, HZ - 0.03, 0.16, 5.3, 0.22); f.box(0, 5.45, HZ - 0.12, 9.0, 0.5, 0.46); add(f, this.M.yellow); const o = this.outside = new THREE.Mesh(new THREE.PlaneGeometry(40, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(7, 5.2, 3.4) })); o.position.set(0, 6, HZ + 9); o.rotation.y = Math.PI; o.visible = false; this.g.add(o);
    this.doorL = new THREE.SpotLight(new THREE.Color(1, 0.8, 0.55), 0, 40, 0.6, 0.6, 1.2); this.doorL.position.set(0, 5, HZ + 6); this.doorL.target.position.set(0, 0, 4); this.s.add(this.doorL, this.doorL.target);
  }

  _solid(x0, z0, x1, z1, h) { for (let k = 0; k < NZ; k++) for (let i = 0; i < NX; i++) { const x = cellX(i), z = cellZ(k); if (x > x0 - 0.05 && x < x1 + 0.05 && z > z0 - 0.05 && z < z1 + 0.05) this.solidH[k * NX + i] = Math.max(this.solidH[k * NX + i], h); } }
  _props(add, tex) {
    const wd = new Geo(0.55), pallet = (x, z, n) => { for (let j = 0; j < n; j++) { const y = j * 0.145; for (let i = 0; i < 6; i++) wd.box(x - 0.55 + i * 0.22, y + 0.13, z, 0.16, 0.025, 1.1); for (const s of [-0.48, 0, 0.48]) { wd.box(x, y + 0.06, z + s, 1.25, 0.09, 0.09); wd.box(x, y + 0.012, z + s, 1.25, 0.022, 0.1); } } this._solid(x - 0.62, z - 0.55, x + 0.62, z + 0.55, n * 0.145); };
    pallet(-20.6, 16.6, 6); pallet(-19.0, 16.9, 3); pallet(20.4, 16.7, 5); pallet(-20.6, 4.2, 2); pallet(18.7, 17, 2); add(wd, this.M.wood);
    const dr = new Geo(0.7), drum = (x, z) => { dr.cyl(x, 0.44, z, 0.29, 0.88, 'y', 24); for (const y of [0.02, 0.3, 0.6, 0.87]) dr.cyl(x, y, z, 0.302, 0.025, 'y', 24); this._solid(x - 0.25, z - 0.25, x + 0.25, z + 0.25, 0.88); }; drum(8.0, 17.4); drum(8.7, 17.6); drum(8.4, 16.8); drum(-8.0, 17.5); drum(-20.9, 0.8); drum(-20.9, 1.6); add(dr, this.M.red);
    const ex = new Geo(1), h2 = new Geo(1); for (const [x, z, s] of [[-HX + 0.2, 8.2, 1], [HX - 0.2, 14.6, -1], [-HX + 0.2, -1.5, 1], [6, HZ - 0.2, 0], [6.35, HZ - 0.2, 0]]) { ex.cyl(x, 0.95, z, 0.085, 0.5, 'y', 16); ex.cyl(x, 1.23, z, 0.045, 0.08, 'y', 12); h2.cyl(x, 1.3, z, 0.02, 0.07, 'y', 8); h2.box(x, 1.35, z, 0.1, 0.02, 0.03); } add(ex, new THREE.MeshStandardMaterial({ color: 0xc01512, roughness: 0.3 })); add(h2, this.M.dark);
    // 工作桌＋燈、梯子
    const b = new Geo(0.55); b.box(-19.9, 0.86, 9.6, 1.3, 0.07, 3); add(b, this.M.wood); const l = new Geo(0.6); for (const x of [-20.45, -19.35]) for (const z of [8.2, 11.0]) l.box(x, 0.42, z, 0.06, 0.84, 0.06); l.box(-20.45, 0.3, 9.6, 0.05, 0.05, 2.8); for (const s of [-0.24, 0.24]) l.beam(V(20.6, 0, 8.9 + s), V(21.5, 4.2, 8.9 + s), 0.05); for (let i = 1; i < 12; i++) { const k = i / 12; l.box(20.6 + 0.9 * k, 4.2 * k, 8.9, 0.035, 0.035, 0.5); } add(l, this.M.metal); this._solid(-20.6, 8.1, -19.3, 11.1, 0.9);
  }

  // 蓋好之後拍一張環境反射貼圖：金屬、箱子的亮面反射的就是這間倉庫
  bakeEnv(hide = []) { const rt = new THREE.WebGLCubeRenderTarget(128, { type: THREE.HalfFloatType }), cc = new THREE.CubeCamera(0.1, 80, rt); cc.position.set(0, 3.6, 5); hide.forEach((o) => (o.visible = false)); cc.update(this.r, this.s); hide.forEach((o) => (o.visible = true)); const p = new THREE.PMREMGenerator(this.r), e = p.fromCubemap(rt.texture); this.s.environment = e.texture; this.s.environmentIntensity = 0.7; rt.dispose(); p.dispose(); }
  update(dt, mot) {
    this.t += dt; for (const f of this.fans) { const w = f.have && !f.jam ? 13 * mot : 0; f.sp += (w - f.sp) * Math.min(1, dt * (w ? 0.8 : 2.2)); f.rot.rotation.x += f.sp * dt; if (f.jam) f.rot.rotation.x += Math.sin(this.t * 60) * 0.004; }
    if (this.maskDirty) { this.maskDirty = false; this.mask.needsUpdate = true; }
    if (this.door !== this.doorT) { this.door += Math.sign(this.doorT - this.door) * Math.min(Math.abs(this.doorT - this.door), dt * 0.16); this.slats.position.y = this.door * 5.1; this.outside.visible = this.door > 0.001; this.doorL.intensity = 900 * this.door; }
  }
}
