import { UP, FANS, TOTAL, BELT_MAX, JOB, EVT, HEAT, fmt, upVal } from './data.js';
import { V } from './util.js';

// 抬頭顯示、裝備庫、合約和特技的卡片、提示。只負責畫，不決定規則。照片來自 photos.js（遊戲裡的模型現拍）。
export const $ = (id) => document.getElementById(id);
export const TOOLS = [['hand', '丟', null], ['torch', '噴槍', 'torch'], ['haul', '搬運', null], ['fuse', '導爆索', 'fuse'], ['c4', '遙控炸藥', 'c4'], ['flame', '噴火器', 'flame'], ['launch', '煙火砲', 'launch']];
const MAIN = ['torch', 'hand', 'fuse', 'c4', 'flame', 'launch'];

export class Hud {
  constructor(buy, ph) {
    this.buy = buy; this.ph = ph; this.k = {}; this.open = ''; $('tools').innerHTML = TOOLS.map(([id, n], i) => `<div data-t="${id}"><em>${i + 1}</em><u></u><i style="background-image:url(${ph[id + '_k']})"></i><span>${n}</span></div>`).join(''); this.tb = [...$('tools').children]; this.gainV = 0; this.gainT = 0; this.shown = 0; this.sig = ''; this.mk = Array.from({ length: 6 }, () => { const d = document.createElement('div'); d.innerHTML = '<i></i><b></b><span></span>'; d.hidden = true; $('marks').append(d); return d; });
    $('heatBar').innerHTML = '<i></i>'.repeat(20); this.hb = [...$('heatBar').children]; $('shopList').addEventListener('click', (e) => { const b = e.target.closest('.it.can'); if (b) this.buy(b.dataset.id); });
  }
  _t(id, v) { if (this.k[id] !== v) { this.k[id] = v; $(id).textContent = v; } }
  _c(id, c, v) { const k = id + c; if (this.k[k] !== v) { this.k[k] = v; $(id).classList.toggle(c, v); } }
  _h(id, v) { if (this.k[id] !== v) { this.k[id] = v; $(id).innerHTML = v; } }
  // S: 目前的狀態（snap 每秒更新好幾次）
  tick(dt, S, me, tool, ex) {
    const s = S.snap, lv = S.lv; this._t('rem', fmt(s.r)); const p = Math.max(0, s.r / TOTAL).toFixed(4); if (this.k.p !== p) { this.k.p = p; $('remBar').style.transform = `scaleX(${p})`; } this._t('rate', s.v > 0 ? `每秒 ${fmt(s.v)} 發` : ''); this._t('mate', ex.mate || '');
    const d = s.m - this.shown; if (d > 0 && this.init) { this.gainV += d; this.gainT = 1.1; } this.shown = s.m; this.init = true; this._t('money', '$' + fmt(s.m)); if (this.gainT > 0) { this.gainT -= dt; this._t('gain', this.gainV >= 1 ? '+' + fmt(this.gainV) : ''); this._c('gain', 'on', true); if (this.gainT <= 0) { this.gainV = 0; this._c('gain', 'on', false); } }
    const h = s.h | 0, hn = Math.round(h / 5); if (this.k.hn !== hn) { this.k.hn = hn; this.hb.forEach((e, i) => e.classList.toggle('on', i < hn)); } const mult = (1 + (h / 100) * HEAT.mult) * (s.e && s.e[0] === 'happy' ? 2 : 1); this._t('heatX', `×${mult.toFixed(1)}`); this._c('heat', 'hot', h > 70);
    const w = Math.round(s.s); if (this.k.sm !== w) { this.k.sm = w; $('smokeBar').style.width = w + '%'; } this._c('smoke', 'hot', w > 60); const jam = [...(s.j || '')].filter((x) => x === '1').length, dark = s.e && s.e[0] === 'dark'; this._t('fanTxt', !lv.fan ? '沒有風扇' : dark ? '風扇停電' : `風扇 ${lv.fan - jam}／${lv.fan}${jam ? `，${jam} 台卡住` : ''}`); this._t('beltTxt', !lv.belt ? '' : s.b[1] ? '輸送帶卡住' : dark ? '輸送帶停電' : `輸送帶 ${s.b[0]}／${BELT_MAX}`);
    const ev = s.e && EVT[s.e[0]]; this._h('evt', ev ? `<b>${ev.name}</b><span>${ev.desc}</span>${ev.T ? `<em>${s.e[1]}</em>` : ''}` : ex.fin === 1 ? '<b>全部接好線了</b><span>去外面的掩體按下起爆器</span>' : ''); this._c('evt', 'good', !!s.e && s.e[0] === 'happy');
    const j = s.q; this._h('job', j ? `<b>${JOB[j[0]].name}<em>${j[3]} 秒</em></b><p>${JOB[j[0]].desc(j[1])}</p><div class="pb"><i style="width:${Math.min(100, (j[2] / j[1]) * 100).toFixed(0)}%"></i></div><p class="r"><span>${fmt(j[2])}／${fmt(j[1])}</span><strong>$${fmt(j[4])}</strong></p>` : ''); this._t('keys', (ex.fin ? '' : ex.pick ? 'G 選特技　' : '') + (!j && S.offers.length && !ex.fin ? 'C 合約　' : '') + 'B 裝備庫');
    this.tb.forEach((e, i) => { const [id, , up] = TOOLS[i], have = !up || me.lv[up] > 0, k = `${id === tool ? 1 : 0}${have ? 1 : 0}${id === 'flame' && ex.over ? 1 : 0}`; if (e.dataset.k !== k) { e.dataset.k = k; e.classList.toggle('on', id === tool); e.classList.toggle('no', !have); e.classList.toggle('over', id === 'flame' && !!ex.over); } const n = id === 'hand' || id === 'launch' ? (have && ex.pouch) || '' : id === 'haul' ? me.load.length || '' : id === 'fuse' ? ex.laying || '' : id === 'c4' && tool === 'c4' ? ex.c4 : ''; if (e.dataset.n !== String(n)) { e.dataset.n = n; e.querySelector('u').textContent = n; } });
  }
  hint(t) { this._h('hint', t); }
  ring(v, hot) { const on = v > 0; this._c('ring', 'on', on); this._c('ring', 'hot', !!hot); if (on) $('ringV').style.strokeDashoffset = (163.4 * (1 - Math.min(1, v))).toFixed(1); }
  combo(big, small = '', sec = 1.1) { const e = $('combo'); if (this.cHold > performance.now() && sec < 2) return; if (sec >= 2) this.cHold = performance.now() + sec * 800; e.innerHTML = `${big}<small>${small}</small>`; e.style.animationDuration = sec + 's'; e.classList.remove('on'); void e.offsetWidth; e.classList.add('on'); }
  toast(t, bad) { const p = document.createElement('p'); p.textContent = t; if (bad) p.className = 'bad'; const b = $('toast'); b.append(p); while (b.children.length > 4) b.firstChild.remove(); setTimeout(() => p.remove(), 4200); }
  task(t, d) { this._h('task', t ? `<b>${t}</b>${d}` : ''); }
  fly(t) { this._c('flyTxt', 'on', !!t); if (t) this._t('flyTxt', t); }
  count(n) { this._t('count', n > 0 ? String(n) : ''); if (n > 0 && this.k.cn !== n) { const e = $('count'); e.classList.remove('on'); void e.offsetWidth; e.classList.add('on'); } this.k.cn = n; }
  // 世界裡的指標：要去的地方在哪、多遠。在畫面外就貼在邊上
  marks(l, cam, dir) {
    const W = innerWidth, H = innerHeight, v = (this._v ||= V()); this.mk.forEach((e, i) => { const s = l[i]; if (!s) { if (!e.hidden) e.hidden = true; return; } const dx = s.x - cam.position.x, dz = s.z - cam.position.z, m = Math.hypot(dx, dz); if (m < (s.r || 3)) { e.hidden = true; return; } e.hidden = false; v.set(s.x, s.y + 1.1, s.z).project(cam); let x = v.x, y = v.y; const back = dx * dir.x + dz * dir.z < 0; if (back) { x = -x; y = -0.4; } const edge = back || Math.abs(x) > 0.9; if (edge) { x = back ? (x >= 0 ? 0.9 : -0.9) : Math.sign(x) * 0.9; y = Math.max(-0.5, Math.min(0.5, y)); } else y = Math.max(-0.62, Math.min(0.62, y)); e.style.transform = `translate(${(((x + 1) / 2) * W).toFixed(1)}px, ${(((1 - y) / 2) * H).toFixed(1)}px) translate(-50%, -100%)`; e.classList.toggle('hot', !!s.hot); const t = `${Math.round(m)} m`; if (e.dataset.n !== s.name) { e.dataset.n = s.name; e.children[1].textContent = s.name; } if (e.dataset.m !== t) { e.dataset.m = t; e.children[2].textContent = t; } });
  }
  // 合約、特技的三張卡片：不擋滑鼠，按 1 2 3 選
  cards(kind, l) { this.open = kind; $('cards').className = kind; $('cardsT').textContent = kind === 'job' ? '合約' : '選一項永久特技'; $('cardsL').innerHTML = l.map(([t, d, r, x], i) => `<li><em>${i + 1}</em><b>${t}</b><p>${d}</p>${r ? `<div><strong>${r}</strong><span>${x}</span></div>` : ''}</li>`).join(''); $('cardsH').innerHTML = `按 <kbd>1</kbd><kbd>2</kbd><kbd>3</kbd> 選，<kbd>${kind === 'job' ? 'C' : 'G'}</kbd> 關掉`; $('cards').hidden = false; }
  closeCards(k) { if (k && this.open !== k) return; this.open = ''; $('cards').hidden = true; }
  shop(money, me, lv) {
    $('shopMoney').textContent = '$' + fmt(money); const L = (id) => (UP[id].own ? me.lv[id] : lv[id]) | 0, sig = JSON.stringify([me.lv, lv]) + Object.keys(UP).map((id) => { const c = UP[id].cost[L(id)]; return c === undefined ? 'm' : money >= c ? 1 : 0; }).join(''); if (sig === this.sig) return; this.sig = sig;
    const card = (id) => { const u = UP[id], l = L(id), cost = u.cost[l], max = cost === undefined, lock = u.need && !lv[u.need], can = !max && !lock && money >= cost, now = u.fmt(upVal(id, l)), nx = max ? '' : u.fmt(upVal(id, l + 1)); return `<button class="it ${max ? 'max' : can ? 'can' : ''} ${l ? 'own' : ''}" data-id="${id}" ${can ? '' : 'aria-disabled="true"'}><i class="ph" style="background-image:url(${this.ph[id]})"><s>${'<q></q>'.repeat(l)}${'<q class="n"></q>'.repeat(u.cost.length - l)}</s></i><b>${u.name}</b><p>${u.desc}</p><p class="nx">${max ? now : l || id === 'hand' || id === 'cart' || id === 'price' || id === 'motor' ? `${now} → <strong>${nx}</strong>` : `<strong>${nx}</strong>`}</p><span>${max ? '頂級' : lock ? `先買${UP[u.need].name}` : '$' + fmt(cost)}</span></button>`; };
    $('shopList').innerHTML = `<div class="main">${MAIN.map(card).join('')}</div><div class="rest">${Object.keys(UP).filter((id) => !MAIN.includes(id)).map(card).join('')}</div>`;
  }
}
