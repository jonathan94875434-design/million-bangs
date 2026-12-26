// 遊戲的數字全部集中在這裡：倉庫大小、工具、價錢、煙。想調手感先改這個檔案。

export const NET = { PREFIX: 'million-bangs-v1-', MAX: 1 };          // PeerJS 房號前綴、最多幾個訪客

// ── 倉庫的格子。整個地板是一格一格的「柱子」，每一柱記幾盒鞭炮 ──
export const NX = 70, NZ = 70, CX = 0.62, CZ = 0.52, BH = 0.4;     // 格數、一格多寬多深、一盒多高（公尺）
export const PER = 100, BOXES = 10000, TOTAL = PER * BOXES;       // 一盒幾發、總共幾盒
export const W = NX * CX, D = NZ * CZ, H = 11;                     // 倉庫的長寬高
export const cellX = (i) => (i - NX / 2 + 0.5) * CX, cellZ = (k) => (k - NZ / 2 + 0.5) * CZ;
export const cellOf = (x, z) => { const i = Math.floor(x / CX + NX / 2), k = Math.floor(z / CZ + NZ / 2); return i < 0 || k < 0 || i >= NX || k >= NZ ? -1 : k * NX + i; };
// 試放區：在這裡點的鞭炮，錢是三倍，火花也不會亂燒
export const ZONE = { i0: 27, i1: 42, k0: 43, k1: 54, mult: 3, maxH: 6 };
export const inZone = (c) => { const i = c % NX, k = (c / NX) | 0; return i >= ZONE.i0 && i <= ZONE.i1 && k >= ZONE.k0 && k <= ZONE.k1; };
export const STACK_MAX = 8;                                        // 其他地方最多疊幾盒
export const SHOP = { i0: 6, i1: 11, k0: 56, k1: 57 };                // 採購櫃台佔的格子
export const FANS = [11.5, 6.5, 1.5, -3.5, -8.5, -13.5];           // 右牆六台排風扇的位置（沿著牆，z 座標）；照這個順序裝

// ── 升級。cost = 每一級的價錢；own = true 是個人的（兩個人各買各的），否則全隊共用 ──
export const UP = {
  hand:   { cat: '工具', own: true, name: '一次抓一把', cost: [15, 60, 200, 800], val: [1, 2, 3, 5, 10], fmt: (v) => `一次丟 ${v} 發`, desc: '一把抓起來一起點。炸在手上的時候也是一起炸。' },
  torch:  { cat: '工具', own: true, name: '瓦斯噴槍', cost: [300, 3500, 20000], val: [null, { hold: 1.0, dur: 5 }, { hold: 0.55, dur: 3.6 }, { hold: 0.25, dur: 2.6 }], fmt: (v) => (v ? `${v.hold} 秒點著一整盒` : '還沒有'), desc: '直接點燃一整盒，一百發連著響。點完記得退後。' },
  cart:   { cat: '工具', own: true, name: '推車', cost: [2500, 22000, 110000], val: [1, 8, 20, 40], fmt: (v) => (v > 1 ? `一趟載 ${v} 盒` : '徒手搬 1 盒'), desc: '把鞭炮載到試放區點，錢是三倍。' },
  fuse:   { cat: '工具', own: true, name: '連環引線', cost: [7000, 30000, 120000, 450000], val: [0, 10, 25, 60, 150], fmt: (v) => (v ? `一條最多接 ${v} 盒` : '還沒有'), desc: '拉線把盒子接起來，點一盒就全部接著炸。接得越長，後面每一盒越值錢。' },
  flame:  { cat: '工具', own: true, name: '噴火器', cost: [60000, 180000, 500000], val: [null, { heat: 0.75, range: 6, spread: 0.10, dur: 3 }, { heat: 0.42, range: 8, spread: 0.15, dur: 2.4 }, { heat: 0.2, range: 11, spread: 0.2, dur: 1.8 }], fmt: (v) => (v ? `射程 ${v.range} 公尺` : '還沒有'), desc: '一路掃過去，掃到哪燒到哪。火花容易亂跳，亂燒的沒有錢。' },
  armor:  { cat: '裝備', own: true, name: '防爆衣', cost: [1200, 12000], val: [1, 0.6, 0.35], fmt: (v) => (v < 1 ? `被炸飛的力道 −${Math.round((1 - v) * 100)}%` : '沒有保護'), desc: '穿厚一點，飛近一點。想用爆炸跳高就別穿太厚。' },
  goggle: { cat: '裝備', own: true, name: '防煙鏡', cost: [2500, 22000], val: [1, 0.65, 0.42], fmt: (v) => (v < 1 ? `眼前的煙 −${Math.round((1 - v) * 100)}%` : '用肉眼看'), desc: '煙還是一樣多，只是你看得比較清楚。' },
  fan:    { cat: '倉庫', name: '排風扇', cost: [400, 2500, 10000, 35000, 100000, 260000], val: [0, 1, 2, 3, 4, 5, 6], fmt: (v) => `${v} 台`, desc: '把煙抽出去。用久了會卡住，要走過去修。' },
  motor:  { cat: '倉庫', name: '風扇馬達', cost: [25000, 140000], val: [1, 1.6, 2.4], fmt: (v) => `抽風 ×${v}`, desc: '所有風扇轉快一點。' },
  price:  { cat: '倉庫', name: '試放津貼', cost: [9000, 65000, 280000], val: [1, 1.5, 2, 3], fmt: (v) => `每發 $${v}`, desc: '跟公司談，每試放一發多給一點。' },
};
export const upVal = (id, lv) => UP[id].val[Math.min(lv | 0, UP[id].val.length - 1)];

// ── 丟鞭炮 ──
export const THROW = { light: 0.22, fuse: 1.45, v: 9.5, up: 1.6, cool: 0.18, air: 1.5, step: 0.25, max: 3 };   // 點火要多久、引信多長、丟多快；空爆的倍率、連續空爆每次多加多少、上限

// ── 燒 ──
export const BURN = { delay: 0.45, chainDur: 1.3, chainStep: 0.04, gap0: 0.17, gapMin: 0.035, gapK: 0.965, wild: 0.05, wildFlame: 0.10, wildBang: 0.012 };
// ── 煙（0–100）──
export const SMOKE = { shot: 0.045, leak: 0.012, fan: 0.022, jam: 1 / 260 };
export const fmt = (n) => Math.floor(n).toLocaleString('en-US');
