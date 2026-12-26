# 給之後改這個專案的人（和 Claude）

瀏覽器遊戲，沒有建置步驟：`index.html` → `js/main.js`（ES modules，Three.js r170 在 `vendor/`）。GitHub Pages 直接出 main 分支的根目錄。

風格是**美式爆破**：沙漠裡的紅鐵皮機庫、噴漆模板字、爆炸物橘。不要中式的紅紙金字。品牌一律虛構。

## 架構

- `js/data.js` 所有數值；`js/sim.js` 規則。**規則只在房主那邊跑**，訪客只送動作（`act`），房主播事件（`ev`）和快照（`sn`）。
- 地面是 70×134 格（`c = k*70+i`）：第 0–69 排在屋裡，之後是戶外。`count[c]` 記疊幾箱，`kind[c*16+層]` 記每一箱是哪一種。畫面、碰撞、連線、存檔都用同一份。
- 發數守恆：`sim.conserve() === sim.rem` 隨時要成立，改規則後跑 `node tests/sim.mjs`。
- 畫面分工：`main.js` 開機、連線、收事件；`act.js` 滑鼠鍵盤和工具；`show.js` 爆炸、煙火、大結局、開車離開；`hud.js` 介面；`photos.js` 開機時把真的模型拍成裝備庫的照片。`act.js`、`show.js` 的方法用 `Object.defineProperties` 掛在 `Game.prototype` 上（裡面有 getter，不能用 `Object.assign`）。
- 場景：`world.js` 機庫、`yard.js` 戶外、`geo.js` 拼模型的小工具、`guns.js` 所有手上的東西（第一人稱、隊友、照片共用）、`view.js` 第一人稱、`avatar.js` 隊友。
- `world.setSkin(false)` 是最後一炸：鐵皮、玻璃、招牌藏起來，只剩鋼骨。開新的一輪要設回來。
- 炸飛是各自的電腦自己算（`push`），不用等網路。
- `js/post.js` 後製：接觸陰影、體積煙、泛光、自動曝光。`QUALITY` 是三級畫質。手和工具的深度壓在最前面（`near()`），後製用 `深度 < .0012` 認出它們。`inside.js` 決定哪裡算屋裡、煙從大門怎麼流出來。

## 容易踩到的

- 連線層自己用掉了 `full`、`bye`、`ping`、`pong`、`slot`、`cut` 這幾個訊息名稱（`full` 是房間滿了，`cut` 是切段的大訊息），新訊息不要同名。
- PeerJS 一次最多送 16 KB，超過整條連線會斷；`net.js` 會自動切段。同一台電腦的測試（BroadcastChannel）沒有這個限制，所以改過連線或進場資料後一定要再跑 `node two.mjs rtc`。
- 很多行很長，不要在行中間加 `//` 註解，後面的程式會一起被註解掉。
- 視窗在背景時畫面會停，`bg()` 讓規則和連線繼續跑。
- 只能用左鍵和鍵盤（Magic Mouse 沒有好按的右鍵）；預設按鍵不要用 Ctrl（Mac 的 Ctrl＋左鍵是右鍵）。
- 火光燈的數量不能變（會重編所有材質），沒亮的在著色器裡直接跳過（`world.js` 最上面改的 `lights_fragment_begin`）。
- 著色器裡的 `#include` 要自己一行。
- 量效能時先看顯示卡有沒有被別的程式佔用，不然數字不準；同時開兩個測試瀏覽器會讓 WebGL 斷線，所以瀏覽器測試一個一個跑。
- 第一版的存檔（v1）會轉成 v2：箱數、錢、裝備留著，種類重抽。`tests/save-v1.json` 是測這個用的。
- 這個 repo 是公開的：用匿名的 git 身分提交，不要放真名、信箱、金鑰。介面、註解、提交訊息用繁體中文。
