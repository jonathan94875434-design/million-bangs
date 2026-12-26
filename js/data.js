// 遊戲的數字全部集中在這裡：場地、貨的種類、工具、價錢、合約、突發事件。想調手感先改這個檔案。

export const NET = { PREFIX: 'million-bangs-v2-', MAX: 1 };          // PeerJS 房號前綴、最多幾個訪客

// ── 格子。機庫和外面的場地是同一張格子，每一格（一柱）記疊了幾箱。0..NI-1 是室內，後面是戶外 ──
export const NX = 70, NI = 70, NZ = 134, CX = 0.62, CZ = 0.52, BH = 0.4, LV = 16;      // 格數、一格多寬多深、一箱多高（公尺）、一柱最多記幾箱
export const PER = 100, BOXES = 10000, TOTAL = PER * BOXES, FINAL = 100000;            // 一箱幾發、總共幾箱、剩多少發可以按起爆器
export const W = NX * CX, D = NI * CZ, H = 11, YZ = (NZ - NI / 2) * CZ;                // 機庫長寬高；場地最遠的 z
export const cellX = (i) => (i - NX / 2 + 0.5) * CX, cellZ = (k) => (k - NI / 2 + 0.5) * CZ;
export const cellOf = (x, z) => { const i = Math.floor(x / CX + NX / 2), k = Math.floor(z / CZ + NI / 2); return i < 0 || k < 0 || i >= NX || k >= NZ ? -1 : k * NX + i; };
export const outdoor = (c) => c >= NI * NX;
// 爆破坑：在這裡炸的，錢是三倍，火花也不會亂燒
export const ZONE = { i0: 26, i1: 47, k0: 86, k1: 107, mult: 3, maxH: 6 };
export const inZone = (c) => { const i = c % NX, k = (c / NX) | 0; return i >= ZONE.i0 && i <= ZONE.i1 && k >= ZONE.k0 && k <= ZONE.k1; };
export const STACK_MAX = 8;                                                            // 其他地方最多疊幾箱
export const FANS = [11.5, 8.2, 1.5, -3.5, -8.5, -13.5];                               // 右牆六台排風扇（z 座標），照這個順序裝
export const DOOR = 7;                                                                 // 大門開口的一半寬

// ── 固定的東西：[x0, z0, x1, z1, 高]。畫面、碰撞、能不能放箱子都看這張表 ──
export const GEAR = { x0: -16.6, x1: -9.7, z0: 15.3, z1: 18.1 };                       // 裝備庫
export const BELT = { x: -8.4, z0: 12.3, z1: 29.6, w: 0.9, y: 0.78 };                  // 輸送帶：裡面的投料口 → 外面的焚化爐
export const GEN = { x: 16.6, z: 22, r: 2.6 }, PLUNGER = { x: 0, z: 47.3, r: 1.9 }, TRUCK = { x: -15, z: 43, r: 3.2 };
export const SOLIDS = [
  [-21.7, 18.25, -DOOR, 18.7, 11], [DOOR, 18.25, 21.7, 18.7, 11],                      // 大門兩邊的牆
  ...Array.from({ length: 11 }, (_, j) => [-21.7, 17.42 - (j + 1) * CZ, -19.9, 17.42 - j * CZ, (j + 1) * 0.355]),   // 樓梯
  [GEAR.x0, GEAR.z0, GEAR.x1, GEAR.z0 + 0.6, 1.05], [GEAR.x0, GEAR.z0 + 0.6, GEAR.x1, GEAR.z1, 3.1],
  [BELT.x - 0.75, BELT.z0 - 0.2, BELT.x + 0.75, BELT.z0 + 1.2, 1.1], [BELT.x - 0.45, BELT.z0 + 1.2, BELT.x + 0.45, 18.25, 0.8], [BELT.x - 0.45, 18.7, BELT.x + 0.45, BELT.z1, 0.8], [BELT.x - 1.6, BELT.z1, BELT.x + 1.6, BELT.z1 + 3.2, 2.8],
  [11.6, 13.2, 17.7, 15.6, 2.6], [10.5, 13.7, 11.6, 14.9, 1.7], [9.4, 13.7, 10.5, 14.9, 0.85],                     // 貨櫃和踏腳的木箱
  [19.7, 13.6, 21.7, 17.8, 0.95], [18.0, 17.2, 19.0, 18.1, 1.9],                       // 工作桌、販賣機
  [15.2, 21.2, 18.2, 22.9, 1.7], [14.6, 24.6, 19.6, 26.0, 1.6], [10.4, 19.3, 12.9, 20.9, 1.5],                     // 發電機、瓦斯槽、垃圾子車
  [-20.2, 24.0, -13.4, 26.6, 2.7],                                                     // 銀色拖車
  [-16.0, 40.2, -13.9, 42.4, 0.95], [-16.0, 42.4, -13.9, 43.8, 1.75], [-16.0, 43.8, -13.9, 45.7, 1.1],             // 皮卡：車斗、車頭、引擎蓋
  [-7.0, 26.6, -6.2, 31.0, 0.85], [-7.0, 33.4, -6.2, 38.0, 0.85], [8.7, 26.6, 9.4, 31.0, 0.85], [8.7, 33.4, 9.4, 38.0, 0.85], [-5.0, 38.7, 0.2, 39.3, 0.85], [2.6, 38.7, 7.8, 39.3, 0.85],   // 坑邊的水泥護欄
  [-3.0, 45.2, 3.0, 45.9, 1.05], [-0.45, 47.0, 0.45, 47.6, 0.75], [-3.4, 45.2, -2.8, 48.4, 1.05], [2.8, 45.2, 3.4, 48.4, 1.05],   // 掩體和起爆器
  ...[[13.2, 42.4], [16.6, 42.4], [13.2, 45.8], [16.6, 45.8]].map(([x, z]) => [x - 0.2, z - 0.2, x + 0.2, z + 0.2, 8]),   // 水塔的腳
];
// 空橋：上面能走、下面能過
export const PLATS = [[-21.7, -17.9, -19.9, 11.75, 3.9], [-19.9, 3.7, 21.6, 5.3, 3.9]];
export const DRUMS = [[-9.9, 0.4], [9.9, 0.4], [18.9, 0.6], [-17.6, 1.0], [6.0, 22.6], [-5.6, 24.4], [12.4, 35.2], [-12.4, 36.6]];   // 油桶
export const DRUM_BACK = 50;                                                           // 炸掉的油桶多久補一個

// ── 貨的種類。mult = 每發多值錢、dur = 燒多久（倍率）、smoke = 煙的倍率、share = 佔幾成 ──
export const KIND = [
  { id: 'cracker', name: '鞭炮', en: 'LIBERTY BELLES', mult: 1, dur: 1, smoke: 1, share: 0.47, tip: '點了就響' },
  { id: 'm80', name: 'M-80', en: 'BOOMSTICK M-80', mult: 1.5, dur: 0.5, smoke: 1, share: 0.15, tip: '一箱只響十幾下，每下都很大聲' },
  { id: 'rocket', name: '沖天炮', en: 'SCREAMIN’ EAGLE', mult: 1.6, dur: 1.1, smoke: 0.9, share: 0.13, tip: '到處亂飛，容易把別箱點著' },
  { id: 'mortar', name: '迫擊煙火', en: 'WIDOWMAKER', mult: 1, dur: 1.2, smoke: 1.4, share: 0.10, sky: 3, roof: 0.5, tip: '搬到戶外放 ×3，在屋裡放只剩一半' },
  { id: 'tnt', name: '炸藥', en: 'DYNAMITE', mult: 2, dur: 0.02, smoke: 1.3, share: 0.05, fuse: 1.1, r: 1.15, tip: '倒數一秒，連旁邊的一起炸' },
  { id: 'damp', name: '受潮', en: 'WATER DAMAGED', mult: 1.3, dur: 1.5, smoke: 1.8, share: 0.10, tip: '噴槍點不著，要用噴火器、引線或炸藥' },
  { id: 'gold', name: '黃金箱', en: 'SOLID GOLD', mult: 10, dur: 0.8, smoke: 0.5, share: 0, tip: '找到就能選一項永久特技' },
];
export const GOLDS = 10;

// ── 升級。cost = 每一級的價錢；own = true 是個人的（兩個人各買各的），否則全隊共用 ──
const pct = (v) => `${Math.round((1 - v) * 100)}%`;
export const UP = {
  hand:   { cat: '武器', own: true, name: '一次抓一把', cost: [15, 60, 220, 900], val: [1, 2, 3, 5, 10], fmt: (v) => `一次丟 ${v} 發`, desc: '一把抓起來一起點。炸在手上的時候也是一起炸。' },
  torch:  { cat: '武器', own: true, name: '丙烷噴槍', cost: [300, 4200, 26000], val: [null, { hold: 1.0, dur: 5 }, { hold: 0.55, dur: 3.6 }, { hold: 0.25, dur: 2.6 }], fmt: (v) => (v ? `${v.hold} 秒點著一整箱` : '還沒有'), desc: '直接點燃一整箱。點完記得退後。' },
  fuse:   { cat: '武器', own: true, name: '導爆索', cost: [9000, 42000, 180000, 700000], val: [0, 10, 25, 60, 150], fmt: (v) => (v ? `一條最多接 ${v} 箱` : '還沒有'), desc: '拉線把箱子接起來，點一箱就全部接著炸。越後面的越值錢，受潮的也炸得開。' },
  c4:     { cat: '武器', own: true, name: '遙控炸藥', cost: [38000, 160000, 620000], val: [null, { n: 3, r: 1.2 }, { n: 6, r: 1.55 }, { n: 10, r: 1.95 }], fmt: (v) => (v ? `最多 ${v.n} 顆，炸開 ${v.r} 公尺` : '還沒有'), desc: '黏在箱子上，走遠了按 F 一次引爆。範圍裡的全部一起炸，錢 ×1.5。' },
  flame:  { cat: '武器', own: true, name: '噴火器', cost: [90000, 300000, 1000000], val: [null, { heat: 0.7, range: 6.5, spread: 0.10, dur: 3, cool: 5 }, { heat: 0.4, range: 8.5, spread: 0.15, dur: 2.4, cool: 7 }, { heat: 0.19, range: 11.5, spread: 0.2, dur: 1.8, cool: 10 }], fmt: (v) => (v ? `射程 ${v.range} 公尺，連噴 ${v.cool} 秒` : '還沒有'), desc: '掃到哪燒到哪，受潮的也燒得動。噴太久會過熱。' },
  launch: { cat: '武器', own: true, name: '轉輪煙火砲', cost: [240000, 850000, 2200000], val: [null, { cool: 0.75, r: 0.95 }, { cool: 0.45, r: 1.2 }, { cool: 0.26, r: 1.5 }], fmt: (v) => (v ? `每發炸開 ${v.r} 公尺` : '還沒有'), desc: '六連發火箭，打到哪炸到哪。一發用掉身上 10 發鞭炮，錢 ×2。' },
  cart:   { cat: '搬運', own: true, name: '搬運車', cost: [2500, 26000, 150000], val: [1, 8, 20, 40], fmt: (v) => (v === 40 ? '堆高機，一趟 40 箱' : v > 1 ? `一趟載 ${v} 箱` : '徒手搬 1 箱'), desc: '把貨載到外面的爆破坑，錢是三倍。最高級是一台堆高機。' },
  armor:  { cat: '裝備', own: true, name: '防爆衣', cost: [1400, 15000], val: [1, 0.6, 0.35], fmt: (v) => (v < 1 ? `被炸飛的力道 −${pct(v)}` : '沒有保護'), desc: '穿厚一點，飛近一點。想用爆炸跳高就別穿太厚。' },
  goggle: { cat: '裝備', own: true, name: '防煙面罩', cost: [2800, 30000], val: [1, 0.65, 0.42], fmt: (v) => (v < 1 ? `眼前的煙 −${pct(v)}` : '用肉眼看'), desc: '煙還是一樣多，只是你看得比較清楚。' },
  fan:    { cat: '倉庫', name: '排風扇', cost: [400, 2800, 13000, 50000, 160000, 420000], val: [0, 1, 2, 3, 4, 5, 6], fmt: (v) => `${v} 台`, desc: '把煙抽出去。用久了會卡住，要走過去修。' },
  motor:  { cat: '倉庫', name: '風扇馬達', cost: [32000, 210000], val: [1, 1.6, 2.4], fmt: (v) => `抽風 ×${v}`, desc: '所有風扇轉快一點。' },
  price:  { cat: '倉庫', name: '危險津貼', cost: [11000, 90000, 420000], val: [1, 1.5, 2, 3], fmt: (v) => `每發 $${v}`, desc: '跟公司談，每炸一發多給一點。' },
  belt:   { cat: '自動化', name: '輸送帶焚化爐', cost: [30000, 140000, 520000], val: [0, 0.35, 0.8, 1.8], fmt: (v) => (v ? `每秒燒 ${v} 箱` : '還沒有'), desc: '貨丟進投料口，送到外面的爐子自動燒，錢 ×1.5。偶爾會卡住。' },
  arm:    { cat: '自動化', name: '自動取貨手臂', cost: [70000, 330000, 1200000], val: [0, 0.25, 0.6, 1.4], fmt: (v) => (v ? `每秒取 ${v} 箱` : '還沒有'), desc: '自己從貨堆拿箱子放上輸送帶。你下線時也會繼續做，最多 30 分鐘。', need: 'belt' },
};
export const upVal = (id, lv) => UP[id].val[Math.min(lv | 0, UP[id].val.length - 1)];
export const BELT_MAX = 40, BELT_MULT = 1.5, AWAY = 1800;

// ── 黃金箱的特技：找到一箱選一項 ──
export const PERK = {
  heat:   { name: '停不下來', desc: '熱度掉得慢一半' },
  air:    { name: '空中飛人', desc: '空爆倍率上限 ×3 → ×6' },
  fan:    { name: '老技工', desc: '風扇和輸送帶少卡一半' },
  job:    { name: '金牌業務', desc: '合約獎金 +60%' },
  range:  { name: '長槍管', desc: '噴火器射程 +30%，不會過熱' },
  chain:  { name: '一線到底', desc: '導爆索每一箱的加成變兩倍' },
  tnt:    { name: '大口徑', desc: '炸藥和遙控炸藥的範圍 +25%' },
  dry:    { name: '沙漠氣候', desc: '受潮的箱子也能用噴槍點' },
  stunt:  { name: '特技演員', desc: '每被炸飛一公尺都有錢拿' },
  bounty: { name: '大老闆', desc: '所有收入 +20%' },
  pit:    { name: '深坑', desc: '爆破坑 ×3 → ×4' },
  arm:    { name: '加班的機器', desc: '輸送帶和手臂快 40%' },
};

// ── 合約。need = 要先有哪個工具；n(進度 0..1) = 目標、T = 限時幾秒 ──
export const JOB = {
  pit:   { name: '坑裡解決', need: 'torch', n: (p) => Math.round(5 + p * 60), T: 110, desc: (n) => `在爆破坑炸掉 ${n} 箱` },
  air:   { name: '空中接力', n: () => 5, T: 60, desc: (n) => `連續 ${n} 次空爆` },
  rush:  { name: '趕工', n: (p, s) => Math.max(40, Math.round((s.best || 4) * 22 / 10) * 10), T: 30, desc: (n) => `30 秒內炸掉 ${n.toLocaleString('en-US')} 發` },
  chain: { name: '一條龍', need: 'fuse', n: (p, s) => [0, 8, 18, 40, 90][s.top('fuse')], T: 100, desc: (n) => `一條導爆索炸 ${n} 箱` },
  sky:   { name: '開國慶典', need: 'torch', n: (p) => Math.round(2 + p * 14), T: 120, desc: (n) => `在戶外放 ${n} 箱迫擊煙火` },
  tnt:   { name: '炸藥測試', need: 'torch', n: (p) => Math.round(2 + p * 10), T: 100, desc: (n) => `引爆 ${n} 箱炸藥` },
  clean: { name: '零失誤', need: 'torch', n: (p) => Math.round(6 + p * 50), T: 110, desc: (n) => `炸 ${n} 箱，中間不能亂燒` },
  fly:   { name: '人體砲彈', need: 'torch', n: (p) => Math.round(7 + p * 8), T: 80, desc: (n) => `一次被炸飛 ${n} 公尺` },
  damp:  { name: '回收受潮品', need: 'fuse', n: (p) => Math.round(4 + p * 26), T: 110, desc: (n) => `炸掉 ${n} 箱受潮的` },
  c4:    { name: '一次到位', need: 'c4', n: (p, s) => [0, 18, 40, 90][s.top('c4')], T: 90, desc: (n) => `一次引爆炸掉 ${n} 箱` },
};
// ── 突發事件 ──
export const EVT = {
  dark:  { name: '停電', T: 0, desc: '風扇全停。去外面重新啟動發電機' },
  insp:  { name: '安檢突襲', T: 40, desc: '時間到之前把煙壓到 35 以下，不然罰錢' },
  storm: { name: '沙塵暴', T: 45, desc: '戶外看不遠，但外面炸的錢 ×2' },
  happy: { name: '歡樂時光', T: 40, desc: '所有收入 ×2，快炸' },
};
export const EVT_GAP = [130, 230];

// ── 丟 ──
export const THROW = { light: 0.22, fuse: 1.45, v: 9.5, up: 1.6, cool: 0.18, air: 1.5, step: 0.25, max: 3, stick: 1.7 };   // 點火要多久、引信多長、丟多快；空爆的倍率、連續空爆每次多加多少、上限；炸藥棒的引信
// ── 熱度：一直有東西在炸就一直升，停下來就掉。滿的時候錢 ×2.5 ──
export const HEAT = { up: 3.2, down: 7, wait: 1.6, mult: 1.5 };
// ── 燒 ──
export const BURN = { delay: 0.45, chainDur: 1.3, chainStep: 0.04, gap0: 0.17, gapMin: 0.035, gapK: 0.965, wild: 0.05, wildFlame: 0.10, wildRocket: 0.30, wildBang: 0.012, blastDur: 0.9 };
// ── 煙（0–100，只算室內）。thin = 每秒炸越多發，每一發算的煙越少，不然後期永遠是一片白 ──
export const SMOKE = { shot: 0.045, thin: 1500, out: 0.12, leak: 0.014, fan: 0.022, jam: 1 / 260, belt: 1 / 150 };
export const fmt = (n) => Math.floor(n).toLocaleString('en-US');
