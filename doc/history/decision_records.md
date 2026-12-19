# 架構決策紀錄 (Architecture Decision Records)

本文件記錄 `PM TaskBoard` 專案在規劃階段定案之核心架構與資料模型決策，作為後續實作與維護之依據。

---

## ADR-001：採用「GitHub Pages 獨立前端 ＋ GAS API ＋ Google Sheets ＋ LINE Bot」混合架構（方案 B）

- **狀態**：已核定 (Accepted)
- **決策日期**：2026-12-13

### 背景與脈絡
使用者為單一 PM，需求具備以下特徵：
1. 無機密性限制，資料需在 **iPhone** 與 **筆電** 間即時同步。
2. 筆電上需要能夠直接整理大量資料；手機上則強調極致快速點選、**原生語音輸入**、**一鍵複製整理文字**，以及**每日平日早上 08:30 主動推播提醒**。
3. 期望免維護伺服器、零月費且不會因短期未連線而休眠。

### 考慮過的替代方案
1. **方案 A（純 GAS `HtmlService` 全包）**：
   - *優點*：只需一個 Google 帳號即可部署。
   - *缺點*：GAS 網頁強制包覆多層 `iframe` 並於頂部插入 Google 警告橫幅，大幅壓縮 iPhone 螢幕空間；在 iOS Safari 下，Web Speech API 語音輸入與 `navigator.clipboard` 一鍵複製容易受限於 iframe 權限；若採 Google 帳號驗證，從 LINE 推播連結點擊開啟時容易卡在重複登入頁。
2. **方案 C（Vercel ＋ 雲端 SQL 資料庫如 Supabase / D1）**：
   - *優點*：讀寫毫秒級延遲。
   - *缺點*：失去直接開啟 Google Sheets 批次整理資料的直覺優勢；部分免費資料庫方案存在休眠機制或需額外維護匯出功能。

### 決策與影響
採用 **方案 B（GitHub Pages 獨立靜態前端 ＋ GAS Web API & 排程 ＋ Google Sheets ＋ LINE Messaging API）**：
- 前端完全脫離 GAS `iframe`，在 iPhone 上支援加入主畫面 PWA 全螢幕操作、原生語音輸入與一鍵複製 100% 順暢，並以個人 `API_TOKEN` 取代繁瑣 Google OAuth 登入。
- 資料 100% 留存於使用者自己的 Google Sheets，筆電隨時可直接編輯與備份；GAS 免費時間觸發器原生負責 LINE 推播，零主機維運成本。
- 針對 Google Sheets 讀寫約 1.5~3 秒的物理延遲，前端透過 `localStorage` 快取與 **樂觀更新 (Optimistic UI)＋背景佇列** 消除體感等待。

---

## ADR-002：統一 `StatusLogs` 時間軸設計與母表最新進度快取

- **狀態**：已核定 (Accepted)
- **決策日期**：2026-12-13

### 背景與脈絡
PM 工作包含六大類型：`短期自辦`、`短期溝通/Issue`、`交辦確認`、`長期思考`、`進行中專案`、`系統日誌`。其中「短期自辦」只需快速完成勾選；其餘五類皆有**不定期更新 Status 並回溯過往更新日期與描述**的需求。

### 決策與影響
1. **共用單一明細表**：除 `self`（短期自辦）外，其餘 5 類一律共用同一張 `StatusLogs` 工作表（以 `target_type` 區分 `task`、`project` 或 `system_log`，以 `target_id` 關聯主鍵）。前後端皆明確阻擋對 `self` 寫入 `StatusLogs`，維持資料語意純淨。
2. **母表冗余快取欄位**：於 `Tasks`、`Projects` 與 `SystemLogs` 主表維護 `latest_status` 與 `latest_status_at` 欄位；每次新增或刪除 `StatusLog` 時由後端同步重算。這讓列表頁、一鍵複製模板與每日 LINE 推播無須反覆聚合大量歷史列即可直接取得最新進度、催辦日期或系統 Event。

---

## ADR-003：溝通 / Issue 採「過程累積 ＋ 唯一最新結論快照」與「殘留問題單向轉長期思考」

- **狀態**：已核定 (Accepted)
- **決策日期**：2026-12-13

### 背景與脈絡
跨部門、主管或組內 Issue 常需跨越多天與多次會議才定案；但結案後 PM 回頭查詢時，最需要快速看到的是一份乾淨明確的最終「決策點 / 結論 / 殘留問題」，而不是在長篇會議紀錄中大海撈針。此外，殘留問題代表「大家同意暫不處理的已知風險」，實務上會轉為 PM 個人的長期思考題。

### 決策與影響
1. **過程與結論分離**：未決議前的多次往返討論，全部寫入 `StatusLogs` 形成時間軸；`Tasks` 表上的 `decision_point`、`conclusion`、`residual_risk` 三欄位只保存**唯一一份最新快照**，確保日後的關鍵字檢索與一鍵複製精準聚焦。
2. **殘留問題雙向追溯流轉**：提供 `promoteResidualToThinking` 操作，將 `comm` 任務的 `residual_risk` 一鍵建立為獨立分區下的 `thinking` 任務，並以 `source_task_id` 與 `residual_promoted_task_id` 互為綁定，防止重複轉入且方便日後回溯原溝通脈絡；長期思考分區之項目於每週五隨 LINE 推播提醒檢視，可由 PM 自行決定結案或直接刪除。

---

## ADR-004：GAS API 採 `POST` ＋ `text/plain` 協定與 `LockService` 並發保護

- **狀態**：已核定 (Accepted)
- **決策日期**：2026-12-13

### 背景與脈絡
GitHub Pages（`https://<user>.github.io`）與 Google Apps Script Web App（`https://script.google.com`）屬於跨網域存取。GAS `doPost(e)` 平台本身不回應瀏覽器送出的 CORS `OPTIONS` Preflight 請求；若前端使用 `application/json` 標頭，瀏覽器會先送出 `OPTIONS` 而導致連線失敗。同時，PM 會在手機與筆電交替操作，可能產生接近時間點的併發寫入。

### 決策與影響
1. **CORS 簡單請求設計**：所有前端呼叫 GAS 的請求一律使用 `POST` 方法搭配 `Content-Type: text/plain;charset=utf-8`，Body 內攜帶 JSON 字串與個人 `token`，完全避開瀏覽器 CORS Preflight，同時保留 `POST` 的語意與足夠的傳輸容量。
2. **全域腳本鎖保護**：所有寫入型 GAS Action（如 `upsertTask`、`addStatusLog`、`promoteResidualToThinking`、`archiveOldCompleted`）於操作試算表前皆須先取得 `LockService.getScriptLock().waitLock(10000)`，並在 `finally` 區塊釋放，確保多裝置交替操作時資料列不會互相覆蓋或錯位。

---

## ADR-005：新增獨立「系統日誌 (`SystemLogs`)」長期分類，以及「短期自辦 (`self`) 未完成每日全數推播」規則

- **狀態**：已核定 (Accepted)
- **決策日期**：2026-12-13

### 背景與脈絡
PM 實務中存在兩項關鍵補強需求：
1. **系統維運與異常／升級事件追蹤**：系統的日常異常處理與版本升級回報屬於長期維運紀錄，性質上無法歸類至具明確起迄目標的「進行中專案 (`Projects`)」；且當異常一時查無根因時，需要比照專案掛載為「短期溝通 / Issue」進行追蹤。
2. **短期自辦不漏接保證**：`self` 類多為需 PM 本人花時間處理的 Mail 或表單回覆，若僅於到期日當天才推播提醒，極易錯過提前安排處理時段，或遺漏無明確到期日的待辦工作。

### 決策與影響
1. **獨立 `SystemLogs` 資料表與專區**：將系統日誌獨立建置為 Google Sheets 中的 `SystemLogs` 分頁（不與 `Projects` 混用，維持語意隔離與試算表獨立整理便利性），共用 `StatusLogs`（新增 `target_type = 'system_log'` 與 `incident` 異常處理 / `upgrade` 升級作業兩項快捷標籤），並於 `Tasks` 表增加 `system_log_id` 欄位，讓系統異常可直接掛載為跨部門 `comm` Issue 與同步於短期溝通清單追蹤。
2. **`self` 未完成項目每日全數推播**：調整每日平日 08:30 LINE 推播邏輯，改為篩選所有 `type === 'self' && status === 'open'` 之未完成任務（不限是否押到期日），依「已逾期 → 今日到期 → 未來到期 → 無期限」與優先級排序全數推播，徹底確保個人待辦不漏接。
