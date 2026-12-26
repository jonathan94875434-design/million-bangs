// 截圖：node shot.mjs <名字> "<在頁面裡跑的 JS（g = 遊戲）>" [等幾毫秒] [畫質] [寬x高] [像素比]
import { done, serve, launch, open, sleep } from './lib.mjs';
const [name, js = '', wait = '800', ql = 'high', size = '1512x860', dpr = '1'] = process.argv.slice(2), [w, h] = size.split('x').map(Number), s = await serve(), b = await launch(w, h, +dpr), log = [], p = await open(b, `${s.base}?nolock=1&q=${ql}`, log);
if (js) await p.evaluate(`(async () => { const g = window.__game, sleep = (ms) => new Promise((r) => setTimeout(r, ms)); ${js} })()`).catch((e) => log.push('執行失敗 ' + e.message)); await sleep(+wait); await p.screenshot({ path: new URL(`shots/${name}.png`, import.meta.url).pathname }); console.log([...new Set(log)].slice(0, 12).join('\n') || '沒有錯誤'); await done(b, s);
