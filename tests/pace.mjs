// 自動調解析度的規則（不用瀏覽器）：用假的顯示卡跑，看最後停在哪
import { Pace } from '../js/pace.js'; let ok = 0, bad = 0; const T = (n, v, x = '') => { v ? ok++ : bad++; console.log(v ? '過  ' : '沒過', n, x); };
// gpu(倍率, 秒) → 這一格要幾秒；hz = 螢幕更新率、known = 開場量到的更新率
const run = (gpu, sec, { hz = 120, known = hz } = {}) => { const p = new Pace(known); let t = 0, ch = 0, low = 0; const log = []; while (t < sec) { const d = Math.max(1 / hz, gpu(p.s, t)) * (0.97 + Math.random() * 0.06); t += d; const k = p.push(d); if (k === 's') { ch++; log.push([+t.toFixed(0), +p.s.toFixed(2)]); } if (k === 'low') low++; } return { s: +p.s.toFixed(2), ch, low, fps: p.fps, log: JSON.stringify(log.slice(0, 9)) }; };
let r = run(() => 0.004, 60); T('夠快：不動', r.s === 1 && !r.ch, r.fps);
r = run((s) => 0.003 + 0.008 * s * s, 40); T('慢一點：降解析度就跟上 120', r.s < 1 && r.s > 0.6 && r.fps > 108 && !r.low, `${r.s} ${r.fps} 格 ${r.log}`);
r = run((s) => 0.004 + 0.03 * s * s, 40); T('非常慢：降到底，要求降一級畫質', r.low >= 1, `${r.s} ${r.fps} 格`);
r = run((s, t) => (t < 20 ? 0.003 + 0.008 * s * s : 0.004 * s), 120); T('只慢一陣子：之後調回來', r.s > 0.95, `${r.s} ${r.log}`);
r = run((s) => 0.003 + 0.0075 * s * s, 400); T('長時間玩：不會一直上上下下', r.ch < 12 && r.fps > 105, `四百秒改 ${r.ch} 次 ${r.log}`);
r = run(() => 0.004, 60, { hz: 100, known: 120 }); T('換到 100 格的螢幕：不會白白降解析度', r.s === 1, `${r.s} ${r.log}`);
r = run((s) => 0.003 + 0.008 * s * s, 60, { hz: 120, known: 60 }); T('開場量錯成 60：玩的時候會發現其實是 120', r.fps > 80, `${r.s} ${r.fps} 格`);
r = run(() => 0.02, 60); T('卡在處理器：降了沒用就還原', r.s === 1, `${r.s} ${r.log}`);
r = run((s, t) => (Math.random() < 0.01 ? 0.05 : 0.005), 60); T('偶爾頓一下：不亂降', r.s === 1, r.log);
console.log(`${ok} 過、${bad} 沒過`); process.exit(bad ? 1 : 0);
