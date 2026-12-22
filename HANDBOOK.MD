# Thai_Weekly (泰語學習週報自動化系統) 專案協作手冊

> **專案版本**：v3.12 (節慶專題典藏抽屜 ✕ 節慶標籤與歷年螺旋深化版) ｜ **更新日期**：2026-12-22  
> **線上站點**：[Thai_Weekly GitHub Pages](https://voyagermartin.github.io/Thai_Weekly/) ｜ **維護者**：Martin × Antigravity × Gemini API  

---

## 1. 核心願景與架構準則

### 1.1 願景與戰略（Web-First, Mail-Light）
* **全功能網站化**：教學互動、說文解字、語音發音、自測遮蔽與即時 AI 構詞剖析，100% 收斂於網站端完成。全站採**泰皇暗夜紫金風（Dark Editorial Magazine UI）**。
* **螺旋式主題深耕與真實場域搭配（Domain Spiraling & Real-world Grounding）**：
  - **大方向深耕與防疲乏冷卻機制**：購物逛街、飲食饗宴、交通移動、飯店住宿、身心放鬆等大領域允許螺旋重訪，但**嚴禁連續 2~3 週出現相同大領域**，避免讀者疲乏。
  - **真實品牌與跨城市地標搭配**：主題與對話必須深植於泰國指標品牌（如 BOOTS 藥妝、7-Eleven 熟食代辦）、知名地標（如 IconSiam、Terminal 21）或不同城市特色地理風情（如清邁夜市咖哩麵、真心市集手作、清邁雙條車、昭披耶河水上渡輪）。
  - **垂直子情境切片（Sub-scenarios Slicing）**：同一大領域回訪時，切入角度與場域必須截然不同（例如逛街：服飾試穿 ➔ 鞋靴皮革批發 ➔ BOOTS日常藥妝 ➔ 獨立書店文具）。
  - **核心單字 100% 絕對去重**：核心單字（Vocab）與衍生詞必須 **100% 避開歷史黑名單**，確保讀者在熟悉且具體的生活情境中持續學得更寬、更深、更道地。
* **郵件輕量化**：每週六 09:00 由 GAS 原生發送極簡提醒信（專屬問候＋一句導讀＋直達按鈕），免除排版負擔與擋信風險。
* **🚨 開發除錯鐵律**：**非必要嚴禁主動開啟瀏覽器測試**。日常功能排查、邏輯驗證與修復一律透過代碼審查、單元測試或終端指令（curl/CLI）完成，杜絕資源耗損。

### 1.2 系統架構流程圖 (Sheet-as-a-CMS & Realtime AI)

```mermaid
flowchart TD
    subgraph 自動出刊與排程
        Cron["時間排程 (週六 09:00)"] --> GAS["GAS weeklyAutoPublish()"]
        GAS --> Gemini["Gemini 3.5 API 出刊 (繁中 JSON)"]
        Gemini --> Sheet["寫入 Google Sheet 四大分頁"]
        Sheet --> Mail["MailApp 一對一寄送極簡提醒信"]
    end

    subgraph 前端即時互動與 PWA 獨立 App (GitHub Pages)
        Reader["讀者造訪 index.html / lesson.html"]
        PWA["PWA Service Worker (sw.js)"] --> Shell["App Shell 靜態資源預快取"]
        PWA --> Standalone["📲 手機桌面安裝獨立 App (Standalone)"]
        GViz["GViz API (&headers=1) 讀取試算表"] --> PWA
        PWA --> Reader
        Reader --> Anatomy["即時說文解字查詢 (action: analyze_word)"]
        Anatomy --> WebApp["GAS Web App (@28, ANYONE_ANONYMOUS)"]
        WebApp --> GeminiLive["Gemini 雙模型備援構詞剖析"]
        GeminiLive --> AnatomyUI["動態展開紫金卡片與雙引擎 TTS 發音"]
    end
    Mail -.-> Reader
```

---

## 2. 雲端資料庫規格 (Database Specifications)

* **試算表名稱**：`Thai_Weekly_DB（泰語學習週報資料庫）`
* **試算表 ID**：[`1DvxPjzNRlTRSMSXr6eaktU2dBQZSS9oWadNfT3_ZUTM`](https://docs.google.com/spreadsheets/d/1DvxPjzNRlTRSMSXr6eaktU2dBQZSS9oWadNfT3_ZUTM/edit)（權限：公開檢視，零 CORS 限制）
* **GViz 查詢規範**：前端請求必須附帶 `&headers=1`，確保第 1 列為標頭：  
  `https://docs.google.com/spreadsheets/d/1DvxPjzNRlTRSMSXr6eaktU2dBQZSS9oWadNfT3_ZUTM/gviz/tq?tqx=out:json&sheet={工作表名稱}&headers=1`

### 2.1 四大工作表欄位定義
| 工作表 | 欄位結構與說明 |
| :--- | :--- |
| **`Issues`** | `issue_code` ｜ `year` ｜ `week` ｜ `publish_date` ｜ `status` (published/upcoming) ｜ `title` ｜ `subtitle_1` ｜ `subtitle_2` ｜ `read_time` ｜ `highlights` ｜ `culture_title` ｜ `culture_body_html` ｜ `culture_memo_html` ｜ `email_subject` ｜ `email_intro_html` ｜ `email_highlights_html` ｜ `festival_tag` (選填，如 `new_year` / `songkran` / `loy_krathong` / `chinese_new_year` / `valentines` / `mothers_day` / `fathers_day` / `christmas`) |
| **`Vocab`** (7欄) | `issue_code` ｜ `type` (core/culture) ｜ `thai` ｜ `phonetic` ｜ `meaning` ｜ `breakdown_json` (詞素字根拆解 JSON 陣列；單字根或外來語回傳 `[]`) ｜ `extensions_json` (延伸派生詞 JSON 陣列) |
| **`Sentences`** | `issue_code` ｜ `order` (1~5) ｜ `thai` ｜ `phonetic` ｜ `meaning` |
| **`Grammar`** | `issue_code` ｜ `point_num` (1~2) ｜ `title` ｜ `explanation_html` ｜ `examples_json` (`[{"thai": "...", "phonetic": "...", "meaning": "..."}]`) |

---

## 3. 前端動態渲染系統架構 (Frontend Dynamic CMS)

### 3.1 專案目錄結構
```text
Thai_Weekly/
├── index.html                  # 站點首頁（Spotlight Hero、即時構詞詞典、期數搜尋、近期 3 期、歷史手風琴、節慶專題典藏抽屜、泰文實用補充抽屜、PWA 安裝入口）
├── lesson.html                 # 動態課程頁（?issue=YYwWW，含說文解字抽屜、即時查詢、TTS、遮蔽自測、PWA 安裝）
├── alphabet.html               # 泰語中高低音字母與母音總表（44 子音 × 28 母音互動發音參考頁，支援雙引擎 TTS 與遮蔽自測）
├── symbols.html                # 泰文標點與特殊符號全圖鑑（เครื่องหมายวรรคตอน 互動速查專頁）
├── time.html                   # 時間、數字與泰曆（พ.ศ.）換算專頁
├── lesson_template.html        # 課程範本頁（整合 PWA 與紫金風規範）
├── 26w41.html ~ 26w47.html     # 歷史相容自動跳轉頁（導向 lesson.html?issue=26wXX）
├── manifest.json               # Web App Manifest（宣告 PWA 獨立 App 名稱、暗夜紫金主題色、圖標與快捷捷徑）
├── sw.js                       # Service Worker（App Shell 預載、靜態快取、GViz 離線回退與離線防護）
├── pwa.js                      # PWA 控制模組（跨平台安裝提示、iOS Safari 導引、Appinstalled 監聽）
├── icons/                      # PWA 應用程式圖標（192x192, 512x512, Maskable, Apple Touch Icon）
├── scripts/
│   └── generate_icons.ps1      # 跨平台標準圖標自動化生成腳本（基於 Leelawadee UI 與紫金色彩系統）
├── gas/
│   ├── appsscript.json         # Apps Script 清單（宣告 ANYONE_ANONYMOUS 存取權限）
│   └── Code.gs                 # 後端中樞腳本（出刊、寄信、即時單字分析、歷史回填）
└── HANDBOOK.MD                 # 本手冊（架構規範與開發標準）
```

### 3.2 視覺與互動技術規範
* **色彩與排版**：底色 `--bg-base: #0d0814`、卡片 `--bg-card: #231738`、金箔標註 `--accent-gold: #f59e0b`、泰文字級 `--text-thai: #fde047`。核心單字 34px、情境句 25px、內文 17.5px。
* **說文解字抽屜 (Word Anatomy Drawer)**：
  - **動態辨識按鈕**：僅在 `breakdown` 有值時於卡片右上角注入 `.btn-anatomy-toggle`，未展開時卡片維持等高。
  - **上下層次卡片**：拆解積木（`.anatomy-item`）採獨立圓角卡片，上方 Header Flex 整合泰文、音標與 🔊 迷你發音，下方 Body 為釋義，元件間以置中金色 `+` 串接。
  - **泰文折行防護**：套用 `white-space: nowrap; word-break: keep-all;`，徹底根絕泰文母音符號拆裂至下一行。
* **即時說文解字詞典 (On-the-fly Anatomy Tool)**：
  - 首頁與課程頁同步掛載，雙重傳輸容錯（預設 `POST`，異常自動切換為 `GET` 備援）。
  - **輸入淨化與友善錯誤提示**：送出前自動清除零寬度隱形字元（`U+200B~U+200D`、`U+FEFF`、`U+00A0`）並以 `NFC` 正規化（防範 LINE OCR 複製髒字元），同步回填輸入框；僅於空值或完全不含泰文字元（`U+0E00~U+0E7F`）時於前端阻擋提示，後端異常則直接顯示白話 `message`。
  - 全域輔助提升：`escapeQuote` 與 `safeParseJsonArray` 位於腳本最頂層，確保防護跳脫字元。
* **雙引擎語音播放 (TTS)**：
  - 第一引擎 Google TTS 串流，備援 Web Speech API 原生語音 (`th-TH`)。
  - 鎖定 `enforceRate()` 與 `audio.defaultPlaybackRate`，確保 0.75x 與 1.0x 顯著區別，並以 `localStorage` 持久化記憶讀者速率偏好。
* **歷史手風琴歸檔抽屜 (Yearly Archive List)**：
  - 抽屜內改採精緻條列式清單（`.archive-list` 與 `.archive-row`），包含期數標籤、出刊日期、專題標題與摘要導讀，大幅精簡縱向空間並兼顧即時搜尋過濾效能。
  - **排序規範**：歷史歸檔清單全面採「由舊到新（編年正序：26w41 ➔ 26w47）」呈現；上方「近期特輯」則維持由新到舊倒序排列，滿足不同情境之瀏覽體驗。

### 3.3 PWA 獨立 App 與離線快取規格 (Progressive Web App)
* **Web App Manifest (`manifest.json`)**：
  - 宣告 `standalone` 沉浸式獨立視窗模式，深紫背景色 `--bg-base: #0d0814` 與沉浸式狀態列。
  - 具備完整 192x192、512x512 標準與 Maskable 遮罩自適應圖標，以及 iOS `apple-touch-icon.png`。
  - 配置主畫面捷徑清單（Shortcuts）：直達「即時說文解字」與「最新特輯課程」。
* **Service Worker 離線快取架構 (`sw.js`)**：
  - **App Shell 預快取**：首頁、課程頁、Manifest、SVG/PNG 圖標一次預載。
  - **分流快取策略**：
    - HTML 導航：`Network-First`（連線優先更新，離線自動退回快取頁面）。
    - 試算表 GViz API：`Network-First`（更新後同步寫入快取，離線仍能載入最近讀取之課程教材）。
    - 靜態資產：`Stale-While-Revalidate`（即時回應並在背景更新最新版）。
    - Gemini AI 即時查詢：`Network-Only`（連線執行；離線攔截並回傳友善離線通知 JSON）。
* **跨平台安裝提示模組 (`pwa.js`)**：
  - Android / Chrome / Edge：攔截 `beforeinstallprompt`，於導航列顯示紫金風「📲 安裝 App」按鈕，安裝完成觸發 Toast 並自動隱藏。
  - iOS Safari：精準偵測設備環境與獨立模式，若於瀏覽器開啟則提供「📲 加到主畫面」引導彈窗，清楚示範「分享 ⎋ ➔ 加入主畫面 ⊞」步驟。

---

## 4. Google Apps Script 後端中樞與安全防禦

* **Script ID**：[`1fJ_JIB0aET_pLwDOJasv47YzSBn3xk7NhW3h96919NRd2opJpq-VOOmA`](https://script.google.com/home/projects/1fJ_JIB0aET_pLwDOJasv47YzSBn3xk7NhW3h96919NRd2opJpq-VOOmA/edit)
* **Web App 端點**：`https://script.google.com/macros/s/AKfycbxiY6t8K_BmB2oRWhbi7UZCHpN1Blmd1BEH8APe3PW6gXCKX2XcNYHcDZhZfMZtifi4/exec`（部署權限：`ANYONE_ANONYMOUS`，免登入匿名跨域連線；目前版本：`@28`）
* **零暴露 API 金鑰防禦**：全專案 0 硬編碼金鑰。金鑰保存在雲端 `ScriptProperties`，透過試算表上方「🚀 週報自動化控制台」選單互動式寫入。
* **核心後端函式**：
  - `weeklyAutoPublish()`：每週六 09:00 時間驅動排程觸發。呼叫 Gemini API 前先執行 `getSeasonalThemeOverride(targetDate)` 節慶應景偵測，命中固定或浮動節慶窗口時優先覆寫當週主題、自動寫入 `Issues.festival_tag` 並將原訂主題存入順延佇列（`DEFERRED_TOPICS` / `DEFERRED_TOPIC_QUEUE`），同時透過 `getPastFestivalIssues_()` 查詢歷年同 `festival_tag` 已發布期數，於 Prompt 注入**歷年螺旋深化防重複指令**；未命中則維持**防主題疲乏冷卻期（大領域嚴禁連續2~3週重複）**、**真實品牌/地標搭配**與**核心單字 100% 絕對去重**機制；支援跨年期數推算（`26w52` ➔ `27w01`），產出當期教材寫入四大分頁、更新下期預告並寄發導讀信。
  - `getSeasonalThemeOverride(targetDate)`：偵測出刊日是否落在 6 大固定節慶窗口（跨年 12/27～1/3、情人節 2/10～2/16、宋干節 4/10～4/17、泰國母親節 8/8～8/14、泰國父親節 12/1～12/7、聖誕節 12/21～12/26）或 `MOVABLE_FESTIVALS` 浮動節慶（農曆春節 `ตรุษจีน`、水燈節 `ลอยกระทง`，已預留 2027 年設定），回傳對應 `festival_tag` 與文化設定，支援 Web App 端點 `action: "check_seasonal"` 查詢。
  - `updateUpcomingIssue26w52()`：支援試算表選單與 Web App 端點（`action: "update_26w52"`），將 `26w52` 預告主題更新為【跨年新年特輯】並標記 `festival_tag: "new_year"`，同時保留原訂 Jay Fai 主題至順延佇列待後續無節慶週次優先排入。
  - `updateUpcomingIssue26w48()`：支援試算表選單與 Web App 端點（`action: "update_26w48"`），將預告期數替換為全新文創市集主題。
  - `analyzeSingleWord(word)`：支援 `action: "analyze_word"`，具隱形字元淨化與多模型自動備援迴圈（`gemini-3.5-flash-lite` ➔ `gemini-3.8-flash`）。遇 `503`/`429` 延遲 800ms 自動降級切換（遇 `404` 亦自動切換），`400`/`401`/`403` 立即回傳具體原因，全數滿載則包裝為結構化 `SERVER_BUSY` 友善訊息，支援複合詞拆解與外來語/單字根防呆排除。
  - `backfillAnatomyForIssue(issueCode)`：零手動批次自動回填歷史期數之單字拆解與派生詞至 F、G 欄。
* **一對一寄信清單 (MailApp.sendEmail)**：
  - `voyager.martin@gmail.com` ➔ `早安 Martin！`
  - `anniechen0209@gmail.com` ➔ `早安 Annie！`
  - `tienzitw@yahoo.com.tw` ➔ `早安 昌哥！`

---

## 5. 里程碑記錄 (Milestones Summary)

- [x] **v1.0 ~ v2.0**：泰皇紫金雜誌風、34px 沉浸式字級、雙引擎語音播放、文化專題發音。
- [x] **v3.0**：重大架構升級 Sheet-as-a-CMS，建立 `Thai_Weekly_DB` 與動態 `lesson.html` / `index.html`，Git 歷史金鑰淨化。
- [x] **v3.1**：發布 26w44；修復 GViz `&headers=1` 標頭缺陷；解決 HTML5 Audio 降速重置問題；實現語音速率本地記憶。
- [x] **v3.2**：擴充 `Vocab` 7 欄架構，建立複合詞字根拆解與延伸詞機制；實作折疊抽屜與解決泰文折行斷字。
- [x] **v3.3**：全站雙端（首頁與課程頁）上線「即時說文解字 AI 詞典」；首頁歷史歸檔改為精緻條列式清單並切換為「由舊到新」正序排列；廢棄舊版 GitHub Actions 出刊排程；確立 Web-First 演進架構。
- [x] **v3.4**：強化即時說文解字高可用性與輸入防呆（GAS Web App 更新至 `@23`）：後端實作 `503`/`429` 多模型自動備援切換（`gemini-3.5-flash-lite` ➔ `gemini-3.8-flash`）與 `SERVER_BUSY` 友善錯誤包裝；前後端同步實作零寬度隱形字元淨化（NFC 正規化）與泰文字元前置驗證。
- [x] **v3.5**：全專案實裝完整 PWA 獨立 App 支援與離線快取架構；徹底修復預告篇章週數倒退缺陷（更正 Google Sheet 26w46 出刊日為 2026-11-14、預告篇章為 26w47 2026-11-21，並於 GAS 後端實作動態週數與日期自動遞增演算法，根絕範例硬編碼污染）。
- [x] **v3.6**：實作「歷史主題防重護欄」與「核心單字去重黑名單機制」；建立 7 大生活與商務情境輪調矩陣，徹底終結觀光四寶（點餐/交通/住宿/SPA）無限循環；重置 26w48 預告主題為「曼谷文創市集與生活選物挖寶」，GAS Web App 部署至版本 `@25`；首頁 Spotlight、Recent Grid 與歸檔手風琴全數同步至 26w47（共 7 期）。
- [x] **v3.7**：重構出刊 Prompt 之「螺旋式主題深耕準則」：確立「防主題疲乏冷卻期（大領域嚴禁連續 2~3 週重複）」、「真實品牌地標搭配（如 BOOTS日常藥妝、清邁夜市小吃、小七熟食代辦、水上渡輪）」與「核心單字 100% 嚴格去重黑名單」三重機制；GAS Web App 部署至版本 `@27`。
- [x] **v3.8**：新增獨立互動頁 `alphabet.html`（泰語中高低音字母與母音總表）並於 `index.html`、`lesson.html` 導覽列整合入口；收錄 44 子音（中音 9、高音 11、獨立低音 10、雙胞胎低音 14）與 28 母音，內建泰國小學四大聲調記憶口訣橫幅、整句雙引擎 TTS 朗讀與遮蔽自測。
- [x] **v3.9**：強化 `gas/Code.gs` 所有 Gemini Prompt 之泰語羅馬拼音「逐音節強制校驗規範」（音節對齊與中高低音組聲調演算檢核），新增 `fixPhoneticPhuuDooiSaan()` 並原地部署 GAS Web App 至 `@28`，同步修正 `Thai_Weekly_DB` `26w50` 期 `ผู้โดยสาร` 音標錯誤（`phûu-doo-yàan` ➔ `phûu-dooi-sǎan`）。
- [x] **v3.10**：新增 `symbols.html`（泰文標點與特殊符號全圖鑑）與 `time.html`（時間、數字與泰曆換算專頁）；收斂 `index.html` 近期特輯為最新 3 期（第 4 期以後自動歸檔），並新增「泰文實用補充」摺疊抽屜與導覽列收斂入口。
- [x] **v3.11**：於 `gas/Code.gs` 實作「節慶自動應景偵測機制（`getSeasonalThemeOverride` + `MOVABLE_FESTIVALS` 2027 預留欄位）」、「順延主題保留佇列（`DEFERRED_TOPICS`）」與跨年期數推算（`26w52` ➔ `27w01`）；新增 `updateUpcomingIssue26w52()` 將 `26w52` 調整為【跨年新年特輯】並保留原訂 Jay Fai 主題順延至後續無節慶週次。
- [x] **v3.12**：擴充 `Issues` 選填欄位 `festival_tag` 並於 `gas/Code.gs` 實作「歷年同節慶查詢與螺旋深化防重複 Prompt 注入」（`ensureFestivalTagColumn_`、`getPastFestivalIssues_`），同步為 `26w52` 標記 `new_year`；於 `index.html` 底部新增預設收合之「節慶專題典藏」摺疊抽屜，獨立篩選已發布節慶特輯並以由新到舊卡片呈現。

---

## 6. 下階段開發演進展望 (Next Phase Roadmap)

1. **學習歷程本地持久化**：結合 PWA 離線能力，以 `localStorage` 記錄已讀期數徽章與「核心單字收藏本 (Saved Vocab)」，支援完全離線複習。
2. **單元測驗模式增強**：獨立切換遮蔽「泰文字/音標/釋義」；課程底部整合 3 題快速自測，答題紀錄本機快照保存。
3. **多媒體內容延伸**：評估 Sheet 支援短影片（YouTube Shorts）或情境音檔直連。
4. **Web-First 個人化學習與訂閱演進架構 (Personalized Learning Hub)**：
   * **第一階段：前端本機偏好抽屜 (Local Preferences Drawer)**
     - 免登入架構：右上角增設「👤 學習偏好」按鈕（`localStorage` 記憶）。
     - 讀者自訂：暱稱、性別（網頁例句尾音動態切換 `ครับ / ค่ะ`）、興趣標籤（馬拉松、商務、咖啡等）。
     - 課程頁動態載入：`lesson.html` 依據標籤即時掛載「🎯 專屬興趣加強包（3 個單字＋1 實戰句）」，不污染試算表。
   * **第二階段：VIP 訂閱制與雲端 Profile 聯動 (Cloud Sync & Membership)**
     - 試算表增設 `Subscribers` 分頁（`email | nickname | gender | interest_tags | status`）。
     - 郵件提醒按鈕附帶個人識別碼（`lesson.html?issue=YYwWW&uid={user_id}`），一鍵直達載入雲端設定專屬課堂。
