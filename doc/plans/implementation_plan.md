# PM TaskBoard 實作計畫 (Implementation Plan)

> **對應規格書**：[system_spec.md](file:///c:/Users/Ivyyc/Documents/P5_Task/TaskBoard/doc/specs/system_spec.md)（v1.2）  
> **架構決策**：[decision_records.md](file:///c:/Users/Ivyyc/Documents/P5_Task/TaskBoard/doc/history/decision_records.md)（ADR-001 ~ ADR-005）  
> **開發協定**：嚴格遵守 P-S-C（Plan → Spec/Test First → Code）開發流程

---

## 1. 專案目錄結構與影響檔案清單

```text
TaskBoard/
├── .github/
│   └── workflows/
│       └── deploy.yml                  # GitHub Pages 自動測試、建置與部署流程
├── doc/
│   ├── specs/
│   │   └── system_spec.md              # 單一真實來源規格書 (v1.2)
│   ├── plans/
│   │   └── implementation_plan.md      # 本實作計畫文件
│   ├── manuals/
│   │   └── deployment_sop.md           # 5 分鐘個人部署啟用 SOP
│   └── history/
│       ├── decision_records.md         # 架構決策紀錄
│       ├── dev_logs.md                 # 開發日誌
│       └── milestones.md               # 里程碑紀錄
├── gas/
│   ├── Code.gs                         # 完整獨立 Google Apps Script (V8 Runtime，含建表、API、LINE 推播)
│   └── appsscript.json                 # GAS 時區 (Asia/Taipei) 與執行時期設定
├── public/
│   ├── manifest.json                   # PWA 桌面應用程式清單
│   └── icon.svg                        # PWA 向量圖示
├── src/
│   ├── types/
│   │   └── models.ts                   # 完整領域模型、GAS API 與設定型別定義
│   ├── domain/
│   │   ├── dateUtils.ts                # 台北時區日期計算、逾期天數、快捷到期日預設
│   │   ├── statusLogs.ts               # self 禁止檢核、StatusLogs 排序與母表快取重算
│   │   ├── residualFlow.ts             # 溝通殘留問題原子轉入長期思考邏輯
│   │   ├── searchEngine.ts             # 多維度交叉篩選、全文檢索命中欄位標記、交辦按人分組
│   │   ├── copyTemplates.ts            # 四組一鍵複製純文字模板格式化器
│   │   ├── projectImportExport.ts      # 專案 JSON / CSV / Markdown 匯出與預覽合併匯入
│   │   ├── linePushBuilder.ts          # 平日 08:30 LINE 推播篩選排序與 Flex Message 組裝
│   │   └── seedData.ts                 # 預設快捷選項、Settings 與 Demo 試用範例資料
│   ├── services/
│   │   ├── gasApiClient.ts             # POST text/plain GAS 呼叫封裝（15 個 Action）
│   │   ├── clipboard.ts                # Clipboard API ＋ 跨瀏覽器降級複製
│   │   └── syncStore.ts                # localStorage 秒開快取、樂觀更新與斷網重試佇列
│   ├── hooks/
│   │   ├── useTaskBoard.tsx            # 全域 React Context 與樂觀狀態操作介面
│   │   └── useVoiceInput.ts            # 原生 Web Speech API (zh-TW) 語音輸入 Hook
│   ├── components/
│   │   ├── common/
│   │   │   ├── VoiceInput.tsx          # 原生輸入框/多行框 ＋ 🎤 語音聽寫按鈕
│   │   │   ├── ChipSelector.tsx        # 觸控友善預選單選/多選 Chips 元件
│   │   │   ├── QuickDatePicker.tsx     # 今天/明天/+3天/本週五/下週一快捷日期選擇器
│   │   │   ├── PrioritySelector.tsx    # 高/中/低 三段快捷鈕
│   │   │   ├── StatusTimeline.tsx      # 統一不定期 Status 歷史時間軸（含異常/升級/催辦標籤與快捷短語）
│   │   │   ├── CopyButton.tsx          # 一鍵複製按鈕
│   │   │   ├── SyncBadge.tsx           # 同步狀態指示燈（已同步/同步中/未同步重試）
│   │   │   └── Modal.tsx               # 行動版 Bottom Sheet / 桌面版置中視窗
│   │   ├── panels/
│   │   │   ├── TaskDetailModal.tsx     # 任務詳情（含溝通唯一結論卡、一鍵轉長期思考、Status 時間軸）
│   │   │   ├── ProjectDetailModal.tsx  # 專案詳情（4 大欄位編輯、時間軸、Issues、一鍵匯出/複製）
│   │   │   ├── ProjectImportModal.tsx  # 專案 JSON/CSV 匯入預覽與 append/upsert_by_id 合併視窗
│   │   │   └── SystemLogDetailModal.tsx# 系統日誌詳情（異常/升級時間軸篩選、登記 Issue、模板四複製）
│   │   └── views/
│   │       ├── TodayFocusView.tsx      # 畫面 1：今日焦點戰情首頁
│   │       ├── QuickActionView.tsx     # 畫面 2：快更 Status ＋ 快記新事項
│   │       ├── GlobalSearchView.tsx    # 畫面 3：多維交叉篩選與全文檢索中心
│   │       ├── CategoryHubView.tsx     # 畫面 4：六大專區（自辦/溝通/交辦按人分組/專案/系統日誌/長期思考）
│   │       └── SettingsView.tsx        # 畫面 5：快捷主檔維護、LINE 推播測試、歸檔與連線設定
│   ├── AppShell.tsx                    # Hash 導覽、iPhone 底部 5 格列、筆電側邊欄、Onboarding
│   ├── App.tsx                         # 應用根組件
│   ├── main.tsx                        # React 掛載入口
│   └── index.css                       # Tailwind CSS 與安全區間樣式
├── tests/
│   ├── setup.ts                        # Testing Library DOM 擴充設定
│   ├── domain/
│   │   ├── dateUtils.test.ts
│   │   ├── statusLogs.test.ts
│   │   ├── residualFlow.test.ts
│   │   ├── searchEngine.test.ts
│   │   ├── copyTemplates.test.ts
│   │   ├── projectImportExport.test.ts
│   │   └── linePushBuilder.test.ts
│   ├── gas/
│   │   └── gasCore.test.ts             # 使用 node:vm 載入 gas/Code.gs ＋ 完整 GAS Mock
│   └── ui/
│       ├── syncStore.test.ts
│       └── appFlows.test.tsx
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts
├── vitest.config.ts
├── tailwind.config.ts
└── postcss.config.js
```

---

## 2. Google Sheets 工作表與 15 個 GAS API Actions 對照表

### 2.1 八張工作表（6 主表 ＋ 2 歸檔表）
1. **`Projects`**：`id`, `name`, `status`, `priority`, `systems`, `people`, `departments`, `background`, `objective`, `scope_and_plan`, `progress`, `description`, `latest_status`, `latest_status_at`, `created_at`, `updated_at`
2. **`SystemLogs`**：`id`, `name`, `status`, `priority`, `systems`, `people`, `departments`, `description`, `latest_status`, `latest_status_at`, `created_at`, `updated_at`
3. **`Tasks`**：`id`, `type`, `title`, `description`, `status`, `priority`, `due_date`, `project_id`, `system_log_id`, `people`, `departments`, `systems`, `decision_point`, `conclusion`, `residual_risk`, `residual_promoted_task_id`, `source_task_id`, `latest_status`, `latest_status_at`, `created_at`, `updated_at`, `completed_at`
4. **`StatusLogs`**：`id`, `target_type`, `target_id`, `log_date`, `note`, `tag`, `created_at`
5. **`Options`**：`id`, `category`, `label`, `sort_order`, `active`
6. **`Settings`**：`key`, `value`, `description`
7. **`Archive_Tasks`**：結構同 `Tasks`
8. **`Archive_StatusLogs`**：結構同 `StatusLogs`

### 2.2 15 個 API Actions 清單
| # | Action | 鎖定 | 操作對象與核心行為 |
| :---: | :--- | :---: | :--- |
| 1 | `syncAll` | 唯讀 | 回傳 `projects`, `systemLogs`, `tasks` (預設排除 `deleted`), `statusLogs`, `options`, `settings` |
| 2 | `upsertTask` | 寫入鎖 | 新增/更新 `Tasks`；自動處理 `created_at`/`updated_at`/`completed_at` |
| 3 | `deleteTask` | 寫入鎖 | 軟刪除 (`status = 'deleted'`) 或硬刪除列與關聯 `StatusLogs` |
| 4 | `addStatusLog` | 寫入鎖 | 阻擋 `self` 任務；新增 Log 並重算對應母表 (`Tasks`/`Projects`/`SystemLogs`) `latest_status` 與 `latest_status_at` |
| 5 | `deleteStatusLog` | 寫入鎖 | 刪除 Log 並同步重算對應母表 `latest_status` 與 `latest_status_at` |
| 6 | `promoteResidualToThinking` | 寫入鎖 | 原子檢查原 `comm` 任務 `residual_risk` 非空且未轉出 → 新增 `thinking` 任務繼承來源資訊並雙向綁定 ID |
| 7 | `upsertProject` | 寫入鎖 | 新增/更新 `Projects`（完整保存 `background`、`objective`、`scope_and_plan`、`progress`） |
| 8 | `importProjects` | 寫入鎖 | 批次匯入專案，支援 `append`（產生新 ID）與 `upsert_by_id`（依 ID 覆蓋更新或新增） |
| 9 | `deleteProject` | 寫入鎖 | 刪除專案並安全解除底下 `comm` Issue 的 `project_id` 關聯 |
| 10 | `upsertSystemLog` | 寫入鎖 | 新增/更新 `SystemLogs` |
| 11 | `deleteSystemLog` | 寫入鎖 | 刪除系統日誌並安全解除底下 `comm` Issue 的 `system_log_id` 關聯 |
| 12 | `saveOptions` | 寫入鎖 | 批次覆寫或更新 `Options` 主檔（`person`/`department`/`system`/`quick_note`） |
| 13 | `saveSettings` | 寫入鎖 | 更新 `Settings` 鍵值對 |
| 14 | `archiveOldCompleted` | 寫入鎖 | 將超過 `olderThanDays` 之 `done`/`deleted` 任務與對應 `StatusLogs` 搬移至 `Archive_*` |
| 15 | `triggerDailyPushTest` | 唯讀 | 立即發送 LINE 測試推播（支援 `simulateFriday`），**不寫入 `last_push_date`** |

---

## 3. 核心邏輯虛擬碼 (Pseudocode)

### 3.1 `StatusLogs` 驗證與母表快取重算
```text
FUNCTION canAttachStatusLog(targetType, taskType):
  IF targetType == 'task' AND taskType == 'self':
    RETURN false
  RETURN true

FUNCTION recomputeLatestStatus(allLogs, targetType, targetId):
  matching = FILTER allLogs WHERE log.target_type == targetType AND log.target_id == targetId
  IF matching IS EMPTY:
    RETURN { latest_status: '', latest_status_at: '' }
  SORT matching BY log.log_date DESC, log.created_at DESC
  newest = matching[0]
  tagLabel = MAP tag ('incident' -> '[異常處理] ', 'upgrade' -> '[升級作業] ', 'chased' -> '[已催辦] ', 'meeting' -> '[會議討論] ', else -> '')
  RETURN {
    latest_status: tagLabel + newest.note,
    latest_status_at: newest.log_date
  }
```

### 3.2 `promoteResidualToThinking` 原子雙向綁定
```text
FUNCTION promoteResidualToThinking(sourceTask, nowIso, newTaskId):
  IF sourceTask.type != 'comm': THROW "僅溝通/Issue 項目可轉入長期思考"
  IF TRIM(sourceTask.residual_risk) == '': THROW "殘留問題內容為空"
  IF TRIM(sourceTask.residual_promoted_task_id) != '': THROW "此殘留問題已轉入長期思考"

  newThinking = {
    id: newTaskId,
    type: 'thinking',
    title: "[殘留風險] " + sourceTask.title,
    description: sourceTask.residual_risk,
    status: 'open',
    priority: sourceTask.priority,
    due_date: '',
    project_id: sourceTask.project_id,
    system_log_id: sourceTask.system_log_id,
    people: [...sourceTask.people],
    departments: [...sourceTask.departments],
    systems: [...sourceTask.systems],
    source_task_id: sourceTask.id,
    created_at: nowIso,
    updated_at: nowIso
  }
  updatedSource = { ...sourceTask, residual_promoted_task_id: newTaskId, updated_at: nowIso }
  RETURN { newThinking, updatedSource }
```

### 3.3 每日 08:30 LINE 推播篩選與排序
```text
FUNCTION buildDailyDigest(tasks, projects, systemLogs, settings, todayStr, isFriday):
  // 1. 短期自辦：所有未完成 (open) 全數推播
  openSelf = FILTER tasks WHERE type == 'self' AND status == 'open'
  SORT openSelf BY:
    bucketRank(due_date, todayStr):
      0 if due_date != '' AND due_date < todayStr   // 已逾期（逾期天數多者優先: due_date ASC）
      1 if due_date == todayStr                      // 今日到期
      2 if due_date != '' AND due_date > todayStr    // 未來到期（due_date ASC）
      3 if due_date == ''                            // 無期限
    THEN due_date ASC (if non-empty)
    THEN priorityRank (high=0, medium=1, low=2)
    THEN updated_at DESC

  // 2. 交辦催辦：已逾期 + 今日到期
  dueDelegated = FILTER tasks WHERE type == 'delegated' AND status == 'open' AND due_date != '' AND due_date <= todayStr
  SORT dueDelegated BY due_date ASC, priorityRank ASC

  // 3. 待決議溝通/Issue
  openComm = FILTER tasks WHERE type == 'comm' AND status == 'open'
  dueComm = FILTER openComm WHERE due_date != '' AND due_date <= todayStr

  // 4. 週五固定附帶長期思考
  includeThinking = isFriday AND settings.friday_thinking_reminder == 'TRUE'
  openThinking = includeThinking ? FILTER tasks WHERE type == 'thinking' AND status == 'open' : []

  // 5. 報平安條件
  isAllClear = (openSelf.length == 0) AND (dueDelegated.length == 0) AND (!includeThinking OR openThinking.length == 0)
  RETURN { openSelf, dueDelegated, openCommCount: openComm.length, dueComm, includeThinking, openThinking, isAllClear }
```

### 3.4 多維度交叉搜尋與命中欄位標記
```text
FUNCTION searchWorkspace(criteria, tasks, projects, systemLogs, statusLogs):
  將 Projects（當 type 為 'all' 或 'project'）、SystemLogs（當 type 為 'all' 或 'system_log'）與 Tasks（排除 deleted）轉為統一檢索項目
  1. 歸屬過濾：依 project_id / system_log_id / unlinked
  2. 類型過濾：all | self | comm | delegated | thinking | project | system_log
  3. 狀態過濾：all | open (含 active/on_hold) | done (含 completed/archived)
  4. 優先級過濾：all | high | medium | low
  5. 多選標籤過濾（systems / people / departments）：依選取的 matchMode ('OR' 聯集 | 'AND' 交集) 比對
  6. 關鍵字全文比對（不分大小寫）：
     比對標題、description、background、objective、scope_and_plan、progress、decision_point、conclusion、residual_risk，以及所屬全部 StatusLogs.note
     記錄所有命中的欄位中文標籤（例如：['專案目標', '結論', '12/13 Status 紀錄']）
```

### 3.5 前端樂觀更新與斷網重試佇列
```text
1. App 啟動時立即讀取 localStorage['pm_taskboard_cache_v1'] 渲染畫面，若已設定 GAS 連線則同時背景執行 syncAll()。
2. 所有寫入操作（enqueueMutation）：
   a. 立即套用樂觀變更至 React state 並寫入 localStorage cache。
   b. 將請求推入 localStorage['pm_taskboard_outbox_v1']。
   c. 在線上且非 Demo 模式時，循序發送 outbox 中的請求至 GAS；成功則移除佇列項目，失敗則保留於佇列並將 syncStatus 設為 'error'，供使用者一鍵重試。
```

---

## 4. TDD 測試案例清單

1. **領域單元測試 (`tests/domain/`)**：
   - `dateUtils.test.ts`：台北時區日切、星期計算、逾期天數計算、5 種快捷到期日計算（含週五/週末邊界）。
   - `statusLogs.test.ts`：`self` 拒絕附掛 StatusLog、5 類合法項目允許、多筆紀錄依日期＋建立時間取最新並含標籤前綴、全刪除清空快取。
   - `residualFlow.test.ts`：殘留問題成功轉為 `thinking` 並繼承 `project_id`/`system_log_id`/系統/人員/優先級、重複轉入與空殘留防呆阻擋。
   - `searchEngine.test.ts`：多選系統聯集/交集篩選、`background`/`objective`/`scope_and_plan`/`progress` 與歷史 `StatusLogs.note` 關鍵字命中標記、多人交辦於「按人分組」中各別出現。
   - `copyTemplates.test.ts`：四組一鍵複製純文字模板格式驗證與空欄位自動省略驗證。
   - `projectImportExport.test.ts`：JSON/CSV/Markdown 匯出、RFC-4180 CSV 轉義與引號解析、UTF-8 BOM 處理、`append` 與 `upsert_by_id` 合併邏輯。
   - `linePushBuilder.test.ts`：全數未完成 `self` 四層排序、到期 `delegated` 篩選、週一至週四不含 `thinking` 而週五自動附帶、報平安觸發條件與 LINE Flex Message 結構驗證。
2. **GAS 後端 VM 整合測試 (`tests/gas/gasCore.test.ts`)**：
   - 使用 `node:vm` 直接執行 `gas/Code.gs` 並注入 Mock Google Apps Script 環境，驗證 `initializeDatabase` 8 張表建置、Token 驗證、`LockService` 鎖定與釋放、全部 15 個 Actions 行為、`archiveOldCompleted` 資料搬移、以及 `runDailyLinePush` 週末跳過與防重推鎖。
3. **前端同步與 UI 互動測試 (`tests/ui/`)**：
   - `syncStore.test.ts`：快取秒開、樂觀更新與失敗重試佇列。
   - `appFlows.test.tsx`：驗證快速新增 `self` 即時出現於今日焦點、快更交辦 Status、溝通殘留問題一鍵轉長期思考、交辦按人分組複製、系統日誌記異常 Event 與掛載 Issue、專案 4 欄位編輯與 CSV 匯入預覽。
