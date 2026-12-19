import React, { useMemo, useState } from 'react';
import {
  Archive,
  ArrowDown,
  ArrowUp,
  Bell,
  Cloud,
  Download,
  Eye,
  EyeOff,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  Upload,
} from 'lucide-react';
import { getChineseWeekdayLabel, getDayOfWeekTaipei, getTodayTaipei } from '../../domain/dateUtils';
import { buildDailyDigest, formatDailyDigestPlainText } from '../../domain/linePushBuilder';
import { exportProjectsToCsv } from '../../domain/projectImportExport';
import { useTaskBoard } from '../../hooks/useTaskBoard';
import { makeClientId } from '../../services/syncStore';
import type { OptionCategory } from '../../types/models';

interface SettingsViewProps {
  onOpenProjectImport: () => void;
}

const MASTER_CATS: Array<{ key: OptionCategory; label: string }> = [
  { key: 'person', label: '人員名單' },
  { key: 'system', label: '系統名稱' },
  { key: 'department', label: '部門 / 對象' },
  { key: 'quick_note', label: '快捷狀態短語' },
];

function downloadText(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export const SettingsView: React.FC<SettingsViewProps> = ({ onOpenProjectImport }) => {
  const {
    data,
    config,
    saveOptions,
    saveSettings,
    configureConnection,
    archiveOldCompleted,
    triggerDailyPushTest,
    resetDemoData,
    showToast,
  } = useTaskBoard();

  const [activeCat, setActiveCat] = useState<OptionCategory>('person');
  const [newLabel, setNewLabel] = useState('');

  // Connection state
  const [connMode, setConnMode] = useState<'demo' | 'gas'>(config.mode);
  const [gasUrl, setGasUrl] = useState(config.gasUrl);
  const [token, setToken] = useState(config.token);
  const [appUrl, setAppUrl] = useState(data.settings.app_url || '');
  const [pushPreviewFri, setPushPreviewFri] = useState(false);
  const [isTestingPush, setIsTestingPush] = useState(false);

  const todayStr = getTodayTaipei();
  const isFridayToday = getDayOfWeekTaipei(todayStr) === 5;

  const currentCatOptions = useMemo(
    () =>
      data.options
        .filter((o) => o.category === activeCat)
        .sort((a, b) => a.sort_order - b.sort_order),
    [data.options, activeCat],
  );

  const previewText = useMemo(() => {
    const isFri = pushPreviewFri || isFridayToday;
    const digest = buildDailyDigest({
      tasks: data.tasks,
      projects: data.projects,
      systemLogs: data.systemLogs,
      settings: data.settings,
      todayStr,
      isFriday: isFri,
    });
    const label = pushPreviewFri ? '週五模擬' : getChineseWeekdayLabel(todayStr);
    return formatDailyDigestPlainText(digest, todayStr, label);
  }, [data, todayStr, pushPreviewFri, isFridayToday]);

  const handleAddOption = () => {
    const label = newLabel.trim();
    if (!label) return;
    if (currentCatOptions.some((o) => o.label === label)) {
      showToast('該選項已存在', 'error');
      return;
    }
    const maxOrder = currentCatOptions.reduce((m, o) => Math.max(m, o.sort_order), 0);
    const next = [
      ...data.options,
      {
        id: makeClientId('opt'),
        category: activeCat,
        label,
        sort_order: maxOrder + 1,
        active: true,
      },
    ];
    saveOptions(next);
    setNewLabel('');
    showToast(`已新增「${label}」`, 'success');
  };

  const handleToggleOption = (id: string) => {
    saveOptions(
      data.options.map((o) => (o.id === id ? { ...o, active: !o.active } : o)),
    );
  };

  const handleMoveOption = (id: string, dir: -1 | 1) => {
    const idx = currentCatOptions.findIndex((o) => o.id === id);
    const targetIdx = idx + dir;
    if (idx < 0 || targetIdx < 0 || targetIdx >= currentCatOptions.length) return;
    const reordered = [...currentCatOptions];
    const [moved] = reordered.splice(idx, 1);
    reordered.splice(targetIdx, 0, moved);
    const orderMap = new Map(reordered.map((o, i) => [o.id, i + 1]));
    saveOptions(
      data.options.map((o) =>
        orderMap.has(o.id) ? { ...o, sort_order: orderMap.get(o.id)! } : o,
      ),
    );
  };

  const handleSaveConnection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (connMode === 'gas' && (!gasUrl.trim() || !token.trim())) {
      showToast('請填寫 GAS Web App 網址與個人 API Token', 'error');
      return;
    }
    const ok = await configureConnection({
      mode: connMode,
      gasUrl: gasUrl.trim(),
      token: token.trim(),
    });
    if (ok) {
      showToast(connMode === 'gas' ? '已連線並同步 Google Sheets' : '已切換為體驗模式', 'success');
    } else {
      showToast('GAS 連線或驗證失敗，請檢查網址與 Token', 'error');
    }
  };

  const handleTestPush = async (simulateFriday: boolean) => {
    setIsTestingPush(true);
    try {
      await triggerDailyPushTest(simulateFriday);
      showToast('已發送測試推播至您的 LINE！', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : '推播測試失敗', 'error');
    } finally {
      setIsTestingPush(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Section 1: Preset Master CRUD */}
      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="text-base font-bold text-slate-900">快捷點選主檔管理</h2>
        <div className="flex flex-wrap gap-1.5">
          {MASTER_CATS.map((cat) => (
            <button
              key={cat.key}
              type="button"
              onClick={() => setActiveCat(cat.key)}
              className={`rounded-full px-3 py-1.5 text-xs font-bold ${
                activeCat === cat.key
                  ? 'bg-blue-600 text-white'
                  : 'border border-slate-200 bg-slate-50 text-slate-700'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        <div className="flex gap-2">
          <input
            type="text"
            value={newLabel}
            onChange={(e) => setNewLabel(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAddOption();
              }
            }}
            placeholder={`新增${MASTER_CATS.find((c) => c.key === activeCat)?.label}...`}
            className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-blue-500 focus:outline-none"
          />
          <button
            type="button"
            onClick={handleAddOption}
            className="inline-flex items-center gap-1 rounded-xl bg-blue-600 px-4 text-xs font-semibold text-white"
          >
            <Plus className="h-4 w-4" />
            新增
          </button>
        </div>

        <ul className="space-y-1.5">
          {currentCatOptions.map((opt, idx) => (
            <li
              key={opt.id}
              className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-xs"
            >
              <span className={opt.active ? 'font-semibold text-slate-800' : 'text-slate-400 line-through'}>
                {opt.label}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label="上移"
                  disabled={idx === 0}
                  onClick={() => handleMoveOption(opt.id, -1)}
                  className="rounded p-1 text-slate-500 hover:bg-white disabled:opacity-30"
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  aria-label="下移"
                  disabled={idx === currentCatOptions.length - 1}
                  onClick={() => handleMoveOption(opt.id, 1)}
                  className="rounded p-1 text-slate-500 hover:bg-white disabled:opacity-30"
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleToggleOption(opt.id)}
                  className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium ${
                    opt.active
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-slate-200 text-slate-600'
                  }`}
                >
                  {opt.active ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
                  {opt.active ? '啟用中' : '已停用'}
                </button>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {/* Section 2: LINE Push Config & Preview */}
      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
          <Bell className="h-4 w-4 text-blue-600" />
          LINE 每日早報推播設定 (平日 08:30)
        </h2>

        <div className="grid gap-2 sm:grid-cols-3 text-xs">
          <label className="flex items-center gap-2 rounded-xl border border-slate-200 p-2.5">
            <input
              type="checkbox"
              checked={data.settings.push_enabled !== 'FALSE'}
              onChange={(e) => saveSettings({ push_enabled: e.target.checked ? 'TRUE' : 'FALSE' })}
            />
            啟用 LINE 每日推播
          </label>
          <label className="flex items-center gap-2 rounded-xl border border-slate-200 p-2.5">
            <input
              type="checkbox"
              checked={data.settings.push_weekdays_only !== 'FALSE'}
              onChange={(e) =>
                saveSettings({ push_weekdays_only: e.target.checked ? 'TRUE' : 'FALSE' })
              }
            />
            僅平日推播 (跳過週末)
          </label>
          <label className="flex items-center gap-2 rounded-xl border border-slate-200 p-2.5">
            <input
              type="checkbox"
              checked={data.settings.friday_thinking_reminder !== 'FALSE'}
              onChange={(e) =>
                saveSettings({ friday_thinking_reminder: e.target.checked ? 'TRUE' : 'FALSE' })
              }
            />
            週五附帶長期思考提醒
          </label>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <div className="flex-1 space-y-1">
            <label htmlFor="app-url-input" className="text-xs font-semibold text-slate-600">
              GitHub Pages 前端網址（供 LINE 卡片按鈕直達）
            </label>
            <input
              id="app-url-input"
              type="url"
              value={appUrl}
              onChange={(e) => setAppUrl(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
          </div>
          <button
            type="button"
            onClick={() => {
              saveSettings({ app_url: appUrl.trim() });
              showToast('已儲存推播網址設定', 'success');
            }}
            className="min-h-[38px] rounded-xl bg-slate-800 px-4 text-xs font-semibold text-white"
          >
            儲存網址
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={isTestingPush}
            onClick={() => void handleTestPush(false)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:bg-slate-300"
          >
            <Send className="h-3.5 w-3.5" />
            立即發送測試推播
          </button>
          <button
            type="button"
            disabled={isTestingPush}
            onClick={() => void handleTestPush(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-purple-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-purple-700 disabled:bg-slate-300"
          >
            <Send className="h-3.5 w-3.5" />
            模擬週五測試推播
          </button>
          <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-slate-600">
            <input
              type="checkbox"
              checked={pushPreviewFri}
              onChange={(e) => setPushPreviewFri(e.target.checked)}
            />
            預覽週五版早報
          </label>
        </div>

        <pre className="whitespace-pre-wrap rounded-xl border border-slate-200 bg-slate-50 p-3 font-sans text-xs leading-relaxed text-slate-700">
          {previewText}
        </pre>
      </section>

      {/* Section 3: GAS Connection & Maintenance */}
      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
          <Cloud className="h-4 w-4 text-blue-600" />
          雲端連線設定與資料備份
        </h2>

        <form onSubmit={(e) => void handleSaveConnection(e)} className="space-y-3">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setConnMode('demo')}
              className={`rounded-xl border px-3.5 py-2 text-xs font-bold ${
                connMode === 'demo'
                  ? 'border-purple-600 bg-purple-50 text-purple-800'
                  : 'border-slate-200 bg-white text-slate-600'
              }`}
            >
              體驗模式（本機儲存）
            </button>
            <button
              type="button"
              onClick={() => setConnMode('gas')}
              className={`rounded-xl border px-3.5 py-2 text-xs font-bold ${
                connMode === 'gas'
                  ? 'border-blue-600 bg-blue-50 text-blue-800'
                  : 'border-slate-200 bg-white text-slate-600'
              }`}
            >
              GAS + Google Sheets 雲端同步
            </button>
          </div>

          {connMode === 'gas' && (
            <div className="space-y-2.5">
              <div className="space-y-1">
                <label htmlFor="gas-url-input" className="text-xs font-semibold text-slate-600">
                  GAS Web App 部署網址 (https://script.google.com/macros/s/.../exec)
                </label>
                <input
                  id="gas-url-input"
                  type="url"
                  value={gasUrl}
                  onChange={(e) => setGasUrl(e.target.value)}
                  placeholder="https://script.google.com/macros/s/..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="gas-token-input" className="text-xs font-semibold text-slate-600">
                  個人存取密碼 (API_TOKEN)
                </label>
                <input
                  id="gas-token-input"
                  type="password"
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  placeholder="輸入您於 GAS 指令碼屬性設定的 API_TOKEN"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-700"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            儲存並套用連線設定
          </button>
        </form>

        <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3">
          <button
            type="button"
            onClick={onOpenProjectImport}
            className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700"
          >
            <Upload className="h-3.5 w-3.5" />
            匯入專案 (JSON/CSV)
          </button>
          <button
            type="button"
            onClick={() =>
              downloadText(
                `pm-projects-${todayStr}.csv`,
                exportProjectsToCsv(data.projects),
                'text/csv;charset=utf-8',
              )
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700"
          >
            <Download className="h-3.5 w-3.5" />
            匯出專案 CSV
          </button>
          <button
            type="button"
            onClick={() =>
              downloadText(
                `pm-taskboard-backup-${todayStr}.json`,
                JSON.stringify(data, null, 2),
                'application/json;charset=utf-8',
              )
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700"
          >
            <Download className="h-3.5 w-3.5" />
            匯出全站 JSON 備份
          </button>
          <button
            type="button"
            onClick={async () => {
              const res = await archiveOldCompleted(180);
              showToast(
                `已歸檔 ${res.archivedTasksCount} 筆任務與 ${res.archivedLogsCount} 筆歷史紀錄`,
                'success',
              );
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800"
          >
            <Archive className="h-3.5 w-3.5" />
            歸檔 180 天前已結案資料
          </button>
          {config.mode === 'demo' && (
            <button
              type="button"
              onClick={() => {
                resetDemoData();
                showToast('已重置體驗範例資料', 'info');
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-600"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              重置範例資料
            </button>
          )}
        </div>
      </section>
    </div>
  );
};
