// 遊戲規則（只在房主那邊跑）：鞭炮還剩幾發、誰在燒、引線、煙、錢、升級、存檔。
// 這個檔案不碰畫面也不碰瀏覽器，所以可以用 node 直接測（tests/sim.mjs）。
//
// 帳一定要對得起來：剩下的發數 = 柱子裡的盒子 × 100 − 正在燒的已經響了幾發 + 每個人身上開封的 + 每個人搬著的 × 100
// → conserve() 算出來要永遠等於 rem，不然最後會差幾發關不了門。
import { NX, NZ, CX, CZ, BH, PER, BOXES, TOTAL, ZONE, inZone, STACK_MAX, SHOP, FANS, UP, upVal, THROW, BURN, SMOKE, cellX, cellZ, cellOf } from './data.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const hash = (a, b) => { let h = Math.imul(a + 1, 73856093) ^ Math.imul(b + 1, 19349663); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];

// 一開始的鞭炮山：前低後高像看台一樣，中間留三條走道，加起來剛好 10,000 盒
export function buildPile() {
  const h = new Float32Array(NX * NZ), out = new Uint8Array(NX * NZ); let sum = 0;
  for (let k = 2; k <= 33; k++) for (let i = 3; i <= 66; i++) {
    if (k > 9 && (i === 18 || i === 19 || i === 34 || i === 35 || i === 50 || i === 51)) continue;
    const row = Math.floor((33 - k) / 3), block = Math.floor(i / 4), wob = (hash(block, row) - 0.5) * 2.6, bow = -Math.abs(i - 34.5) / 34 * 1.2;
    const v = Math.max(1, 1.2 + row * 0.98 + wob + bow); h[k * NX + i] = v; sum += v;
  }
  const s = BOXES / sum, order = []; let n = 0;
  for (let c = 0; c < h.length; c++) if (h[c]) { const v = Math.max(1, Math.floor(h[c] * s)); out[c] = v; n += v; order.push([h[c] * s - v, c]); }
  order.sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (let j = 0; n < BOXES; j = (j + 1) % order.length) { out[order[j][1]]++; n++; }
  for (let j = 0; n > BOXES; j = (j + 1) % order.length) { const c = order[order.length - 1 - j][1]; if (out[c] > 1) { out[c]--; n--; } }
  return out;
}
const enc = (u8) => { let s = ''; for (let i = 0; i < u8.length;) { let j = i; while (j < u8.length && u8[j] === u8[i] && j - i < 255) j++; s += String.fromCharCode(u8[i], j - i); i = j; } return btoa(s); };
const dec = (b, n) => { const s = atob(b), o = new Uint8Array(n); let p = 0; for (let i = 0; i + 1 < s.length; i += 2) { const v = s.charCodeAt(i), r = s.charCodeAt(i + 1); for (let j = 0; j < r && p < n; j++) o[p++] = v; } return o; };
export const pack = enc, unpack = dec;

export class Sim {
  constructor(save, rnd = Math.random) {
    this.rnd = rnd; this.ev = [];                                                          // 這一輪發生的事，main.js 拿去播給兩邊
    this.burns = new Map(); this.fuses = new Map(); this.nid = 1; this.players = {}; this.rate = 0; this._acc = 0; this._accT = 0;
    this.solid = new Uint8Array(NX * NZ);
    for (let k = SHOP.k0; k <= SHOP.k1; k++) for (let i = SHOP.i0; i <= SHOP.i1; i++) this.solid[k * NX + i] = 1;
    if (save && save.v === 1) this._load(save);
    else { this.count = buildPile(); this.money = 0; this.earned = 0; this.smoke = 0; this.lv = { fan: 0, motor: 0, price: 0 }; this.jam = FANS.map(() => 0); this.time = 0; this.done = false; this.st = { chain: 0, wild: 0 }; }
    this.rem = this.conserve();
  }
  _load(s) {
    this.count = dec(s.count, NX * NZ); this.money = +s.money || 0; this.earned = +s.earned || 0; this.smoke = clamp(+s.smoke || 0, 0, 100); this.time = +s.time || 0; this.done = !!s.done; this.st = { chain: 0, wild: 0, ...(s.st || {}) };
    this.lv = { fan: 0, motor: 0, price: 0, ...(s.lv || {}) }; this.jam = FANS.map((_, i) => (s.jam && s.jam[i] ? 1 : 0));
    for (const id in s.players || {}) { const p = s.players[id]; this.players[id] = { ...this._fresh(p.name), ...p, on: false }; }
  }
  save() {
    const players = {}; for (const id in this.players) { const { on, ...p } = this.players[id]; players[id] = p; }
    return { v: 1, count: enc(this.count), money: Math.round(this.money), earned: Math.round(this.earned), smoke: Math.round(this.smoke), lv: this.lv, jam: this.jam, time: Math.round(this.time), done: this.done, st: this.st, players, at: Date.now() };
  }
  _fresh(name) { return { name: name || '品管員', pouch: 0, carry: 0, lv: { hand: 0, torch: 0, cart: 0, fuse: 0, flame: 0, armor: 0, goggle: 0 }, shots: 0, cash: 0, fly: 0, far: 0, on: true }; }
  join(pid, name) { const p = this.players[pid] || (this.players[pid] = this._fresh(name)); if (name) p.name = String(name).slice(0, 12); p.on = true; return p; }
  leave(pid) { if (this.players[pid]) this.players[pid].on = false; }
  conserve() {
    let n = 0; for (let c = 0; c < this.count.length; c++) n += this.count[c] * PER;
    for (const b of this.burns.values()) n -= PER - b.left;
    for (const id in this.players) n += this.players[id].pouch + this.players[id].carry * PER;
    return n;
  }
  get pay() { return upVal('price', this.lv.price); }
  fansOn() { let n = 0; for (let i = 0; i < this.lv.fan; i++) if (!this.jam[i]) n++; return n; }

  // n 發響了。mult = 倍率（0 = 亂燒的，沒有錢）
  _shots(n, mult, pid) {
    if (n <= 0) return; this.rem -= n; this._acc += n; this.smoke = Math.min(100, this.smoke + n * SMOKE.shot * (1 - this.smoke / 100));
    const cash = n * mult * this.pay, p = this.players[pid]; this.money += cash; this.earned += cash; if (p) { p.shots += n; p.cash += cash; } if (!mult) this.st.wild += n;
  }
  burnAt(c, lv) { for (const b of this.burns.values()) if (b.c === c && b.lv === lv) return b; return null; }
  _fuseAt(c, lv) { for (const f of this.fuses.values()) { const i = f.n.findIndex((q) => q && q[0] === c && q[1] === lv); if (i >= 0) return [f, i]; } return null; }
  // 露在外面、點得到的那一盒（最上面，或旁邊比較矮所以側面露出來）
  exposed(c, lv) {
    const h = this.count[c]; if (lv < 0 || lv >= h) return false; if (lv === h - 1) return true;
    const i = c % NX, k = (c / NX) | 0; for (const [a, b] of N4) { const x = i + a, z = k + b; if (x < 0 || z < 0 || x >= NX || z >= NZ || this.count[z * NX + x] <= lv) return true; } return false;
  }
  _ignite(c, lv, kind, dur, mult, pid, delay = 0) {
    if (lv >= this.count[c] || this.burnAt(c, lv)) return null; const z = inZone(c) ? ZONE.mult : 1, id = this.nid++;
    const b = { id, c, lv, left: PER, rate: PER / dur, acc: 0, wait: delay, mult: mult * z, kind, pid }; this.burns.set(id, b); this.ev.push(['burn', id, c, lv, +dur.toFixed(2), kind, +(b.mult).toFixed(2), +delay.toFixed(2)]); return b;
  }
  // 點火：這一盒上面有引線的話，火花就沿著引線往兩頭跑
  light(c, lv, kind, dur, mult, pid, delay) {
    const q = this._fuseAt(c, lv); if (q && !q[0].lit) { this._lightFuse(q[0], q[1], pid); return true; } if (q) return false; return !!this._ignite(c, lv, kind, dur, mult, pid, delay);
  }
  _lightFuse(f, at, pid) { f.lit = true; f.a = f.b = at; f.t = 0; f.k = 0; f.gap = BURN.gap0; f.by = pid; this.ev.push(['fuse!', f.id, at]); this._fuseHit(f, at); }
  _fuseHit(f, i) {
    const q = f.n[i]; if (!q) return; const b = this._ignite(q[0], q[1], 'chain', BURN.chainDur, 1 + f.k * BURN.chainStep, f.by); if (b) { f.k++; b.chain = f.k; if (f.k > this.st.chain) this.st.chain = f.k; }
  }

  // ── 玩家要做的事（訪客的也送到這裡）。回傳 false = 不行 ──
  act(pid, a) {
    const p = this.players[pid]; if (!p || !a) return false; const c = a.c | 0, okc = Number.isInteger(a.c) && c >= 0 && c < NX * NZ;
    switch (a.k) {
      case 'open': {                                                                      // 開一盒放在身上，一發一發拿來丟
        if (!okc || p.pouch > 0 || !this._takeTop(c)) return false; p.pouch = PER; this.ev.push(['open', pid, c]); return true; }
      case 'bang': {                                                                      // 丟出去的炸了：n 發、m 倍、位置
        const n = Math.min(p.pouch, clamp(a.n | 0, 0, 10)); if (!n) return false; p.pouch -= n; const m = clamp(+a.m || 1, 1, THROW.max), x = +a.x, y = +a.y, z = +a.z; const cc = Number.isFinite(x + y + z) ? cellOf(x, z) : -1;
        this._shots(n, m * (cc >= 0 && inZone(cc) ? ZONE.mult : 1), pid); if (cc >= 0) this._bangNear(x, y, z, n, pid); return true; }
      case 'light': {
        if (!okc || !this.exposed(c, a.lv | 0)) return false; const fl = a.how === 'flame', v = fl ? upVal('flame', p.lv.flame) : upVal('torch', p.lv.torch); if (!v) return false;
        return this.light(c, a.lv | 0, fl ? 'flame' : 'torch', v.dur, 1, pid, fl ? 0.1 : BURN.delay); }
      case 'take': { if (!okc || p.carry >= upVal('cart', p.lv.cart) || !this._takeTop(c)) return false; p.carry++; return true; }
      case 'put': { if (!okc || p.carry < 1 || !this.canPut(c)) return false; p.carry--; this.count[c]++; this.ev.push(['cnt', c, this.count[c]]); return true; }
      case 'fuse': {
        const max = upVal('fuse', p.lv.fuse); if (!max || !Array.isArray(a.n)) return false; const n = [], seen = new Set();
        for (const q of a.n) { if (!Array.isArray(q) || n.length >= max) break; const [qc, lv, x, y, z] = q; if (!Number.isInteger(qc) || qc < 0 || qc >= NX * NZ || !Number.isInteger(lv) || ![x, y, z].every(Number.isFinite)) continue; const key = qc * 64 + lv; if (seen.has(key) || !this.exposed(qc, lv) || this.burnAt(qc, lv) || this._fuseAt(qc, lv)) continue; seen.add(key); n.push([qc, lv, x, y, z]); }
        if (n.length < 2) return false; const f = { id: this.nid++, n, lit: false, by: pid }; this.fuses.set(f.id, f); this.ev.push(['fuse', f.id, n]); return true; }
      case 'cut': { const f = this.fuses.get(a.f); if (!f || f.lit) return false; this.fuses.delete(f.id); this.ev.push(['fgone', f.id]); return true; }
      case 'fix': { const i = a.f | 0; if (i < 0 || i >= this.lv.fan || !this.jam[i]) return false; this.jam[i] = 0; this.ev.push(['fan', i, 0, pid]); return true; }
      case 'buy': {
        const u = Object.hasOwn(UP, a.id) && UP[a.id]; if (!u) return false; const L = u.own ? p.lv : this.lv, lv = L[a.id] | 0, cost = u.cost[lv]; if (cost === undefined || this.money < cost) return false;
        this.money -= cost; L[a.id] = lv + 1; this.ev.push(['buy', pid, a.id, lv + 1]); return true; }
      case 'flew': { const d = clamp(+a.d || 0, 0, 80); p.fly++; if (d > p.far) p.far = +d.toFixed(1); return true; }
    }
    return false;
  }
  canPut(c) { return !this.solid[c] && this.count[c] < (inZone(c) ? ZONE.maxH : STACK_MAX); }
  _takeTop(c) {
    const lv = this.count[c] - 1; if (lv < 0 || this.burnAt(c, lv)) return false; const q = this._fuseAt(c, lv); if (q) { if (q[0].lit) return false; this._unnode(q[0], q[1]); }
    this.count[c]--; this.ev.push(['cnt', c, this.count[c]]); return true;
  }
  _unnode(f, i) { f.n[i] = null; if (!f.lit && f.n.filter(Boolean).length < 2) { this.fuses.delete(f.id); this.ev.push(['fgone', f.id]); } else this.ev.push(['funnode', f.id, i]); }
  // 丟出去的鞭炮炸在引線旁邊 → 點著引線；炸在鞭炮堆旁邊 → 偶爾會把旁邊那盒也燒起來（亂燒，沒有錢）
  _bangNear(x, y, z, n, pid) {
    for (const f of this.fuses.values()) if (!f.lit) for (let i = 0; i < f.n.length; i++) { const q = f.n[i]; if (q && (q[2] - x) ** 2 + (q[3] - y) ** 2 + (q[4] - z) ** 2 < 0.95) { this._lightFuse(f, i, pid); return; } }
    if (this.rnd() > BURN.wildBang * n) return; const c = this._near(x, z, y); if (c) this.light(c[0], c[1], 'wild', 5, 0, pid, 0.5);
  }
  _near(x, z, y) {
    const c0 = cellOf(x, z); if (c0 < 0) return null; const i0 = c0 % NX, k0 = (c0 / NX) | 0, o = [];
    for (let k = k0 - 1; k <= k0 + 1; k++) for (let i = i0 - 1; i <= i0 + 1; i++) { if (i < 0 || k < 0 || i >= NX || k >= NZ) continue; const c = k * NX + i, h = this.count[c]; if (!h || inZone(c)) continue; const lv = clamp(Math.floor(y / BH), 0, h - 1); if (this.exposed(c, lv) && !this.burnAt(c, lv)) o.push([c, lv]); }
    return o.length ? o[(this.rnd() * o.length) | 0] : null;
  }

  tick(dt) {
    this.time += this.done ? 0 : dt;
    for (const b of [...this.burns.values()]) {
      if (b.wait > 0) { b.wait -= dt; continue; } b.acc += b.rate * dt; const n = Math.min(b.left, Math.floor(b.acc)); b.acc -= n; if (n) { b.left -= n; this._shots(n, b.mult, b.pid); } if (b.left <= 0) this._gone(b);
    }
    for (const f of [...this.fuses.values()]) {
      if (!f.lit) continue; f.t += dt;
      while (f.t >= f.gap) { f.t -= f.gap; f.gap = Math.max(BURN.gapMin, f.gap * BURN.gapK); let more = false; if (f.a > 0) { f.a--; more = true; this._fuseHit(f, f.a); } if (f.b < f.n.length - 1) { f.b++; more = true; this._fuseHit(f, f.b); } if (!more) { this.fuses.delete(f.id); this.ev.push(['fgone', f.id, f.k]); break; } }
    }
    // 煙：自己慢慢散掉一點，其他靠風扇抽。煙越濃，風扇越容易卡住
    const mot = upVal('motor', this.lv.motor); this.smoke = Math.max(0, this.smoke - this.smoke * (SMOKE.leak + this.fansOn() * SMOKE.fan * mot) * dt);
    for (let i = 0; i < this.lv.fan; i++) if (!this.jam[i] && this.smoke > 12 && this.rnd() < SMOKE.jam * (0.4 + this.smoke / 70) * dt) { this.jam[i] = 1; this.ev.push(['fan', i, 1]); }
    this._accT += dt; if (this._accT >= 0.5) { this.rate += (this._acc / this._accT - this.rate) * 0.45; if (this.rate < 0.05) this.rate = 0; this._acc = this._accT = 0; }
    if (!this.done && this.rem <= 0) { this.done = true; this.ev.push(['end']); }
  }
  // 一盒燒完：上面的往下掉一格；火花可能跳到旁邊
  _gone(b) {
    const { c, lv } = b; this.burns.delete(b.id); this.count[c]--; this.ev.push(['bend', b.id, c, lv, this.count[c]]);
    for (const o of this.burns.values()) if (o.c === c && o.lv > lv) o.lv--;
    for (const f of this.fuses.values()) for (let i = 0; i < f.n.length; i++) { const q = f.n[i]; if (!q || q[0] !== c) continue; if (q[1] === lv) { if (!f.lit) this._unnode(f, i); else f.n[i] = null; } else if (q[1] > lv) { q[1]--; q[3] -= BH; } }
    if (inZone(c) || b.kind === 'chain') return;
    if (this.rnd() < (b.kind === 'flame' ? BURN.wildFlame : BURN.wild)) { const q = this._near(cellX(c % NX), cellZ((c / NX) | 0), lv * BH + 0.1); if (q) this.light(q[0], q[1], 'wild', 5, 0, b.pid, 0.6); }
  }

  // 每秒送幾次給訪客的小資料；full() 是剛連上時的完整狀態
  snap() { const P = {}; for (const id in this.players) { const p = this.players[id]; if (p.on) P[id] = [p.pouch, p.carry]; } return { r: this.rem, m: Math.floor(this.money), s: +this.smoke.toFixed(1), v: Math.round(this.rate), t: Math.round(this.time), p: P, j: this.jam.join('') }; }
  full() {
    return { count: enc(this.count), lv: this.lv, jam: this.jam, players: this.players, st: this.st, done: this.done, earned: Math.round(this.earned), snap: this.snap(),
      burns: [...this.burns.values()].map((b) => [b.id, b.c, b.lv, +(b.left / b.rate).toFixed(2), b.kind, +b.mult.toFixed(2), Math.max(0, +b.wait.toFixed(2))]), fuses: [...this.fuses.values()].map((f) => [f.id, f.n, f.lit ? 1 : 0, f.a, f.b]) };
  }
}
export { TOTAL };
