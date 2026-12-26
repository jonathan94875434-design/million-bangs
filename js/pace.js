// 盯著每一格花多久，自動調解析度，讓格數跟得上螢幕。
// 畫面慢 → 解析度降一點；一直很順 → 試著調回來，又變慢就隔更久才再試；降了兩次都沒變快 → 不是顯示卡的問題，還原。
const MIN = 0.62;
export class Pace {
  constructor(hz = 60) { this.set(hz); this.reset(); }
  set(hz) { this.f = 1 / Math.max(30, Math.min(240, hz)); }
  reset() { this.s = 1; this.t = 0; this.l = []; this.bad = 0; this.good = 0; this.fail = 0; this.from = 1; this.was = 0; this.rest = 0; this.wait = 12; this.up = 0; this.fps = 0; this.stuck = 0; }
  // 換了解析度那一瞬間會頓一下，那幾格不算
  skip(t = 0.4) { this.hold = t; this.t = 0; this.l = []; }
  // 每格呼叫一次。回傳：0 = 不用動、's' = 解析度倍率 this.s 變了、'low' = 已經降到底還是慢
  push(dt) {
    if (dt > 0.25) { this.skip(); return 0; } if (this.hold > 0) { this.hold -= dt; return 0; }
    this.t += dt; this.l.push(dt); if (this.t < 1 || this.l.length < 12) return 0;
    const l = this.l.sort((a, b) => a - b), n = Math.max(1, Math.floor(l.length * 0.97)); let a = 0; for (let i = 0; i < n; i++) a += l[i]; a /= n; const med = l[l.length >> 1]; this.fps = Math.round(1 / a); this.t = 0; this.l = []; { const q = l[Math.floor(l.length * 0.2)]; if (q < this.f * 0.8) this.f = Math.max(1 / 240, q); }   // 螢幕其實比開場量到的快
    if (this.rest > 0) { this.rest--; return 0; }
    if (this.was) { const w = this.was; this.was = 0; if (a > w * 0.97) { if (++this.fail >= 2) { this.s = this.from; this.f = Math.max(this.f, med); this.fail = this.bad = 0; this.rest = 45; this.skip(); return 's'; } } else this.fail = 0; }
    if (a > this.f * 1.12) {
      this.good = 0; if (++this.bad < 2) return 0;
      if (this.up) { this.up = 0; this.wait = Math.min(120, this.wait * 2); }
      if (this.s <= MIN + 0.005) { if (++this.stuck < 3) return 0; this.stuck = 0; return 'low'; }
      if (!this.fail) this.from = this.s; this.was = a; this.bad = 0; this.s = Math.max(MIN, this.s * Math.max(0.78, Math.min(0.92, Math.sqrt((this.f * 0.95) / a)))); this.skip(); return 's';
    }
    this.bad = 0; this.stuck = 0; if (this.up && ++this.up > 5) this.up = 0;
    if (a < this.f * 1.06 && this.s < 0.995) { if (++this.good >= this.wait) { this.good = 0; this.s = Math.min(1, this.s / 0.9); this.up = 1; this.skip(); return 's'; } } else this.good = 0;
    return 0;
  }
}
// 這個螢幕一秒更新幾次：什麼都不畫，空跑幾格看間隔
export const refresh = () => new Promise((ok) => { const l = []; let p = 0, n = 0; const end = () => { l.sort((a, b) => a - b); ok(l.length > 8 ? 1000 / l[l.length >> 1] : 60); }, to = setTimeout(end, 700), f = (t) => { if (p) l.push(t - p); p = t; if (++n < 28) requestAnimationFrame(f); else { clearTimeout(to); end(); } }; requestAnimationFrame(f); });
