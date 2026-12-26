# 一百萬發

鞭炮工廠的品管員，倉庫裡有一萬盒、一百萬發，全部響過才能下班。可以自己玩，也可以跟一個朋友一起點。

**直接玩**：<https://jonathan94875434-design.github.io/million-bangs/>（Mac、Windows 都用 Chrome 或 Edge 打開，不用安裝）

## 跟朋友一起

1. 按「跟朋友一起」，再按「複製連結」，貼給朋友。
2. 朋友打開連結，按「加入」。
3. 兩邊都會自動存檔。房主不在的時候，另一個人按「繼續上工」就能接著點，或自己開房間。

## 操作

| 按鍵 | 做什麼 |
| --- | --- |
| `W` `A` `S` `D`、`Shift`、空白鍵 | 走、跑、跳 |
| 滑鼠左鍵 | 用手上的工具（只用左鍵） |
| `1`–`5`、`Q` | 換工具 |
| `E` | 開一盒鞭炮、修卡住的風扇 |
| `B` | 採購單 |
| `Esc` | 休息、設定、邀請朋友 |

會怕閃光的人，請先打開設定裡的「減少閃光」。

## 在自己電腦上跑

Mac 雙擊 `start.command`，Windows 雙擊 `start.bat`（要有 Python）。沒有建置步驟，改完重新整理就好。

## 想改數值

全部在 `js/data.js`：價格、每級效果、引信時間、連環引線的速度、煙的濃度、試放區倍率。改完跑 `node tests/sim.mjs`，會順便估兩個人要玩多久。

## 測試

```sh
node tests/sim.mjs          # 規則：發數、錢、引線、存檔（不用瀏覽器）
node tests/fly.mjs          # 站多遠會被炸飛
cd tests && npm install     # 下面這些要用到 Chrome
node two.mjs                # 兩個人一起玩（同一台電腦）；加 rtc 走真的網路連線
node input.mjs              # 用真的滑鼠鍵盤從頭走到結算
node perf.mjs high 2        # 一格要幾毫秒
```

## 素材

- 材質照片：[Poly Haven](https://polyhaven.com)（CC0）
- [Three.js](https://threejs.org)（MIT）、[PeerJS](https://peerjs.com)（MIT）
- 模型、箱子圖案、音效都是程式產生的
