// 規則測試（不開瀏覽器）：帳對不對得起來、能不能真的點完一百萬發、價錢大概要玩多久。  node tests/sim.mjs
import { Sim, buildPile } from '../js/sim.js';
import { NX, NZ, BOXES, TOTAL, UP, upVal, inZone, ZONE, cellX, cellZ, BH, cellOf } from '../js/data.js';
let ok = 0, bad = 0; const T = (n, v, x = '') => { v ? ok++ : bad++; console.log((v ? '  ✓ ' : '  ✗ ') + n + (x !== '' ? '  ' + x : '')); };
const rng = (s) => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const run = (s, sec, dt = 0.05) => { for (let t = 0; t < sec; t += dt) s.tick(dt); };
const top = (s, f = () => true) => { for (let c = NX * NZ - 1; c >= 0; c--) if (s.count[c] && f(c)) return c; return -1; };

console.log('鞭炮山'); { const p = buildPile(); T('剛好 10,000 盒', p.reduce((a, b) => a + b, 0) === BOXES); T('兩次蓋出來一樣', buildPile().every((v, i) => v === p[i])); T('最高幾盒', Math.max(...p) <= 20, Math.max(...p)); T('試放區是空的', p.every((v, c) => !v || !inZone(c))); }
console.log('丟鞭炮'); {
  const s = new Sim(null, () => 0.99); s.join('a', '甲'); const c = top(s); T('一開始是一百萬發', s.rem === TOTAL); T('沒開盒不能丟', !s.act('a', { k: 'bang', n: 1, x: 0, y: 0, z: 8 })); T('開一盒', s.act('a', { k: 'open', c })); T('開盒不會少發數', s.rem === TOTAL && s.conserve() === TOTAL);
  s.act('a', { k: 'bang', n: 1, m: 1, x: 12, y: 1, z: 8 }); T('丟一發：少一發、多一塊', s.rem === TOTAL - 1 && s.money === 1); s.act('a', { k: 'bang', n: 1, m: 2, x: cellX(30), y: 1, z: cellZ(48) }); T('試放區三倍 × 空爆兩倍', s.money === 7, s.money); T('帳對得起來', s.conserve() === s.rem);
}
console.log('一整盒、倒下來、引線'); {
  const s = new Sim(null, () => 0.99); s.join('a'); s.players.a.lv.torch = 1; s.players.a.lv.fuse = 1; let c = 0; for (let i = 0; i < s.count.length; i++) if (s.count[i] > 5) c = i; const h = s.count[c];
  T('點得著', s.act('a', { k: 'light', c, lv: h - 1, how: 'torch' })); T('同一盒不能點兩次', !s.act('a', { k: 'light', c, lv: h - 1, how: 'torch' })); T('沒有噴火器不能用', !s.act('a', { k: 'light', c: c - 1, lv: 0, how: 'flame' })); run(s, 6); T('燒完少一盒、一百塊', s.count[c] === h - 1 && s.rem === TOTAL - 100 && Math.round(s.money) === 100, s.money);
  const n = []; for (let i = 0; i < s.count.length && n.length < 12; i++) if (s.count[i]) n.push([i, s.count[i] - 1, cellX(i % NX), s.count[i] * BH, cellZ((i / NX) | 0)]);
  T('拉引線', s.act('a', { k: 'fuse', n })); const f = [...s.fuses.values()][0]; T('長度照等級限制', f.n.length === 10); const m0 = s.money, r0 = s.rem; s.act('a', { k: 'light', c: n[4][0], lv: n[4][1], how: 'torch' }); run(s, 6); T('從中間點，兩頭都燒完', s.rem === r0 - 1000 && !s.fuses.size, r0 - s.rem); T('接越長越值錢', s.money - m0 > 1150, s.money - m0); T('帳對得起來', s.conserve() === s.rem); T('最長連環記到', s.st.chain === 10);
}
console.log('搬運、試放區'); {
  const s = new Sim(null, () => 0.99); s.join('a'); s.players.a.lv.cart = 1; s.players.a.lv.torch = 1; for (let j = 0; j < 9; j++) s.act('a', { k: 'take', c: top(s) }); T('推車最多 8 盒', s.players.a.carry === 8); const z = 48 * NX + 30; for (let j = 0; j < 8; j++) s.act('a', { k: 'put', c: z }); T('試放區最多疊 6 盒', s.count[z] === ZONE.maxH && s.players.a.carry === 2); T('帳對得起來', s.conserve() === s.rem); s.act('a', { k: 'light', c: z, lv: 2, how: 'torch' }); run(s, 6); T('試放區三倍', Math.round(s.money) === 300 && s.count[z] === 5, s.money); T('櫃台上不能放', !s.act('a', { k: 'put', c: 56 * NX + 7 }));
  const d = new Sim(JSON.parse(JSON.stringify(s.save()))); T('存檔讀回來一樣', d.rem === s.rem && d.money === Math.round(s.money) && d.players.a.lv.cart === 1 && d.players.a.carry === 2);
}
console.log('壞資料不會弄壞遊戲'); { const s = new Sim(null, () => 0.5); s.join('a'); s.players.a.lv.fuse = 4; s.players.a.lv.torch = 1; for (const a of [null, {}, { k: 'light', c: -5, lv: 0 }, { k: 'light', c: 1e9, lv: 0 }, { k: 'fuse', n: 'x' }, { k: 'fuse', n: [[1], ['a', 'b'], [5, 0, NaN, 0, 0]] }, { k: 'put', c: 3.5 }, { k: 'buy', id: '__proto__' }, { k: 'buy', id: 'fan' }, { k: 'bang', n: 1e9 }, { k: 'fix', f: 99 }]) s.act('a', a); s.act('nobody', { k: 'open', c: 200 }); run(s, 1); T('都被擋下來', s.rem === TOTAL && s.money === 0 && s.conserve() === TOTAL); }
console.log('亂按一通，帳還是要對，而且真的點得完'); {
  const r = rng(7), s = new Sim(null, r); s.join('a'); s.join('b'); for (const p of ['a', 'b']) Object.assign(s.players[p].lv, { hand: 4, torch: 3, cart: 3, fuse: 4, flame: 3 }); s.lv.fan = 6; let wrong = 0, t = 0;
  while (!s.done && t < 40000) { const p = r() < 0.5 ? 'a' : 'b'; for (let j = 0; j < 6; j++) { const c = (r() * NX * NZ) | 0, h = s.count[c], q = r(); if (q < 0.1) s.act(p, { k: 'open', c }); else if (q < 0.25) s.act(p, { k: 'bang', n: 10, m: 1 + r(), x: cellX(c % NX), y: h * BH, z: cellZ((c / NX) | 0) }); else if (q < 0.4) s.act(p, { k: 'take', c }); else if (q < 0.5) s.act(p, { k: 'put', c }); else if (q < 0.55 && h) { const n = []; let i = c; while (n.length < 100 && i < NX * NZ) { if (s.count[i]) n.push([i, s.count[i] - 1, cellX(i % NX), s.count[i] * BH, cellZ((i / NX) | 0)]); i++; } s.act(p, { k: 'fuse', n }); } else if (h) s.act(p, { k: 'light', c, lv: (r() * h) | 0, how: r() < 0.5 ? 'torch' : 'flame' }); }
    s.tick(0.1); t += 0.1; if (s.conserve() !== s.rem) wrong++; if (s.players.a.carry && r() < 0.02) for (let c = 0; c < s.count.length && s.players.a.carry; c++) if (inZone(c)) s.act('a', { k: 'put', c }); if (t > 2500) for (const q of ['a', 'b']) { if (s.players[q].pouch) s.act(q, { k: 'bang', n: 10, x: 0, y: 0, z: 5 }); } if (s.rem < 60000) for (let c = 0; c < s.count.length; c++) if (s.count[c]) { s.act('a', { k: 'light', c, lv: s.count[c] - 1, how: 'torch' }); } }
  T('過程中帳每一次都對', wrong === 0, wrong); T('一百萬發全部點完、門會開', s.done && s.rem === 0, `${Math.round(t)} 秒、剩 ${s.rem}`);
}
// 用很粗的「一般玩家」估計各階段多久：每種工具一秒大概響幾發、賺幾倍，錢夠了就買下一樣
console.log('估計節奏（兩個人）'); {
  const lv = { hand: 0, torch: 0, cart: 0, fuse: 0, flame: 0, fan: 0, motor: 0, price: 0, armor: 0, goggle: 0 }; let t = 0, m = 0, left = TOTAL; const log = [];
  const rate = () => { const o = [[upVal('hand', lv.hand) / 1.45, 1.5]]; if (lv.torch) o.push([[0, 34, 46, 60][lv.torch], 1]); if (lv.torch && lv.cart) { const n = upVal('cart', lv.cart); o.push([(n * 100) / (16 + n * 0.55 + (lv.fuse ? 4 : n * 0.5)), 3 * (lv.fuse ? 1 + Math.min(n, upVal('fuse', lv.fuse)) * 0.02 : 1)]); } if (lv.fuse && lv.torch) { const n = upVal('fuse', lv.fuse); o.push([(n * 100) / (12 + n * 0.32), 1 + n * 0.02]); } if (lv.flame) o.push([[0, 110, 190, 330][lv.flame], 0.9]); return o; };
  const order = ['hand', 'hand', 'torch', 'fan', 'hand', 'armor', 'cart', 'goggle', 'fan', 'torch', 'fuse', 'price', 'fan', 'cart', 'fuse', 'motor', 'torch', 'fan', 'flame', 'price', 'fuse', 'fan', 'cart', 'motor', 'flame', 'price', 'fan', 'fuse', 'flame'];
  let i = 0; while (left > 0 && t < 3600 * 6) { const o = rate(), b = o.reduce((a, q) => (q[0] * q[1] > a[0] * a[1] ? q : a)), fast = i >= order.length ? o.reduce((a, q) => (q[0] > a[0] ? q : a)) : b, eff = 0.7, n = fast[0] * 2 * eff; left -= n; m += n * fast[1] * upVal('price', lv.price); t++; while (i < order.length) { const id = order[i], own = UP[id].own ? 2 : 1, c = UP[id].cost[lv[id]] * own; if (m < c) break; m -= c; lv[id]++; log.push(`${(t / 60).toFixed(1)} 分 ${UP[id].name}${lv[id]}`); i++; } }
  console.log('    ' + log.join(' → ')); T('大約 60–130 分鐘點完', t > 3600 && t < 7800, (t / 60).toFixed(0) + ' 分鐘');
}
console.log(`\n${ok} 過、${bad} 沒過`); process.exit(bad ? 1 : 0);
