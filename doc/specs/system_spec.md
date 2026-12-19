# PM TaskBoard 系統需求與架構規格書 (System Specification)

> **文件狀態**：待審閱定案（Single Source of Truth）  
> **版本**：v1.2  
> **最後更新**：2026-12-13  
> **修訂重點**：v1.1 調整「短期自辦 (`self`)」為所有未完成項目每日 08:30 全數推播並新增第 6 類「系統日誌 (`system_log`)」；v1.2 於 `Projects` 新增 `background`、`objective`、`scope_and_plan`、`progress` 四欄位，並補齊專案匯入／匯出（JSON / Markdown / CSV / 試算表）與模板三完整專案簡報格式  
> **核定架構**：方案 B（GitHub Pages 獨立前端 PWA ＋ GAS 後端 API & 排程 ＋ Google Sheets ＋ LINE Bot）

---

## 1. 文件資訊與專案總覽

### 1.1 產品定位與目標
`PM TaskBoard` 是一套專為 **單一 PM 個人使用** 設計的跨裝置任務與決策追蹤系統。核心設計哲學為 **「極致低輸入阻力、快速點選優先、結論快照不遺失、不定期進度可回溯、固定主動推播防漏接」**。

### 1.2 使用環境與裝置分工
- **使用對象**：僅限 PM 本人專用（無多人共同編輯或權限分級需求；前端以個人存取密碼 / API Token 進行身分保護）。
- **資料保密前提**：不含公司機密資訊，可存放於個人雲端試算表與透過 LINE 推播摘要。
- **跨裝置交替使用場景**：
  - **iPhone (iOS)**：主攻「通勤或會議中 **3 秒快記／快更狀態**（預選點選鈕＋原生語音輸入）」、「隨時快查交辦與過往結論」、「接收每日 08:30 LINE 推播並一鍵跳轉系統」。
  - **筆電（桌面瀏覽器 & Google Sheets）**：主攻「專案與多筆任務整理」、「撰寫較完整的決策結論」、「一鍵複製整理後文字貼進 Mail / 通訊軟體」，並可隨時直接開啟底層 Google 試算表進行批次資料整理。

### 1.3 系統架構圖

```mermaid
flowchart LR
    User["PM 使用者 (iPhone / 筆電)"]
    Web["GitHub Pages 獨立前端 (React + Vite + PWA + LocalCache)"]
    GAS["GAS Web API (doPost + LockService)"]
    Sheet["Google Sheets 資料庫 (PM_TaskBoard_DB)"]
    Cron["GAS 時間觸發器 (平日 08:30 Asia/Taipei)"]
    LineAPI["LINE Messaging API"]
    LineApp["iPhone LINE 推播訊息 (含直達網頁按鈕)"]

    User <-->|"PWA 操作 / 語音 / 查詢 / 複製"| Web
    Web <-->|"HTTPS POST (text/plain JSON)"| GAS
    GAS <-->|"讀寫與鎖定保護"| Sheet
    Cron -->|"每日掃描未完成自辦、到期催辦與週五思考"| Sheet
    Cron -->|"發送 Flex Message"| LineAPI
    LineAPI -->|"推播通知"| LineApp
    LineApp -.->|"點擊直達網頁"| Web
```

---

## 2. 六大工作類型與核心領域規則 (Domain Rules)

系統將 PM 日常繁雜的 ToDo 收斂為 **6 種明確的工作類型**。除「短期自辦」追求極速完成勾選外，其餘 5 類皆共用同一套 **「不定期 Status 歷史時間軸」** 機制。

### 2.1 六大類型職責與行為總表

| 類型代碼 | 中文名稱 | 核心用途 | 不定期 Status 歷史 | 專屬核心欄位與機制 | 提醒與呈現節奏 |
| :--- | :--- | :--- | :---: | :--- | :--- |
| `self` | **短期自辦** | 需本人花時間處理的 Mail、表單回覆等工作 | ❌ 不使用 | 標題、描述、優先級、系統、到期日；一鍵完成勾選 | **每日 08:30 LINE 推播（所有未完成項目全數推播，依逾期→今日→未來→無期限與優先級排序）** |
| `comm` | **短期溝通 / 專案或系統 Issue** | 跨部門、對主管或組內討論（作法/想法、資源衝突、Priority 調整） | ✅ 累積多次討論進度 | 可掛載於某專案 (`project_id`) **或某系統日誌 (`system_log_id`)** 成為對應之 **Issue**；**唯一一份最新結論快照**（決策點／結論／殘留問題）；**殘留問題一鍵轉入長期思考** | 列入「待決議清單」與「所屬專案 / 系統日誌詳情頁」；若有押日期則到期時一併於推播提醒 |
| `delegated` | **交辦確認** | 派給他人且不會主動回報的工作，需持續催辦 | ✅ 記錄每次催辦日與回覆 | **人員多選**、Due Day；**支援按「人」分組檢視**；提供「一鍵記已催辦」快捷動作 | **每日 08:30 LINE 推播**（已逾期＋今日到期該催名單） |
| `thinking` | **長期思考** | 需長期構思的題目，或由溝通/Issue 轉入的殘留風險 | ✅ 記錄階段性想法 | **獨立分區**；保留來源任務追溯 (`source_task_id`)；PM 判定無風險或無需處理時可直接**刪除**或結案 | **每週五 08:30 隨 LINE 推播固定提醒回顧** |
| `project` | **進行中專案** | 長期執行中的專案主體 | ✅ 不固定週期進度紀錄 | 獨立存在於 `Projects` 表；包含完整專案基本資料（`background`、`objective`、`scope_and_plan`、`progress`）；底下可掛載多個 **專案 Issues** (`comm`)；支援專案內容匯入與匯出（含現況與 Open Issues） | **不固定週期**，於專案專區隨時檢視與更新 Status |
| `system_log` | **系統日誌（長期工作）** | 記錄各系統之異常處理／升級作業回報（無法歸屬進行中專案的系統 Event） | ✅ 不定期回報升級／異常 Event | 獨立存在於 `SystemLogs` 表；支援快捷 Event 標籤（`異常處理` / `升級作業`）；一時查無根因之異常可掛載 **短期溝通 Issue (`comm`)**；一鍵匯出近期 Event 與 Open Issues | **不固定週期**，於「系統日誌」獨立專區隨時更新與檢視 |

### 2.2 核心業務流轉圖

```mermaid
flowchart TD
    Proj["進行中專案 (Projects)"] -->|"不定期紀錄專案進度"| ProjLog["專案 Status 歷史時間軸"]
    Proj -->|"掛載專案 Issue (project_id)"| Comm["短期溝通 / Issue (Tasks: comm)"]
    SysLog["系統日誌 (SystemLogs)"] -->|"不定期回報異常／升級 Event"| SysEventLog["系統日誌 Status 歷史時間軸 (異常處理 / 升級作業)"]
    SysLog -->|"一時查無根因，登記 Issue (system_log_id)"| Comm
    CommStandalone["獨立短期溝通 (無掛載專案或系統日誌)"] --> Comm
    Comm -->|"未決議前多次討論"| CommLog["Status 歷史時間軸 (日期 + 描述)"]
    Comm -->|"更新唯一最新結論快照"| Snapshot["決策點 / 結論 / 殘留問題"]
    Snapshot -->|"一鍵轉入長期工作 (保留來源追溯)"| Think["長期思考獨立分區 (Tasks: thinking)"]
    Think -->|"每週五 08:30 LINE 固定提醒"| Review["PM 定期檢視與補充思考 Status"]
    Review -->|"判定展開執行或已化解"| Done["結案歸檔 (done)"]
    Review -->|"判定無須再關注之殘留風險"| Del["直接刪除 (deleted)"]
```

### 2.3 關鍵業務約束規則
1. **短期溝通 / Issue 的「雙軌紀錄」原則**：
   - 未定案前的多次討論，一律透過 `StatusLogs` 按時間累積（保留每次日期與文字進度）。
   - `decision_point`（決策點）、`conclusion`（結論）、`residual_risk`（殘留問題）在單筆任務上**永遠只維護唯一一份最新內容**，作為日後回查的第一眼真相，不堆疊多版本結論文字。
2. **專案 / 系統日誌 Issue 的雙向能見度**：
   - 任何 `type = 'comm'` 且填寫了 `project_id` 的任務，視為該專案的 **專案 Issue**；填寫了 `system_log_id` 的任務，視為該系統日誌的 **系統 Issue**（實務上建議兩者擇一歸屬）。
   - 無論從「短期溝通清單」、「進行中專案詳情頁」或「系統日誌詳情頁」新增與修改，資料皆為同一筆，狀態與 Status 歷史即時同步。
3. **殘留問題轉入長期思考的防呆與追溯**：
   - 只有當 `residual_risk` 有內容且尚未轉入 (`residual_promoted_task_id` 為空) 時，才顯示「一鍵轉入長期思考」按鈕。
   - 轉入後自動建立一筆 `type = 'thinking'` 任務（標題自動帶入原 Issue 脈絡，描述帶入 `residual_risk` 內容，並繼承原專案、所屬系統日誌、系統、人員與優先級），同時互寫 `source_task_id` 與 `residual_promoted_task_id`，防止重複建立並支援雙向跳轉檢視。
4. **交辦確認按人檢視規則**：
   - 當一筆交辦事項多選了「人員 A、人員 B」時，在「按人分組」視角下，人員 A 與人員 B 的待催清單底下**皆會列出該筆任務**，確保與任一方對帳時不遺漏。
5. **不定期 Status 同步快取規則**：
   - 禁止對 `type = 'self'` 新增 `StatusLogs`（前端隱藏該區塊，後端 API 亦阻擋）。
   - `StatusLogs` 統一服務 `comm`、`delegated`、`thinking`、`project`、`system_log` 五種項目；每次新增或刪除一筆 `StatusLog` 時，後端必須自動重算並更新母表（`Tasks`、`Projects` 或 `SystemLogs`）的 `latest_status` 與 `latest_status_at`，確保列表與一鍵複製無須每次掃描整張歷史表即可秒取最新進度。

---

## 3. 快捷點選主檔與輸入減阻設計 (Zero-Friction UX Spec)

為徹底減少手機打字次數，系統將所有高頻重複欄位抽離為可自訂的快捷選項按鈕（Chips）。

### 3.1 預先設定好的快捷點選項目

| 欄位類別 | 設定表 `category` | 選取模式 | 預設範例 / 設計規範 |
| :--- | :--- | :--- | :--- |
| **人員名單** | `person` | **多選** | 依常用度排序，點選即高亮切換（例如：PM 自訂常用同事、主管名單） |
| **系統名稱** | `system` | **多選** | 依常用度排序，用於標記影響系統，並支援全域交叉檢索 |
| **部門 / 溝通對象** | `department` | **多選** | 如：RD、QA、UI/UX、PMO、主管、維運、業務（可自行增刪） |
| **所屬專案** | 讀取 `Projects` (`active`) | **單選** | 僅顯示進行中專案，一鍵掛載為該專案的 Issue 或相關工作 |
| **所屬系統日誌** | 讀取 `SystemLogs` (`active`) | **單選** | 僅顯示維護中之系統日誌，將異常 Issue 掛載至對應系統日誌（支援「一系統一誌」或「單一事件一誌」模式） |
| **Status Event 標籤** | `StatusLogs.tag` 固定枚舉 | **單選快捷鈕** | `異常處理 (incident)` / `升級作業 (upgrade)` / `已催辦 (chased)` / `會議討論 (meeting)` / `一般進度 (update)` |
| **優先級** | 系統固定枚舉 | **單選三段鈕** | `🔴 高 (high)` / `🟡 中 (medium)` / `🟢 低 (low)`（預設為「中」） |
| **快捷到期日** | 前端動態計算 | **單選快捷鈕** | `今天` / `明天` / `+3天` / `本週五` / `下週一` / `清除` / `自訂日曆` |
| **快捷狀態短語** | `quick_note` | **點擊追加 / 送出** | 如：`已催辦，待回覆`、`進度正常`、`待對方補資料`、`改期確認`、`待主管拍板`、`版本升級完成，持續觀察`、`異常已復原，待查根因` |

> **註**：除了「優先級」、「快捷到期日」與「Status Event 標籤」為系統固定控制項外，其餘 `person`、`system`、`department`、`quick_note` 皆可在「設定頁」自由新增、修改順序與停用（停用後不出現於新增按鈕區，但保留歷史紀錄顯示完整性）。

### 3.2 原生語音輸入設計
- **標準原生輸入框相容**：所有需要輸入文字的欄位（任務標題、補充說明、Status 更新描述、決策點／結論／殘留問題、搜尋框）一律採用標準 `<input>` 與 `<textarea>`，確保 **iPhone iOS 鍵盤內建麥克風聽寫**可隨時無痛使用。
- **一鍵網頁麥克風按鈕（🎤）**：每個主要文字輸入框旁皆配置一顆醒目的 `🎤` 按鈕：
  - 呼叫瀏覽器原生 Web Speech API（`window.SpeechRecognition || window.webkitSpeechRecognition`），預設語系 `zh-TW`，辨識結果即時附加至目前游標或文字末端，方便單手邊講邊記。
  - 若於極少數不支援 Web Speech API 的內嵌瀏覽器（如部分 LINE WebView 環境）開啟時，優雅降級：自動隱藏網頁麥克風鈕或提示「請點擊輸入框並使用 iPhone 鍵盤右下角 🎤 聽寫」。

---

## 4. Google Sheets 資料庫結構設計 (Single Source of Truth Schema)

所有資料皆儲存於 PM 個人 Google Drive 內的同一份試算表 **`PM_TaskBoard_DB`**（共 **6 張核心工作表 + 2 張歸檔表**），便於筆電直接開表瀏覽、篩選與備份。

### 4.1 資料實體關聯圖

```mermaid
erDiagram
    Projects ||--o{ Tasks : "has issues or related tasks"
    Projects ||--o{ StatusLogs : "tracks progress logs"
    SystemLogs ||--o{ Tasks : "has system issues"
    SystemLogs ||--o{ StatusLogs : "tracks incident and upgrade events"
    Tasks ||--o{ StatusLogs : "tracks non-self status logs"
    Tasks ||--o| Tasks : "residual promotes to thinking"
    Options ||--o{ Tasks : "provides preset chips"
    Options ||--o{ Projects : "provides preset chips"
    Options ||--o{ SystemLogs : "provides preset chips"
    Settings {
        string key
        string value
        string description
    }
    Projects {
        string id
        string name
        string status
        string priority
        string systems
        string people
        string departments
        string background
        string objective
        string scope_and_plan
        string progress
        string latest_status
        string latest_status_at
    }
    SystemLogs {
        string id
        string name
        string status
        string priority
        string systems
        string people
        string departments
        string latest_status
        string latest_status_at
    }
    Tasks {
        string id
        string type
        string title
        string status
        string priority
        string due_date
        string project_id
        string system_log_id
        string people
        string departments
        string systems
        string decision_point
        string conclusion
        string residual_risk
        string residual_promoted_task_id
        string source_task_id
        string latest_status
        string latest_status_at
    }
    StatusLogs {
        string id
        string target_type
        string target_id
        string log_date
        string note
        string tag
        string created_at
    }
    Options {
        string id
        string category
        string label
        number sort_order
        boolean active
    }
```

### 4.2 工作表欄位定義

#### 工作表 1：`Projects`（進行中專案）
| 欄位名稱               | 型別            | 範例值                         | 說明                                               |
| :----------------- | :------------ | :-------------------------- | :----------------------------------------------- |
| `id`               | String (UUID) | `prj_01J...`                | 主鍵                                               |
| `name`             | String        | `會員結帳改版專案`                  | 專案名稱                                             |
| `status`           | Enum          | `active`                    | `active`（進行中）\| `on_hold`（暫緩）\| `completed`（已結案） |
| `priority`         | Enum          | `high`                      | `high` \| `medium` \| `low`                      |
| `systems`          | String (CSV)  | `OMS,金流系統`                  | 關聯系統名稱（逗號分隔多選）                                   |
| `people`           | String (CSV)  | `Alex,Bella`                | 主要相關人員（逗號分隔多選）                                   |
| `departments`      | String (CSV)  | `RD,QA`                     | 主要相關部門（逗號分隔多選）                                   |
| `background`       | String        | `既有結帳頁轉換率下滑且異常對帳耗時`          | **專案背景**（為何啟動本專案、現況痛點）                            |
| `objective`        | String        | `提升結帳成功率至 99.5% 並自動化對帳`      | **專案目標**（預期成果與驗收指標）                               |
| `scope_and_plan`   | String        | `Phase 1: 結帳 API 重構 (12月)；Phase 2: 財務自動補帳 (1月)` | **範圍與計畫**（In/Out-of-Scope、階段里程碑）                |
| `progress`         | String        | `65% - Phase 1 完成 UAT，進入壓測階段` | **整體進度摘要**（PM 手動維護之宏觀階段／百分比，供簡報與匯出使用；與 `latest_status` 單次日誌互補） |
| `description`      | String        | `跨年度重點專案`                    | 其他補充備註（選填）                                       |
| `latest_status`    | String        | `完成第一階段 UAT`                | 系統自動快取最新一筆專案 Status                              |
| `latest_status_at` | String (Date) | `2026-12-13`                | 系統自動快取最新專案 Status 日期                             |
| `created_at`       | ISO Timestamp | `2026-12-01T09:00:00+08:00` | 建立時間                                             |
| `updated_at`       | ISO Timestamp | `2026-12-13T14:20:00+08:00` | 最後更新時間                                           |

#### 工作表 2：`SystemLogs`（系統日誌 — 長期工作）
| 欄位名稱 | 型別 | 範例值 | 說明 |
| :--- | :--- | :--- | :--- |
| `id` | String (UUID) | `sys_01J...` | 主鍵 |
| `name` | String | `OMS 訂單系統日誌` | 日誌名稱（可採「一系統一誌」或「單一重大異常／升級一誌」） |
| `status` | Enum | `active` | `active`（維護中）\| `completed`（已結案）\| `archived`（停用） |
| `priority` | Enum | `high` | `high` \| `medium` \| `low` |
| `systems` | String (CSV) | `OMS` | 對應系統名稱（逗號分隔多選） |
| `people` | String (CSV) | `Alex,維運小王` | 相關維運／RD 人員（逗號分隔多選） |
| `departments` | String (CSV) | `維運,RD` | 相關部門（逗號分隔多選） |
| `description` | String | `記錄 OMS 日常異常處理與版本升級作業` | 系統日誌範圍與補充說明 |
| `latest_status` | String | `[升級作業] v2.4.1 版更完成，監控無異常` | 系統自動快取最新一筆異常／升級 Event |
| `latest_status_at` | String (Date) | `2026-12-13` | 系統自動快取最新 Event 日期 |
| `created_at` | ISO Timestamp | `2026-12-01T09:00:00+08:00` | 建立時間 |
| `updated_at` | ISO Timestamp | `2026-12-13T17:30:00+08:00` | 最後更新時間 |

#### 工作表 3：`Tasks`（短期自辦 / 溝通與Issue / 交辦 / 長期思考）
| 欄位名稱 | 型別 | 範例值 | 說明 |
| :--- | :--- | :--- | :--- |
| `id` | String (UUID) | `tsk_01J...` | 主鍵 |
| `type` | Enum | `comm` | `self`（自辦）\| `comm`（溝通/Issue）\| `delegated`（交辦）\| `thinking`（長期思考） |
| `title` | String | `確認退貨 API 逾時重試規格` | 任務標題 |
| `description` | String | `RD 建議 3 次，需與財務對帳` | 任務詳細描述（納入關鍵字搜尋） |
| `status` | Enum | `open` | `open`（進行中）\| `done`（已完成/已決議）\| `deleted`（已軟刪除） |
| `priority` | Enum | `high` | `high` \| `medium` \| `low` |
| `due_date` | String (Date) | `2026-12-15` | 到期日 / 預定催辦日（`YYYY-MM-DD`，可為空） |
| `project_id` | String | `prj_01J...` | 所屬專案 ID（`comm` 填此欄即成為該專案 Issue） |
| `system_log_id` | String | `sys_01J...` | 所屬系統日誌 ID（`comm` 填此欄即成為該系統日誌之 Issue；殘留問題轉 `thinking` 時亦可繼承追溯） |
| `people` | String (CSV) | `Alex,Cindy` | 相關人員 / 交辦對象（逗號分隔多選） |
| `departments` | String (CSV) | `RD,財務` | 溝通部門 / 對象（逗號分隔多選） |
| `systems` | String (CSV) | `OMS,ERP` | 涉及系統名稱（逗號分隔多選） |
| `decision_point` | String | `重試上限次數與對帳時間差` | `[僅 comm]` 決策點（唯一最新快照） |
| `conclusion` | String | `採最多重試 2 次，每日凌晨批次補帳` | `[僅 comm]` 結論（唯一最新快照） |
| `residual_risk` | String | `尖峰促銷時段可能延遲 5 分鐘入帳` | `[僅 comm]` 殘留問題（唯一最新快照） |
| `residual_promoted_task_id` | String | `tsk_01K...` | 若殘留問題已轉入長期思考，記錄目標任務 ID |
| `source_task_id` | String | `tsk_01J...` | `[僅 thinking]` 若由殘留問題轉入，記錄原 Issue ID |
| `latest_status` | String | `12/13 已與 Alex 對過初步規格` | 系統自動快取最新一筆 Status 描述（`self` 留空） |
| `latest_status_at` | String (Date) | `2026-12-13` | 系統自動快取最新一筆 Status 日期 |
| `created_at` | ISO Timestamp | `2026-12-10T10:00:00+08:00` | 建立時間 |
| `updated_at` | ISO Timestamp | `2026-12-13T18:00:00+08:00` | 最後更新時間 |
| `completed_at` | ISO Timestamp | `2026-12-13T18:30:00+08:00` | 完成/決議時間（未結案為空） |

#### 工作表 4：`StatusLogs`（不定期 Status 歷史時間軸）
| 欄位名稱 | 型別 | 範例值 | 說明 |
| :--- | :--- | :--- | :--- |
| `id` | String (UUID) | `log_01J...` | 主鍵 |
| `target_type` | Enum | `system_log` | `task` \| `project` \| `system_log` |
| `target_id` | String | `sys_01J...` | 對應 `Tasks.id`、`Projects.id` 或 `SystemLogs.id` |
| `log_date` | String (Date) | `2026-12-13` | 紀錄日期（`YYYY-MM-DD`，預設今日，可手動回補） |
| `note` | String | `v2.4.1 版更完成，監控交易量正常` | 進度或系統 Event 描述文字 |
| `tag` | Enum | `upgrade` | 選填：`update`（一般進度）\| `chased`（已催辦）\| `meeting`（會議討論）\| `incident`（異常處理）\| `upgrade`（升級作業） |
| `created_at` | ISO Timestamp | `2026-12-13T15:10:00+08:00` | 實際建立時間戳記（供同日多筆排序） |

#### 工作表 5：`Options`（快捷點選主檔）
| 欄位名稱 | 型別 | 範例值 | 說明 |
| :--- | :--- | :--- | :--- |
| `id` | String (UUID) | `opt_01J...` | 主鍵 |
| `category` | Enum | `system` | `person` \| `department` \| `system` \| `quick_note` |
| `label` | String | `OMS` | 顯示與儲存名稱（建議保持唯一，避免更名影響篩選） |
| `sort_order` | Number | `1` | 畫面按鈕排列順序 |
| `active` | Boolean | `TRUE` | `TRUE`（顯示於快捷選擇區）\| `FALSE`（停用隱藏） |

#### 工作表 6：`Settings`（系統推播與行為設定）
| `key` | 預設 `value` | `description` |
| :--- | :--- | :--- |
| `push_enabled` | `TRUE` | 是否啟用 LINE 每日推播 |
| `push_weekdays_only` | `TRUE` | 是否僅於平日（週一～週五）推播 |
| `push_hour` | `8` | 推播小時（24 小時制，Asia/Taipei） |
| `push_minute` | `30` | 推播分鐘 |
| `friday_thinking_reminder` | `TRUE` | 是否於每週五自動附帶長期思考清單提醒 |
| `app_url` | `https://<user>.github.io/TaskBoard/` | 前端網址（供 LINE 推播訊息放入直達按鈕） |
| `last_push_date` | `2026-12-13` | 系統自動寫入最近一次排程推播成功日期，防止同日重複推播 |

#### 工作表 7 & 8：`Archive_Tasks` 與 `Archive_StatusLogs`（歷史歸檔表）
- 欄位結構分別與 `Tasks` 及 `StatusLogs` **完全一致**。
- 當年度進行或任務量累積較多時，可由設定頁觸發「歸檔已結案舊資料」將超過指定天數（預設 180 天）的 `done` / `deleted` 任務與關聯 Logs 搬移至此，確保日常同步維持在極速區間。

### 4.3 機敏資訊儲存安全原則
- 個人存取密碼驗證用之 `API_TOKEN`、LINE Bot 之 `LINE_CHANNEL_ACCESS_TOKEN` 與目標 `LINE_USER_ID` **一律存放於 GAS `PropertiesService.getScriptProperties()`**。
- **絕對禁止**將任何 Token 或秘密寫入 Google Sheets 儲存格或前端 GitHub Pages 程式碼中；前端僅於使用者登入時輸入密碼並暫存於瀏覽器 `localStorage`。

---

## 5. GAS 後端 API 規格與同步策略

### 5.1 通訊協定與鎖定保護
- **Endpoint**：GAS Web App 部署網址（以「我」的身分執行、開放知道網址與 Token 者呼叫）。
- **請求格式**：一律使用 HTTP `POST` 搭配 `Content-Type: text/plain;charset=utf-8`（原因：GAS Web App 不支援瀏覽器 CORS Preflight `OPTIONS` 請求，使用 `text/plain` 可直接進行跨網域簡單請求而不觸發 Preflight）。
- **請求 Body 結構**：
  ```json
  {
    "token": "<使用者輸入的 API_TOKEN>",
    "action": "<Action名稱>",
    "payload": {}
  }
  ```
- **統一回應結構**：
  ```json
  {
    "ok": true,
    "data": {},
    "error": null,
    "serverTime": "2026-12-13T19:50:00+08:00"
  }
  ```
- **並發寫入保護**：所有會修改試算表的工作 Action 一律先取得 `LockService.getScriptLock().waitLock(10000)`，執行完成後於 `finally` 釋放鎖，防止手機與筆電同時操作造成列資料覆寫。

### 5.2 API Action 清單

| Action 名稱 | 類型 | 輸入參數重點 (`payload`) | 業務邏輯與回傳重點 |
| :--- | :--- | :--- | :--- |
| `syncAll` | Read | `{ includeArchived?: boolean }` | 驗證 Token 後，一次回傳 `projects`, `systemLogs`, `tasks` (預設排除 `deleted`), `statusLogs`, `options`, `settings` |
| `upsertTask` | Write | `{ task: Partial<Task> }` | 新增或更新任務（含 `project_id` / `system_log_id`）；自動維護 `id`、`created_at`、`updated_at`、`completed_at`；回傳最新 Task |
| `deleteTask` | Write | `{ id: string, hardDelete?: boolean }` | 預設將 `status` 設為 `deleted`（若為 `thinking` 誤建或廢棄且選擇硬刪除則移除列與對應 Logs） |
| `addStatusLog` | Write | `{ target_type, target_id, log_date, note, tag }` | `target_type` 支援 `'task' \| 'project' \| 'system_log'`；驗證若 `target_type === 'task'` 且任務為 `self` 則回傳錯誤拒絕；寫入 `StatusLogs` 並重算對應母表 (`Tasks` / `Projects` / `SystemLogs`) 之 `latest_status` / `latest_status_at` |
| `deleteStatusLog` | Write | `{ id: string }` | 刪除指定 Log，並將對應母表（`Tasks`、`Projects` 或 `SystemLogs`）之 `latest_status` / `latest_status_at` 重算為剩餘最新一筆（或清空） |
| `promoteResidualToThinking` | Write | `{ source_task_id: string }` | 原子操作：檢查原任務尚未轉出且 `residual_risk` 非空 → 建立新 `thinking` 任務（帶入 `source_task_id`、風險內容，並繼承 `project_id` 與 `system_log_id`）→ 回填原任務 `residual_promoted_task_id` |
| `upsertProject` | Write | `{ project: Partial<Project> }` | 新增或更新進行中專案（支援完整儲存 `background`、`objective`、`scope_and_plan`、`progress`） |
| `importProjects` | Write | `{ projects: Partial<Project>[], mode: 'append' \| 'upsert_by_id' }` | 支援批次匯入專案基本資料（以 `id` 判斷更新或新增），匯入時維持欄位驗證與 `LockService` 鎖定保護 |
| `deleteProject` | Write | `{ id: string }` | 刪除或封存專案（若底下仍有 `comm` Issue，安全解除 `project_id` 關聯或阻擋提示） |
| `upsertSystemLog` | Write | `{ systemLog: Partial<SystemLog> }` | 新增或更新系統日誌主檔 |
| `deleteSystemLog` | Write | `{ id: string }` | 刪除或停用系統日誌（若底下仍有 `comm` Issue，安全解除 `system_log_id` 關聯或阻擋提示） |
| `saveOptions` | Write | `{ options: Option[] }` | 批次更新快捷按鈕主檔（新增、排序、停用） |
| `saveSettings` | Write | `{ settings: Record<string, string> }` | 更新推播與前端 URL 設定 |
| `archiveOldCompleted` | Write | `{ olderThanDays: number }` | 將超過天數的 `done` / `deleted` 任務與其 `StatusLogs` 搬移至 `Archive_*` 工作表 |
| `triggerDailyPushTest` | Action | `{ simulateFriday?: boolean }` | 立即產出推播 Flex Message 並發送至 PM 的 LINE（**不寫入 `last_push_date`**，不影響正式排程） |

### 5.3 前端樂觀更新 (Optimistic UI) 與離線快取策略
1. **秒開體驗**：開啟網頁時立即讀取 `localStorage` 中的快取資料渲染畫面（0ms 等待），同時於背景呼叫 `syncAll` 拉取最新試算表資料並無感刷新。
2. **樂觀更新與寫入佇列**：當使用者點擊完成、記已催辦、新增任務、寫入系統日誌 Event 或更新 Status 時，前端**立即更新畫面與本地快取**，並將 API 請求排入背景非同步佇列送往 GAS。
3. **同步狀態視覺指示**：右上角顯示輕量同步狀態徽章：
   - 🟢 `已同步`
   - 🟡 `同步中...`
   - 🔴 `尚未同步（點此重試）`（若於電梯或地下室斷網，操作會保留於本地重試佇列，恢復網路後點擊或自動重試寫回 Google Sheets）。

---

## 6. LINE Bot 每日排程推播規格

### 6.1 排程觸發規則
- **觸發機制**：GAS Time-driven Trigger，設定為每日早上 `08:00 - 09:00`（程式層搭配 `push_hour=8, push_minute=30`；註：GAS 觸發器使用 `atHour(8).nearMinute(30)` 時，Google 系統會有約 ±15 分鐘的執行浮動）。
- **執行條件檢查**：
  1. 讀取 `Settings.push_enabled` 若非 `TRUE` 則結束。
  2. 判斷台灣時間 (`Asia/Taipei`) 星期幾：若 `push_weekdays_only === TRUE` 且為週六 (`6`) 或週日 (`0`)，直接結束不打擾。
  3. 防重推檢查：若 `Settings.last_push_date === 今日 YYYY-MM-DD`，直接結束。
  4. 推播成功後將今日日期寫入 `Settings.last_push_date`。

### 6.2 推播內容篩選與排序規則
1. **🔴 短期自辦（所有未完成項目全數推播）**：
   - 條件：`type === 'self'` 且 `status === 'open'`（**不限到期日，凡未完成項目每個平日皆推播**，確保自己要花時間處理的事項絕不遺漏）。
   - 排序：`① 已逾期（逾期天數多→少）` → `② 今日到期` → `③ 未來到期日（近→遠）` → `④ 無押到期日`；同區間內依優先級（高 → 中 → 低）排序。
2. **📣 交辦催辦（已逾期 ＋ 今日到期）**：
   - 條件：`type === 'delegated'` 且 `status === 'open'` 且 `due_date !== ''` 且 `due_date <= 今日`。
   - 顯示：對象人名、任務標題、到期/逾期標記、最近一次催辦/Status 日期（若無則顯示「尚未催辦」）。
3. **💬 待決議溝通 / Issue 提醒**：
   - 統計目前所有 `type === 'comm'` 且 `status === 'open'` 的總筆數；若有押 `due_date <= 今日` 者，額外條列顯示。
4. **🧠 長期思考每週回顧（僅週五自動附帶）**：
   - 條件：當日為 **週五** 且 `friday_thinking_reminder === 'TRUE'`。
   - 列出目前 `type === 'thinking'` 且 `status === 'open'` 的全部項目（若為殘留問題轉入，標註 `[殘留風險]`），提醒 PM 今日抽空檢視決定展開或刪除。
5. **無待處理項目時的報平安機制**：
   - 僅當「未完成 `self` 為 0」且「已逾期/今日到期 `delegated` 為 0」且「（非週五，或未完成 `thinking` 為 0）」時，才改發精簡報平安訊息（例如：`☀️ 早安！目前無未完成自辦或今日待催交辦，尚有 X 件待決議溝通進行中。`），讓 PM 確認 Bot 運作正常且今日無待辦急件。

### 6.3 LINE 推播訊息視覺排版範例（含週五版）

> 實際實作採 LINE **Flex Message 卡片**呈現，以下為對應的文字結構示意：

```text
📋 PM TaskBoard 早報｜12/18 (週五)

🔴 短期自辦未完成 (4)
1. [高][逾期2天] 回覆資安稽核表單 (系統: ERP)
2. [中][今日] 回覆 Q1 預算確認信
3. [中][12/22 到期] 填寫年度專案資源申請表 (系統: PMO)
4. [低][無期限] 整理新進同事 On-boarding 文件清單

📣 今日該催辦交辦 (2)
1. [逾期1天] @Alex, Cindy — 補齊退貨 API 規格 (上次紀錄: 12/16 已口頭提醒)
2. [今日] @Bella — 確認測試環境開通時間 (尚未有催辦紀錄)

💬 待決議溝通 / Issue：共 4 件進行中
• [今日] 結帳逾時重試次數定案 (專案: 會員結帳改版)

🧠 週五固定提醒｜長期思考清單 (3)
• [源自殘留風險] 尖峰促銷時段可能延遲 5 分鐘入帳
• 評估明年導入自動化測試流程
• 整理跨部門需求單標準欄位

[ 👉 開啟今日戰情焦點 ]   [ ⚡ 快速新增 / 更新 ]
```

---

## 7. 畫面與操作流程規劃 (UI/UX Architecture)

### 7.1 響應式導覽佈局
- **iPhone (行動版 `< 768px`)**：固定底部 **5 格導覽列**（`今日` / `⚡快點` / `專區` / `🔍搜尋` / `⚙️設定`），單手拇指可觸及全部操作；中央 `⚡快點` 採高對比強調設計，隨時一點即記。
- **筆電 (桌面版 `>= 768px`)**：左側固定側邊欄（含六大專區快捷切換與同步狀態）＋右側寬版雙欄工作區（清單與詳情可並排檢視與編輯）。

### 7.2 五大核心畫面功能定義

#### 畫面 1：今日焦點（查詢戰情首頁）
- **頂部狀態摘要條**：顯示「未完成自辦數」、「逾期數」、「今日到期數」、「待決議 Issue 數」與週五專屬「🧠 週五思考回顧提醒橫幅」。
- **區塊一：🔴 短期自辦（全部未完成：逾期 → 今日 → 未來 → 無期限）**：每張卡片提供一鍵 `✓ 完成`、`+1天 / 下週一` 順延鈕。
- **區塊二：📣 交辦催辦（逾期 → 今日）**：顯示多選對象標籤、上次催辦日期與簡述；卡片內建 `📣 一鍵記已催辦`（彈出快捷短語或立即寫入今日催辦 Log）與 `📋 複製催辦文字`。
- **區塊三：💬 待決議溝通 / Issue**：快速進入補記最新 Status 或寫入結論。
- **區塊四（週五高亮置頂）：🧠 長期思考回顧**：可直接於首頁展開檢視並刪除或結案。

#### 畫面 2：快速更新 / 新增頁（快點＆語音專區）
專為手機 3 秒單手操作設計，提供兩個頂部切換頁籤：
- **頁籤 A：⚡ 快更現有項目的 Status**
  1. 依最近更新或搜尋選擇項目（涵蓋 `交辦`、`溝通 Issue`、`專案`、`系統日誌`、`長期思考`，自動排除 `短期自辦`）。
  2. 點選日期快捷鈕（預設 `今天`）；若選中項目為 `系統日誌`，頂部預設亮顯 `🚨 異常處理` 與 `🔧 升級作業` Event 標籤供一鍵切換。
  3. 點選預先設定的 `快捷狀態短語 Chips`（點一下直接送出或填入框內補充）＋ `🎤 語音輸入` 補充細節。
  4. 若為 `comm`，頁面下方同時提供「更新最新結論快照」快速折疊區。
- **頁籤 B：➕ 快記新事項**
  1. 第一排大按鈕選擇類型：`自辦` / `溝通 Issue` / `交辦` / `長期思考`（亦可快速切換建立「系統日誌」或「專案」）。
  2. 優先級三段鈕：`高` / `中` / `低`。
  3. 標題輸入框 ＋ `🎤 語音輸入` 按鈕。
  4. 依類型動態展開預選 Chips 區：**所屬專案（單選）**、**所屬系統日誌（單選，僅 `comm` 顯示）**、**系統名稱（多選）**、**人員名單（多選）**、**部門對象（多選）**、**快捷到期日**。
  5. 一鍵儲存（樂觀寫入，立即跳轉或清空連記下一筆）。

#### 畫面 3：查詢與歷史檢索中心（全域搜尋）
解決「回頭找尋當初決策結論與歷史紀錄」的核心畫面：
- **多維度即時交叉篩選列**（Chips 皆支援一鍵點選與多選）：
  - **歸屬專案 / 系統日誌**（全部 / 指定專案 / 指定系統日誌 / 未歸屬）
  - **系統名稱**（多選聯集/交集切換，同步命中 `Tasks`、`Projects` 與 `SystemLogs`）
  - **人員**（多選）
  - **部門 / 溝通對象**（多選）
  - **任務類型**（全部 / 自辦 / 溝通Issue / 交辦 / 長期思考 / 專案 / **系統日誌**）
  - **優先級**（高 / 中 / 低）
  - **狀態**（全部 / 僅進行中 / 僅已結案結論庫）
- **關鍵字全文檢索框（含 🎤 語音）**：即時比對 `title` / `name`、`description`、`background`、`objective`、`scope_and_plan`、`progress`、`decision_point`、`conclusion`、`residual_risk` 以及底層所有 `StatusLogs.note`。
- **搜尋結果呈現**：高亮顯示命中關鍵字所在的欄位（例如標示 `命中於結論` 或 `命中於 12/05 Status 紀錄`），可直接點擊展開完整決策卡片與一鍵複製。

#### 畫面 4：六大專區清單視角
透過頂部子頁籤切換各類型專屬管理視角：
1. **短期自辦**：極簡清單，分組為「已逾期 / 今日 / 未來 / 無期限 / 最近已完成」。
2. **溝通 / Issue**：分「待決議」與「已決議結論庫」雙頁籤；卡片詳情包含：
   - 所屬來源徽章（專案名稱或系統日誌名稱，可點擊跳轉）
   - **唯一結論快照卡**（決策點 / 結論 / 殘留問題）
   - 若殘留問題有內容，顯示 **`🧠 一鍵轉入長期思考`** 按鈕（已轉過則顯示連結徽章可跳轉過去）
   - **不定期 Status 歷史時間軸**（由新到舊條列日期與描述，可新增/刪除紀錄）
   - **`📋 一鍵複製結論摘要`** 按鈕
3. **交辦確認**：提供頂部視角切換：
   - **依到期日檢視**（逾期 / 今日 / 未來）
   - **👥 按「人」分組檢視**：列出所有負責人員與每人身上的待催辦件數，點開某位同事即可檢視他所有未結案交辦、記錄本次催辦結果，並點擊 **`📋 一鍵複製該員待催清單`**。
4. **進行中專案**：
   - 專案卡片顯示 `Progress` 整體進度摘要、最新專案 Status、系統與人員標籤、底下 Open Issues 數量。
   - 點進專案詳情頁與編輯表單可看到並維護：**專案基本資料四大核心區塊（`Background`、`Objective`、`Scope & Plan`、`Progress`，全數支援 `🎤 語音輸入`）**、**專案自己的不定期 Status 時間軸**、**底下掛載的所有 Issues 列表**（含一鍵於該專案下直接新增 Issue）。
   - 專案匯出與匯入支援：提供 **`📤 匯出專案`**（一鍵複製完整純文字／下載 Markdown 或 JSON，完整帶出基本資料與 Open Issues）與 **`📥 匯入專案`**（上傳 JSON / CSV 預覽確認後批次匯入，或直接於 Google Sheets `Projects` 分頁批次貼上同步）。
5. **系統日誌（長期工作獨立分類）**：
   - 列表呈現系統日誌卡片（系統標籤、最新異常／升級 Event 日期與標籤摘要、Open Issues 數量）。
   - 點進系統日誌詳情頁可看到：**系統日誌基本資訊與操作**、**不定期異常處理／升級作業 Status 時間軸**（支援快速篩選「全部 / 🚨 異常處理 / 🔧 升級作業」與帶標籤新增紀錄）、**底下掛載的所有 Issues 列表**（當異常一時找不到問題根因時，可直接點擊「➕ 登記系統 Issue」建立 `comm` 任務並同步進入短期溝通清單），以及 **`📋 一鍵複製系統日誌摘要`**。
6. **長期思考（獨立分區）**：
   - 清楚區分「源自殘留問題（附原 Issue 跳轉連結）」與「自行新增思考題」。
   - 支援不定期記錄思考 Status、一鍵「展開為進行中處理/結案 (`done`)」或「確認無風險直接刪除 (`deleted`)」。

#### 畫面 5：快捷主檔與推播設定頁
- **快捷按鈕管理**：新增、拖曳/按鈕調整順序、停用 `人員`、`系統名稱`、`部門/對象`、`快捷狀態短語`。
- **LINE 推播設定與測試**：設定推播開關、僅平日、時間（預設 08:30）、週五長期思考提醒開關；提供「📲 立即發送測試推播」與「📅 模擬週五測試推播」按鈕。
- **資料維護與連線設定**：設定 GAS Web App 網址與個人密碼；一鍵執行「年度歸檔舊結案資料」；支援**專案匯入（JSON / CSV）與專案及全資料匯出（JSON / CSV / Markdown）**。

---

## 8. 一鍵複製文字模板規格 (Copy-to-Clipboard Templates)

系統於各卡片與清單頁提供一鍵複製按鈕（呼叫瀏覽器 `navigator.clipboard.writeText`，並附 Toast 提示「已複製到剪貼簿」），直接產出可直接貼入 Email、LINE 或 Teams 的乾淨純文字。

### 8.1 模板一：溝通 / Issue 結論摘要模板
```text
【溝通結論】確認退貨 API 逾時重試規格
• 所屬專案：會員結帳改版專案
• 涉及系統：OMS、ERP
• 溝通對象：RD、財務（Alex、Cindy）
• 優先級：高
• 最近更新：2026-12-13
--------------------------------
[決策點] 重試上限次數與對帳時間差
[結論] 採最多重試 2 次，每日凌晨批次補帳
[殘留問題] 尖峰促銷時段可能延遲 5 分鐘入帳（已轉入長期追蹤）
```
*(若掛載於系統日誌則顯示 `• 所屬系統日誌：<名稱>`；若 `所屬專案`、`所屬系統日誌` 或 `殘留問題` 為空時，自動省略或顯示「無」，維持版面俐落)*

### 8.2 模板二：單一對象交辦催辦清單模板
```text
Hi Alex，麻煩協助確認以下交辦事項目前的最新進度，謝謝：

1. 補齊退貨 API 規格（系統：OMS｜原訂 Due：12/15，已逾期 1 天）
   - 上次進度 (12/14)：已口頭提醒，待補異常碼定義
2. 提供壓測環境帳號清單（系統：金流系統｜Due：12/18 今日到期）
   - 尚未有進度紀錄
```

### 8.3 模板三：進行中專案進度與 Open Issues 摘要模板
```text
【專案進度】會員結帳改版專案（系統：OMS、金流系統｜優先級：高）
• 相關人員／部門：Alex、Bella（RD、QA）
• Background：既有結帳頁轉換率下滑且異常對帳耗時
• Objective：提升結帳成功率至 99.5% 並自動化對帳
• Scope & Plan：Phase 1 結帳 API 重構 (12月)；Phase 2 財務自動補帳 (1月)
• Progress：65% - Phase 1 完成 UAT，進入壓測階段
• 最新狀態紀錄 (2026-12-13)：完成第一階段 UAT，剩餘異常單收斂中

【待決議 Issues (2)】
1. [高] 確認退貨 API 逾時重試規格（對象：RD、財務）
   - 最新進度 (12/13)：已與 Alex 對過初步規格，待財務確認日切點
2. [中] 第三方金流手續費報表欄位對齊（對象：財務）
   - 最新進度 (12/11)：等待對方提供新版 Excel 範例
```
*(若尚未填寫的欄位如 `Background` 或 `Objective` 為空時，於匯出／複製時自動略過，維持輸出整潔)*

### 8.4 模板四：系統日誌（異常／升級回報與 Open Issues）摘要模板
```text
【系統日誌】OMS 訂單系統日誌（系統：OMS）
• 近期 Event 紀錄：
  - 2026-12-13 [升級作業] v2.4.1 版更完成，監控交易量正常
  - 2026-12-10 [異常處理] 結帳尖峰 DB 連線逾時，已重啟連線池並先恢復服務

【追蹤中 Issues (1)】
1. [高] 追查尖峰 DB 連線池偶發佔滿根因（對象：RD、維運）
   - 最新進度 (12/12)：已開啟慢查詢日誌，待下次壓測數據交叉比對
```

---

## 9. 技術選型與後續實作概覽 (Implementation Overview)

### 9.1 技術棧
- **前端應用**：`React 18` + `TypeScript` + `Vite` + `Tailwind CSS`（響應式設計＋PWA `manifest.json` 與 iOS Web App Meta 標籤，支援加至 iPhone 主畫面全螢幕開啟）。
- **前端測試**：`Vitest` + `React Testing Library`（驗證領域邏輯、篩選引擎、一鍵複製格式化、樂觀同步佇列與關鍵 UI 互動）。
- **前端託管**：`GitHub Pages`（透過 GitHub Actions 自動建置發布，完全免費且獨立無 iframe 限制）。
- **後端與排程**：`Google Apps Script (V8 Runtime)`。核心業務邏輯（API Router、推播資料篩選、Flex Message 產生器、歸檔邏輯）將於本機以 TypeScript / JavaScript 模組化撰寫並以 `Vitest` 進行完整單元測試，再打包/輸出為乾淨可複製貼上（或支援 `clasp` 推送）的 GAS 腳本。
- **資料儲存**：`Google Sheets`（`PM_TaskBoard_DB`）。
- **通知管道**：`LINE Messaging API`（個人 Messaging API Channel 免費 Push 額度）。

### 9.2 開發與交付流程（待您確認本規格書後啟動）
1. **Plan 階段**：產出詳細實作計畫 `doc/plans/implementation_plan.md`（檔案結構、型別定義、測試案例清單）。
2. **Spec / Test 階段 (TDD First)**：先撰寫資料篩選、Status 時間軸重算、殘留問題轉長期思考、一鍵複製模板、LINE 推播組裝與前端互動之單元測試。
3. **Code 階段**：實作前端與 GAS 後端程式並跑通全部測試與建置。
4. **交付操作手冊 (`doc/manuals/`)**：提供圖文步驟清楚的 **《5 分鐘個人部署啟用 SOP》**（建立 Google Sheets、貼上 GAS 並設定觸發器、申請 LINE Developers Channel 取得 Token 與 UserID、開啟 GitHub Pages 網址並加到 iPhone 主畫面）。
