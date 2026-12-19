import React from 'react';
import { Cloud, CloudOff, RefreshCw, Sparkles } from 'lucide-react';
import { useTaskBoard } from '../../hooks/useTaskBoard';

export const SyncBadge: React.FC = () => {
  const { syncStatus, outboxCount, retryOutbox, syncAll, showToast } = useTaskBoard();

  if (syncStatus === 'demo') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-purple-50 px-2.5 py-1 text-xs font-medium text-purple-700 ring-1 ring-purple-200">
        <Sparkles className="h-3.5 w-3.5" />
        體驗模式
      </span>
    );
  }

  if (syncStatus === 'syncing') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700 ring-1 ring-amber-200">
        <RefreshCw className="h-3.5 w-3.5 animate-spin" />
        同步中...
      </span>
    );
  }

  if (syncStatus === 'error') {
    return (
      <button
        type="button"
        onClick={async () => {
          const ok = await retryOutbox();
          showToast(ok ? '已重新同步完成' : '同步仍失敗，請確認網路或設定', ok ? 'success' : 'error');
        }}
        className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2.5 py-1 text-xs font-medium text-red-700 ring-1 ring-red-200 hover:bg-red-100"
      >
        <CloudOff className="h-3.5 w-3.5" />
        未同步{outboxCount > 0 ? ` (${outboxCount})` : ''}・點此重試
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={() => void syncAll()}
      title="點擊立即從 Google Sheets 重新整理"
      className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 ring-1 ring-emerald-200 hover:bg-emerald-100"
    >
      <Cloud className="h-3.5 w-3.5" />
      已同步
    </button>
  );
};
