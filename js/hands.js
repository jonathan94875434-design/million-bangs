import * as THREE from 'three';

// 手的模型與布料表面（從 RUBBLE 搬過來的）：手指是一節一節的膠囊、手掌是幾個橢圓截面放樣，座標直接寫死成握姿。
const HP = Math.PI / 2, TAU = Math.PI * 2, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
// 手指 = 一節一節的膠囊（關節座標直接寫死成握姿），手掌 = 幾個橢圓截面放樣。座標是「手的座標」，再整個擺到槍上
function capsule(a, b, r, seg = 6) {
  const d = V().subVectors(b, a), len = d.length(), g = new THREE.CapsuleGeometry(r, len, 2, seg);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()));
  return g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
}
function loft(rings, seg = 10) {
  const pos = [], idx = [], n = rings.length;
  for (const [c, u, v] of rings) for (let j = 0; j < seg; j++) { const a = (j / seg) * TAU, ca = Math.cos(a), sa = Math.sin(a); pos.push(c[0] + u[0] * ca + v[0] * sa, c[1] + u[1] * ca + v[1] * sa, c[2] + u[2] * ca + v[2] * sa); }
  pos.push(...rings[0][0], ...rings[n - 1][0]);
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < seg; j++) { const a = i * seg + j, b = i * seg + ((j + 1) % seg), c = a + seg, d = b + seg; idx.push(a, b, d, a, d, c); }
  for (let j = 0; j < seg; j++) { const k = (j + 1) % seg; idx.push(n * seg, k, j, n * seg + 1, (n - 1) * seg + j, (n - 1) * seg + k); }
  // 截面的繞向不一定，檢查第一個三角形有沒有朝外，沒有就整個翻面
  const P = (i) => V(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]), p0 = P(0);
  if (V().subVectors(P(1), p0).cross(V().subVectors(P(seg + 1), p0)).dot(p0.clone().sub(V(...rings[0][0]))) < 0) for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
export function mergeGeo(list) {
  const gs = list.map((g) => (g.index ? g.toNonIndexed() : g)); let n = 0;
  for (const g of gs) n += g.attributes.position.count;
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3); let o = 0;
  for (const g of gs) { P.set(g.attributes.position.array, o * 3); N.set(g.attributes.normal.array, o * 3); o += g.attributes.position.count; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  return g;
}
// 握姿資料：fingers 食指→小指各 [指根, 第一關節, 第二關節, 指尖, 粗細]；thumb 同樣四點；
// palm 是手腕→指根的截面 [中心, 長軸, 短軸]；back = 手背朝哪（護指節片貼在那一面）；wristUp = 手腕寬的方向
export const POSE = {
  // 右手握手槍式握把（噴槍、噴火器）（握把直立時的座標，虎口在原點；實際會跟著握把後傾）。食指搭在扳機上
  grip: {
    fingers: [
      [[0.031, -0.01, -0.012], [0.026, -0.012, -0.056], [0.01, -0.014, -0.078], [-0.008, -0.015, -0.076], 0.0092],
      [[0.033, -0.031, -0.01], [0.027, -0.04, -0.054], [-0.014, -0.043, -0.059], [-0.027, -0.042, -0.038], 0.0098],
      [[0.033, -0.051, -0.008], [0.027, -0.06, -0.052], [-0.014, -0.063, -0.057], [-0.027, -0.062, -0.036], 0.0094],
      [[0.031, -0.069, -0.004], [0.026, -0.079, -0.046], [-0.012, -0.082, -0.052], [-0.025, -0.081, -0.034], 0.0085],
    ],
    thumb: [[0.012, -0.04, 0.02], [-0.012, -0.012, 0.012], [-0.028, -0.006, -0.016], [-0.029, -0.004, -0.044], 0.0108],
    palm: [[[0.014, -0.052, 0.075], [0.004, 0.031, 0], [0.022, -0.003, 0]], [[0.02, -0.046, 0.045], [0.003, 0.038, 0], [0.02, 0, 0.004]], [[0.028, -0.04, 0.016], [0, 0.042, 0], [0.014, 0, 0.004]], [[0.033, -0.039, -0.01], [0, 0.04, 0], [0.01, 0, 0.002]]],
    back: [1, 0, 0.15], wristUp: [0, 1, 0],
  },
  // 握拳抓著一根直的東西（打火機、一把鞭炮、噴槍瓶身、推車把手）。被抓的東西沿 Y
  fist: {
    fingers: [
      [[0.026, -0.01, -0.004], [0.022, -0.014, -0.04], [-0.01, -0.016, -0.044], [-0.022, -0.014, -0.022], 0.0095],
      [[0.028, -0.03, -0.004], [0.023, -0.035, -0.041], [-0.01, -0.037, -0.045], [-0.022, -0.035, -0.022], 0.0098],
      [[0.028, -0.05, -0.002], [0.023, -0.055, -0.039], [-0.01, -0.057, -0.043], [-0.022, -0.055, -0.021], 0.0094],
      [[0.026, -0.068, 0.002], [0.022, -0.073, -0.034], [-0.009, -0.075, -0.038], [-0.02, -0.073, -0.019], 0.0085],
    ],
    thumb: [[0.01, -0.036, 0.022], [-0.01, -0.01, 0.012], [-0.026, -0.012, -0.012], [-0.024, -0.022, -0.034], 0.0108],
    palm: [[[0.012, -0.05, 0.072], [0.004, 0.031, 0], [0.022, -0.003, 0]], [[0.018, -0.044, 0.044], [0.003, 0.038, 0], [0.019, 0, 0.004]], [[0.025, -0.04, 0.018], [0, 0.042, 0], [0.013, 0, 0.004]], [[0.029, -0.039, -0.004], [0, 0.04, 0], [0.01, 0, 0.002]]],
    back: [1, 0, 0.15], wristUp: [0, 1, 0],
  },
  // 左手從下面托住槍管（原點 = 掌心貼著護木底的那一點，被托的東西沿 Z）。四指從右邊包上來、拇指在左邊朝前
  hold: {
    fingers: [
      [[0.016, -0.008, -0.03], [0.034, 0.01, -0.036], [0.033, 0.033, -0.04], [0.025, 0.049, -0.042], 0.0092],
      [[0.018, -0.009, -0.009], [0.035, 0.01, -0.014], [0.034, 0.035, -0.018], [0.025, 0.052, -0.02], 0.0098],
      [[0.018, -0.009, 0.012], [0.035, 0.009, 0.008], [0.034, 0.033, 0.004], [0.025, 0.049, 0.002], 0.0094],
      [[0.015, -0.008, 0.032], [0.033, 0.007, 0.029], [0.032, 0.027, 0.026], [0.025, 0.041, 0.024], 0.0085],
    ],
    thumb: [[-0.02, -0.02, -0.03], [-0.031, -0.006, -0.048], [-0.034, 0.015, -0.058], [-0.029, 0.035, -0.064], 0.0108],
    palm: [[[-0.052, -0.042, 0.018], [0, 0, 0.03], [0.008, -0.019, 0]], [[-0.03, -0.027, 0.01], [0, 0, 0.038], [0.0074, -0.017, 0]], [[-0.006, -0.016, 0.004], [0, 0, 0.042], [0.006, -0.0134, 0]], [[0.016, -0.011, 0.001], [0, 0, 0.04], [0.0043, -0.0098, 0]]],
    back: [0.39, -0.89, 0], wristUp: [0, 0, 1],
  },
};
// → [手套的幾何, 護指節片的幾何]
export function handGeo(P) {
  const gs = [], T = (p) => V(p[0], p[1], p[2]);
  for (const f of P.fingers) for (let i = 0; i < 3; i++) gs.push(capsule(T(f[i]), T(f[i + 1]), f[4] * (1 - i * 0.07)));
  const t = P.thumb;
  gs.push(capsule(T(t[0]), T(t[1]), t[4] * 1.32, 7), capsule(T(t[1]), T(t[2]), t[4]), capsule(T(t[2]), T(t[3]), t[4] * 0.92));
  gs.push(capsule(T(t[1]), T(P.fingers[0][0]), 0.0098));                                     // 虎口
  gs.push(loft(P.palm, 10));
  // 護指節片：貼在四個指根外側的一條硬殼
  const b = T(P.back).normalize().multiplyScalar(0.0052), k0 = T(P.fingers[0][0]).add(b), k3 = T(P.fingers[3][0]).add(b);
  return [mergeGeo(gs), capsule(k0, k3, 0.0066, 5)];
}
// 前臂：沿 +Z 從手腕伸向手肘。前面一小段是手套口，後面是袖子（袖口有一圈收邊）
export function armGeo() {
  const L = (pts, seg) => { const g = new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(p[0], p[1])), seg); g.rotateX(HP); g.scale(0.84, 1, 1); return g; };
  return [
    L([[0, -0.03], [0.02, -0.027], [0.029, -0.014], [0.0315, 0.002], [0.033, 0.034], [0, 0.034]], 10),
    L([[0, 0.03], [0.039, 0.03], [0.041, 0.044], [0.0385, 0.05], [0.041, 0.09], [0.0455, 0.17], [0.05, 0.3], [0.053, 0.62]], 10),
    L([[0.0462, 0.176], [0.0478, 0.2]], 10),
  ];
}
// 手套、護墊、袖子的表面：用模型座標算凹凸（針織、皮革的細紋、布料的格紋與皺褶），不需要貼圖座標
const CLOTH = {
  glove: 'float g1 = cn(p * 900.), g2 = cn(p * 210.), g3 = cn(p * vec3(60., 60., 34.)); float kn = sin(p.x * 2600. + g2 * 3.) * sin(p.z * 2600. + g2 * 3.); h = g1 * .00016 + kn * .00005 + g2 * .0004 + g3 * .0022; dirt = g3 * .5 + g2 * .5;',
  pad: 'float g1 = cn(p * 520.), g2 = cn(p * 150.); h = g1 * .0003 + g2 * .0007; dirt = g2;',
  sleeve: 'float w = max(sin(p.x * 3000.) * .5 + .5, sin(p.z * 3000.) * .5 + .5), rs = max(smoothstep(.90, 1., sin(p.x * 900.)), smoothstep(.90, 1., sin(p.z * 900.))), f = cn(vec3(p.xy * 26., p.z * 58.)), f2 = cn(vec3(p.xy * 60., p.z * 95.) + 7.); h = w * .00010 + rs * .00016 + f * .0085 + f2 * .0028; dirt = f * .6 + cn(p * 320.) * .4;',
};
export function cloth(m, kind) {
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOp = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vOp; float ch(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float cn(vec3 p) { p += 500.; vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(mix(ch(i), ch(i + vec3(1., 0., 0.)), f.x), mix(ch(i + vec3(0., 1., 0.)), ch(i + vec3(1., 1., 0.)), f.x), f.y), mix(mix(ch(i + vec3(0., 0., 1.)), ch(i + vec3(1., 0., 1.)), f.x), mix(ch(i + vec3(0., 1., 1.)), ch(i + vec3(1., 1., 1.)), f.x), f.y), f.z); }`)
      .replace('#include <map_fragment>', `float h = 0., dirt = .5; { vec3 p = vOp; ${CLOTH[kind]} } diffuseColor.rgb *= .66 + .62 * dirt;`)
      .replace('#include <normal_fragment_maps>', 'vec3 sX = dFdx(-vViewPosition), sY = dFdy(-vViewPosition), R1 = cross(sY, normal), R2 = cross(normal, sX); float dt3 = dot(sX, R1); normal = normalize(abs(dt3) * normal - sign(dt3) * (dFdx(h) * R1 + dFdy(h) * R2));')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(roughness + (dirt - .5) * .35, .3, 1.);');
  };
  m.customProgramCacheKey = () => 'cloth|' + kind; return m;
}

