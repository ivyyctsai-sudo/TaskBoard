import React, { useMemo, useState } from 'react';
import { Trash2, Plus } from 'lucide-react';
import { getTodayTaipei } from '../../domain/dateUtils';
import { sortStatusLogsDesc } from '../../domain/statusLogs';
import { useTaskBoard } from '../../hooks/useTaskBoard';
import type { StatusLogTag, StatusLogTargetType } from '../../types/models';
import { VoiceInput } from './VoiceInput';

interface StatusTimelineProps {
  targetType: StatusLogTargetType;
  targetId: string;
  defaultTag?: StatusLogTag;
  filterTag?: StatusLogTag | 'all';
  showTagFilter?: boolean;
}

const TAG_OPTIONS: Array<{ value: StatusLogTag; label: string; badgeCls: string }> = [
  { value: 'update', label: '📝 一般進度', badgeCls: 'bg-slate-100 text-slate-700' },
  { value: 'chased', label: '📣 已催辦', badgeCls: 'bg-amber-100 text-amber-800' },
  { value: 'meeting', label: '💬 會議討論', badgeCls: 'bg-blue-100 text-blue-800' },
  { value: 'incident', label: '🚨 異常處理', badgeCls: 'bg-red-100 text-red-700' },
  { value: 'upgrade', label: '🔧 升級作業', badgeCls: 'bg-purple-100 text-purple-800' },
];

export const StatusTimeline: React.FC<StatusTimelineProps> = ({
  targetType,
  targetId,
  defaultTag = 'update',
  filterTag: initialFilterTag = 'all',
  showTagFilter = false,
}) => {
  const { data, getOptionsByCategory, addStatusLog, deleteStatusLog, showToast } = useTaskBoard();
  const [logDate, setLogDate] = useState(() => getTodayTaipei());
  const [tag, setTag] = useState<StatusLogTag>(defaultTag);
  const [note, setNote] = useState('');
  const [activeFilter, setActiveFilter] = useState<StatusLogTag | 'all'>(initialFilterTag);

  const quickNotes = getOptionsByCategory('quick_note');

  const logs = useMemo(() => {
    const all = data.statusLogs.filter(
      (l) => l.target_type === targetType && l.target_id === targetId,
    );
    const filtered = activeFilter === 'all' ? all : all.filter((l) => l.tag === activeFilter);
    return sortStatusLogsDesc(filtered);
  }, [data.statusLogs, targetType, targetId, activeFilter]);

  const handleSubmit = (overrideNote?: string) => {
    const text = (overrideNote ?? note).trim();
    if (!text) return;
    try {
      addStatusLog({
        target_type: targetType,
        target_id: targetId,
        log_date: logDate,
        note: text,
        tag,
      });
      if (!overrideNote) setNote('');
      showToast('已更新 Status 紀錄', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : '更新失敗', 'error');
    }
  };

  return (
    <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-sm font-bold text-slate-800">不定期 Status 歷史時間軸</h4>
        {showTagFilter && (
          <div className="flex gap-1">
            {(
              [
                { value: 'all', label: '全部' },
                { value: 'incident', label: '🚨 異常處理' },
                { value: 'upgrade', label: '🔧 升級作業' },
              ] as const
            ).map((f) => (
              <button
                key={f.value}
                type="button"
                onClick={() => setActiveFilter(f.value)}
                className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                  activeFilter === f.value
                    ? 'bg-slate-800 text-white'
                    : 'bg-white text-slate-600 border border-slate-200'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Add new status log */}
      <div className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-3">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            aria-label="Status 紀錄日期"
            value={logDate}
            onChange={(e) => setLogDate(e.target.value)}
            className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-700"
          />
          <div className="flex flex-wrap gap-1">
            {TAG_OPTIONS.map((t) => (
              <button
                key={t.value}
                type="button"
                onClick={() => setTag(t.value)}
                className={`rounded-full border px-2.5 py-1 text-xs transition ${
                  tag === t.value
                    ? 'border-blue-600 bg-blue-600 text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {quickNotes.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-medium text-slate-400">快捷短語：</span>
            {quickNotes.map((qn) => (
              <button
                key={qn.id}
                type="button"
                onClick={() => setNote((prev) => (prev ? `${prev}；${qn.label}` : qn.label))}
                className="rounded-full border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs text-blue-700 hover:bg-blue-100"
              >
                + {qn.label}
              </button>
            ))}
          </div>
        )}

        <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <div className="flex-1">
            <VoiceInput
              value={note}
              onChange={setNote}
              placeholder="輸入進度說明、催辦回覆或系統異常／升級紀錄..."
            />
          </div>
          <button
            type="button"
            onClick={() => handleSubmit()}
            disabled={!note.trim()}
            className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-300"
          >
            <Plus className="h-4 w-4" />
            新增紀錄
          </button>
        </div>
      </div>

      {/* Timeline list */}
      {logs.length === 0 ? (
        <p className="py-2 text-center text-xs text-slate-400">尚無歷史狀態紀錄</p>
      ) : (
        <ul className="space-y-2">
          {logs.map((log) => {
            const tagMeta = TAG_OPTIONS.find((t) => t.value === log.tag) || TAG_OPTIONS[0];
            return (
              <li
                key={log.id}
                className="flex items-start justify-between gap-2 rounded-xl border border-slate-200/80 bg-white px-3 py-2.5 text-xs"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono font-semibold text-slate-600">{log.log_date}</span>
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${tagMeta.badgeCls}`}>
                      {tagMeta.label}
                    </span>
                  </div>
                  <p className="whitespace-pre-wrap text-slate-800">{log.note}</p>
                </div>
                <button
                  type="button"
                  aria-label="刪除此筆紀錄"
                  onClick={() => {
                    deleteStatusLog(log.id);
                    showToast('已刪除狀態紀錄', 'info');
                  }}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};
