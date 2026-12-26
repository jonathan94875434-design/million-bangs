import { NX, NZ, CX, CZ, W, D, H } from './data.js';

// 自己的移動：走、跑、跳、踩著箱子往上爬、被炸飛。地板、箱子、櫃台都是「一格一個高度」，所以碰撞只要查格子。
const R = 0.27, TALL = 1.75, STEP = 0.43, G = 19, clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export class Player {
  constructor(top) { this.top = top; this.x = 0; this.y = 0; this.z = 14.5; this.vx = this.vy = this.vz = 0; this.yaw = 0; this.pitch = -0.02; this.ground = true; this.fly = 0; this.eye = 1.62; this.eyeV = 0; this.roll = 0; this.rollV = 0; this.shake = 0; this.stepY = 0; this.fx = this.fz = 0; this.flying = false; this.maxH = 0; this.openZ = false; this.walk = 0; this.landed = 0; }
  // 腳底這一塊範圍裡最高的東西
  hi(x, z) { let h = 0; const i0 = Math.floor((x - R) / CX + NX / 2), i1 = Math.floor((x + R) / CX + NX / 2), k0 = Math.floor((z - R) / CZ + NZ / 2), k1 = Math.floor((z + R) / CZ + NZ / 2); for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) { if (i < 0 || k < 0 || i >= NX || k >= NZ) continue; h = Math.max(h, this.top(k * NX + i)); } return h; }
  _move(ax, d) { const p = this[ax] + d, lim = (ax === 'x' ? W : D) / 2 - R - 0.02, open = ax === 'z' && this.openZ && Math.abs(this.x) < 3.9, q = clamp(p, -lim, open ? lim + 7 : lim), o = ax === 'x' ? this.hi(q, this.z) : this.hi(this.x, q), st = this.y + (this.vy <= 1.5 ? STEP : 0.12); if (q !== p) this['v' + ax] *= this.flying ? -0.35 : 0; if (o > st) { this['v' + ax] *= this.flying ? -0.35 : 0; return; } this[ax] = q; if (o > this.y && this.vy <= 1.5) { this.stepY += o - this.y; this.y = o; this.vy = 0; this.ground = true; } }
  // inp: { f, r, jump, run }，slow = 搬東西、嗆到時變慢
  update(dt, inp, slow = 1) {
    const n = Math.max(1, Math.ceil(dt / 0.012)); this.landed = 0; for (let s = 0; s < n; s++) this._step(dt / n, inp, slow);
    this.stepY *= Math.exp(-dt * 13); this.eyeV += (-this.eye * 0 - (this.eyeO || 0) * 190 - this.eyeV * 19) * dt; this.eyeO = (this.eyeO || 0) + this.eyeV * dt; this.rollV += (-this.roll * (this.flying ? 6 : 60) - this.rollV * (this.flying ? 1.2 : 11)) * dt; this.roll += this.rollV * dt; this.shake *= Math.exp(-dt * 7);
  }
  _step(dt, inp, slow) {
    const sp = (inp.run ? 6.6 : 4.4) * slow, l = Math.hypot(inp.f, inp.r) || 1, sn = Math.sin(this.yaw), cs = Math.cos(this.yaw), wx = ((-sn * inp.f + cs * inp.r) / l) * sp, wz = ((-cs * inp.f - sn * inp.r) / l) * sp, on = inp.f || inp.r;
    if (this.fly > 0) this.fly -= dt; if (this.ground && !this.flying) { const k = 1 - Math.exp(-dt * (on ? 13 : 16)); this.vx += ((on ? wx : 0) - this.vx) * k; this.vz += ((on ? wz : 0) - this.vz) * k; } else if (on) { const k = this.flying ? 0.9 : 3.2; this.vx += (wx - this.vx) * k * dt; this.vz += (wz - this.vz) * k * dt; }
    if (inp.jump && this.ground && !this.flying) { this.vy = 6.5; this.ground = false; } this.vy -= G * dt; this._move('x', this.vx * dt); this._move('z', this.vz * dt); let y = this.y + this.vy * dt; const f = this.z > D / 2 ? 0 : this.hi(this.x, this.z); if (y > H - TALL - 0.4) { y = H - TALL - 0.4; this.vy = Math.min(0, this.vy); }
    if (y <= f) { if (!this.ground) { const v = -this.vy; this.landed = Math.max(this.landed, v); this.eyeV -= Math.min(3.4, v * 0.32); if (this.flying) { if (v > 5 && this.fly > 0) { this.vy = v * 0.3; this.y = f; this.vx *= 0.6; this.vz *= 0.6; return; } this.flying = false; this.down = 0.45; } } y = f; this.vy = 0; this.ground = true; } else if (y > f + 0.02) this.ground = false; this.y = y; if (this.flying) this.maxH = Math.max(this.maxH, y); if (this.down > 0) this.down -= dt; if (this.ground) this.walk += Math.hypot(this.vx, this.vz) * dt;
  }
  // 被推一把。k 夠大就整個人飛起來（回傳 true）
  blast(dx, dy, dz, k) { const l = Math.hypot(dx, dy, dz) || 1; this.vx += (dx / l) * k; this.vz += (dz / l) * k; this.vy = Math.max(this.vy, 0) + Math.max(0.35, dy / l + 0.45) * k * 0.72; { const h = Math.hypot(this.vx, this.vz); if (h > 19) { this.vx *= 19 / h; this.vz *= 19 / h; } this.vy = Math.min(this.vy, 13); } this.ground = false; this.shake = Math.min(1, this.shake + k * 0.07); this.rollV += (Math.random() < 0.5 ? -1 : 1) * k * 0.35; if (k > 7 && !this.flying) { this.flying = true; this.fly = 0.9; this.fx = this.x; this.fz = this.z; this.maxH = this.y; return true; } if (k > 7) this.fly = 0.9; return false; }
}
