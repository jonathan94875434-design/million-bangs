import { NX, NZ, NI, CX, CZ, W, D, H, YZ, DOOR, PLATS } from './data.js';

// 自己的移動：走、跑、跳、踩著箱子往上爬、上下樓梯、被炸飛。地板、箱子、固定物都是「一格一個高度」，空橋、門楣、屋頂另外查一張表。
const R = 0.27, TALL = 1.75, STEP = 0.43, G = 19, clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
// 懸在空中的東西：[x0, z0, x1, z1, 底, 頂]
export const OVER = [...PLATS.map(([a, b, c, d, y]) => [a, b, c, d, y - 0.16, y]), [-DOOR, D / 2, DOOR, D / 2 + 0.52, 6.4, 11.1], [-W / 2 - 1, -D / 2 - 1, W / 2 + 1, D / 2 + 0.52, H - 0.35, 11.1]];
export class Player {
  constructor(top) { this.top = top; this.x = 0; this.y = 0; this.z = 14.5; this.vx = this.vy = this.vz = 0; this.yaw = 0; this.pitch = -0.02; this.ground = true; this.fly = 0; this.eye = 1.62; this.eyeV = 0; this.roll = 0; this.rollV = 0; this.shake = 0; this.stepY = 0; this.fx = this.fz = 0; this.flying = false; this.maxH = 0; this.walk = 0; this.landed = 0; }
  // 腳底這一塊範圍裡最高的東西：格子（箱子、固定物）＋站得上去的空橋。回傳 [高度, 有沒有被擋住, 頭頂多高]
  at(x, z, y, st) {
    let h = 0, top = 99, bad = false; const i0 = Math.floor((x - R) / CX + NX / 2), i1 = Math.floor((x + R) / CX + NX / 2), k0 = Math.floor((z - R) / CZ + NI / 2), k1 = Math.floor((z + R) / CZ + NI / 2); for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) { if (i < 0 || k < 0 || i >= NX || k >= NZ) continue; h = Math.max(h, this.top(k * NX + i)); } if (h > y + st) bad = true;
    for (const o of OVER) { if (x + R < o[0] || x - R > o[2] || z + R < o[1] || z - R > o[3]) continue; if (o[5] <= y + st) h = Math.max(h, o[5]); else if (o[4] < y + TALL) bad = true; else top = Math.min(top, o[4]); } return [h, bad || h + TALL > top + 0.02 && h > y + 0.02, top];
  }
  mid(x, z, y) { const i = Math.floor(x / CX + NX / 2), k = Math.floor(z / CZ + NI / 2); let h = i < 0 || k < 0 || i >= NX || k >= NZ ? 0 : this.top(k * NX + i); for (const o of OVER) if (o[5] <= y + STEP && x > o[0] && x < o[2] && z > o[1] && z < o[3]) h = Math.max(h, o[5]); return h; }
  _move(ax, d) {
    const X = ax === 'x', p = this[ax] + d, lo = X ? -W / 2 + R + 0.02 : -D / 2 + R + 0.02, hi = X ? W / 2 - R - 0.02 : YZ - R - 0.02, q = clamp(p, lo, hi), st = this.y + (this.vy <= 1.5 ? STEP : 0.12) - this.y, nx = X ? q : this.x, nz = X ? this.z : q, [o, bad] = this.at(nx, nz, this.y, st), stop = () => { this['v' + ax] *= this.flying ? -0.35 : 0; }; if (q !== p) stop(); if (bad) { stop(); return; }
    if (!this.flying && this.onRail() && this.mid(nx, nz, this.y) < this.y - 0.62) { stop(); return; }                          // 空橋的欄杆：走不出去，跳得過去
    this[ax] = q; if (o > this.y && this.vy <= 1.5) { this.stepY += o - this.y; this.y = o; this.vy = 0; this.ground = true; }
  }
  onRail() { for (const o of PLATS) if (this.y > o[4] - 0.06 && this.y < o[4] + 0.92 && this.x > o[0] && this.x < o[2] && this.z > o[1] && this.z < o[3]) return true; return false; }
  // inp: { f, r, jump, run }，slow = 搬東西、嗆到時變慢
  update(dt, inp, slow = 1) {
    const n = Math.max(1, Math.ceil(dt / 0.012)); this.landed = 0; for (let s = 0; s < n; s++) this._step(dt / n, inp, slow);
    this.stepY *= Math.exp(-dt * 13); this.eyeV += (-this.eye * 0 - (this.eyeO || 0) * 190 - this.eyeV * 19) * dt; this.eyeO = (this.eyeO || 0) + this.eyeV * dt; this.rollV += (-this.roll * (this.flying ? 6 : 60) - this.rollV * (this.flying ? 1.2 : 11)) * dt; this.roll += this.rollV * dt; this.shake *= Math.exp(-dt * 7);
  }
  _step(dt, inp, slow) {
    const sp = (inp.run ? 6.6 : 4.4) * slow, l = Math.hypot(inp.f, inp.r) || 1, sn = Math.sin(this.yaw), cs = Math.cos(this.yaw), wx = ((-sn * inp.f + cs * inp.r) / l) * sp, wz = ((-cs * inp.f - sn * inp.r) / l) * sp, on = inp.f || inp.r;
    if (this.fly > 0) this.fly -= dt; if (this.ground && !this.flying) { const k = 1 - Math.exp(-dt * (on ? 13 : 16)); this.vx += ((on ? wx : 0) - this.vx) * k; this.vz += ((on ? wz : 0) - this.vz) * k; } else if (on) { const k = this.flying ? 0.9 : 3.2; this.vx += (wx - this.vx) * k * dt; this.vz += (wz - this.vz) * k * dt; }
    if (inp.jump && this.ground && !this.flying) { this.vy = 6.5; this.ground = false; } this.vy -= G * dt; this._move('x', this.vx * dt); this._move('z', this.vz * dt); let y = this.y + this.vy * dt; const [f, , top] = this.at(this.x, this.z, this.y, 0.3); if (y + TALL > top) { y = Math.max(this.y, top - TALL); y = Math.min(y, top - TALL); this.vy = Math.min(0, this.vy); }
    if (y <= f) { if (!this.ground) { const v = -this.vy; this.landed = Math.max(this.landed, v); this.eyeV -= Math.min(3.4, v * 0.32); if (this.flying) { if (v > 5 && this.fly > 0) { this.vy = v * 0.3; this.y = f; this.vx *= 0.6; this.vz *= 0.6; return; } this.flying = false; this.down = 0.45; } } y = f; this.vy = 0; this.ground = true; } else if (y > f + 0.02) this.ground = false; this.y = y; if (this.flying) this.maxH = Math.max(this.maxH, y); if (this.down > 0) this.down -= dt; if (this.ground) this.walk += Math.hypot(this.vx, this.vz) * dt;
  }
  // 被推一把。k 夠大就整個人飛起來（回傳 true）
  blast(dx, dy, dz, k) { const l = Math.hypot(dx, dy, dz) || 1; this.vx += (dx / l) * k; this.vz += (dz / l) * k; this.vy = Math.max(this.vy, 0) + Math.max(0.35, dy / l + 0.45) * k * 0.72; { const h = Math.hypot(this.vx, this.vz); if (h > 19) { this.vx *= 19 / h; this.vz *= 19 / h; } this.vy = Math.min(this.vy, 13); } this.ground = false; this.shake = Math.min(1, this.shake + k * 0.07); this.rollV += (Math.random() < 0.5 ? -1 : 1) * k * 0.35; if (k > 7 && !this.flying) { this.flying = true; this.fly = 0.9; this.fx = this.x; this.fz = this.z; this.maxH = this.y; return true; } if (k > 7) this.fly = 0.9; return false; }
}
