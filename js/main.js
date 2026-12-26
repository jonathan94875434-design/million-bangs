import * as THREE from 'three';
import { NX, NZ, CX, CZ, BH, D, W, PER, FINAL, UP, upVal, KIND, GOLDS, PERK, JOB, EVT, FANS, DRUMS, BELT, GEN, cellX, cellZ, cellOf, outdoor, fmt } from './data.js';
import { Sim, buildPile, buildKinds, unpack, unpackKinds } from './sim.js';
import { Net } from './net.js';
import { Tex, STEN, BIG, SLAB } from './tex.js';
import { World } from './world.js';
import { Pile } from './pile.js';
import { Fx, Cords } from './fx.js';
import { Post, QUALITY } from './post.js';
import { View } from './view.js';
import { Pace, refresh } from './pace.js';
import { Avatar } from './avatar.js';
import { Audio } from './audio.js';
import { Player } from './player.js';
import { Hud, $ } from './hud.js';
import { Act } from './act.js';
import { Show } from './show.js';
import { photos } from './photos.js';
import { q, clamp, V, esc } from './util.js';

// 遊戲本體：開機、選單、連線、把規則那邊（sim.js）發生的事變成畫面和聲音。
// 操作在 act.js、每一格的演出在 show.js，都是掛在同一個 Game 上的方法。
const LOCAL = q.has('local'), store = { get(k, d) { try { const v = localStorage.getItem('mb.' + k); return v === null ? d : JSON.parse(v); } catch { return d; } }, set(k, v) { try { localStorage.setItem('mb.' + k, JSON.stringify(v)); } catch { /* 無痕模式存不了 */ } } };
const code5 = () => { const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let s = ''; for (let i = 0; i < 5; i++) s += A[(Math.random() * A.length) | 0]; return s; }, uid = () => Math.random().toString(36).slice(2, 10);
const COL = ['#ffcf7a', '#9fd3e8'], SUIT = [0x4a4f42, 0x2c4460], copy = (o) => JSON.parse(JSON.stringify(o));

class Game {
  async boot() {
    const o = this.opt = { q: 'medium', sens: 1, fov: 80, vol: 0.8, mb: false, dim: false, fps: false, ...store.get('opt', {}) }; if (o.v !== 2) { o.v = 2; o.q = 'medium'; o.mb = false; delete o.auto; store.set('opt', o); } if (q.has('q')) o.q = q.get('q'); this.pid = store.get('pid') || uid(); store.set('pid', this.pid); this.state = 'load'; const cv = this.cv = $('game'); this.store = store;
    const r = this.r = new THREE.WebGLRenderer({ canvas: cv, antialias: false, powerPreference: 'high-performance' }); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.0; r.info.autoReset = false; this.pace = new Pace();
    this.scene = new THREE.Scene(); this.scene.background = new THREE.Color(0.02, 0.015, 0.012); this.cam = new THREE.PerspectiveCamera(o.fov, 1, 0.05, 900); this.cam.rotation.order = 'YXZ'; this.scene.add(this.cam); this.tex = new Tex(r);
    await Promise.race([document.fonts ? Promise.all([STEN, BIG, SLAB].map((f) => document.fonts.load(`900 60px ${f}`, 'ABC 0123')).concat(document.fonts.load('900 60px "Noto Sans TC"', '爆破工'))) : 0, new Promise((s) => setTimeout(s, 3500))]).catch(() => {});
    this.post = new Post(r); this.world = new World(this.scene, r); await this.world.build(this.tex); this.pile = new Pile(this.scene, this.tex); this.pile.solidH = this.world.solidH; const M = this.world.M; this.mats = { box: this.pile.mat, yellow: M.yellow, dark: M.dark, orange: M.orange || M.yellow, metal: M.metal || M.dark, rubber: M.rubber || M.dark, wood: M.wood || M.dark };
    this.fx = new Fx(this.scene, this.world, this.post, QUALITY[o.q].parts); this.fx.ground = (x, z, y) => { const c = cellOf(x, z); return c < 0 ? 0 : Math.min(this.pile.top(c), Math.max(0, y)); }; this.cords = new Cords(this.scene, this.fx); this.audio = new Audio(); this.audio.vol = o.vol; this.view = new View(this.cam, this.mats, this.fx, this.tex); this.scene.add(this.view.cart); this.me = new Avatar(this.scene, this.mats, SUIT[0], true, this.tex);
    this.p = new Player((c) => this.pile.top(c)); this.net = new Net(); this.others = new Map(); this.keys = {}; this.shots = []; this.burns = new Map(); this.S = null; this.tool = 'hand'; this.h = { st: 'idle', t: 0 }; this.combo = 0; this.heat = new Map(); this.tut = store.get('tut2', {}); this.time = 0; this.hot = 0; this._show();
    const U = this.post.vu; U.uSunD.value.copy(this.world.sunD); U.uSunC.value.set(1, 0.70, 0.42).multiplyScalar(4.2); U.uAmb.value.set(0.34, 0.29, 0.25); U.uLampC.value.set(1, 0.78, 0.5); U.uLampK.value = 2.3; this.world.lampPos.forEach((p, i) => U.uLamp.value[i].copy(p)); this.post.sun = this.world.sun;
    this.quality(o.q); { const c = buildPile(); this.pile.load(c, buildKinds(c)); } this.pile.update(0); for (let i = 0; i < FANS.length; i++) this.world.setFan(i, false, false); this.world.setBelt(0, 0, 0); this.view.rig.visible = false; this.menuCam(0); this.cam.updateMatrixWorld(); this.world.update(0.016, { mot: 1 }); this.world.bakeEnv([this.view.rig]); this.view.env(this.world.envIn);
    this.hud = new Hud((id) => this.do({ k: 'buy', id }), photos(this)); this._ui(); this._input(); this._netUp(); addEventListener('resize', () => this.size()); this.size();
    await this.warm(); this.pace.set(await refresh()); this.state = 'menu'; this.last = performance.now(); this.frame = this.frame.bind(this); requestAnimationFrame(this.frame); setInterval(() => { if (performance.now() - this.last > 180) this.bg(); }, 100); $('load').classList.add('off'); window.__game = this;
  }
  quality(k) { const Q = QUALITY[k] || QUALITY.high; this.Q = Q; const s = this.world.sun; s.castShadow = Q.shadow > 0; if (Q.shadow && s.shadow.mapSize.x !== Q.shadow) { s.shadow.mapSize.set(Q.shadow, Q.shadow); if (s.shadow.map) { s.shadow.map.dispose(); s.shadow.map = null; } } this.fx.parts = Q.parts; this.shT = 0; this.size(); }
  size() { const w = innerWidth, h = innerHeight, pr = Math.max(0.7, Math.min(devicePixelRatio || 1, this.Q.pr) * this.pace.s); this.r.setPixelRatio(pr); this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.fov = this.opt.fov; this.cam.updateProjectionMatrix(); this.post.configure(this.Q, Math.floor(w * pr), Math.floor(h * pr)); }

  // ───────── 選單 ─────────
  _saves() { return store.get('saves', {}); }
  _ui() {
    const o = this.opt, open = (id) => { $(id).hidden = false; }, home = () => { const s = this._saves(), l = Object.values(s).sort((a, b) => b.at - a.at)[0]; this.cur = l && !l.done ? l : null; this.star0 = l && l.done ? (l.stars || 0) + 1 : 0; $('soloT').textContent = this.cur ? '繼續上工' : this.star0 ? '去下一間倉庫' : '開始上工'; $('soloS').textContent = this.cur ? `還剩 ${fmt(this.left(this.cur))} 發，公款 $${fmt(this.cur.money)}` : this.star0 ? `所有收入 +${this.star0 * 25}%` : '先自己炸，朋友隨時可以加入'; $('bReset').hidden = !this.cur; $('bReset').textContent = '重新開始一輪'; const c = (location.hash || '').slice(1).toUpperCase(); if (/^[A-Z0-9]{5}$/.test(c)) $('code').value = c; }; this.home = home; home();
    document.querySelectorAll('[data-open]').forEach((b) => (b.onclick = () => open(b.dataset.open))); document.querySelectorAll('[data-close]').forEach((b) => (b.onclick = () => { b.closest('.ov').hidden = true; if (b.closest('#shop')) this.lock(); })); $('name').value = store.get('name', ''); $('name').onchange = () => store.set('name', $('name').value.trim());
    $('bSolo').onclick = () => { this.audio.start(); this.begin(this.cur, this.star0); this.lock(); }; $('bHost').onclick = async () => { this.audio.start(); this.err(''); try { await this.openRoom(); $('home').hidden = true; $('room').hidden = false; } catch (e) { this.err(e.message); } }; $('bGo').onclick = () => { if (this.state !== 'play') this.begin(this.cur, this.star0); this.lock(); }; $('bCopy').onclick = () => this.copy(); $('fJoin').onsubmit = (e) => { e.preventDefault(); this.audio.start(); this.join($('code').value.trim().toUpperCase()); };
    let sure = 0; $('bReset').onclick = () => { if (performance.now() - sure > 4000) { sure = performance.now(); $('bReset').textContent = '再按一次，刪掉這份進度'; return; } const s = this._saves(); delete s[this.cur.rid]; store.set('saves', s); home(); };
    $('bBack').onclick = () => { $('pause').hidden = true; this.lock(); }; $('bInv').onclick = async () => { try { if (!this.room) await this.openRoom(); this.copy(); } catch (e) { $('pauseRoom').textContent = e.message; } }; $('bQuit').onclick = () => { this.save(); location.hash = ''; location.reload(); };
    $('sQ').innerHTML = ['low', 'medium', 'high'].map((k) => `<button data-q="${k}">${QUALITY[k].name}</button>`).join(''); const qb = () => $('sQ').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.q === o.q)); this.qb = qb; qb(); $('sQ').onclick = (e) => { const k = e.target.dataset.q; if (!k) return; o.q = k; o.auto = false; store.set('opt', o); qb(); this.pace.reset(); this.quality(k); this.warm(true); };
    const sl = (id, k, f, fn) => { const e = $(id), out = e.parentElement.querySelector('output'), s = () => (out.textContent = f(o[k])); e.value = o[k]; s(); e.oninput = () => { o[k] = +e.value; s(); store.set('opt', o); if (fn) fn(); }; }; sl('sS', 'sens', (v) => v.toFixed(2)); sl('sF', 'fov', (v) => v + '°', () => this.size()); sl('sV', 'vol', (v) => Math.round(v * 100), () => this.audio.volume(o.vol)); const ck = (id, k, fn) => { $(id).checked = !!o[k]; $(id).onchange = () => { o[k] = $(id).checked; store.set('opt', o); fn(); }; fn(); }; ck('sM', 'mb', () => (this.post.mblur = o.mb ? 0.5 : 0)); ck('sP', 'fps', () => { $('fps').hidden = !o.fps; }); ck('sD', 'dim', () => (this.fx.dim = o.dim ? 0.28 : 1));
  }
  nm() { const v = $('name').value.trim(); store.set('name', v); return v; }
  left(s) { let n = (s.pool || 0) + (s.belt || []).length * PER; for (const v of unpack(s.count, NX * NZ)) n += v * PER; for (const k in s.players) { const p = s.players[k]; n += p.pouch + (p.load ? p.load.length : p.carry | 0) * PER; } return n; }
  err(t) { $('err').textContent = t; }
  link() { return `${location.origin}${location.pathname}${location.search}#${this.room}`; }
  copy() { const t = this.link(), ok = () => { this.hud.toast('邀請連結複製好了，貼給朋友'); $('pauseRoom').textContent = `房號 ${this.room}，連結已複製`; $('bCopy').querySelector('small').textContent = '複製好了，貼給朋友'; }; navigator.clipboard ? navigator.clipboard.writeText(t).then(ok, () => ($('pauseRoom').textContent = t)) : ($('pauseRoom').textContent = t); }
  async openRoom() { const c = code5(); this.net.close(); await this.net.host(c, LOCAL); this.room = c; $('roomCode').textContent = c; $('pauseRoom').textContent = `房號 ${c}`; }
  async join(c) { if (!/^[A-Z0-9]{5}$/.test(c)) return this.err('房號是 5 個英文或數字'); this.err('連線中…'); try { this.net.close(); await this.net.join(c, LOCAL, (t) => this.err(t)); this.room = c; this.err('連上了，搬貨中…'); this.net.send('hello', { pid: this.pid, name: this.nm() }); this.lock(); } catch (e) { this.err(e.message); } }

  // 開始玩（自己是房主）
  begin(save, stars = 0) {
    const s = this.sim = new Sim(save || undefined, Math.random, Date.now(), stars); this.rid = (save && save.rid) || uid(); s.ev = []; s.join(this.pid, this.nm() || '爆破工'); this.world.maskD.fill(0); this.world.maskDirty = true; if (save && save.mask && save.v === 2) this.world.maskLoad(save.mask); this.enter({ ...s.full(), rid: this.rid }, this.pid); s.ev = []; for (const l of this.net.slots()) this.hello(l); this.saveT = 0;
    if (s.off) { const m = Math.round(s.off.t / 60); this.hud.combo(`$${fmt(s.off.cash)}`, `你不在的 ${m} 分鐘，機器自己燒了 ${s.off.n} 箱`, 3.4); s.off = null; }
  }
  enter(f, pid) {
    this.my = pid; const S = this.S = { snap: f.snap, lv: { ...f.lv }, players: copy(f.players), st: f.st, offers: f.offers || [], perks: [...(f.perks || [])], pick: f.pick, gold: f.gold | 0, stars: f.stars | 0 }; this.rid = f.rid; const n = unpack(f.count, NX * NZ); this.pile.load(n, unpackKinds(n, f.kinds)); this.burns.clear(); this.cords.clear(); this.shots = []; this.clearShow();
    for (const b of f.burns) this._burn(...b); for (const u of f.fuses) { this.cords.set(u[0], u[1], u[2], u[3], u[4]); if (u[2]) { const o = this.cords.m.get(u[0]); if (o) { o.a = u[3]; o.b = u[4]; o.gap = 0.05; } } } for (const g of f.charges || []) this.addC4(...g); if (f.mask) this.world.maskLoad(f.mask); for (let i = 0; i < DRUMS.length; i++) this.world.setDrum(i, !!(f.drums || [])[i]); this.bl = (f.belt || []).map((k, i) => ({ k, z: BELT.z1 - 0.6 - i * 0.46 }));
    this.fans(); this.belt(); this.done = !!f.done; this.fin = f.snap.f | 0; this.out2 = null; this.hot = 0; this.over = false; this.ovT = 0; this.combo = 0; this.state = 'play'; this.world.truck.position.set(-14.95, 0, 42.95); this.world.setSkin(!this.done); for (const p of this.world.gate) { p.position.copy(p.userData.home); p.rotation.set(0, 0, 0); } for (const id of ['menu', 'pause', 'end', 'shop', 'out']) $(id).hidden = true; $('hud').hidden = false; this.view.rig.visible = true; this.hud.init = false; const guest = !this.sim; this.view.setColor(SUIT[guest ? 1 : 0]); this.pl = { x: guest ? 1.6 : 0, y: 0, z: 14.6, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0.04, flying: false }; Object.assign(this.p, this.pl); this.pickTool('hand'); this.ft = []; this.hud.closeCards();
    this.hud.toast(guest ? '你加入了朋友的倉庫' : S.stars ? `第 ${S.stars + 1} 間倉庫，收入 +${S.stars * 25}%` : '按 B 買裝備，按 Esc 休息');
  }
  fans() { for (let i = 0; i < FANS.length; i++) this.world.setFan(i, i < this.S.lv.fan, (this.S.snap.j || '')[i] === '1'); }
  belt() { this.world.setBelt(this.S.lv.belt | 0, this.S.lv.arm | 0, (this.S.snap.b || [])[1] | 0); }
  get mine() { return this.S.players[this.my]; }
  get evt() { const e = this.S && this.S.snap.e; return e ? e[0] : ''; }
  has(p) { return this.S.perks.includes(p); }
  val(id) { return upVal(id, UP[id].own ? this.mine.lv[id] : this.S.lv[id]); }
  do(a) { if (!this.S) return; if (this.sim) { if (!this.sim.act(this.my, a) && a.k === 'buy') this.audio.sfx('no', 0.4); this.pump(); } else this.net.send('act', a); }
  save() { if (!this.sim) return; const s = { ...this.sim.save(), rid: this.rid, mask: this.world.maskSave() }; this.keep(s); return s; }
  keep(s) { const a = this._saves(); a[s.rid] = s; const k = Object.keys(a).sort((x, y) => a[y].at - a[x].at); for (const x of k.slice(4)) delete a[x]; store.set('saves', a); }

  // ───────── 連線 ─────────
  _netUp() {
    const n = this.net, num = (v) => (Number.isFinite(+v) ? +v : 0); n.on('_open', () => { if (this.net.isHost) $('roomS').textContent = '朋友到了，進倉庫吧'; });
    n.on('_close', (s) => { const o = this.others.get(s); if (o) { if (this.sim && o.pid) { this.sim.leave(o.pid); if (this.S.players[o.pid]) this.S.players[o.pid].on = false; this.pump(); } o.av.dispose(); this.others.delete(s); this.hud.toast(`${o.name || '朋友'}離開了`, true); } if (!this.net.isHost && this.state === 'play') { this.state = 'menu'; document.exitPointerLock && document.exitPointerLock(); $('hud').hidden = true; $('pause').hidden = $('shop').hidden = true; this.view.rig.visible = false; $('menu').hidden = false; this.S = null; this.home(); this.err('跟房主斷線了。進度也存在你這邊，可以按「繼續上工」自己接著炸。'); } });
    n.on('hello', (d, s) => { if (!this.net.isHost || !d) return; const o = this.other(s); o.pid = String(d.pid || uid()).slice(0, 16); if (o.pid === this.pid) o.pid += '-2'; o.nm = String(d.name || '').slice(0, 8); if (this.sim) this.hello(s); else o.wait = true; });
    n.on('world', (f) => { if (this.net.isHost) return; this.enter(f, f.you); const o = this.other(0); o.name = f.host; o.av.name(o.name, COL[0]); }); n.on('ev', (l) => { if (this.S && Array.isArray(l)) for (const e of l) this.apply(e); }); n.on('sn', (s) => { if (this.S) this.snap(s); }); n.on('act', (a, s) => { const o = this.others.get(s); if (this.sim && o && o.pid) { this.sim.act(o.pid, a); this.pump(); if (document.hidden) this.sync(0); } }); n.on('save', (s) => { if (!this.net.isHost && s && s.v === 2) this.keep(s); });
    n.on('p', (d, s) => { const o = this.other(s); if (!Array.isArray(d)) return; o.a = o.b || d; o.b = d; o.t = 0; o.seen = true; });
    n.on('th', (d, s) => { if (!d) return; const o = this.others.get(s); if (o) o.av.thr = d.r ? 9 : 0; this.shots.push({ x: num(d.x), y: num(d.y), z: num(d.z), vx: num(d.vx), vy: num(d.vy), vz: num(d.vz), t: Math.min(3, num(d.t)), n: clamp(num(d.n) | 0, 1, 10), k: clamp(num(d.k) | 0, 0, 6), r: d.r ? 1 : 0, far: true, a: 0 }); if (d.r) this.audio.sfxAt('launch', num(d.x), num(d.y), num(d.z), 0.8); });
    n.on('bg', (d) => { if (d) this.boom(num(d.x), num(d.y), num(d.z), clamp(num(d.n) | 0, 1, 10), clamp(num(d.k) | 0, 0, 6), !!d.air, num(d.r)); });
  }
  other(s) { let o = this.others.get(s); if (!o) { o = { av: new Avatar(this.scene, this.mats, SUIT[this.net.isHost ? 1 : 0], false, this.tex), t: 0 }; o.av.g.visible = false; this.others.set(s, o); } return o; }
  hello(s) { const o = this.other(s); if (!o.pid) return; const p = this.sim.join(o.pid, o.nm || '新來的'); o.name = p.name; o.av.name(o.name, COL[1]); this.pump(); this.S.players[o.pid] = copy(p); this.net.sendTo(s, 'world', { ...this.sim.full(), rid: this.rid, you: o.pid, host: this.sim.players[this.my].name, mask: this.world.maskSave() }); this.hud.toast(`${o.name}來上工了`); this.audio.sfx('good', 0.4); }
  // 房主：把規則那邊發生的事播給自己和朋友
  pump() { const e = this.sim.ev; if (!e.length) return; this.sim.ev = []; for (const x of e) this.apply(x); (this.out ||= []).push(...e); }
  snap(s) { const o = this.S.snap; this.S.snap = s; for (const id in s.p) { const p = this.S.players[id]; if (p) { p.pouch = s.p[id][0]; p.load = [...s.p[id][1]].map(Number); p.pk = s.p[id][2]; } } if (o.j !== s.j) this.fans(); if ((o.b || [])[1] !== (s.b || [])[1]) this.belt(); this.fin = Math.max(this.fin | 0, s.f | 0); }

  // ───────── 規則那邊發生的事 → 畫面和聲音 ─────────
  apply(e) {
    const S = this.S, [k, a, b, c, d] = e, H = this.hud, A = this.audio; if (!S) return; const who = (id) => (S.players[id] && S.players[id].name) || '朋友', me = (id) => id === this.my, xz = (q) => [cellX(q % NX), cellZ((q / NX) | 0)];
    switch (k) {
      case 'burn': this._burn(...e.slice(1)); break;
      case 'bend': this._bend(a, b, c, d); break;
      case 'put': case 'take': { this.pile.set(a, b, k === 'put' ? c : -1); const [x, z] = xz(a); this.fx.settle(x, z, CX / 2, CZ / 2, this.pile.top(a)); A.sfxAt('box', x, b * BH, z, 0.45, k === 'put' ? 0.9 : 1.15); break; }
      case 'open': if (me(a)) { this.mine.pouch = PER; this.mine.pk = c; A.sfx('box', 0.6, 1.3); if (c && !this.tut['k' + c]) { this.tut['k' + c] = 1; this.keepTut(); H.toast(`${KIND[c].name}：${c === 4 ? '一次丟一根，會炸一大片' : c === 3 ? '在空中炸會開花' : c === 2 ? '丟出去會自己飛' : KIND[c].tip}`); } } else if (S.players[a]) S.players[a].pk = c; break;
      case 'fuse': this.cords.set(a, b); A.sfx('click', 0.3); break;
      case 'fuse!': { this.cords.light(a, b); const o = this.cords.m.get(a); if (o) { o.gap = 0.17; o.gt = 0; o.a = o.b = b; } break; }
      case 'fgone': this.cords.del(a); if (b >= 5) H.combo(`連環 ${b} 箱`, `最後一箱 ×${(1 + (b - 1) * 0.04 * (this.has('chain') ? 2 : 1)).toFixed(2)}`); break;
      case 'funnode': this.cords.drop(a, b); break;
      case 'drum': this.world.setDrum(a, !!b); if (b) this.drumBoom(DRUMS[a][0], DRUMS[a][1]); else A.sfxAt('clank', DRUMS[a][0], 0.5, DRUMS[a][1], 0.4, 1.3); break;
      case 'c4': this.addC4(a, b, c, d, e[5]); A.sfxAt('clack', b, c, d, 0.5, 1.3); break;
      case 'c4x': this.delC4(a); break;
      case 'c4!': this.delC4(a); this.bigBoom(b, c, d, 1.7); break;
      case 'det': if (me(a)) this.clk = 1; A.sfx('clack', me(a) ? 0.6 : 0.2); break;
      case 'feed': this.bl.push({ k: a, z: BELT.z0 + 0.5 }); A.sfxAt('box', BELT.x, 0.8, BELT.z0, 0.35, 0.8); break;
      case 'oven': { const q = this.bl.shift(); this.ovT = 1.8; A.sfxAt('whoosh', BELT.x, 1.5, BELT.z1, 0.6, 0.6); if (q && q.z < BELT.z1 - 2) this.bl.unshift({ ...q, ghost: 1 }), this.bl.shift(); break; }
      case 'belt': S.snap.b = [(S.snap.b || [0])[0], a]; this.belt(); if (a) { H.toast('輸送帶卡住了', true); A.sfxAt('clank', BELT.x, 0.8, 14, 1.1); } else { H.toast('輸送帶修好了'); A.sfxAt('clank', BELT.x, 0.8, 14, 0.5, 1.6); } break;
      case 'fan': { const j = [...(S.snap.j || '000000')]; j[a] = b ? '1' : '0'; S.snap.j = j.join(''); this.fans(); if (b) { H.toast(`${a + 1} 號風扇卡住了`, true); A.sfxAt('clank', W / 2, 4.6, FANS[a], 1.1); } else { H.toast(`${a + 1} 號風扇修好了`); A.sfxAt('clank', W / 2, 4.6, FANS[a], 0.5, 1.6); } break; }
      case 'gold': S.gold = b; H.combo(`黃金箱 ${b}／${GOLDS}`, me(a) ? '按 G 選一項永久特技' : `${who(a)}找到的，讓他選特技`, 2.6); A.sfx('gold', 0.7); break;
      case 'pick': S.pick = { pid: a, opts: b }; break;
      case 'perk': S.perks.push(a); S.pick = null; H.closeCards('perk'); H.toast(`新特技「${PERK[a].name}」：${PERK[a].desc}`); A.sfx('good', 0.6); break;
      case 'offers': S.offers = a; if (H.open === 'job') this.cards('job', true); break;
      case 'job': if (a === 'on') { S.snap.q = b; S.offers = []; H.closeCards('job'); H.toast(`接了合約「${JOB[b[0]].name}」`); A.sfx('paper', 0.6); } else if (a === 'zero') H.toast('亂燒了，合約從頭算', true); else { S.snap.q = null; if (a === 'win') { H.combo(`+$${fmt(c)}`, `合約「${JOB[b].name}」完成`, 2.2); A.sfx('gold', 0.55, 1.2); } else { H.toast(`合約「${JOB[b].name}」時間到了`, true); A.sfx('no', 0.4); } } break;
      case 'evt': this._evt(a, b, c, d); break;
      case 'buy': { const u = UP[b], p = S.players[a]; if (u.own) { if (p) p.lv[b] = c; } else S.lv[b] = c; if (b === 'fan') this.fans(); if (b === 'belt' || b === 'arm') this.belt(); if (me(a)) { A.sfx('cash', 0.5); if (c === 1 && ['torch', 'fuse', 'flame', 'c4', 'launch'].includes(b)) this.pickTool(b); if (b === 'cart' && c === 3) this.pickTool('haul'); } else H.toast(`${who(a)}買了${u.name}`); break; }
      case 'fin': this.fin = a; if (a === 1) { H.closeCards(); H.combo('剩最後十萬發', '去外面的掩體按下起爆器', 3.6); A.sfx('horn', 0.6); } else if (a === 2) { this.cd = 6; if (!me(b)) H.toast(`${who(b)}按下去了，快跑`, true); A.sfx('clack', 0.9, 0.7); } else { this.boomQ = 0; this.finT = 0; } break;
      case 'end': this.done = true; this.fin = 4; this.lastBang(); H.combo('一百萬發', '全部炸完了，上車走人', 4); A.sfx('gold', 0.7, 0.8); if (this.sim) this.save(); break;
    }
  }
  _evt(id, on, ok, amt) {
    const E = EVT[id], H = this.hud, A = this.audio; this.S.snap.e = on ? [id, E.T] : null; if (on) { H.combo(E.name, E.desc, 3); A.sfx(id === 'dark' ? 'down' : id === 'happy' ? 'gold' : 'horn', 0.6); return; }
    if (id === 'dark') { H.toast('電來了'); A.sfxAt('clank', GEN.x, 1, GEN.z, 0.8, 0.7); } else if (id === 'insp') { if (ok) { H.combo(`+$${fmt(amt)}`, '安檢過關', 2.2); A.sfx('good', 0.6); } else { H.combo(`−$${fmt(amt)}`, '煙太濃，被罰了', 2.2); A.sfx('no', 0.5); } } else if (id === 'storm') H.toast('沙塵暴過去了'); else H.toast('歡樂時光結束');
  }
  keepTut() { store.set('tut2', this.tut); }

  // ───────── 主迴圈 ─────────
  // 視窗在背景時畫面會停，規則和連線要繼續跑
  bg() { const t = performance.now(), dt = Math.min(2, (t - this.last) / 1000); this.last = t; if (this.sim) { for (let d = dt; d > 0; d -= 0.05) this.sim.tick(Math.min(0.05, d)); this.pump(); } this.sync(dt); }
  sync(dt) {
    if (this.sim) { this.snT = (this.snT || 0) - dt; if (this.snT <= 0) { this.snT = 0.16; const s = this.sim.snap(); this.snap(s); if (this.net.connected) this.net.send('sn', s); } if (this.out && this.out.length && this.net.connected) this.net.send('ev', this.out); this.out = []; this.saveT = (this.saveT || 0) + dt; if (this.saveT > 12) { this.saveT = 0; const s = this.save(); if (this.net.connected) this.net.send('save', s); } }
    if (this.state === 'play' && this.net.connected) { this.pT = (this.pT || 0) - dt; if (this.pT <= 0) { this.pT = 0.06; const p = this.p, r = (v) => +v.toFixed(2); this.net.send('p', [r(p.x), r(p.y), r(p.z), r(p.yaw), r(p.pitch), this.tool, (p.flying ? 1 : 0) | (this.use ? 2 : 0) | (this.h.st === 'lit' ? 4 : 0), this.mine.load.join(''), this.val('cart'), this.mine.lv.flame | 0]); } }
  }
  frame(t) {
    requestAnimationFrame(this.frame); const raw = (t - this.last) / 1000; if (raw <= 0) return; const dt = Math.min(0.05, raw); this.last = t; this.time += dt; if (this.sim) { let d = Math.min(1, raw); while (d > 0) { this.sim.tick(Math.min(0.05, d)); d -= 0.05; } this.pump(); } this.sync(dt); if (this.out2) this.outro(dt); else if (this.state === 'play') this.play(dt); else this.menuCam(dt); this.visual(dt); if (this.state === 'play' && !document.hidden && !this.out2) this.auto(raw);
  }
  // 格數跟不上螢幕就自動降解析度；降到底還是慢，再降一級畫質（使用者自己選的那一級不動）
  auto(raw) {
    if (this.opt.fps && (this.fpT = (this.fpT || 0) + raw) > 0.5) { this.fpT = 0; $('fps').textContent = this.pace.fps ? `${this.pace.fps} 格　解析度 ${Math.round(this.pace.s * 100)}%` : ''; }
    if (q.has('q') && !q.has('auto')) return; const k = this.pace.push(raw); if (!k) return; if (k === 's') return this.size();
    const l = ['low', 'medium', 'high'], i = l.indexOf(this.opt.q); if (i > 0 && this.opt.auto !== false) { this.opt.q = l[i - 1]; store.set('opt', this.opt); this.qb(); this.pace.reset(); this.quality(this.opt.q); this.warm(true); this.hud.toast(`畫面有點慢，畫質改成「${QUALITY[this.opt.q].name}」`); }
  }
  // 開場先把每一樣東西都真的畫一次（工具、朋友、炸藥、煙火、油桶），顯示卡才會提早準備好；不然第一次拿出來會卡一秒。
  // 燈的數量不能變：平常沒開的東西裡如果有燈，這時候也要關著
  async warm(quick) {
    const r = this.r, S = this.scene, keep = []; if (!quick) { this.spare = new Avatar(S, this.mats, SUIT[1], false, this.tex); this.addC4('warm', 0, 0, 0, ''); this.cords.set('warm', [[0, 0, 0, 0.5, 0], [1, 0, 1, 0.5, 0]]); }
    // 鐵絲網、格柵：畫面上用半透明（遠看才不會破碎閃爍），影子還是一格一格的洞
    if (!quick) S.traverse((o) => { const m = o.material; if (o.isMesh && m.userData && m.userData.holes) o.customDepthMaterial = m.userData.dm ||= new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: m.map, alphaTest: m.userData.holes, side: THREE.DoubleSide }); });
    const on = new Set(); S.traverseVisible((o) => { if (o.isLight) on.add(o); }); S.traverse((o) => { if (o.isLight) { if (!on.has(o)) { keep.push([o, o.visible, 0, -1]); o.visible = false; } return; } keep.push([o, o.visible, o.frustumCulled, o.isInstancedMesh ? o.count : -1]); o.visible = true; o.frustumCulled = false; if (o.isInstancedMesh && !o.count) o.count = 1; });
    try { r.setRenderTarget(this.post.rt); if (!quick) await r.compileAsync(S, this.cam); r.shadowMap.needsUpdate = true; for (let i = 0; i < 2; i++) this.post.render(S, this.cam, 0.016); const g = r.getContext(); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, new Uint8Array(4)); } catch (e) { console.warn(e); }
    for (const [o, v, f, n] of keep) { o.visible = v; if (!o.isLight) o.frustumCulled = f; if (n >= 0) o.count = n; } r.setRenderTarget(null); if (!quick) { this.spare.g.visible = false; this.delC4('warm'); this.cords.del('warm'); } this.post.fresh = true; r.shadowMap.autoUpdate = false; r.shadowMap.needsUpdate = true; this.last = performance.now(); this.pace.skip(1);
  }
  menuCam(dt) { this.mt = (this.mt || 0) + dt; const a = Math.sin(this.mt * 0.06), c = this.cam; c.position.set(9.5 + a * 1.6, 2.5 + Math.sin(this.mt * 0.1) * 0.2, 42.5 + a * 0.8); c.rotation.set(0.075, 0.62 + a * 0.03, 0); }
}
for (const m of [Act, Show]) Object.defineProperties(Game.prototype, Object.getOwnPropertyDescriptors(m));
new Game().boot().catch((e) => { console.error(e); $('load').innerHTML = `<b>開不起來</b><span>${esc(e.message || e)}</span>`; });
