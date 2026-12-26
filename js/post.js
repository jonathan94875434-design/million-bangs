import * as THREE from 'three';

import { INSIDE } from './inside.js';

// 後製：場景 →（高動態範圍的畫布）→ 接觸陰影 → 體積煙與光束 → 光暈 → 自動曝光 → 調色 → 螢幕。
// 倉庫裡的煙是真的一團一團、有厚薄、會被窗戶的陽光、吊燈和爆炸的火光照亮的體積，不是一層灰。
// pr = 解析度倍率上限、shadow = 陰影貼圖、msaa = 反鋸齒、ao = 接觸陰影看幾個方向、vol = 體積煙沿視線取幾個點、vr = 體積煙的解析度比例、parts = 紙屑和火花的數量倍率
export const QUALITY = {
  low: { name: '最快', pr: 1, shadow: 1024, msaa: 0, ao: 0, vol: 10, vr: 0.2, parts: 0.4 },
  medium: { name: '流暢', pr: 1.25, shadow: 2048, msaa: 0, ao: 1, vol: 14, vr: 0.2, parts: 0.7 },
  high: { name: '畫質', pr: 1.5, shadow: 4096, msaa: 2, ao: 2, vol: 24, vr: 0.25, parts: 1 },
  min: { name: '最低', pr: 0.5, shadow: 0, msaa: 0, ao: 0, vol: 4, vr: 0.12, parts: 0.1 },   // 自動測試用（沒有顯示卡）
};
export const N_LAMP = 6, N_FLASH = 5, N_PUFF = 14, N_SHOCK = 3;

const VERT = 'varying vec2 vUv; void main() { vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }';
const mk = (frag, uniforms, extra = {}) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...extra });
const T0 = () => ({ value: null }), F = (v = 0) => ({ value: v }), V2 = () => ({ value: new THREE.Vector2() }), V3 = (v = 0) => ({ value: new THREE.Vector3(v, v, v) }), M4 = () => ({ value: new THREE.Matrix4() }), V4s = (n) => ({ value: Array.from({ length: n }, () => new THREE.Vector4()) }), V3s = (n) => ({ value: Array.from({ length: n }, () => new THREE.Vector3()) });

const F_BRIGHT = `uniform sampler2D tSrc, tVol; uniform vec2 uTexel; varying vec2 vUv;
void main() {
  vec3 c = (min(texture2D(tSrc, vUv + uTexel * vec2(-1., -1.)).rgb, 40.) + min(texture2D(tSrc, vUv + uTexel * vec2(1., -1.)).rgb, 40.) + min(texture2D(tSrc, vUv + uTexel * vec2(-1., 1.)).rgb, 40.) + min(texture2D(tSrc, vUv + uTexel * vec2(1., 1.)).rgb, 40.)) * .25;
  vec4 q = texture2D(tVol, vUv); c = c * q.a + q.rgb; float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * (max(l - 1.1, 0.) / max(l, 1e-4)), 1.);
}`;
const F_DOWN = `uniform sampler2D tSrc; uniform vec2 uTexel; varying vec2 vUv;
void main() { gl_FragColor = vec4((texture2D(tSrc, vUv + uTexel * vec2(-1., -1.)).rgb + texture2D(tSrc, vUv + uTexel * vec2(1., -1.)).rgb + texture2D(tSrc, vUv + uTexel * vec2(-1., 1.)).rgb + texture2D(tSrc, vUv + uTexel * vec2(1., 1.)).rgb) * .25, 1.); }`;
const F_UP = `uniform sampler2D tSrc; uniform vec2 uTexel; varying vec2 vUv;
void main() {
  vec3 c = texture2D(tSrc, vUv).rgb * 4.;
  c += (texture2D(tSrc, vUv + uTexel * vec2(-1., 0.)).rgb + texture2D(tSrc, vUv + uTexel * vec2(1., 0.)).rgb + texture2D(tSrc, vUv + uTexel * vec2(0., -1.)).rgb + texture2D(tSrc, vUv + uTexel * vec2(0., 1.)).rgb) * 2.;
  c += texture2D(tSrc, vUv + uTexel * vec2(-1., -1.)).rgb + texture2D(tSrc, vUv + uTexel * vec2(1., -1.)).rgb + texture2D(tSrc, vUv + uTexel * vec2(-1., 1.)).rgb + texture2D(tSrc, vUv + uTexel * vec2(1., 1.)).rgb;
  gl_FragColor = vec4(c / 16., 1.);
}`;
// 接觸陰影（GTAO）：r = 沒被旁邊東西擋住的比例、g = 離鏡頭多遠。深度小於 .0012 的是手上的東西，當作不存在
const F_AO = (dirs) => `uniform sampler2D tDepth; uniform vec2 uTan, uNF, uTexel; uniform float uPxK; varying vec2 vUv;
float lz(vec2 uv) { float d = texture2D(tDepth, uv).r; if (d < .0012) return uNF.y; float n = uNF.x, f = uNF.y; return n * f / (f - d * (f - n)); }
vec3 vp(vec2 uv) { float z = lz(uv); return vec3((uv * 2. - 1.) * uTan * z, -z); }
void main() {
  float z = lz(vUv); if (z > 110.) { gl_FragColor = vec4(1., texture2D(tDepth, vUv).r < .0012 ? .5 : min(z, 400.), 0., 1.); return; }
  ${dirs ? `vec3 P = vp(vUv), V = normalize(-P);
  vec3 r1 = vp(vUv + vec2(uTexel.x, 0.)) - P, l1 = P - vp(vUv - vec2(uTexel.x, 0.)), u1 = vp(vUv + vec2(0., uTexel.y)) - P, d1 = P - vp(vUv - vec2(0., uTexel.y));
  vec3 N = normalize(cross(abs(r1.z) < abs(l1.z) ? r1 : l1, abs(u1.z) < abs(d1.z) ? u1 : d1));
  float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))), ig2 = fract(ign * 7.31 + .5), R = 1.1, rp = min(R * uPxK / z, .22), vis = 0.;
  for (int i = 0; i < ${dirs}; i++) {
    float an = (float(i) + ign) * 3.14159265 / float(${dirs}); vec2 w = vec2(cos(an), sin(an)); vec3 sd = vec3(w, 0.), od = sd - dot(sd, V) * V, ax = normalize(cross(od, V)), pn = N - ax * dot(N, ax);
    float lp = length(pn), cn = clamp(dot(pn, V) / max(lp, 1e-4), -1., 1.), n = sign(dot(od, pn)) * acos(cn), hA = -1., hB = -1.;
    for (int s = 0; s < 4; s++) {
      float q = (float(s) + ig2) / 4.; vec2 o = w * vec2(uTan.y / uTan.x, 1.) * max(rp * q * q, uTexel.y * float(s + 1));
      vec3 a = vp(vUv + o) - P, b = vp(vUv - o) - P; float la = length(a), lb = length(b);
      hA = max(hA, mix(-1., dot(a, V) / la, clamp((R - la) / (R * .7), 0., 1.))); hB = max(hB, mix(-1., dot(b, V) / lb, clamp((R - lb) / (R * .7), 0., 1.)));
    }
    float h1 = n + max(-acos(clamp(hB, -1., 1.)) - n, -1.5707963), h2 = n + min(acos(clamp(hA, -1., 1.)) - n, 1.5707963), sn = sin(n);
    vis += lp * .25 * ((-cos(2. * h1 - n) + cn + 2. * h1 * sn) + (-cos(2. * h2 - n) + cn + 2. * h2 * sn));
  }
  gl_FragColor = vec4(clamp(vis / float(${dirs}), 0., 1.), z, 0., 1.);` : 'gl_FragColor = vec4(1., z, 0., 1.);'}
}`;
const F_AOB = `uniform sampler2D tSrc; uniform vec2 uDir; varying vec2 vUv;
void main() { vec2 c = texture2D(tSrc, vUv).rg; float s = c.r, w = 1.; for (int i = -3; i <= 3; i++) { if (i == 0) continue; vec2 t = texture2D(tSrc, vUv + uDir * float(i)).rg; float k = exp(-float(i * i) * .12) * max(0., 1. - abs(t.g - c.g) / (.04 * c.g + .03)); s += t.r * k; w += k; } gl_FragColor = vec4(s / w, c.g, 0., 1.); }`;

// 體積煙＋光束：沿著視線一步一步走，每一步問「這裡有多少煙、照得到多少光」。
// uSm = 整間倉庫的煙有多濃；uPuff = 剛炸開的一團一團（xyz、半徑）、uPd = 各團多濃；uLamp = 吊燈；uFlash = 爆炸的火光（xyz、強度）
const F_VOL = (n) => `precision highp sampler3D; uniform sampler2D tZ, tShadow; uniform sampler3D tN; uniform vec2 uTan; uniform mat4 uCamW, uShM; uniform vec3 uCam, uSunD, uSunC, uAmb, uLampC; uniform float uSm, uDust, uT, uSh, uLampK, uStorm; uniform vec3 uLamp[${N_LAMP}]; uniform vec4 uFlash[${N_FLASH}], uPuff[${N_PUFF}]; uniform vec3 uFlashC[${N_FLASH}]; uniform float uPd[${N_PUFF}]; uniform int uNP; varying vec2 vUv;
#include <packing>
${INSIDE}
void main() {
  float z = texture2D(tZ, vUv).g; vec3 vd = vec3((vUv * 2. - 1.) * uTan, -1.), wd = mat3(uCamW) * vd; float kl = length(wd), tE = min(z * kl, 58.); wd /= kl;
  float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))), T = 1., cs = dot(wd, uSunD), g = .55, ph = min((1. - g * g) / pow(1. + g * g - 2. * g * cs, 1.5) * .3, 1.4) + .22; vec3 C = vec3(0.); float t0 = 0.;
  float lay = mix(8.5, -3., sqrt(uSm));
  for (int i = 0; i < ${n}; i++) {
    float a = (float(i) + 1.) / float(${n}), t1 = tE * mix(a, a * a, .65), dt = t1 - t0, t = t0 + dt * j; t0 = t1; vec3 p = uCam + wd * t;
    vec3 w = p * .085 + vec3(uT * .006, -uT * .010, uT * .004); float nz = texture(tN, w).r * .62 + texture(tN, w * 2.9 + vec3(0., -uT * .02, uT * .008)).r * .38;
    float ins = smokeIn(p); float d = uDust * (.25 + .75 * ins) + uStorm * .085 * smoothstep(.15, .8, nz) * (1. - ins) * smoothstep(26., 4., p.y) + ins * uSm * uSm * .40 * (.22 + .78 * smoothstep(lay - 3., lay + 3., p.y)) * smoothstep(.22, .72, nz) * 1.5 + ins * uSm * uSm * .035;
    float pf = 0.; for (int k = 0; k < uNP; k++) { vec3 q = p - uPuff[k].xyz; float R = uPuff[k].w, l = length(q * vec3(1., 1.15, 1.)) / R; if (l < 1.2) { vec3 u = q * (.62 / sqrt(R)) + float(k) * .37; float bn = texture(tN, u * .55 + vec3(0., -uT * .05, 0.)).r * .62 + texture(tN, u * 1.5 + vec3(0., -uT * .09, 0.)).r * .38, e = smoothstep(.02, .30, .92 - l + (bn - .5) * 1.5); d += uPd[k] * e * 1.15; pf = max(pf, e * (.55 + .45 * smoothstep(.62, .38, bn + q.y / R * .16))); } }
    vec3 L = uAmb * mix(vec3(3.6, 3.3, 3.1) * mix(vec3(1.), vec3(.95, .55, .32), uStorm), vec3(1.), ins);
    if (uSh > .5) { vec3 sc = (uShM * vec4(p, 1.)).xyz; if (sc.x > 0. && sc.x < 1. && sc.y > 0. && sc.y < 1. && sc.z < 1.) L += uSunC * ph * (1. - .62 * uSm * ins) * (1. - .7 * uStorm) * step(sc.z - .0008, unpackRGBAToDepth(texture2D(tShadow, sc.xy))) * exp(-d * 1.2); }
    for (int k = 0; k < ${N_LAMP}; k++) { vec3 q = p - uLamp[k]; float l2 = dot(q, q), l = sqrt(l2); L += uLampC * uLampK * smoothstep(.30, .80, -q.y / max(l, .01)) / (1. + l2 * .16); }
    for (int k = 0; k < ${N_FLASH}; k++) if (uFlash[k].w > .01) { vec3 q = p - uFlash[k].xyz; L += uFlashC[k] * uFlash[k].w / (1. + dot(q, q) * .55); }
    L += uSunC * uSm * .10 * ins; L *= mix(1., mix(1.25, .58, smoothstep(.34, .66, nz)), uSm); L *= mix(vec3(1.), vec3(.50, .43, .38), pf);
    float al = 1. - exp(-d * dt); C += T * al * L * .9; T *= 1. - al; if (T < .01) { T = 0.; break; }
  }
  gl_FragColor = vec4(C, T);
}`;
const F_VBLUR = `uniform sampler2D tSrc, tZ; uniform vec2 uDir; varying vec2 vUv;
void main() { float z = texture2D(tZ, vUv).g, w = 0.; vec4 s = vec4(0.); for (int i = -3; i <= 3; i++) { vec2 p = vUv + uDir * float(i); float k = exp(-float(i * i) * .16) * (1e-4 + max(0., 1. - abs(texture2D(tZ, p).g - z) / (.10 * z + .08))); s += texture2D(tSrc, p) * k; w += k; } gl_FragColor = s / w; }`;
// 自動曝光：像眼睛一樣慢慢適應（幅度不大）
const F_EXPO = `uniform sampler2D tSrc, tVol, tOld; uniform float uK; varying vec2 vUv;
void main() { float s = 0.; for (int y = 0; y < 5; y++) for (int x = 0; x < 7; x++) { vec2 p = (vec2(float(x), float(y)) + .5) / vec2(7., 5.); vec4 q = texture2D(tVol, p); s += log(max(dot(min(texture2D(tSrc, p).rgb * q.a + q.rgb, vec3(3.)), vec3(.2126, .7152, .0722)), .01)); } float t = clamp(pow(.19 / exp(s / 35.), .5), .5, 1.7); gl_FragColor = vec4(mix(texture2D(tOld, vec2(.5)).r, t, uK)); }`;

const F_FINAL = `uniform sampler2D tDepth, tScene, tBloom, tVol, tZ, tAO, tExpo; uniform float uFx, uBloom, uVig, uTime, uGrain, uAsp, uSharp, uMB, uAO, uWhite, uDaze, uCough; uniform vec2 uPx, uTan; uniform vec3 uTint, uShad, uHigh; uniform vec4 uShock[${N_SHOCK}]; uniform mat4 uCamW, uPVP; varying vec2 vUv;
float h21(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec3 tm(vec3 c) { return c / (1. + max(c.r, max(c.g, c.b))); } float lu(vec3 c) { return sqrt(dot(c, vec3(.299, .587, .114))); }
void main() {
  vec2 uv = vUv;
  for (int i = 0; i < ${N_SHOCK}; i++) if (uShock[i].w > 0.) { vec2 d = (vUv - uShock[i].xy) * vec2(uAsp, 1.); float l = length(d), w = uShock[i].z * .28 + .01, k = 1. - smoothstep(0., w, abs(l - uShock[i].z)); uv -= (d / max(l, 1e-3)) / vec2(uAsp, 1.) * k * uShock[i].w; }
  if (uDaze > 0.) uv += vec2(sin(vUv.y * 9. + uTime * 5.), cos(vUv.x * 7. + uTime * 4.)) * .004 * uDaze;      // 被炸昏的時候畫面晃
  vec3 col = texture2D(tScene, uv).rgb; float z0 = texture2D(tZ, uv).g; float dF = texture2D(tDepth, uv).r; bool hand = dF < .0012; if (!hand && z0 < .51) { for (int i = 0; i < 4; i++) { float q = texture2D(tZ, uv + vec2(i < 2 ? -3. : 3., i == 0 || i == 2 ? -3. : 3.) * uPx).g; if (q > .51) { z0 = q; break; } } }
  float eg = 0.;
  if (uFx > 0. && !hand || uFx > 1.) {                                              // 便宜的反鋸齒（FXAA）：沿著邊的方向抹一下
    float ex = texture2D(tExpo, vec2(.5)).r; vec3 m = tm(col * ex); float lm = lu(m), a = lu(tm(texture2D(tScene, uv - uPx).rgb * ex)), b = lu(tm(texture2D(tScene, uv + vec2(uPx.x, -uPx.y)).rgb * ex)), c = lu(tm(texture2D(tScene, uv + vec2(-uPx.x, uPx.y)).rgb * ex)), d = lu(tm(texture2D(tScene, uv + uPx).rgb * ex)), lo = min(lm, min(min(a, b), min(c, d))), hi = max(lm, max(max(a, b), max(c, d)));
    if (hi - lo > max(.025, hi * .10)) { eg = 1.; vec2 dr = vec2(c + d - a - b, a + c - b - d); dr = clamp(dr / (min(abs(dr.x), abs(dr.y)) + max((a + b + c + d) * .03125, .0078)), -8., 8.) * uPx;
      vec3 A = .5 * (tm(texture2D(tScene, uv - dr * .1667).rgb * ex) + tm(texture2D(tScene, uv + dr * .1667).rgb * ex)), B = A * .5 + .25 * (tm(texture2D(tScene, uv - dr * .5).rgb * ex) + tm(texture2D(tScene, uv + dr * .5).rgb * ex)); float lb = lu(B); vec3 r = lb < lo || lb > hi ? A : B; col = r / max(1. - max(r.r, max(r.g, r.b)), .004) / ex; }
  }
  if (uSharp > 0. && eg < .5) { vec3 b = texture2D(tScene, uv + vec2(uPx.x, 0.)).rgb + texture2D(tScene, uv - vec2(uPx.x, 0.)).rgb + texture2D(tScene, uv + vec2(0., uPx.y)).rgb + texture2D(tScene, uv - vec2(0., uPx.y)).rgb, d = col - b * .25; col += clamp(d, -.12 * (col + .02), .12 * (col + .02)) * uSharp * 2.; }
  if (uMB > 0. && !hand) {                                                          // 動態模糊：只看鏡頭轉多快
    float z = min(z0, 200.); vec4 w = uCamW * vec4((vUv * 2. - 1.) * uTan * z, -z, 1.), c = uPVP * w; vec2 v = clamp((vUv - (c.xy / c.w * .5 + .5)) * uMB, -.03, .03);
    if (c.w > 0. && length(v / uPx) > 1.5) { float t = 1.; for (int i = 1; i <= 7; i++) { vec2 p = uv - v * (float(i) / 7. - .5 + (h21(vUv * 913. + uTime) - .5) * .14); float ok = step(.51, texture2D(tZ, p).g); col += texture2D(tScene, p).rgb * ok; t += ok; } col /= t; }
  }
  if (!hand) {
    float lum = dot(col, vec3(.2126, .7152, .0722)); col *= mix(1., texture2D(tAO, uv).r, uAO * (1. - smoothstep(.8, 2.5, lum)));
    vec4 s = vec4(0.); float t = 0.; for (int i = 0; i < 5; i++) { vec2 p = uv + (i == 0 ? vec2(0.) : vec2(i < 3 ? -1. : 1., i == 1 || i == 3 ? -1. : 1.)) * uPx * 2.4; float q = texture2D(tZ, p).g, k = (q > .51 ? 1e-3 : 1e-6) + max(0., 1. - abs(q - z0) / (.08 * z0 + .06)); s += texture2D(tVol, p) * k; t += k; } s /= t;
    col = col * s.a + s.rgb;
  }
  col += texture2D(tBloom, uv).rgb * uBloom; col *= texture2D(tExpo, vec2(.5)).r * uTint;
  float vg = smoothstep(.3, .95, length(vUv - .5) * 1.25); col *= 1. - uVig * vg; col = mix(col, col * vec3(.55, .5, .45), uCough * vg); col += uWhite;
  gl_FragColor = vec4(max(col, 0.), 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  vec3 o = clamp(gl_FragColor.rgb, 0., 1.); float l = dot(o, vec3(.299, .587, .114));
  o = mix(o, o * o * (3. - 2. * o), .16); o *= mix(uShad, uHigh, smoothstep(.12, .78, l));
  gl_FragColor.rgb = o + (h21(vUv * 1000. + fract(uTime) * 100.) - .5) * uGrain;
}`;

let _n3 = null;                                                   // 可以無縫重複的立體雜訊（煙的厚薄）
function noise3() {
  if (_n3) return _n3; const N = 48, d = new Uint8Array(N * N * N), h = (x, y, z, m) => { x = ((x % m) + m) % m; y = ((y % m) + m) % m; z = ((z % m) + m) % m; let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 2147483647) + m * 1013; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967295; };
  const S = (t) => t * t * (3 - 2 * t), L = (a, b, t) => a + (b - a) * t, vn = (x, y, z, m) => { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), u = S(x - i), v = S(y - j), w = S(z - k); return L(L(L(h(i, j, k, m), h(i + 1, j, k, m), u), L(h(i, j + 1, k, m), h(i + 1, j + 1, k, m), u), v), L(L(h(i, j, k + 1, m), h(i + 1, j, k + 1, m), u), L(h(i, j + 1, k + 1, m), h(i + 1, j + 1, k + 1, m), u), v), w); };
  for (let z = 0, o = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++, o++) d[o] = 255 * Math.min(1, Math.max(0, 0.5 + (vn((x / N) * 6, (y / N) * 6, (z / N) * 6, 6) * 0.65 + vn((x / N) * 12, (y / N) * 12, (z / N) * 12, 12) * 0.35 - 0.5) * 1.45));
  const t = _n3 = new THREE.Data3DTexture(d, N, N, N); t.format = THREE.RedFormat; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t;
}

const _v = new THREE.Vector3(), LEVELS = 6;
export class Post {
  constructor(r) {
    this.r = r; this.w = this.h = 0; this.rt = null; this.mips = []; this.Q = null; this.tri = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)), null); this.tri.frustumCulled = false;
    this.qs = new THREE.Scene(); this.qs.add(this.tri); this.qc = new THREE.Camera();
    this.mBright = mk(F_BRIGHT, { tSrc: T0(), tVol: T0(), uTexel: V2() }); this.mDown = mk(F_DOWN, { tSrc: T0(), uTexel: V2() }); this.mUp = mk(F_UP, { tSrc: T0(), uTexel: V2() }, { blending: THREE.AdditiveBlending, transparent: true });
    this.mAoB = mk(F_AOB, { tSrc: T0(), uDir: V2() }); this.mVB = mk(F_VBLUR, { tSrc: T0(), tZ: T0(), uDir: V2() }); this.mExpo = mk(F_EXPO, { tSrc: T0(), tVol: T0(), tOld: T0(), uK: F(1) });
    this.vu = { tZ: T0(), tShadow: T0(), tN: T0(), uTan: V2(), uCamW: M4(), uShM: M4(), uCam: V3(), uSunD: V3(), uSunC: V3(), uAmb: V3(), uLampC: V3(), uLampK: F(1), uSm: F(0), uDust: F(0.004), uStorm: F(0), uT: F(0), uSh: F(0), uLamp: V3s(N_LAMP), uFlash: V4s(N_FLASH), uFlashC: V3s(N_FLASH), uPuff: V4s(N_PUFF), uPd: { value: new Float32Array(N_PUFF) }, uNP: F(0) };
    this.mFinal = mk(F_FINAL, { tDepth: T0(), tScene: T0(), tBloom: T0(), tVol: T0(), tZ: T0(), tAO: T0(), tExpo: T0(), uFx: F(0), uBloom: F(0.13), uVig: F(0.3), uTime: F(0), uGrain: F(0.016), uAsp: F(1), uSharp: F(0.4), uMB: F(0), uAO: F(0.9), uWhite: F(0), uDaze: F(0), uCough: F(0), uPx: V2(), uTan: V2(), uTint: V3(1), uShad: V3(1), uHigh: V3(1), uShock: V4s(N_SHOCK), uCamW: M4(), uPVP: M4() }, { toneMapped: true });
    this.mFinal.uniforms.uShad.value.set(0.97, 0.985, 1.05); this.mFinal.uniforms.uHigh.value.set(1.03, 1.0, 0.955);
    this.shocks = Array.from({ length: N_SHOCK }, () => ({ p: new THREE.Vector3(), t: 9, r: 1 })); this.sn = 0; this.mblur = 0.5; this.prev = new THREE.Matrix4(); this.fresh = true; this.sun = null;
  }
  configure(Q, w, h) {
    if (Q === this.Q && w === this.w && h === this.h) return; this.Q = Q; this.w = w; this.h = h; if (!w || !h) return;
    if (this.rt) { this.rt.depthTexture.dispose(); this.rt.dispose(); for (const m of [...this.mips, this.aoA, this.aoB, this.voA, this.voB, this.exA, this.exB]) m.dispose(); this.mAo.dispose(); this.mVol.dispose(); }
    this.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: Q.msaa, depthBuffer: true, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) });
    const m = (a, b) => new THREE.WebGLRenderTarget(Math.max(2, Math.round(a)), Math.max(2, Math.round(b)), { type: THREE.HalfFloatType, depthBuffer: false }); this.mips = []; let mw = w, mh = h; for (let i = 0; i < LEVELS; i++) { mw /= 2; mh /= 2; this.mips.push(m(mw, mh)); }
    const k = Math.min(0.5, 1200 / w); this.aoA = m(w * k, h * k); this.aoB = m(w * k, h * k); this.voA = m(w * Q.vr, h * Q.vr); this.voB = m(w * Q.vr, h * Q.vr); this.exA = m(2, 2); this.exB = m(2, 2);
    this.mAo = mk(F_AO(Q.ao), { tDepth: T0(), uTan: V2(), uNF: V2(), uTexel: V2(), uPxK: F(1) }); this.mVol = mk(F_VOL(Q.vol), this.vu); this.vu.tN.value = noise3(); this.mFinal.uniforms.uAO.value = Q.ao ? 0.9 : 0; this.mFinal.uniforms.uFx.value = Q.msaa ? 0 : 2; this.fresh = true;
  }
  shock(x, y, z, r) { const s = this.shocks[this.sn]; this.sn = (this.sn + 1) % N_SHOCK; s.p.set(x, y, z); s.t = 0; s.r = r; }
  _q(mat, target) { this.tri.material = mat; this.r.setRenderTarget(target); this.r.render(this.qs, this.qc); }
  render(scene, cam, dt) {
    const r = this.r, u = this.mFinal.uniforms, V = this.vu, m = this.mips, ty = Math.tan((cam.fov * Math.PI) / 360), tx = ty * cam.aspect; r.autoClear = true;
    r.setRenderTarget(this.rt); r.render(scene, cam);
    const A = this.mAo.uniforms, B = this.mAoB.uniforms, hw = this.aoA.width, hh = this.aoA.height; A.tDepth.value = this.rt.depthTexture; A.uTan.value.set(tx, ty); A.uNF.value.set(cam.near, cam.far); A.uTexel.value.set(1 / hw, 1 / hh); A.uPxK.value = 0.5 / ty; this._q(this.mAo, this.aoA);
    if (this.Q.ao) { B.tSrc.value = this.aoA.texture; B.uDir.value.set(1 / hw, 0); this._q(this.mAoB, this.aoB); B.tSrc.value = this.aoB.texture; B.uDir.value.set(0, 1 / hh); this._q(this.mAoB, this.aoA); }
    const sh = this.sun && this.sun.castShadow && this.sun.shadow.map; V.tZ.value = this.aoA.texture; V.uTan.value.set(tx, ty); V.uCamW.value.copy(cam.matrixWorld); V.uCam.value.setFromMatrixPosition(cam.matrixWorld); V.uT.value = u.uTime.value; V.uSh.value = sh ? 1 : 0; if (sh) { V.tShadow.value = sh.texture; V.uShM.value.copy(this.sun.shadow.matrix); }
    this._q(this.mVol, this.voA); const C = this.mVB.uniforms, vw = this.voA.width, vh = this.voA.height; C.tZ.value = this.aoA.texture; C.tSrc.value = this.voA.texture; C.uDir.value.set(1 / vw, 0); this._q(this.mVB, this.voB); C.tSrc.value = this.voB.texture; C.uDir.value.set(0, 1 / vh); this._q(this.mVB, this.voA);
    this.mBright.uniforms.tSrc.value = this.rt.texture; this.mBright.uniforms.tVol.value = this.voA.texture; this.mBright.uniforms.uTexel.value.set(0.5 / this.w, 0.5 / this.h); this._q(this.mBright, m[0]);
    for (let i = 1; i < LEVELS; i++) { this.mDown.uniforms.tSrc.value = m[i - 1].texture; this.mDown.uniforms.uTexel.value.set(0.5 / m[i - 1].width, 0.5 / m[i - 1].height); this._q(this.mDown, m[i]); }
    { const e = this.mExpo.uniforms; e.tSrc.value = this.rt.texture; e.tVol.value = this.voA.texture; e.tOld.value = this.exB.texture; e.uK.value = this.fresh ? 1 : 1 - Math.exp(-dt * 2.2); this._q(this.mExpo, this.exA); const t = this.exA; this.exA = this.exB; this.exB = t; }
    r.autoClear = false; for (let i = LEVELS - 2; i >= 0; i--) { this.mUp.uniforms.tSrc.value = m[i + 1].texture; this.mUp.uniforms.uTexel.value.set(1 / m[i + 1].width, 1 / m[i + 1].height); this._q(this.mUp, m[i]); } r.autoClear = true;
    this.shocks.forEach((s, i) => { const q = u.uShock.value[i]; s.t += dt; const k = s.t / 0.34; if (k >= 1) { q.w = 0; return; } _v.copy(s.p).project(cam); const D = cam.position.distanceTo(s.p), sc = 1 / (Math.max(1.5, D) * ty * 2); q.set(_v.x * 0.5 + 0.5, _v.y * 0.5 + 0.5, s.r * 2.2 * (1 - (1 - k) * (1 - k)) * sc, _v.z < 1 ? 0.03 * (1 - k) * Math.min(1, 7 / D) : 0); });
    u.tDepth.value = this.rt.depthTexture; u.tScene.value = this.rt.texture; u.tBloom.value = m[0].texture; u.tVol.value = this.voA.texture; u.tZ.value = u.tAO.value = this.aoA.texture; u.tExpo.value = this.exB.texture; u.uTime.value = (u.uTime.value + dt) % 1000; u.uAsp.value = this.w / this.h; u.uPx.value.set(1 / this.w, 1 / this.h); u.uTan.value.set(tx, ty);
    u.uMB.value = this.fresh ? 0 : this.mblur * Math.min(1.5, 0.0166 / Math.max(dt, 0.004)); u.uCamW.value.copy(cam.matrixWorld); u.uPVP.value.copy(this.prev); this._q(this.mFinal, null); this.prev.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); this.fresh = false;
  }
}
