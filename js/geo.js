import * as THREE from 'three';
// 拼模型的工具：把方塊、圓柱、任何形狀併成一個，貼圖座標用公尺算（貼圖才不會被拉長）。
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), QX = (a) => new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), a), QY = (a) => new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), a), QZ = (a) => new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), a);
const _m = new THREE.Matrix4(), _n = new THREE.Matrix3(), _v = new THREE.Vector3(), _w = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
// 很細的管子（電線、鐵絲）遠看不到一個像素寬，會斷成虛線、轉頭時一直閃 → 記住半徑，在頂點著色器裡撐到至少一個像素寬
for (const k of ['standard', 'physical']) { const L = THREE.ShaderLib[k]; L.vertexShader = L.vertexShader.replace('#include <common>', '#include <common>\nattribute float thin;').replace('#include <begin_vertex>', '#include <begin_vertex>\nif (thin > 0.) transformed += normal * max(0., -(modelViewMatrix * vec4(position, 1.)).z * .00095 - thin);'); }
export class Geo {
  constructor(s = 0.5) { this.p = []; this.n = []; this.u = []; this.s = s; this.th = []; }
  _thin(r, f) { const a = this.p.length / 3; f(); if (r < 0.03) this.th.push([a, this.p.length / 3, r]); return this; }
  quad(a, b, c, d, n, uw, uh, u0 = 0, v0 = 0) { const s = this.s; for (const [q, u, v] of [[a, 0, 0], [b, uw, 0], [c, uw, uh], [a, 0, 0], [c, uw, uh], [d, 0, uh]]) { this.p.push(q.x, q.y, q.z); this.n.push(n.x, n.y, n.z); this.u.push((u + u0) * s, (v + v0) * s); } return this; }
  // 中心、大小、（可以斜著放）
  box(x, y, z, w, h, d, q = null) {
    const o = V(x, y, z), t = (a, b, c) => { const v = V(a * w / 2, b * h / 2, c * d / 2); if (q) v.applyQuaternion(q); return v.add(o); }, N = (a, b, c) => { const v = V(a, b, c); return q ? v.applyQuaternion(q) : v; };
    const f = (a, b, c, d2, n, uw, uh, u0, v0) => this.quad(t(...a), t(...b), t(...c), t(...d2), N(...n), uw, uh, u0, v0);
    f([-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1], [0, 0, 1], w, h, x - w / 2, y - h / 2); f([1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1], [0, 0, -1], w, h, -x - w / 2, y - h / 2);
    f([1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1], [1, 0, 0], d, h, -z - d / 2, y - h / 2); f([-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1], [-1, 0, 0], d, h, z - d / 2, y - h / 2);
    f([-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1], [0, 1, 0], w, d, x - w / 2, -z - d / 2); f([-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1], [0, -1, 0], w, d, x - w / 2, z - d / 2); return this;
  }
  beam(a, b, w, h = w) { const d = V().subVectors(b, a), l = d.length(), q = new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), d.normalize()); return this.box((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, w, h, l, q); }
  // 圓柱；a → b 之間的圓管用 rod
  cyl(x, y, z, r, h, axis = 'y', seg = 16, r2 = r, open = false) { const g = new THREE.CylinderGeometry(r2, r, h, seg, 1, open).toNonIndexed(); if (axis === 'x') g.rotateZ(Math.PI / 2); if (axis === 'z') g.rotateX(Math.PI / 2); g.translate(x, y, z); return this._thin(r, () => this._raw(g, r * 6.28, h)); }
  rod(a, b, r, seg = 10, r2 = r) { const d = V().subVectors(b, a), l = d.length(), g = new THREE.CylinderGeometry(r2, r, l, seg).toNonIndexed(); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize())); g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); return this._thin(r, () => this._raw(g, r * 6.28, l)); }
  tube(pts, r, seg = 24, rad = 8) { const c = new THREE.CatmullRomCurve3(pts), g = new THREE.TubeGeometry(c, seg, r, rad).toNonIndexed(); return this._thin(r, () => this._raw(g, c.getLength(), r * 6.28)); }
  // 繞著軸轉出來的形狀：[[半徑, 位置], …]
  lathe(pts, x = 0, y = 0, z = 0, axis = 'y', seg = 24) { const g = new THREE.LatheGeometry(pts.map((q) => new THREE.Vector2(Math.max(1e-4, q[0]), q[1])), seg).toNonIndexed(); if (axis === 'z') g.rotateX(-Math.PI / 2); if (axis === 'x') g.rotateZ(-Math.PI / 2); g.translate(x, y, z); const L = pts.reduce((a, q, i) => a + (i ? Math.hypot(q[0] - pts[i - 1][0], q[1] - pts[i - 1][1]) : 0), 0); return this._raw(g, Math.max(...pts.map((q) => q[0])) * 6.28, L); }
  _raw(g, su, sv) { const p = g.attributes.position.array, n = g.attributes.normal.array, u = g.attributes.uv.array; for (let i = 0; i < p.length; i++) { this.p.push(p[i]); this.n.push(n[i]); } for (let i = 0; i < u.length; i += 2) this.u.push(u[i] * su * this.s, u[i + 1] * sv * this.s); return this; }
  // 任何模型：照面朝哪邊決定貼圖座標
  add(g, x = 0, y = 0, z = 0, q = null, sc = one) {
    g = g.index ? g.toNonIndexed() : g; _m.compose(V(x, y, z), q || new THREE.Quaternion(), sc); _n.getNormalMatrix(_m); const P = g.attributes.position, N = g.attributes.normal, s = this.s; for (let i = 0; i < P.count; i += 3) { const pt = [], nn = []; for (let j = 0; j < 3; j++) { pt.push(V().fromBufferAttribute(P, i + j).applyMatrix4(_m)); nn.push(V().fromBufferAttribute(N, i + j).applyMatrix3(_n).normalize()); } _v.copy(nn[0]).add(nn[1]).add(nn[2]); const a = Math.abs(_v.x), b = Math.abs(_v.y), c = Math.abs(_v.z); for (let j = 0; j < 3; j++) { _w.copy(pt[j]); this.p.push(_w.x, _w.y, _w.z); this.n.push(nn[j].x, nn[j].y, nn[j].z); if (b >= a && b >= c) this.u.push(_w.x * s, _w.z * s); else if (a >= c) this.u.push(_w.z * s, _w.y * s); else this.u.push(_w.x * s, _w.y * s); } } return this;
  }
  // 側面輪廓 [[u, v], …] 往 x 方向拉出寬度（u = z、v = y）
  slab(pts, w, x = 0, bev = 0.02, holes = []) { const sh = new THREE.Shape(pts.map((p) => new THREE.Vector2(p[0], p[1]))); for (const h of holes) sh.holes.push(new THREE.Path(h.map((p) => new THREE.Vector2(p[0], p[1])))); const g = new THREE.ExtrudeGeometry(sh, { depth: w - bev * 2, bevelEnabled: bev > 0, bevelSize: bev, bevelThickness: bev, bevelOffset: -bev, bevelSegments: 2, curveSegments: 10 }); g.translate(0, 0, -w / 2 + bev); g.rotateY(-Math.PI / 2); return this.add(g, x, 0, 0); }
  build() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); if (this.th.length) { const t = new Float32Array(this.p.length / 3); for (const [a, b, r] of this.th) t.fill(r, a, b); g.setAttribute('thin', new THREE.BufferAttribute(t, 1)); } return g; }
}
// 圓角的方塊（沙包、拖車、油箱）：e 越小越方
export function sup(a, b, c, e = 0.3, e2 = e, nu = 28, nv = 18) { const g = new THREE.SphereGeometry(1, nu, nv), p = g.attributes.position, f = (v, k) => Math.sign(v) * Math.pow(Math.abs(v), k); for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = Math.hypot(x, z) || 1e-6; p.setXYZ(i, a * f(x / r, e2) * f(r, e), b * f(y, e), c * f(z / r, e2) * f(r, e)); } g.computeVertexNormals(); { const n = g.attributes.normal, w = nu + 1; for (let j = 0; j <= nv; j++) { const l = j * w, q = l + nu, v = V(n.getX(l) + n.getX(q), n.getY(l) + n.getY(q), n.getZ(l) + n.getZ(q)).normalize(); n.setXYZ(l, v.x, v.y, v.z); n.setXYZ(q, v.x, v.y, v.z); } } return g; }
export const noise2 = (() => { const h = (x, y) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967295; }, S = (t) => t * t * (3 - 2 * t); return (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = S(x - i), v = S(y - j), a = h(i, j), b = h(i + 1, j), c = h(i, j + 1), d = h(i + 1, j + 1); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; }; })();
export const fbm = (x, y, o = 4) => { let s = 0, a = 0.5, t = 0; for (let i = 0; i < o; i++) { s += a * noise2(x, y); t += a; a *= 0.5; x = x * 2.03 + 17.1; y = y * 2.03 + 9.7; } return s / t; };
