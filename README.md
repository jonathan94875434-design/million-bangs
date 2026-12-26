# 一百萬發

沙漠裡的一間煙火倉庫要清空：一萬箱、一百萬發，全部炸完才能走。可以自己玩，也可以跟一個朋友一起炸。

從打火機開始，一路買到丙烷噴槍、導爆索、遙控炸藥、噴火器、轉輪煙火砲，把箱子載去外面的爆破坑，裝輸送帶讓機器自己燒，接合約、找黃金箱，最後壓下起爆器，開皮卡走人。

**直接玩**：<https://jonathan94875434-design.github.io/million-bangs/>（Mac、Windows 都用 Chrome 或 Edge 打開，不用安裝）

## 跟朋友一起

1. 按「跟朋友一起」，再按「複製連結」，貼給朋友。
2. 朋友打開連結，按「加入」。
3. 兩邊都會自動存檔。房主不在的時候，另一個人按「繼續上工」就能接著炸，或自己開房間。買了自動取貨手臂的話，下線也會繼續燒（最多算 30 分鐘）。

## 操作

| 按鍵 | 做什麼 |
| --- | --- |
| `W` `A` `S` `D`、`Shift`、空白鍵 | 走、跑、跳 |
| 滑鼠左鍵 | 用手上的工具（只用左鍵） |
| `1`–`7`、`Q` | 換工具 |
| `E` | 開一箱、修風扇和輸送帶、壓起爆器、上車 |
| `F` | 引爆黏好的遙控炸藥 |
| `C`、`G` | 看合約、選黃金箱特技 |
| `B` | 裝備庫 |
| `Esc` | 休息、設定、邀請朋友 |

會怕閃光的人，請先打開設定裡的「減少閃光」。

## 在自己電腦上跑

Mac 雙擊 `start.command`，Windows 雙擊 `start.bat`（要有 Python）。沒有建置步驟，改完重新整理就好。

## 想改數值

全部在 `js/data.js`：箱子種類、價格、每級效果、引信時間、導爆索的速度、煙的濃度、爆破坑倍率、合約、突發事件。改完跑 `node tests/sim.mjs`，會順便估兩個人要玩多久。

## 測試

```sh
node tests/sim.mjs          # 規則：發數、錢、導爆索、合約、事件、存檔（不用瀏覽器）
node tests/fly.mjs          # 站多遠會被炸飛
cd tests && npm install     # 下面這些要用到 Chrome
node two.mjs                # 兩個人一起玩（同一台電腦）；加 rtc 走真的網路連線
node input.mjs              # 用真的滑鼠鍵盤從頭走到結算
node pace.mjs               # 自動調解析度的規則（不用瀏覽器）
node smooth.mjs medium      # 每秒幾格、有沒有突然頓一下
node hitch.mjs              # 把每樣東西用過一遍，抓第一次使用會卡的
node perf.mjs high 1.5      # 一格要幾毫秒
node cost.mjs high 1.5 out  # 哪一段最花顯示卡（in 屋裡、out 戶外，後面加 mat 看材質）
```

## 素材

- 材質照片和天空：[Poly Haven](https://polyhaven.com)（CC0）
- [Three.js](https://threejs.org)（MIT）、[PeerJS](https://peerjs.com)（MIT）
- 字型：Google Fonts 的 Big Shoulders、Noto Sans TC（OFL）
- 模型、箱子圖案、招牌、音效都是程式產生的，品牌都是虛構的
