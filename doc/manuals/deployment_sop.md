# PM TaskBoard 5 分鐘個人部署啟用 SOP

這份手冊帶您完成一次性的免費雲端設定，之後每天您只需打開 iPhone 桌面捷徑或筆電網頁即可跨裝置同步，平日早上 **08:30** 也會準時收到 LINE 早報！

---

## Step 1：建立 Google 試算表與貼上 GAS 後端程式

1. 登入您的 Google Drive，新增一份空白的 **Google 試算表**，命名為 **`PM_TaskBoard_DB`**。
2. 點選上方選單 **`擴充功能`** → **`Apps Script`**，開啟腳本編輯器。
3. 將左側預設的 `Code.gs` 內容全選刪除，貼上本專案 [Code.gs](file:///c:/Users/Ivyyc/Documents/P5_Task/TaskBoard/gas/Code.gs) 的全部程式碼，並按 **`Ctrl + S`** 存檔。
4. 在上方函式下拉選單選擇 **`initializeDatabase`**，點擊 **`執行`**：
   - 第一次執行會跳出「需要授權」，請點「審查權限」→ 選您的 Google 帳號 → 點左下角「進階」→「前往未命名的專案（不安全）」→「允許」。
5. 回到您的 Google 試算表，確認已自動建出 **8 張工作表**（`Projects`、`SystemLogs`、`Tasks`、`StatusLogs`、`Options`、`Settings`、`Archive_Tasks`、`Archive_StatusLogs`）。

---

## Step 2：申請免費 LINE Bot（Messaging API）

1. 前往 [LINE Developers Console](https://developers.line.biz/console/)，使用您的個人 LINE 帳號登入。
2. 建立一個 Provider（例如 `PM-Tools`），接著選擇 **`Create a Messaging API channel`**（名稱可填 `PM TaskBoard`）。 
3. 進入剛建好的 Channel：
   - 切到 **`Basic settings`** 頁籤，最下方複製 **`Your user ID`**（`U` 開頭的一串英數字，這就是推播目標 `LINE_USER_ID`）。  
   - 切到 **`Messaging API`** 頁籤，掃描 QR Code **把這個官方帳號加為您的 LINE 好友**。
   - 在同一頁最下方找到 **`Channel access token`**，點擊 **`Issue`** 產生並複製這串 Token（`LINE_CHANNEL_ACCESS_TOKEN`）。  

> **小提醒**：可於 Messaging API 頁面關閉「Auto-reply messages」，避免自己誤傳訊息時跳自動回覆。

---

## Step 3：設定 GAS 機敏屬性、部署 Web App 與開啟每日排程

1. 回到剛才的 Google Apps Script 編輯器，點擊左側齒輪圖示 **`專案設定 (Project Settings)`**。
2. 滑到最下方 **`指令碼屬性 (Script Properties)`**，點「新增指令碼屬性」，加入以下 **3 個屬性**：
   - `API_TOKEN`：自訂一組您的個人存取密碼（例如 `MyPmSecret2026!`）
   - `LINE_CHANNEL_ACCESS_TOKEN`：貼上 Step 2 拿到的 Channel access token
   - `LINE_USER_ID`：貼上 Step 2 拿到的 `U...` User ID
3. 點擊右上角藍色 **`部署`** → **`新增部署作業`**：
   - 類型選擇 **`網頁應用程式 (Web app)`**
   - 執行身分：**`我 (Me)`**
   - 誰可以存取：**`所有人 (Anyone)`** *(註：實際請求仍須驗證您的 `API_TOKEN`，外人無法讀取或寫入)*
   - 點擊「部署」並複製產生的 **Web App 網址**（結尾為 `/exec`）。
4. 回到編輯器，在上方函式下拉選單選擇 **`setupWeekdayMorningTrigger`** 並點擊 **`執行`**，即完成平日早上 08:30 (Asia/Taipei) 自動推播排程！

---

## Step 4：開啟 GitHub Pages 取得專屬 PWA 網址

1. 在 GitHub 建立一個公開或私人 Repository（例如 `TaskBoard`），將本資料夾程式碼推送到 `main` 分支。
   > 若使用免費 GitHub 帳號，建議 Repository 設為 Public 或確認帳號支援 GitHub Pages（本專案程式碼**不含任何個人任務資料或 Token**，所有資料皆存在您自己的 Google Sheets 與瀏覽器）。
2. 進入 GitHub Repository 的 **`Settings`** → **`Pages`**。
3. 在 **Build and deployment** → **Source** 選擇 **`GitHub Actions`**。
4. 稍候約 1 分鐘讓 `.github/workflows/deploy.yml` 執行完成，頁面最上方即會出現您的專屬網址，例如：`https://<您的帳號>.github.io/TaskBoard/`。

---

## Step 5：iPhone 加入主畫面 & 驗收連線

1. 用 **iPhone Safari** 開啟您的 GitHub Pages 網址，點擊底部「分享」按鈕 → **`加入主畫面`**，即可像原生 App 一樣全螢幕操作與使用語音聽寫！
2. 進入系統右下角 **`⚙️ 設定`**：
   - 切換為 **`GAS + Google Sheets 雲端同步`**，貼上 Step 3 的 **Web App `/exec` 網址** 與 **`API_TOKEN`**，點擊「儲存並套用連線設定」。
   - 在上方「LINE 每日早報推播設定」填入您的 GitHub Pages 網址並按「儲存網址」。
   - 點擊 **`📲 立即發送測試推播`**，確認 iPhone LINE 立刻收到 Flex Message 早報卡片且點擊按鈕能直接打開網站，即大功告成！
