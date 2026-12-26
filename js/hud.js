import { UP, FANS, TOTAL, fmt, upVal } from './data.js';

// 抬頭顯示、採購單、提示。只負責畫，不決定規則。
export const $ = (id) => document.getElementById(id);
const I = { hand: '<path d="M10 11h5v14h-5zM17 11h5v14h-5z"/><path d="M12.500 11c0-3 3-3 3-6M19.500 11c0-3 3-2 3.500-5M10 15h5M17 15h5M10 21h5M17 21h5"/>', torch: '<path d="M9 14h8v13H9zM11 14v-3h4v3M15 9h6M21 7v4"/><path d="M23 9c2-2 3-1 5-3-1 3 0 4-1 5s-3 0-4-2z"/>', haul: '<path d="M4 7h4l3 14h14M12 9h13l-1.500 9H11"/><circle cx="13" cy="25" r="2"/><circle cx="23" cy="25" r="2"/>', fuse: '<path d="M4 24c5 0 4-9 9-9s3 7 8 6 3-8 5-10"/><path d="M26 11l1-4M26 11l4-1M26 11l-3-3"/>', flame: '<path d="M4 18h12v-4H4zM8 18v7M16 16h3"/><path d="M20 16c3-4 5-3 9-8-1 4 1 6 0 9s-6 3-9-1z"/>' };
export const TOOLS = [['hand', '丟鞭炮', null], ['torch', '噴槍', 'torch'], ['haul', '搬運', null], ['fuse', '引線', 'fuse'], ['flame', '噴火器', 'flame']];

export class Hud {
  constructor(buy) {
    this.buy = buy; this.k = {}; $('tools').innerHTML = TOOLS.map(([id, n], i) => `<div data-t="${id}"><em>${i + 1}</em><u></u><svg viewBox="0 0 32 32">${I[id]}</svg><span>${n}</span></div>`).join(''); this.tb = [...$('tools').children]; this.gainV = 0; this.gainT = 0; this.shown = 0; this.sig = '';
    $('shopList').addEventListener('click', (e) => { const b = e.target.closest('.it.can'); if (b) this.buy(b.dataset.id); });
  }
  _t(id, v) { if (this.k[id] !== v) { this.k[id] = v; $(id).textContent = v; } }
  _c(id, c, v) { const k = id + c; if (this.k[k] !== v) { this.k[k] = v; $(id).classList.toggle(c, v); } }
  // s: 每秒更新好幾次的狀態
  tick(dt, s, me, lv, tool, extra) {
    this._t('rem', fmt(s.r)); const p = Math.max(0, s.r / TOTAL).toFixed(4); if (this.k.p !== p) { this.k.p = p; $('remBar').style.transform = `scaleX(${p})`; } this._t('rate', s.v > 0 ? `每秒 ${fmt(s.v)} 發` : ''); this._t('mate', extra.mate || '');
    const d = s.m - this.shown; if (d > 0 && this.init) { this.gainV += d; this.gainT = 1.1; } this.shown = s.m; this.init = true; this._t('money', '$' + fmt(s.m)); if (this.gainT > 0) { this.gainT -= dt; this._t('gain', this.gainV >= 1 ? '+' + fmt(this.gainV) : ''); this._c('gain', 'on', true); if (this.gainT <= 0) { this.gainV = 0; this._c('gain', 'on', false); } }
    const w = Math.round(s.s); if (this.k.sm !== w) { this.k.sm = w; $('smokeBar').style.width = w + '%'; } this._c('smoke', 'hot', w > 60); const jam = [...(s.j || '')].filter((x) => x === '1').length; this._t('fanTxt', lv.fan ? `風扇 ${lv.fan - jam}／${lv.fan}${jam ? `，${jam} 台卡住` : ''}` : '沒有風扇');
    this.tb.forEach((e, i) => { const [id, , up] = TOOLS[i], have = !up || me.lv[up] > 0, k = `${id === tool ? 1 : 0}${have ? 1 : 0}`; if (e.dataset.k !== k) { e.dataset.k = k; e.classList.toggle('on', id === tool); e.classList.toggle('no', !have); } const n = id === 'hand' ? (extra.pouch || '') : id === 'haul' ? (me.carry || '') : id === 'fuse' && extra.laying ? extra.laying : ''; if (e.dataset.n !== String(n)) { e.dataset.n = n; e.querySelector('u').textContent = n; } });
  }
  hint(t) { if (this.k.h !== t) { this.k.h = t; $('hint').innerHTML = t; } }
  ring(v, hot) { const on = v > 0; this._c('ring', 'on', on); this._c('ring', 'hot', !!hot); if (on) $('ringV').style.strokeDashoffset = (163.4 * (1 - Math.min(1, v))).toFixed(1); }
  combo(big, small = '') { const e = $('combo'); e.innerHTML = `${big}<small>${small}</small>`; e.classList.remove('on'); void e.offsetWidth; e.classList.add('on'); }
  toast(t, bad) { const p = document.createElement('p'); p.textContent = t; if (bad) p.className = 'bad'; const b = $('toast'); b.append(p); while (b.children.length > 4) b.firstChild.remove(); setTimeout(() => p.remove(), 4200); }
  task(t, d) { const v = t ? `<b>${t}</b>${d}` : ''; if (this.k.tk !== v) { this.k.tk = v; $('task').innerHTML = v; } }
  fly(t) { this._c('flyTxt', 'on', !!t); if (t) this._t('flyTxt', t); }
  shop(money, me, lv) {
    $('shopMoney').textContent = '$' + fmt(money); const cats = {}; for (const id in UP) (cats[UP[id].cat] ||= []).push(id);
    const sig = JSON.stringify([me.lv, lv]) + Object.keys(UP).map((id) => { const L = UP[id].own ? me.lv[id] : lv[id], c = UP[id].cost[L]; return c === undefined ? 'm' : money >= c ? 1 : 0; }).join(''); if (sig === this.sig) return; this.sig = sig;
    $('shopList').innerHTML = Object.keys(cats).map((c) => `<section><h3>${c}</h3>${cats[c].map((id) => { const u = UP[id], L = (u.own ? me.lv[id] : lv[id]) | 0, cost = u.cost[L], max = cost === undefined, can = !max && money >= cost, now = u.fmt(upVal(id, L)), nx = max ? '' : u.fmt(upVal(id, L + 1)); return `<button class="it ${max ? 'max' : can ? 'can' : ''}" data-id="${id}" ${can ? '' : 'aria-disabled="true"'}><b>${u.name}<i>${L}/${u.cost.length}</i></b><p>${u.desc}<br><strong>${max ? now : `${now} → ${nx}`}</strong></p><span>${max ? '買滿了' : '$' + fmt(cost)}</span></button>`; }).join('')}</section>`).join('');
  }
}
