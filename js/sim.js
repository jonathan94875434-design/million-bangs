// 遊戲規則（只在房主那邊跑）：還剩幾發、誰在燒、導爆索、炸藥、煙、熱度、錢、合約、突發事件、自動化、存檔。
// 這個檔案不碰畫面也不碰瀏覽器，所以可以用 node 直接測（tests/sim.mjs）。
//
// 帳一定要對得起來：剩下的發數 = 每一柱的箱子 × 100 − 正在燒的已經響了幾發 + 每個人身上開封的 + 每個人搬著的 × 100 + 輸送帶上的 + 起爆時集中的
// → conserve() 算出來要永遠等於 rem，不然最後會差幾發結束不了。
import { NX, NZ, NI, LV, CX, CZ, BH, PER, BOXES, TOTAL, FINAL, ZONE, inZone, outdoor, STACK_MAX, SOLIDS, DRUMS, DRUM_BACK, FANS, KIND, GOLDS, UP, upVal, BELT_MAX, BELT_MULT, AWAY, PERK, JOB, EVT, EVT_GAP, THROW, HEAT, BURN, SMOKE, cellX, cellZ, cellOf } from './data.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), N = NX * NZ, num = (v) => (Number.isFinite(+v) ? +v : 0);
export const hash = (a, b) => { let h = Math.imul(a + 1, 73856093) ^ Math.imul(b + 1, 19349663); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];

// 一開始的貨堆：前低後高像看台一樣，中間留三條走道，加起來剛好 10,000 箱
export function buildPile() {
  const h = new Float32Array(N), out = new Uint8Array(N); let sum = 0;
  for (let k = 2; k <= 33; k++) for (let i = 4; i <= 66; i++) {
    if (k > 9 && (i === 18 || i === 19 || i === 34 || i === 35 || i === 50 || i === 51)) continue;
    const row = Math.floor((33 - k) / 3), block = Math.floor(i / 4), wob = (hash(block, row) - 0.5) * 2.6, bow = -Math.abs(i - 34.5) / 34 * 1.2;
    const v = Math.max(1, 1.2 + row * 0.98 + wob + bow); h[k * NX + i] = v; sum += v;
  }
  const s = BOXES / sum, order = []; let n = 0;
  for (let c = 0; c < h.length; c++) if (h[c]) { const v = clamp(Math.floor(h[c] * s), 1, LV - 2); out[c] = v; n += v; order.push([h[c] * s - v, c]); }
  order.sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (let j = 0; n < BOXES; j = (j + 1) % order.length) { const c = order[j][1]; if (out[c] < LV - 1) { out[c]++; n++; } }
  for (let j = 0; n > BOXES; j = (j + 1) % order.length) { const c = order[order.length - 1 - j][1]; if (out[c] > 1) { out[c]--; n--; } }
  return out;
}
// 每一箱是什麼貨：同一種的堆在一起，偶爾混一箱別的
const pick = (r) => { let a = 0; for (let i = 0; i < KIND.length; i++) { a += KIND[i].share; if (r < a) return i; } return 0; };
export function buildKinds(count) {
  const K = new Uint8Array(N * LV), all = [];
  for (let c = 0; c < N; c++) for (let l = 0; l < count[c]; l++) { const i = c % NX, k = (c / NX) | 0, r = hash(c * 3 + 5, l), near = k > 27; let v = pick(r < 0.16 ? hash(c, l + 77) : hash((i >> 2) * 31 + (k >> 2) + 400, l >> 1)); if (near && v > 2) v = r < 0.5 ? 0 : 1; K[c * LV + l] = v; if (l < count[c] - 1 && k < 30) all.push(c * LV + l); }   // 最前面幾排都是好點的
  all.sort((a, b) => hash(a, 901) - hash(b, 901)); for (let j = 0, n = 0, z = -1; n < GOLDS && j < all.length; j++) { const row = ((all[j] / LV / NX) | 0) >> 1; if (row === z) continue; z = row; K[all[j]] = 6; n++; }
  return K;
}
const enc = (u8) => { let s = ''; for (let i = 0; i < u8.length;) { let j = i; while (j < u8.length && u8[j] === u8[i] && j - i < 255) j++; s += String.fromCharCode(u8[i], j - i); i = j; } return btoa(s); };
const dec = (b, n) => { const s = atob(b), o = new Uint8Array(n); let p = 0; for (let i = 0; i + 1 < s.length; i += 2) { const v = s.charCodeAt(i), r = s.charCodeAt(i + 1); for (let j = 0; j < r && p < n; j++) o[p++] = v; } return o; };
export const pack = enc, unpack = dec;
// 種類：只記有箱子的，兩箱擠一個位元組
export const packKinds = (count, K) => { let s = '', h = -1; for (let c = 0; c < N; c++) for (let l = 0; l < count[c]; l++) { const v = K[c * LV + l]; if (h < 0) h = v; else { s += String.fromCharCode((h << 4) | v); h = -1; } } if (h >= 0) s += String.fromCharCode(h << 4); return btoa(s); };
export const unpackKinds = (count, b) => { const s = atob(b), K = new Uint8Array(N * LV); let p = 0; for (let c = 0; c < N; c++) for (let l = 0; l < count[c]; l++, p++) { const v = s.charCodeAt(p >> 1) || 0; K[c * LV + l] = Math.min(6, p & 1 ? v & 15 : v >> 4); } return K; };

export const solidMap = () => { const h = new Float32Array(N); for (const [x0, z0, x1, z1, y] of SOLIDS) for (let k = 0; k < NZ; k++) for (let i = 0; i < NX; i++) { const x = cellX(i), z = cellZ(k); if (x + CX / 2 > x0 + 0.12 && x - CX / 2 < x1 - 0.12 && z + CZ / 2 > z0 + 0.12 && z - CZ / 2 < z1 - 0.12) h[k * NX + i] = Math.max(h[k * NX + i], y); } return h; };
const SOLID = solidMap(), OWN = Object.keys(UP).filter((k) => UP[k].own), TEAM = Object.keys(UP).filter((k) => !UP[k].own), zero = (l) => Object.fromEntries(l.map((k) => [k, 0]));

export class Sim {
  constructor(save, rnd = Math.random, now = Date.now(), stars = 0) {
    this.rnd = rnd; this.ev = [];                                                          // 這一輪發生的事，main.js 拿去播給兩邊
    this.burns = new Map(); this.col = new Map(); this.fuses = new Map(); this.charges = new Map(); this.nid = 1; this.players = {}; this.rate = 0; this._acc = 0; this._accT = 0; this._cash = 0; this.idle = 9; this.heat = 0;
    this.count = buildPile(); this.kind = null; this.money = 0; this.earned = 0; this.smoke = 0; this.lv = zero(TEAM); this.jam = FANS.map(() => 0); this.time = 0; this.done = false; this.st = { chain: 0, wild: 0, jobs: 0, det: 0 };
    this.belt = { q: [], left: 0, k: 0, jam: 0, t: 0 }; this.armT = 0; this.drums = DRUMS.map(() => 0); this.gold = 0; this.perks = []; this.pick = null; this.picks = 0; this.stars = stars; this.inc = 0; this.best = 0; this.evt = null; this.evT = 170; this.last = ''; this.fin = 0; this.finT = 0; this.pool = 0; this.off = null;
    this.job = null; this.offers = [];
    if (save && (save.v === 1 || save.v === 2)) this._load(save, now); else this.kind = buildKinds(this.count);
    this.rem = this.conserve(); if (!this.offers.length) this._offers(); if (this.off) this._away(this.off.t);
  }
  _load(s, now) {
    this.count = dec(s.count, N); this.kind = s.v === 2 ? unpackKinds(this.count, s.kinds) : buildKinds(this.count);          // 第一版的存檔：箱子留著，種類重新抽
    for (const k of ['money', 'earned', 'time', 'gold', 'stars', 'inc', 'best', 'heat']) this[k] = Math.max(0, num(s[k])); this.smoke = clamp(num(s.smoke), 0, 100); this.done = !!s.done; this.st = { ...this.st, ...(s.st || {}) };
    for (const k of TEAM) this.lv[k] = clamp(num(s.lv && s.lv[k]) | 0, 0, UP[k].cost.length); this.jam = FANS.map((_, i) => (s.jam && s.jam[i] ? 1 : 0)); this.perks = (s.perks || []).filter((p) => Object.hasOwn(PERK, p)); this.picks = num(s.picks) | 0; this.belt.q = (s.belt || []).map((k) => clamp(k | 0, 0, 6)); this.pool = num(s.pool);
    for (const id in s.players || {}) { const p = s.players[id], f = this._fresh(p.name); for (const k of ['pouch', 'pk', 'shots', 'cash', 'fly', 'far']) f[k] = num(p[k]); f.load = Array.isArray(p.load) ? p.load.map((k) => clamp(k | 0, 0, 6)) : Array(num(p.carry) | 0).fill(0); for (const k of OWN) f.lv[k] = clamp(num(p.lv && p.lv[k]) | 0, 0, UP[k].cost.length); f.on = false; this.players[id] = f; }
    const t = Math.min(AWAY, (now - num(s.at)) / 1000); if (s.at && t > 60 && this.lv.belt && this.lv.arm && !this.done) this.off = { t };
  }
  save() {
    const players = {}; for (const id in this.players) { const { on, ...p } = this.players[id]; players[id] = p; } const R = Math.round;
    return { v: 2, count: enc(this.count), kinds: packKinds(this.count, this.kind), money: R(this.money), earned: R(this.earned), smoke: R(this.smoke), heat: R(this.heat), lv: this.lv, jam: this.jam, time: R(this.time), done: this.done, st: this.st, gold: this.gold, perks: this.perks, picks: this.picks + (this.pick ? 1 : 0), stars: this.stars, inc: +this.inc.toFixed(2), best: R(this.best), belt: this.belt.left > 0 ? [...this.belt.q, this.belt.k] : this.belt.q, pool: R(this.pool), players, at: Date.now() };
  }
  _fresh(name) { return { name: name || '爆破工', pouch: 0, pk: 0, load: [], lv: zero(OWN), shots: 0, cash: 0, fly: 0, far: 0, air: 0, on: true }; }
  join(pid, name) { const p = this.players[pid] || (this.players[pid] = this._fresh(name)); if (name) p.name = String(name).slice(0, 12); p.on = true; if (this.picks > 0 && !this.pick) { this.picks--; this._offerPerk(pid); } return p; }
  leave(pid) { if (this.players[pid]) this.players[pid].on = false; if (this.pick && this.pick.pid === pid) { const o = Object.keys(this.players).find((k) => this.players[k].on); if (o) { this.pick.pid = o; this.ev.push(['pick', o, this.pick.opts]); } } }
  conserve() {
    let n = 0; for (let c = 0; c < N; c++) n += this.count[c]; n *= PER;
    for (const b of this.burns.values()) n -= PER - b.left;
    for (const id in this.players) n += this.players[id].pouch + this.players[id].load.length * PER;
    return n + this.belt.q.length * PER + this.belt.left + this.pool;
  }
  has(p) { return this.perks.includes(p); }
  top(id) { let v = 0; for (const p of Object.values(this.players)) v = Math.max(v, p.lv[id] | 0); return v; }
  get prog() { return 1 - this.rem / TOTAL; }
  get hot() { return 1 + (this.heat / 100) * HEAT.mult; }
  get pay() { return upVal('price', this.lv.price) * (1 + this.stars * 0.25) * (this.has('bounty') ? 1.2 : 1); }
  get dark() { return !!this.evt && this.evt.id === 'dark'; }
  fansOn() { if (this.dark) return 0; let n = 0; for (let i = 0; i < this.lv.fan; i++) if (!this.jam[i]) n++; return n; }
  _earn(cash, pid) { this.money += cash; this.earned += cash; this._cash += cash; const p = this.players[pid]; if (p) p.cash += cash; }

  // n 發響了。mult = 倍率（0 = 亂燒的，沒有錢）、smoke = 煙的倍率
  _shots(n, mult, pid, smoke = 1) {
    if (n <= 0) return; this.rem -= n; this._acc += n; this.idle = 0; this.smoke = Math.min(100, this.smoke + ((n * SMOKE.shot * smoke) / (1 + this.rate / SMOKE.thin)) * (1 - this.smoke / 100)); const p = this.players[pid]; if (p) p.shots += n; if (!mult) this.st.wild += n;
    this._earn(n * mult * this.pay * this.hot * (this.evt && this.evt.id === 'happy' ? 2 : 1), pid); if (this.job) this._j('rush', n);
  }
  burnAt(c, lv) { const s = this.col.get(c); if (s) for (const b of s) if (b.lv === lv) return b; return null; }
  _fuseAt(c, lv) { for (const f of this.fuses.values()) { const i = f.n.findIndex((q) => q && q[0] === c && q[1] === lv); if (i >= 0) return [f, i]; } return null; }
  // 露在外面、點得到的那一箱（最上面，或旁邊比較矮所以側面露出來）
  exposed(c, lv) {
    const h = this.count[c]; if (lv < 0 || lv >= h) return false; if (lv === h - 1) return true;
    const i = c % NX, k = (c / NX) | 0; for (const [a, b] of N4) { const x = i + a, z = k + b; if (x < 0 || z < 0 || x >= NX || z >= NZ || this.count[z * NX + x] <= lv) return true; } return false;
  }
  _wet(c, lv, how) { return this.kind[c * LV + lv] === 5 && (how === 'wild' || (how === 'torch' && !this.has('dry'))); }
  // how：torch 噴槍、flame 噴火器、chain 導爆索、blast 被炸到、c4、rocket、wild 亂燒、final 大結局
  _ignite(c, lv, how, dur, mult, pid, delay = 0) {
    if (lv < 0 || lv >= this.count[c] || this.burnAt(c, lv) || this._wet(c, lv, how)) return null; const kd = this.kind[c * LV + lv], K = KIND[kd], out = outdoor(c), z = inZone(c) ? ZONE.mult + (this.has('pit') ? 1 : 0) : 1, id = this.nid++;
    let m = mult * z * K.mult * (K.sky ? (out ? K.sky : K.roof) : 1) * (out && this.evt && this.evt.id === 'storm' ? 2 : 1), d = how === 'final' ? 0.45 : dur * K.dur, w = delay + (K.fuse && how !== 'final' ? K.fuse : 0);
    const b = { id, c, lv, left: PER, rate: PER / Math.max(0.03, d), acc: 0, wait: w, mult: m, how, pid, kd, sm: K.smoke * (out ? SMOKE.out : 1) }; this.burns.set(id, b); let s = this.col.get(c); if (!s) this.col.set(c, (s = new Set())); s.add(b); this.ev.push(['burn', id, c, lv, +d.toFixed(2), how, +m.toFixed(2), +w.toFixed(2), kd]); return b;
  }
  // 點火：這一箱上面有導爆索的話，火花就沿著線往兩頭跑
  light(c, lv, how, dur, mult, pid, delay) { const q = this._fuseAt(c, lv); if (q && !q[0].lit) { this._lightFuse(q[0], q[1], pid); return true; } if (q) return false; return !!this._ignite(c, lv, how, dur, mult, pid, delay); }
  _lightFuse(f, at, pid) { f.lit = true; f.a = f.b = at; f.t = 0; f.k = 0; f.gap = BURN.gap0; f.by = pid; this.ev.push(['fuse!', f.id, at]); this._fuseHit(f, at); }
  _fuseHit(f, i) { const q = f.n[i]; if (!q) return; const b = this._ignite(q[0], q[1], 'chain', BURN.chainDur, 1 + f.k * BURN.chainStep * (this.has('chain') ? 2 : 1), f.by); if (b) { f.k++; if (f.k > this.st.chain) this.st.chain = f.k; } }
  // 一團爆炸：半徑裡的箱子全部點著（近的先），油桶、炸藥、導爆索也一起。回傳點著幾箱
  _blast(x, y, z, r, how, pid, mult = 1) {
    const c0 = cellOf(clamp(x, -21.6, 21.6), z); let n = 0; if (c0 >= 0) { const i0 = c0 % NX, k0 = (c0 / NX) | 0, ri = Math.ceil(r / CX), rk = Math.ceil(r / CZ), l = []; for (let k = Math.max(0, k0 - rk); k <= Math.min(NZ - 1, k0 + rk); k++) for (let i = Math.max(0, i0 - ri); i <= Math.min(NX - 1, i0 + ri); i++) { const c = k * NX + i, h = this.count[c]; for (let lv = 0; lv < h; lv++) { const d = Math.hypot(cellX(i) - x, lv * BH + 0.2 - y, cellZ(k) - z); if (d < r + 0.25) l.push([d, c, lv]); } } l.sort((a, b) => a[0] - b[0]); for (const [d, c, lv] of l) { const q = this._fuseAt(c, lv); if (q && !q[0].lit) { this._lightFuse(q[0], q[1], pid); n++; } else if (this._ignite(c, lv, how, BURN.blastDur, mult, pid, 0.04 + d * 0.13)) n++; } }
    DRUMS.forEach((q, i) => { if (!this.drums[i] && Math.hypot(q[0] - x, q[1] - z) < r + 0.7 && y < 2) this._drum(i, pid); }); for (const g of [...this.charges.values()]) if (g.t < 0 && Math.hypot(g.x - x, g.y - y, g.z - z) < r + 0.3) g.t = 0.12; return n;
  }
  _drum(i, pid) { if (this.drums[i]) return false; this.drums[i] = DRUM_BACK; this.ev.push(['drum', i, 1]); this._late.push([0.08, () => this._blast(DRUMS[i][0], 0.5, DRUMS[i][1], 2.3, 'blast', pid)]); return true; }
  _late = [];

  // ── 玩家要做的事（訪客的也送到這裡）。回傳 false = 不行 ──
  act(pid, a) {
    const p = this.players[pid]; if (!p || !a || this.done) return false; const c = a.c | 0, okc = Number.isInteger(a.c) && c >= 0 && c < N, lv = a.lv | 0; if (this.fin >= 2 && a.k !== 'flew') return false;
    switch (a.k) {
      case 'open': {                                                                      // 開一箱放在身上，一發一發拿來丟
        if (!okc || p.pouch > 0) return false; const k = this._takeTop(c); if (k < 0) return false; if (k === 6) { this._gold(pid); p.pk = 0; } else p.pk = k; p.pouch = PER; this.ev.push(['open', pid, c, p.pk]); return true; }
      case 'bang': {                                                                      // 丟出去（或打出去）的炸了：n 發、m 倍、位置、t = 'rocket' 煙火砲
        const rk = a.t === 'rocket' && upVal('launch', p.lv.launch), st = !rk && p.pk === 4, n = Math.min(p.pouch, rk || st ? 10 : clamp(a.n | 0, 0, 10)); if (!n || (a.t === 'rocket' && !rk)) return false; p.pouch -= n; const cap = this.has('air') ? 6 : THROW.max, air = !!a.air, x = num(a.x), y = num(a.y), z = num(a.z), cc = cellOf(x, z), m = rk ? 2 : clamp(num(a.m) || 1, 1, cap) * (KIND[p.pk].sky ? 1 : KIND[p.pk].mult);
        p.air = air ? p.air + 1 : 0; if (air) this._jm('air', p.air); this._shots(n, m * (cc >= 0 && inZone(cc) ? ZONE.mult : 1), pid, cc >= 0 && outdoor(cc) ? SMOKE.out : 1); if (rk) this._blast(x, y, z, rk.r, 'rocket', pid, 1); else if (st) this._blast(x, y, z, 0.85, 'blast', pid); else if (cc >= 0) this._bangNear(x, y, z, n, pid); return true; }
      case 'light': {
        if (!okc || !this.exposed(c, lv)) return false; const fl = a.how === 'flame', v = fl ? upVal('flame', p.lv.flame) : upVal('torch', p.lv.torch); if (!v) return false;
        return this.light(c, lv, fl ? 'flame' : 'torch', v.dur, 1, pid, fl ? 0.1 : BURN.delay); }
      case 'take': { if (!okc || p.load.length >= upVal('cart', p.lv.cart)) return false; const k = this._takeTop(c); if (k < 0) return false; if (k === 6) this._gold(pid); p.load.push(k); return true; }
      case 'put': { if (!okc || !p.load.length || !this.canPut(c)) return false; const k = p.load.pop(); this.kind[c * LV + this.count[c]] = k; this.count[c]++; this.ev.push(['put', c, this.count[c], k]); return true; }
      case 'feed': { if (!this.lv.belt || !p.load.length || this.belt.q.length >= BELT_MAX) return false; const k = p.load.pop(); this.belt.q.push(k); this.ev.push(['feed', k, pid]); return true; }
      case 'fuse': {
        const max = upVal('fuse', p.lv.fuse); if (!max || !Array.isArray(a.n)) return false; const n = [], seen = new Set();
        for (const q of a.n) { if (!Array.isArray(q) || n.length >= max) break; const [qc, l, x, y, z] = q; if (!Number.isInteger(qc) || qc < 0 || qc >= N || !Number.isInteger(l) || ![x, y, z].every(Number.isFinite)) continue; const key = qc * 64 + l; if (seen.has(key) || !this.exposed(qc, l) || this.burnAt(qc, l) || this._fuseAt(qc, l)) continue; seen.add(key); n.push([qc, l, x, y, z]); }
        if (n.length < 2) return false; const f = { id: this.nid++, n, lit: false, by: pid }; this.fuses.set(f.id, f); this.ev.push(['fuse', f.id, n]); return true; }
      case 'charge': {
        const v = upVal('c4', p.lv.c4); if (!v || !okc || !this.exposed(c, lv) || ![a.x, a.y, a.z].every(Number.isFinite)) return false; let n = 0; for (const g of this.charges.values()) if (g.pid === pid) n++; if (n >= v.n) return false; const g = { id: this.nid++, c, lv, x: +a.x, y: +a.y, z: +a.z, pid, r: v.r, t: -1 }; this.charges.set(g.id, g); this.ev.push(['c4', g.id, g.x, g.y, g.z, pid]); return true; }
      case 'det': { let n = 0; for (const g of this.charges.values()) if (g.pid === pid && g.t < 0) { g.t = n * 0.09; n++; } if (!n) return false; this.detN = 0; this.ev.push(['det', pid, n]); return true; }
      case 'drum': { const i = a.i | 0; return i >= 0 && i < DRUMS.length && this._drum(i, pid); }
      case 'fix': { const i = a.f | 0; if (i === 9) { if (!this.belt.jam) return false; this.belt.jam = 0; this.ev.push(['belt', 0, pid]); return true; } if (i < 0 || i >= this.lv.fan || !this.jam[i]) return false; this.jam[i] = 0; this.ev.push(['fan', i, 0, pid]); return true; }
      case 'gen': { if (!this.dark) return false; this._earn(Math.round(Math.max(60, this.inc * 15)), pid); this._endEvt(1); return true; }
      case 'job': { const o = this.offers[a.i | 0]; if (this.job || !o || this.fin) return false; this.job = { ...o, have: 0, t: o.T }; this.offers = []; for (const id in this.players) this.players[id].air = 0; this.ev.push(['job', 'on', this._jobv()]); return true; }
      case 'perk': { const q = this.pick, id = q && q.pid === pid && q.opts[a.i | 0]; if (!id) return false; this.perks.push(id); this.pick = null; this.ev.push(['perk', id, pid]); if (this.picks > 0) { this.picks--; this._offerPerk(pid); } return true; }
      case 'plunge': { if (this.fin !== 1) return false; this.fin = 2; this.finT = 6; this.job = null; this.offers = []; this.evt = null; for (const q of Object.values(this.players)) { this.pool += q.pouch + q.load.length * PER; q.pouch = 0; q.load = []; } this.pool += this.belt.q.length * PER + this.belt.left; this.belt.q = []; this.belt.left = 0; this.by = pid; this.ev.push(['fin', 2, pid]); return true; }
      case 'buy': {
        const u = Object.hasOwn(UP, a.id) && UP[a.id]; if (!u || (u.need && !this.lv[u.need])) return false; const L = u.own ? p.lv : this.lv, l = L[a.id] | 0, cost = u.cost[l]; if (cost === undefined || this.money < cost) return false;
        this.money -= cost; L[a.id] = l + 1; this.ev.push(['buy', pid, a.id, l + 1]); if (!this.job && (l === 0)) this._offers(); return true; }
      case 'flew': { const d = clamp(num(a.d), 0, 80); p.fly++; if (d > p.far) p.far = +d.toFixed(1); this._jm('fly', d); if (this.has('stunt')) this._earn(Math.round(d * Math.max(2, this.inc * 0.25)), pid); return true; }
    }
    return false;
  }
  canPut(c) { return !SOLID[c] && this.count[c] < (inZone(c) ? ZONE.maxH : STACK_MAX); }
  _takeTop(c) {
    const lv = this.count[c] - 1; if (lv < 0 || this.burnAt(c, lv)) return -1; const q = this._fuseAt(c, lv); if (q) { if (q[0].lit) return -1; this._unnode(q[0], q[1]); } for (const g of this.charges.values()) if (g.c === c && g.lv === lv) { this.charges.delete(g.id); this.ev.push(['c4x', g.id]); }
    this.count[c]--; this.ev.push(['take', c, this.count[c]]); return this.kind[c * LV + lv];
  }
  _unnode(f, i) { f.n[i] = null; if (!f.lit && f.n.filter(Boolean).length < 2) { this.fuses.delete(f.id); this.ev.push(['fgone', f.id]); } else this.ev.push(['funnode', f.id, i]); }
  // 丟出去的炸在導爆索旁邊 → 點著；炸在油桶旁邊 → 油桶爆；炸在貨堆旁邊 → 偶爾會把旁邊那箱也燒起來（亂燒，沒有錢）
  _bangNear(x, y, z, n, pid) {
    for (let i = 0; i < DRUMS.length; i++) if (!this.drums[i] && Math.hypot(DRUMS[i][0] - x, 0.5 - y, DRUMS[i][1] - z) < 1.15) { this._drum(i, pid); return; }
    for (const f of this.fuses.values()) if (!f.lit) for (let i = 0; i < f.n.length; i++) { const q = f.n[i]; if (q && (q[2] - x) ** 2 + (q[3] - y) ** 2 + (q[4] - z) ** 2 < 0.95) { this._lightFuse(f, i, pid); return; } }
    if (this.rnd() > BURN.wildBang * n) return; const c = this._near(x, z, y); if (c) this._wild(c, pid, 0.5);
  }
  _wild(q, pid, delay) { if (this.light(q[0], q[1], 'wild', 5, 0, pid, delay) && this.job && this.job.id === 'clean' && this.job.have) { this.job.have = 0; this.ev.push(['job', 'zero']); } }
  _near(x, z, y, r = 1) {
    const c0 = cellOf(x, z); if (c0 < 0) return null; const i0 = c0 % NX, k0 = (c0 / NX) | 0, o = [];
    for (let k = k0 - r; k <= k0 + r; k++) for (let i = i0 - r; i <= i0 + r; i++) { if (i < 0 || k < 0 || i >= NX || k >= NZ) continue; const c = k * NX + i, h = this.count[c]; if (!h || inZone(c)) continue; const lv = clamp(Math.floor(y / BH), 0, h - 1); if (this.exposed(c, lv) && !this.burnAt(c, lv)) o.push([c, lv]); }
    return o.length ? o[(this.rnd() * o.length) | 0] : null;
  }

  // ── 黃金箱 ──
  _gold(pid) { this.gold++; const p = this.players[pid] && this.players[pid].on ? pid : Object.keys(this.players).find((k) => this.players[k].on); this.ev.push(['gold', p || pid, this.gold]); if (!p || this.pick) this.picks++; else this._offerPerk(p); }
  _offerPerk(pid) { const l = Object.keys(PERK).filter((k) => !this.perks.includes(k)), o = []; while (o.length < 3 && l.length) o.push(l.splice((this.rnd() * l.length) | 0, 1)[0]); if (!o.length) return; this.pick = { pid, opts: o }; this.ev.push(['pick', pid, o]); }

  // ── 合約 ──
  _jobv() { const j = this.job; return j && [j.id, j.n, Math.floor(j.have), Math.ceil(j.t), j.rew]; }
  _offers() { const l = Object.keys(JOB).filter((k) => !JOB[k].need || this.top(JOB[k].need)), o = []; while (o.length < 3 && l.length) { const id = l.splice((this.rnd() * l.length) | 0, 1)[0], q = JOB[id], n = q.n(this.prog, this), hard = 0.8 + this.rnd() * 0.5; if (id === this.last && l.length > 2) continue; o.push({ id, n, T: q.T, rew: nice(Math.max(60 + this.prog * 6000, this.inc * q.T * 0.55) * hard * (this.has('job') ? 1.6 : 1)) }); } this.offers = o; this.ev.push(['offers', o]); }
  _j(id, n) { const j = this.job; if (!j || j.id !== id) return; j.have += n; if (j.have >= j.n) this._jobEnd(1); }
  _jm(id, v) { const j = this.job; if (!j || j.id !== id) return; j.have = Math.max(id === 'air' ? 0 : j.have, v); if (id === 'air') j.have = v; if (j.have >= j.n) this._jobEnd(1); }
  _jobEnd(ok) { const j = this.job; this.job = null; this.last = j.id; if (ok) { this.st.jobs++; this.money += j.rew; this.earned += j.rew; } this.ev.push(['job', ok ? 'win' : 'lose', j.id, j.rew]); this._offers(); }

  // ── 突發事件 ──
  _startEvt() { const l = Object.keys(EVT).filter((k) => k !== this.lastE && (k !== 'dark' || this.lv.fan) && (k !== 'insp' || this.lv.fan)), id = l[(this.rnd() * l.length) | 0]; this.lastE = id; this.evt = { id, t: EVT[id].T }; this.ev.push(['evt', id, 1]); }
  _endEvt(ok, amt = 0) { const id = this.evt.id; this.evt = null; this.evT = EVT_GAP[0] + this.rnd() * (EVT_GAP[1] - EVT_GAP[0]); this.ev.push(['evt', id, 0, ok ? 1 : 0, amt]); }

  // ── 自動化 ──
  _front() { for (let k = NI - 1; k >= 0; k--) { const l = []; for (let i = 0; i < NX; i++) { const c = k * NX + i; if (this.count[c] && !this.burnAt(c, this.count[c] - 1) && !this._fuseAt(c, this.count[c] - 1)) l.push(c); } if (l.length) return l[(this.rnd() * l.length) | 0]; } return -1; }
  _belt(dt) {
    const b = this.belt, k = this.has('arm') ? 1.4 : 1, r = upVal('belt', this.lv.belt) * k; if (!r || this.fin >= 2 || this.dark) return;
    const a = upVal('arm', this.lv.arm) * k; if (a && !b.jam && !this.fin) { this.armT += dt * a; while (this.armT >= 1) { this.armT--; if (b.q.length >= BELT_MAX / 2 || this.rem < FINAL + PER * 4) break; const c = this._front(); if (c < 0) break; const q = this._takeTop(c); if (q === 6) this._gold(this._any()); if (q >= 0) { b.q.push(q); this.ev.push(['feed', q, '']); } } }
    if (b.jam) return; if (b.left <= 0 && b.q.length) { b.t += dt; if (b.t > 0.05) { b.t = 0; b.k = b.q.shift(); b.left = PER; b.acc = 0; this.ev.push(['oven', b.k]); if (this.rnd() < SMOKE.belt * (this.has('fan') ? 0.5 : 1)) { b.jam = 1; this.ev.push(['belt', 1]); } } }
    if (b.left > 0) { b.acc += dt * PER * r; const n = Math.min(b.left, Math.floor(b.acc)); b.acc -= n; b.left -= n; const K = KIND[b.k]; this._shots(n, BELT_MULT * K.mult, this._any(), SMOKE.out); }
  }
  _any() { return Object.keys(this.players)[0] || ''; }
  // 下線時機器自己做的
  _away(t) {
    const k = this.has('arm') ? 1.4 : 1, n = Math.max(0, Math.min(Math.floor(Math.min(upVal('belt', this.lv.belt), upVal('arm', this.lv.arm)) * k * 0.5 * t), Math.floor((this.rem - FINAL * 1.2) / PER))); let cash = 0, m = 0; for (; m < n; m++) { const c = this._front(); if (c < 0) break; const q = this._takeTop(c); if (q < 0) break; if (q === 6) { this.gold++; this.picks++; } this.rem -= PER; cash += PER * KIND[q].mult * BELT_MULT * this.pay; }
    this.money += cash; this.earned += cash; this.ev = []; this.off = m ? { t: Math.round(t), n: m, cash: Math.round(cash) } : null;
  }

  tick(dt) {
    this.time += this.done ? 0 : dt; if (this._late.length) { const l = this._late; this._late = []; for (const q of l) { q[0] -= dt; if (q[0] <= 0) q[1](); else this._late.push(q); } }
    for (const b of [...this.burns.values()]) {
      if (b.wait > 0) { b.wait -= dt; continue; } b.acc += b.rate * dt; const n = Math.min(b.left, Math.floor(b.acc)); b.acc -= n; if (n) { b.left -= n; this._shots(n, b.mult, b.pid, b.sm); } if (b.left <= 0) this._gone(b);
    }
    for (const f of [...this.fuses.values()]) {
      if (!f.lit) continue; f.t += dt;
      while (f.t >= f.gap) { f.t -= f.gap; f.gap = Math.max(BURN.gapMin, f.gap * BURN.gapK); let more = false; if (f.a > 0) { f.a--; more = true; this._fuseHit(f, f.a); } if (f.b < f.n.length - 1) { f.b++; more = true; this._fuseHit(f, f.b); } if (!more) { this.fuses.delete(f.id); this.ev.push(['fgone', f.id, f.k]); this._jm('chain', f.k); break; } }
    }
    for (const g of [...this.charges.values()]) if (g.t >= 0) { g.t -= dt; if (g.t < 0) { this.charges.delete(g.id); this.ev.push(['c4!', g.id, g.x, g.y, g.z]); const n = this._blast(g.x, g.y, g.z, g.r * (this.has('tnt') ? 1.25 : 1), 'c4', g.pid, 1.5); this.detN = (this.detN || 0) + n; if (this.detN > this.st.det) this.st.det = this.detN; this._jm('c4', this.detN); } }
    this.drums.forEach((t, i) => { if (t > 0 && (this.drums[i] = Math.max(0, t - dt)) === 0) this.ev.push(['drum', i, 0]); });
    this._belt(dt);
    // 熱度
    this.idle += dt; if (this.idle < HEAT.wait) this.heat = Math.min(100, this.heat + HEAT.up * dt); else this.heat = Math.max(0, this.heat - HEAT.down * (this.has('heat') ? 0.5 : 1) * dt);
    // 煙：自己慢慢散掉一點，其他靠風扇抽。煙越濃，風扇越容易卡住
    const mot = upVal('motor', this.lv.motor); this.smoke = Math.max(0, this.smoke - this.smoke * (SMOKE.leak + this.fansOn() * SMOKE.fan * mot) * dt);
    if (!this.fin) for (let i = 0; i < this.lv.fan; i++) if (!this.jam[i] && this.smoke > 12 && this.rnd() < SMOKE.jam * (this.has('fan') ? 0.5 : 1) * (0.4 + this.smoke / 70) * dt) { this.jam[i] = 1; this.ev.push(['fan', i, 1]); }
    this._accT += dt; if (this._accT >= 0.5) { this.rate += (this._acc / this._accT - this.rate) * 0.45; if (this.rate < 0.05) this.rate = 0; this.best = Math.max(this.best * 0.9985, this.rate); this.inc += (this._cash / this._accT - this.inc) * 0.018; this._acc = this._accT = this._cash = 0; }
    if (this.job) { this.job.t -= dt; if (this.job.t <= 0) this._jobEnd(0); }
    if (!this.fin && !this.done) {
      if (this.evt) { if (EVT[this.evt.id].T) { this.evt.t -= dt; if (this.evt.t <= 0) { if (this.evt.id === 'insp') { const ok = this.smoke <= 35, amt = Math.round(ok ? Math.max(150, this.inc * 35) : this.money * 0.08); if (ok) this._earn(amt, ''); else this.money -= amt; this._endEvt(ok, amt); } else this._endEvt(1); } } }
      else if (this.prog > 0.012) { this.evT -= dt; if (this.evT <= 0) this._startEvt(); }
      if (this.rem <= FINAL && this.rem > 0) { this.fin = 1; if (this.evt) this._endEvt(1); this.ev.push(['fin', 1]); }
    }
    if (this.fin === 2) { this.finT -= dt; if (this.finT <= 0) this._final(); } else if (this.fin === 3) this._finalTick(dt);
    if (!this.done && this.rem <= 0) { this.done = true; this.fin = 4; this.ev.push(['end']); }
  }
  // 大結局：剩下的全部，從中間往外一路炸開，大約 13 秒
  _final() { this.fin = 3; this.finT = 0; for (const f of this.fuses.values()) this.ev.push(['fgone', f.id]); this.fuses.clear(); for (const g of this.charges.values()) this.ev.push(['c4x', g.id]); this.charges.clear(); const l = []; for (let c = 0; c < N; c++) if (this.count[c]) l.push([Math.hypot(cellX(c % NX), (cellZ((c / NX) | 0) + 9) * 0.8) + this.rnd() * 3, c]); l.sort((a, b) => a[0] - b[0]); this.fq = l.map((q) => q[1]); this.fn = Math.max(1, this.fq.length / 9); this.pn = Math.max(1, this.pool / 11); this.ev.push(['fin', 3]); }
  _finalTick(dt) {
    this.finT += dt; if (this.pool > 0) { this.pacc = (this.pacc || 0) + this.pn * dt; const n = Math.min(this.pool, Math.floor(this.pacc)); this.pacc -= n; this.pool -= n; this._shots(n, 1, this.by, 0.2); }
    this.facc = (this.facc || 0) + this.fn * dt * (0.5 + this.finT * 0.14); while (this.facc >= 1 && this.fq.length) { this.facc--; const c = this.fq.shift(); for (let l = 0; l < this.count[c]; l++) this._ignite(c, l, 'final', 0.5, 1, this.by, l * 0.05); }
    if (!this.fq.length && !this.burns.size && this.finT > 3) for (let c = 0; c < N; c++) for (let l = 0; l < this.count[c]; l++) this._ignite(c, l, 'final', 0.4, 1, this.by);
  }
  // 一箱燒完：上面的往下掉一格；各種貨有各自的後果
  _gone(b) {
    const { c, lv, kd } = b, x = cellX(c % NX), z = cellZ((c / NX) | 0), y = lv * BH + 0.2; this.burns.delete(b.id); const s = this.col.get(c); if (s) { s.delete(b); if (!s.size) this.col.delete(c); else for (const o of s) if (o.lv > lv) o.lv--; }
    for (let l = lv; l < this.count[c] - 1; l++) this.kind[c * LV + l] = this.kind[c * LV + l + 1]; this.count[c]--; this.ev.push(['bend', b.id, c, lv, this.count[c]]);
    for (const f of this.fuses.values()) for (let i = 0; i < f.n.length; i++) { const q = f.n[i]; if (!q || q[0] !== c) continue; if (q[1] === lv) { if (!f.lit) this._unnode(f, i); else f.n[i] = null; } else if (q[1] > lv) { q[1]--; q[3] -= BH; } }
    for (const g of [...this.charges.values()]) if (g.c === c) { if (g.lv === lv && g.t < 0) { g.t = 0.05; } else if (g.lv > lv) { g.lv--; g.y -= BH; } }
    if (kd === 6) this._gold(b.pid); if (b.how === 'final') return;
    if (this.job) { const id = this.job.id; if (id === 'clean' && b.how !== 'wild') this._j('clean', 1); else if (id === 'pit' && inZone(c)) this._j('pit', 1); else if (id === 'tnt' && kd === 4) this._j('tnt', 1); else if (id === 'damp' && kd === 5) this._j('damp', 1); else if (id === 'sky' && kd === 3 && outdoor(c)) this._j('sky', 1); }
    if (kd === 4) { this._blast(x, y, z, KIND[4].r * (this.has('tnt') ? 1.25 : 1), 'blast', b.pid); return; }
    if (inZone(c) || b.how === 'chain' || b.how === 'c4') return;
    if (this.rnd() < (kd === 2 ? BURN.wildRocket : b.how === 'flame' ? BURN.wildFlame : BURN.wild)) { const q = kd === 2 ? this._near(x + (this.rnd() - 0.5) * 7, z + (this.rnd() - 0.5) * 7, y + this.rnd() * 1.5, 2) : this._near(x, z, y); if (q) this._wild(q, b.pid, 0.6); }
  }

  // 每秒送幾次給訪客的小資料；full() 是剛連上時的完整狀態
  snap() { const P = {}; for (const id in this.players) { const p = this.players[id]; if (p.on) P[id] = [p.pouch, p.load.join(''), p.pk]; } return { r: this.rem, m: Math.floor(this.money), s: +this.smoke.toFixed(1), v: Math.round(this.rate), h: Math.round(this.heat), t: Math.round(this.time), p: P, j: this.jam.join(''), b: [this.belt.q.length, this.belt.jam], q: this._jobv(), e: this.evt && [this.evt.id, Math.ceil(this.evt.t)], f: this.fin }; }
  full() {
    return { count: enc(this.count), kinds: packKinds(this.count, this.kind), lv: this.lv, jam: this.jam, players: this.players, st: this.st, done: this.done, earned: Math.round(this.earned), gold: this.gold, perks: this.perks, pick: this.pick, stars: this.stars, offers: this.offers, drums: this.drums.map((t) => (t > 0 ? 1 : 0)), belt: this.belt.q, snap: this.snap(),
      burns: [...this.burns.values()].map((b) => [b.id, b.c, b.lv, +(b.left / b.rate).toFixed(2), b.how, +b.mult.toFixed(2), Math.max(0, +b.wait.toFixed(2)), b.kd]), fuses: [...this.fuses.values()].map((f) => [f.id, f.n, f.lit ? 1 : 0, f.a, f.b]), charges: [...this.charges.values()].map((g) => [g.id, g.x, g.y, g.z, g.pid]) };
  }
}
const nice = (n) => { const m = Math.pow(10, Math.max(1, Math.floor(Math.log10(n)) - 1)); return Math.round(n / m) * m; };
export { TOTAL };
