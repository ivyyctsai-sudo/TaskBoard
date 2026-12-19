import React, { useMemo, useState } from 'react';
import { Upload, CheckCircle2, AlertCircle } from 'lucide-react';
import { parseProjectsImport } from '../../domain/projectImportExport';
import { useTaskBoard } from '../../hooks/useTaskBoard';
import { Modal } from '../common/Modal';

interface ProjectImportModalProps {
  open: boolean;
  onClose: () => void;
}

export const ProjectImportModal: React.FC<ProjectImportModalProps> = ({ open, onClose }) => {
  const { importProjects, showToast } = useTaskBoard();
  const [rawText, setRawText] = useState('');
  const [mode, setMode] = useState<'upsert_by_id' | 'append'>('upsert_by_id');

  const parsed = useMemo(() => {
    if (!rawText.trim()) return null;
    return parseProjectsImport(rawText);
  }, [rawText]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setRawText(text);
  };

  const handleImport = () => {
    if (!parsed || parsed.items.length === 0) return;
    const res = importProjects(parsed.items, mode);
    showToast(`專案匯入完成：新增 ${res.addedCount} 筆、更新 ${res.updatedCount} 筆`, 'success');
    setRawText('');
    onClose();
  };

  return (
    <Modal open={open} title="匯入專案內容 (JSON / CSV)" onClose={onClose}>
      <div className="space-y-4">
        <p className="text-xs text-slate-600">
          支援匯入含 <code>name</code>、<code>background</code>、<code>objective</code>、
          <code>scope_and_plan</code>、<code>progress</code> 等欄位的 JSON 或 CSV 檔案／文字。
        </p>

        <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-3 text-xs font-semibold text-slate-700 hover:border-blue-400 hover:bg-blue-50/40">
          <Upload className="h-4 w-4 text-blue-600" />
          <span>選擇 JSON 或 CSV 檔案</span>
          <input
            type="file"
            accept=".json,.csv,.txt"
            onChange={(e) => void handleFileChange(e)}
            className="hidden"
          />
        </label>

        <div className="space-y-1">
          <label htmlFor="project-import-text" className="text-xs font-semibold text-slate-600">
            或直接貼上 JSON / CSV 內容
          </label>
          <textarea
            id="project-import-text"
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            rows={6}
            placeholder={'name,priority,background,objective,scope_and_plan,progress\n新結帳專案,high,轉換率下降,提升至99%,Phase 1 API,20%啟動中'}
            className="w-full rounded-xl border border-slate-300 p-3 font-mono text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setMode('upsert_by_id')}
            className={`rounded-xl border px-3 py-2 text-xs font-medium ${
              mode === 'upsert_by_id'
                ? 'border-blue-600 bg-blue-50 text-blue-800'
                : 'border-slate-200 bg-white text-slate-600'
            }`}
          >
            依 ID 更新或新增 (推薦)
          </button>
          <button
            type="button"
            onClick={() => setMode('append')}
            className={`rounded-xl border px-3 py-2 text-xs font-medium ${
              mode === 'append'
                ? 'border-blue-600 bg-blue-50 text-blue-800'
                : 'border-slate-200 bg-white text-slate-600'
            }`}
          >
            全部新增為新專案
          </button>
        </div>

        {parsed && (
          <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
            <div className="flex items-center gap-2 font-semibold text-slate-800">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              <span>
                偵測格式：{parsed.format.toUpperCase()}｜可匯入 {parsed.items.length} 筆專案
              </span>
            </div>
            {parsed.errors.length > 0 && (
              <div className="space-y-1 rounded-lg bg-red-50 p-2 text-red-700">
                <div className="flex items-center gap-1 font-semibold">
                  <AlertCircle className="h-3.5 w-3.5" />
                  格式提醒：
                </div>
                {parsed.errors.map((err, idx) => (
                  <p key={idx}>• {err}</p>
                ))}
              </div>
            )}
            {parsed.items.length > 0 && (
              <ul className="max-h-40 space-y-1.5 overflow-y-auto pt-1">
                {parsed.items.map((item, idx) => (
                  <li key={idx} className="rounded-lg border border-slate-200 bg-white p-2">
                    <div className="font-bold text-slate-900">{item.name}</div>
                    <div className="mt-0.5 text-[11px] text-slate-500">
                      {[
                        item.background ? '含 Background' : '',
                        item.objective ? '含 Objective' : '',
                        item.scope_and_plan ? '含 Scope&Plan' : '',
                        item.progress ? `Progress: ${item.progress}` : '',
                      ]
                        .filter(Boolean)
                        .join('｜') || '僅含基本名稱'}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600"
          >
            取消
          </button>
          <button
            type="button"
            disabled={!parsed || parsed.items.length === 0}
            onClick={handleImport}
            className="rounded-xl bg-blue-600 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:bg-slate-300"
          >
            確認匯入 ({parsed?.items.length || 0})
          </button>
        </div>
      </div>
    </Modal>
  );
};
