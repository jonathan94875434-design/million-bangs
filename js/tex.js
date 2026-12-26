import * as THREE from 'three';

// 材質：assets/tex 的實景照片（Poly Haven，CC0），以及用畫布畫的鞭炮箱、告示、紙屑。
// 照片檔的格式：<名>-c.webp 顏色、<名>-g.webp 四格灰階（左上 法線x、右上 法線y、左下 粗糙度、右下 高度）
const VS = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const SPLIT = `varying vec2 vUv; uniform sampler2D tG; uniform float uMode, uMet, uHalf; float q(vec2 o) { return texture2D(tG, clamp(vUv, vec2(uHalf), vec2(1. - uHalf)) * .5 + o).r; }
void main() { if (uMode < .5) { vec2 n = vec2(q(vec2(0., .5)), q(vec2(.5, .5))) * 2. - 1.; gl_FragColor = vec4(n * .5 + .5, sqrt(max(0., 1. - dot(n, n))) * .5 + .5, 1.); } else gl_FragColor = vec4(1., q(vec2(0.)), uMet, 1.); }`;
const BUMP = `varying vec2 vUv; uniform sampler2D tG; uniform vec2 uPx; uniform float uK; void main() { float a = texture2D(tG, vUv - vec2(uPx.x, 0.)).r, b = texture2D(tG, vUv + vec2(uPx.x, 0.)).r, c = texture2D(tG, vUv - vec2(0., uPx.y)).r, d = texture2D(tG, vUv + vec2(0., uPx.y)).r; gl_FragColor = vec4(normalize(vec3((a - b) * uK, (c - d) * uK, 1.)) * .5 + .5, 1.); }`;

export class Tex {
  constructor(r) { this.r = r; this.an = Math.min(12, r.capabilities.getMaxAnisotropy()); this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.sc = new THREE.Scene(); this.sc.add(this.quad); this.cam = new THREE.Camera(); }
  _blit(mat, w, h) {
    const rt = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: this.an });
    this.quad.material = mat; const p = this.r.getRenderTarget(); this.r.setRenderTarget(rt); this.r.render(this.sc, this.cam); this.r.setRenderTarget(p); return rt.texture;
  }
  async _img(url, srgb) { const r = await fetch(url); if (!r.ok) throw new Error('材質載入失敗：' + url); const b = await createImageBitmap(await r.blob(), { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); const t = new THREE.Texture(b); t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = this.an; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.needsUpdate = true; return t; }
  // 一種照片材質 → { map, normalMap, roughnessMap, metalnessMap }
  async photo(name, met = 0) {
    const [c, g] = await Promise.all([this._img(`assets/tex/${name}-c.webp`, true), this._img(`assets/tex/${name}-g.webp`, false)]); g.generateMipmaps = false; g.minFilter = THREE.LinearFilter;
    const m = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: SPLIT, uniforms: { tG: { value: g }, uMode: { value: 0 }, uMet: { value: met }, uHalf: { value: 1 / 2048 } }, depthTest: false, depthWrite: false }), n = this._blit(m, 1024, 1024); m.uniforms.uMode.value = 1; const rm = this._blit(m, 1024, 1024); g.dispose(); m.dispose(); return { map: c, normalMap: n, roughnessMap: rm, metalnessMap: rm };
  }
  canvas(c, srgb = true, rep = false) { const t = new THREE.CanvasTexture(c); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = this.an; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; }
  bump(c, k) { const t = this.canvas(c, false); t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; const m = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: BUMP, uniforms: { tG: { value: t }, uPx: { value: new THREE.Vector2(1 / c.width, 1 / c.height) }, uK: { value: k } }, depthTest: false, depthWrite: false }), o = this._blit(m, c.width, c.height); t.dispose(); m.dispose(); return o; }
}

const SERIF = '"Noto Serif TC","Songti TC","PMingLiU",serif', SANS = '"Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif';
export const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
const R = (() => { let s = 12345; return () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; }; })();

// 鞭炮箱：一張圖四排 = 四種箱子，每一排由左到右是 正面、側面、上面。另外畫一張高度圖（膠帶、摺邊、紙板的紋路）
export const BOX = { W: 2048, H: 2048, row: 512, f: [0, 768], s: [768, 640], t: [1408, 616] };
export function boxCanvas() {
  const [c, x] = cv(BOX.W, BOX.H), [b, y] = cv(BOX.W, BOX.H); y.fillStyle = '#808080'; y.fillRect(0, 0, b.width, b.height);
  const KIND = [
    { bg: '#a3161a', bg2: '#7d0d12', ink: '#f2c14e', name: '大地紅', sub: '一百響', kraft: false },
    { bg: '#b98b58', bg2: '#a07444', ink: '#a5161b', name: '爆竹', sub: '試放品 · 100 發', kraft: true },
    { bg: '#8f1016', bg2: '#6b090e', ink: '#ffe9b8', name: '滿堂彩', sub: '連珠鞭炮', kraft: false },
    { bg: '#d29a1f', bg2: '#b27d10', ink: '#8d0f14', name: '開門見喜', sub: '100 發裝', kraft: false },
  ];
  const paper = (X, Y, W, H, k) => {
    const g = x.createLinearGradient(X, Y, X, Y + H); g.addColorStop(0, k.bg); g.addColorStop(1, k.bg2); x.fillStyle = g; x.fillRect(X, Y, W, H);
    for (let i = 0; i < (k.kraft ? 2600 : 1100); i++) { const a = R() * 0.10; x.fillStyle = R() < 0.5 ? `rgba(0,0,0,${a})` : `rgba(255,235,200,${a * 0.8})`; x.fillRect(X + R() * W, Y + R() * H, 1 + R() * (k.kraft ? 14 : 5), 1); }
    y.strokeStyle = 'rgba(0,0,0,.10)'; for (let i = 0; i < W; i += 9) { y.beginPath(); y.moveTo(X + i, Y); y.lineTo(X + i, Y + H); y.stroke(); }              // 瓦楞紙一條一條的
    for (let i = 0; i < 16; i++) { const px = X + R() * W, py = Y + R() * H, r = 10 + R() * 50, q = x.createRadialGradient(px, py, 0, px, py, r); q.addColorStop(0, `rgba(30,12,6,${0.05 + R() * 0.12})`); q.addColorStop(1, 'rgba(30,12,6,0)'); x.fillStyle = q; x.fillRect(X, Y, W, H); }
  };
  const tape = (X, Y, W, H, k) => { x.fillStyle = k.kraft ? 'rgba(214,178,120,.62)' : 'rgba(225,190,120,.42)'; x.fillRect(X, Y, W, H); x.fillStyle = 'rgba(255,255,255,.13)'; x.fillRect(X, Y, W, Math.max(2, H * 0.05)); y.fillStyle = '#a0a0a0'; y.fillRect(X, Y, W, H); };
  KIND.forEach((k, r) => {
    const Y = r * BOX.row, H = BOX.row; x.save(); x.beginPath(); x.rect(0, Y, BOX.W, H); x.clip(); for (const f of ['f', 's', 't']) paper(BOX[f][0], Y, BOX[f][1] + 8, H, k);
    { // 正面：框、大字、三個圖示
      const [X, W] = BOX.f, m = 30; x.strokeStyle = k.ink; x.lineWidth = 7; x.strokeRect(X + m, Y + m, W - m * 2, H - m * 2); x.lineWidth = 2.5; x.strokeRect(X + m + 13, Y + m + 13, W - m * 2 - 26, H - m * 2 - 26);
      x.fillStyle = k.ink; x.textAlign = 'center'; x.textBaseline = 'middle'; const n = k.name.length, fs = n > 3 ? 138 : n > 2 ? 182 : 214; x.font = `900 ${fs}px ${SERIF}`; x.fillText(k.name, X + W / 2, Y + H * 0.41); x.font = `700 46px ${SANS}`; x.fillText(k.sub, X + W / 2, Y + H * 0.70);
      x.font = `700 23px ${SANS}`; x.globalAlpha = 0.82; x.fillText('嚴禁煙火　小心輕放　保持乾燥', X + W / 2, Y + H * 0.835); x.globalAlpha = 1;
      x.save(); x.translate(X + W - 122, Y + 122); x.rotate(Math.PI / 4); x.fillStyle = '#e8731a'; x.fillRect(-44, -44, 88, 88); x.strokeStyle = '#1a0f08'; x.lineWidth = 4; x.strokeRect(-38, -38, 76, 76); x.restore(); x.fillStyle = '#1a0f08'; x.font = `900 25px ${SANS}`; x.fillText('1.4G', X + W - 122, Y + 118); x.font = `700 15px ${SANS}`; x.fillText('爆炸物', X + W - 122, Y + 142);
      if (!k.kraft) { x.strokeStyle = k.ink; x.lineWidth = 5; for (const s of [-1, 1]) for (let i = 0; i < 7; i++) { const px = X + W / 2 + s * 318, py = Y + 165 + i * 32; x.beginPath(); x.moveTo(px, py - 12); x.lineTo(px + s * 15, py + 10); x.moveTo(px, py - 12); x.lineTo(px - s * 15, py + 10); x.stroke(); } }
    }
    { const [X, W] = BOX.s; x.strokeStyle = k.ink; x.lineWidth = 5; x.strokeRect(X + 30, Y + 30, W - 60, H - 60); x.fillStyle = k.ink; x.textAlign = 'center'; x.font = `900 200px ${SERIF}`; x.fillText(k.kraft ? '爆' : '囍', X + W / 2, Y + H * 0.44); x.font = `700 34px ${SANS}`; x.fillText('淨重 1.8 公斤 · 100 發', X + W / 2, Y + H * 0.76); x.fillStyle = 'rgba(240,232,214,.9)'; x.fillRect(X + 62, Y + 62, 150, 66); x.fillStyle = '#17120d'; for (let i = 0; i < 40; i++) if (R() < 0.58) x.fillRect(X + 72 + i * 3.3, Y + 70, 1 + R() * 2, 50); tape(X + W / 2 - 42, Y, 84, 86, k); }
    { const [X, W] = BOX.t; x.fillStyle = 'rgba(20,8,4,.5)'; x.fillRect(X, Y + H / 2 - 2, W, 4); y.fillStyle = '#202020'; y.fillRect(X, Y + H / 2 - 3, W, 6); tape(X, Y + H / 2 - 48, W, 96, k); x.fillStyle = k.ink; x.globalAlpha = 0.85; x.font = `900 78px ${SERIF}`; x.textAlign = 'center'; x.fillText(k.name, X + W * 0.5, Y + H * 0.22); x.globalAlpha = 1; x.save(); x.translate(X + W * 0.8, Y + H * 0.8); x.rotate(-0.18); x.strokeStyle = 'rgba(20,50,120,.75)'; x.lineWidth = 5; x.strokeRect(-72, -30, 144, 60); x.fillStyle = 'rgba(20,50,120,.8)'; x.font = `900 34px ${SANS}`; x.fillText('待試放', 0, 2); x.restore(); }
    x.restore();
  });
  return [c, b];
}
// 地上的紅紙屑：一張可以一直重複的貼圖（a = 有沒有紙）
export function paperCanvas() {
  const N = 1024, [c, x] = cv(N, N), cols = ['#b5151b', '#c71d1f', '#96100f', '#d8302a', '#7d0c0c', '#c9a13a', '#e9d3a6', '#a81418'];
  for (let i = 0; i < 5200; i++) { const px = R() * N, py = R() * N, w = 5 + R() * 17, h = 4 + R() * 9, a = R() * 6.28; x.fillStyle = cols[(R() * R() * cols.length) | 0]; for (const [ox, oy] of [[0, 0], [N, 0], [-N, 0], [0, N], [0, -N]]) { if (px + ox < -20 || px + ox > N + 20 || py + oy < -20 || py + oy > N + 20) continue; x.save(); x.translate(px + ox, py + oy); x.rotate(a); x.shadowColor = 'rgba(0,0,0,.55)'; x.shadowBlur = 3; x.shadowOffsetY = 2; x.beginPath(); x.moveTo(-w / 2, -h / 2); x.lineTo(w * (0.2 + R() * 0.3), -h / 2 * (0.6 + R() * 0.5)); x.lineTo(w / 2, h / 2); x.lineTo(-w * 0.35, h / 2 * (0.5 + R() * 0.6)); x.fill(); x.restore(); } }
  return c;
}
// 告示牌：[底色, 字色, 大字, 小字]
export function signCanvas(w, h, bg, ink, big, small, opt = {}) {
  const [c, x] = cv(w, h); x.fillStyle = bg; x.fillRect(0, 0, w, h); x.strokeStyle = ink; x.lineWidth = h * 0.025; x.strokeRect(h * 0.06, h * 0.06, w - h * 0.12, h - h * 0.12); x.fillStyle = ink; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `900 ${opt.fs || h * 0.46}px ${opt.serif ? SERIF : SANS}`; x.fillText(big, w / 2, h * (small ? 0.43 : 0.52)); if (small) { x.font = `700 ${opt.fs2 || h * 0.13}px ${SANS}`; x.fillText(small, w / 2, h * 0.79); }
  for (let i = 0; i < 500; i++) { x.fillStyle = `rgba(${R() < 0.6 ? '40,25,15' : '255,240,220'},${R() * 0.12})`; x.fillRect(R() * w, R() * h, 1 + R() * 16, 1 + R() * 2); } return c;
}
