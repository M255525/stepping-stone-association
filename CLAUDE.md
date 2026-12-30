# stepping-stone-association — 踏石聯想

輸入關鍵字、選發展方向，連續聯想 10～100 輪，走出一組創意關鍵字（2026-12-30 由 tool-scaffold 建立骨架）

- 純靜態：`index.html`（CSS）＋`words.js`（內建詞庫）＋`data.js`（聯想引擎 `window.SSA`，node 可 require）＋`app.js`（畫面）＋`watermark.js`（`TOOL_WATERMARK` 馬克老師浮水印，列印用）＋`manual.html`＋PWA。
- 本機預覽 port **8945**（`.claude/launch.json` 的 `stepping-stone-association`）。visitor-badge `m255525.steppingstoneassociation`（手冊 `.manual`）。
- **2026-12-30 已上線** <https://m255525.github.io/stepping-stone-association/>（`publish.mjs`：建 repo＋push → 開 Pages → 補 master 部署規則 → workflow_dispatch）。程式牆 `REPO_META`、github-dashboard、AI 工具導航已登記。改版後升 `service-worker.js` 的 `CACHE_NAME` 再 push。

## 規則
- 輪數 10～100（預設 50）。`every`＝每 5／10／20 輪選一次方向，`0`＝一次定到底（使用者要求可選一次性或多次性）。第 1 輪不看方向。**出發頁就列出 8 個方向可先選**（`form.dir`，選填，再按一次取消），走路中與走完後操作列都顯示目前方向＋「↩ 改方向」（＝退回該段開頭）；2026-12-30 使用者反映「方向怎麼不見」後加，不要拿掉。**自己填方向（`custom`）三種來源都能用**：詞庫模式由 `focus(text)` 轉成特質標籤（`ALIAS` 對照表＋標籤＋詞庫裡的詞），畫面寫出用了哪些特質；回 null 就請玩家換說法，不可假裝看懂。矮螢幕 `#dock.pick` 會收掉次要資訊讓 8 個方向全露出。
- 詞庫 547 詞自寫，`詞:標籤,標籤…`。**理由由 `explain()` 從兩詞共有的標籤產生，所以標籤必須真的符合那個詞**；不可放品牌、真實人物、既有角色。新增標籤至少要有 3 個詞，相反詞在 `OPP`。
- 相反轉折會避開最近用過的相反組合；天馬行空是兩步關聯（`ADJ`），直接有關的詞不選。同起點＋方向＋seed 結果固定。
- 起點不在詞庫：`anchor()` 找字面相近的詞，找不到就請玩家選類別（`needCat`），不假裝理解。
- 關鍵字組固定 5 個，全程平均分 5 段每段 1 個；點石頭只能換同一段。點子草稿是固定句型，AI 寫的才標「由 AI 撰寫」，換關鍵字時 AI 點子作廢。
- AI 每次最多要 10 個詞，不夠再要一次，還不夠由詞庫補並標「詞庫補」。`job` 編號擋掉退回／重新開始後才回來的回應。
- **進行中一定要有即時狀態（使用者要求）**：`setLive(文字)` 顯示分頁列旁、會黏在上方的 `#live`（跳動圓點＋已用秒數），走路、AI 思考、寫點子、產生 PDF 都要用；結束、暫停、失敗都要 `setLive('')`。
- 「🗑 清除」只清起點與目前這條路（有內容會先確認），設定與 `log` 保留；`log` 另有「清除全部紀錄」。
- 「⬇ 輸出 PDF」是 `pdf.js` 自己用 canvas 畫 A4（無外部套件、離線可用、文字是圖片），河道用 `riverSVG(g, 1000, true)`，只在 `cuts` 位置換頁，不切到石頭。
- 分享 `#s=` 只帶詞與方向；詞庫理由打開時重算，AI 理由不帶。**改詞庫標籤會讓舊分享連結的理由變動**，詞本身不受影響。

## 架構
- localStorage 前綴 `ssa.`：`state`（form、speed、game、log 最近 10 筆）、`tab`、`fold`、`fsize`、`warnSeen`、`marquee`。
- `drawRiver`／`drawDock`／`drawEnd` 各自重畫；看分享時用 `V.view`，不動自己的 `S.game`。操作列走路時 sticky、走完改 static（否則蓋住成果）。河道每段從上一段結束的那側接著走。
- 備份 JSON `app:'stepping-stone-association'`。測試掛鉤 `window._tool`。
- 畫風：晴天溪流，踏石過河；石頭、河岸、路標都是程式自繪 SVG，10／5／3 欄隨寬度。圖示由 `tools/make_icons.py` 產生。

## AI（BYOK）
- `ai.js`：7 家 `callLLM`＋`geminiModelFix` 複製自 `政府補助認證產生器/shop-opening-checklist/ai.js`（正本改了這裡也要改）。**錯誤說明（`classify`／`errHTML`）與同一家備援模型（`candidates`／`callLLM`→`callModel`）是這個工具自己加的，正本與 tool-scaffold 範本都沒有；不可對本專案跑 `maintain.mjs upgrade`，會整段蓋掉。** 額度用完的模型記在 `ssa.aiRest`（恢復時間），換金鑰會清掉；`gemini-3.5-flash`／`3.7-flash` 會轉到 3.6／3.8 並共用額度，`realModel` 要先換算。除 Gemini 外只往更便宜的換；餘額、金鑰、地區問題不換。模型與價格 2026-12-30 依各家官方文件查證。金鑰存 `ssa.ai`，只在這台瀏覽器。⚙「🤖 AI 設定」。
- 原則：AI 只接詞與寫點子，挑關鍵字一律由規則或玩家決定；每個 AI 功能都要有「📋 複製提示詞」（沒金鑰也能用）。

## 標準配備
跑馬燈（工作區公告 GAS，滑鼠移入暫停，不可關）、⚙ 常用設定（收合式：資料／顯示／關於本工具）、首訪警語＋頁面入口、`manual.html#creator` 完整版（改 `tools/manual_body.html` 後跑 `python tools/build_manual.py`，創作者區塊從賞鳥地圖範本複製）、PWA、訪客計數器、列印浮水印。

## 測試
- `node tools/test_engine.mjs`：547 詞 × 8 方向走滿 50 輪、100 輪多種子、退回、關鍵字組、AI 回傳整理、分享還原；詞庫全掃分 4 個執行緒，約 20 秒。加 `--show` 印 10 條鏈供人工讀。
- `python tools/e2e_ssa.py [截圖資料夾]`（Playwright，自己在 port 8955 起伺服器）：標準配備（警語、跑馬燈、收合設定、關於本工具、大字、備份還原、SW、manifest、手冊創作者、列印浮水印、390px）＋主功能（AI 用假回應，不連外）。真實金鑰的聯想品質未測。
