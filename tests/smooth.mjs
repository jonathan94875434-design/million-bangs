// 順不順：不鎖 60 格，照真的遊戲迴圈跑一段劇本，看每一格隔多久、有沒有突然頓一下。node smooth.mjs [畫質] [寬x高] [像素比]
// 「頓」= 比中位數多一倍而且超過 12 毫秒的那幾格
import { done, serve, sleep } from './lib.mjs'; import * as L from './lib.mjs';
const [ql = 'high', wh = '1512x900', dpr = '2'] = process.argv.slice(2), [W, H] = wh.split('x').map(Number), s = await serve(), b = await L.launch(W, H, +dpr, ['--disable-frame-rate-limit', '--disable-gpu-vsync']), log = [], p = await L.open(b, `${s.base}?nolock=1&q=${ql}`, log);
setTimeout(() => { console.log('超過 70 秒，停'); done(b, s, 1); }, 70000).unref();
const r = await p.evaluate(async () => {
  const g = window.__game, z = (m) => new Promise((k) => setTimeout(k, m)), o = {}; let D = [], C = [], on = false, last = 0; const f0 = g.frame.bind(g);
  const f = g.frame; g.frame = (t) => { const a = performance.now(); f(t); const e = performance.now(); if (on) { D.push(a - last); C.push(e - a); } last = a; };
  document.getElementById('bSolo').click(); await z(900); g.tut = new Proxy({}, { get: () => 1, set: () => true });
  const at = (x, zz, yaw = 0, pitch = 0) => Object.assign(g.p, { x, y: 0, z: zz, yaw, pitch, vx: 0, vy: 0, vz: 0, flying: false });
  const rec = async (n, ms, step) => { D = []; C = []; const t0 = performance.now(); await z(30); on = true; while (performance.now() - t0 < ms) { step && step((performance.now() - t0) / 1000); await z(8); } on = false; const d = D.slice(2).sort((x, y) => x - y), c = [...C].sort((x, y) => x - y), q = (l, k) => +(l[Math.min(l.length - 1, Math.floor(l.length * k))] || 0).toFixed(1), m = q(d, 0.5); o[n] = { 每秒: Math.round(1000 / (d.reduce((x, y) => x + y, 0) / d.length)), 中位: m, 慢5: q(d, 0.95), 慢1: q(d, 0.99), 最慢: q(d, 1), 頓: d.filter((x) => x > Math.max(12, m * 2)).length, CPU: q(c, 0.5), CPU慢1: q(c, 0.99), CPU最慢: q(c, 1) }; };
  const turn = (t) => { g.p.yaw = Math.sin(t * 1.7) * 1.6; };
  at(0, 9); await rec('屋裡轉頭', 3000, turn);
  at(0, 45); await rec('戶外轉頭', 3000, turn);
  g.sim.money = 9e7; for (const id of ['hand', 'torch', 'cart', 'fuse', 'c4', 'flame', 'launch', 'armor']) for (let i = 0; i < 3; i++) g.do({ k: 'buy', id }); for (const id of ['belt', 'arm', 'fan', 'fan', 'fan']) g.do({ k: 'buy', id });
  await rec('第一次換每種工具', 3000, (t) => { const l = ['hand', 'torch', 'haul', 'fuse', 'c4', 'flame', 'launch'], n = l[Math.floor(t / 0.42) % 7]; if (g.tool !== n) g.pickTool(n); });
  g.up(); g.pickTool('flame'); at(-2, 4.6, 0.2, -0.04); await z(500); g.down(); await rec('噴火器', 5000, (t) => { g.p.yaw = 0.2 + Math.sin(t * 1.2) * 0.5; }); g.up();
  { const n = []; for (let c = 34 * 70 - 1; c > 0 && n.length < 150; c--) if (g.pile.count[c]) n.push([c, g.pile.count[c] - 1, 0, 1, 0]); for (let i = 0; i < 3; i++) { const q = n.slice(i * 50, i * 50 + 50); g.do({ k: 'fuse', n: q }); g.do({ k: 'light', c: q[0][0], lv: q[0][1], how: 'torch' }); } } at(0, 11); await rec('大連環', 7000, (t) => { g.p.yaw = Math.sin(t) * 0.6; if (g.p.z < 8) at(0, 11); });
  o.大小 = [g.post.w, g.post.h]; return o;
}).catch((e) => e.message);
console.log(ql, wh, '像素比', dpr); if (typeof r === 'string') console.log(r); else { for (const k in r) console.log(k.padEnd(9, '　'), JSON.stringify(r[k]).replace(/"/g, '')); } if (log.length) console.log([...new Set(log)].slice(0, 5).join('\n').slice(0, 500)); await done(b, s);
