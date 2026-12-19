# 開發日誌 (Development Logs)

## 2026-12-13
- **需求訪談與規格定案**：完成 3 輪訪談並收斂 `system_spec.md` 至 `v1.2`，確立方案 B 架構、六大工作分類（含 `SystemLogs` 系統日誌）、`self` 全未完成項目每日推播、以及 `Projects` 四大基準欄位 (`background`、`objective`、`scope_and_plan`、`progress`) 與匯入匯出功能。
- **架構決策**：產出 `decision_records.md`（ADR-001 ~ ADR-005）。
- **實作計畫與 TDD**：完成 `implementation_plan.md`，依 P-S-C 流程先撰寫 8 份領域／GAS 測試（含 `node:vm` 模擬 GAS 執行環境），隨後實作 8 個領域模組與獨立 `gas/Code.gs`。
- **前端應用與整合測試**：實作 React + TypeScript + Tailwind PWA 前端、樂觀快取與斷網重試佇列、原生 Web Speech API (`zh-TW`) 語音輸入、六大專區與四組一鍵複製模板，並完成同步與 UI 端到端整合測試。
- **CI 與部署手冊**：建置 `.github/workflows/deploy.yml` 與 `doc/manuals/deployment_sop.md`。
