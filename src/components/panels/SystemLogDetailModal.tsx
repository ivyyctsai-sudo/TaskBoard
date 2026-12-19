import React, { useEffect, useState } from 'react';
import { Plus, Save, Trash2 } from 'lucide-react';
import { formatSystemLogCopy } from '../../domain/copyTemplates';
import { useTaskBoard } from '../../hooks/useTaskBoard';
import type { Priority, SystemLogStatus } from '../../types/models';
import { ChipSelector } from '../common/ChipSelector';
import { CopyButton } from '../common/CopyButton';
import { Modal } from '../common/Modal';
import { PrioritySelector } from '../common/PrioritySelector';
import { StatusTimeline } from '../common/StatusTimeline';
import { VoiceInput } from '../common/VoiceInput';

interface SystemLogDetailModalProps {
  systemLogId: string | null;
  onClose: () => void;
  onOpenTask: (taskId: string) => void;
}

export const SystemLogDetailModal: React.FC<SystemLogDetailModalProps> = ({
  systemLogId,
  onClose,
  onOpenTask,
}) => {
  const { data, getOptionsByCategory, upsertSystemLog, deleteSystemLog, upsertTask, showToast } =
    useTaskBoard();

  const sysLog = systemLogId ? data.systemLogs.find((s) => s.id === systemLogId) || null : null;

  const [name, setName] = useState('');
  const [status, setStatus] = useState<SystemLogStatus>('active');
  const [priority, setPriority] = useState<Priority>('medium');
  const [systems, setSystems] = useState<string[]>([]);
  const [people, setPeople] = useState<string[]>([]);
  const [departments, setDepartments] = useState<string[]>([]);
  const [description, setDescription] = useState('');
  const [newIssueTitle, setNewIssueTitle] = useState('');

  useEffect(() => {
    if (!sysLog) return;
    setName(sysLog.name);
    setStatus(sysLog.status);
    setPriority(sysLog.priority);
    setSystems(sysLog.systems);
    setPeople(sysLog.people);
    setDepartments(sysLog.departments);
    setDescription(sysLog.description);
  }, [sysLog]);

  if (!sysLog) return null;

  const logs = data.statusLogs.filter(
    (l) => l.target_type === 'system_log' && l.target_id === sysLog.id,
  );
  const childIssues = data.tasks.filter(
    (t) => t.system_log_id === sysLog.id && t.status !== 'deleted',
  );
  const openIssues = childIssues.filter((t) => t.status === 'open');

  const draft = {
    ...sysLog,
    name: name.trim() || sysLog.name,
    status,
    priority,
    systems,
    people,
    departments,
    description,
  };

  const handleSave = () => {
    if (!name.trim()) {
      showToast('系統日誌名稱不可空白', 'error');
      return;
    }
    upsertSystemLog(draft);
    showToast('已儲存系統日誌', 'success');
  };

  const handleAddSystemIssue = () => {
    const title = newIssueTitle.trim();
    if (!title) return;
    const created = upsertTask({
      type: 'comm',
      title,
      system_log_id: sysLog.id,
      systems: [...systems],
      departments: [...departments],
      priority: 'high',
    });
    setNewIssueTitle('');
    showToast('已將異常登記為短期溝通 Issue', 'success');
    onOpenTask(created.id);
  };

  return (
    <Modal
      open={Boolean(sysLog)}
      title={sysLog.name}
      onClose={onClose}
      headerExtra={
        <CopyButton
          text={formatSystemLogCopy(draft, logs, openIssues)}
          label="複製日誌摘要"
        />
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex gap-1.5">
            {(
              [
                { value: 'active', label: '維護中' },
                { value: 'completed', label: '已結案' },
                { value: 'archived', label: '停用' },
              ] as const
            ).map((s) => (
              <button
                key={s.value}
                type="button"
                onClick={() => setStatus(s.value)}
                className={`rounded-full px-3 py-1 text-xs font-semibold ${
                  status === s.value
                    ? 'bg-teal-600 text-white'
                    : 'border border-slate-200 bg-white text-slate-600'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => {
              deleteSystemLog(sysLog.id);
              showToast('已刪除系統日誌', 'info');
              onClose();
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-100"
          >
            <Trash2 className="h-3.5 w-3.5" />
            刪除
          </button>
        </div>

        <VoiceInput label="日誌名稱" value={name} onChange={setName} />
        <VoiceInput
          label="日誌說明"
          value={description}
          onChange={setDescription}
          multiline
          rows={2}
        />
        <PrioritySelector value={priority} onChange={setPriority} />

        <ChipSelector
          label="對應系統（多選）"
          options={getOptionsByCategory('system').map((o) => o.label)}
          selected={systems}
          onChange={(v) => setSystems(v as string[])}
          multiple
        />
        <ChipSelector
          label="維運／RD 人員（多選）"
          options={getOptionsByCategory('person').map((o) => o.label)}
          selected={people}
          onChange={(v) => setPeople(v as string[])}
          multiple
        />
        <ChipSelector
          label="相關部門（多選）"
          options={getOptionsByCategory('department').map((o) => o.label)}
          selected={departments}
          onChange={(v) => setDepartments(v as string[])}
          multiple
        />

        <div className="flex justify-end">
          <button
            type="button"
            onClick={handleSave}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-teal-600 px-5 py-2 text-sm font-semibold text-white hover:bg-teal-700"
          >
            <Save className="h-4 w-4" />
            儲存系統日誌
          </button>
        </div>

        <StatusTimeline
          targetType="system_log"
          targetId={sysLog.id}
          defaultTag="incident"
          showTagFilter
        />

        <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-white p-3.5">
          <h4 className="text-sm font-bold text-slate-800">
            追查中系統 Issues ({openIssues.length} 待決議 / 共 {childIssues.length})
          </h4>
          <p className="text-xs text-slate-500">
            異常一時找不到根因時，直接登記為短期溝通 Issue 同步追蹤。
          </p>
          <div className="flex gap-2">
            <div className="flex-1">
              <VoiceInput
                value={newIssueTitle}
                onChange={setNewIssueTitle}
                placeholder="輸入查無根因需跨部門討論的異常 Issue..."
              />
            </div>
            <button
              type="button"
              onClick={handleAddSystemIssue}
              disabled={!newIssueTitle.trim()}
              className="inline-flex min-h-[42px] items-center gap-1 rounded-xl bg-blue-600 px-3.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:bg-slate-300"
            >
              <Plus className="h-4 w-4" />
              登記系統 Issue
            </button>
          </div>

          {childIssues.length === 0 ? (
            <p className="text-xs text-slate-400">尚未掛載系統 Issue</p>
          ) : (
            <ul className="space-y-1.5">
              {childIssues.map((iss) => (
                <li key={iss.id}>
                  <button
                    type="button"
                    onClick={() => onOpenTask(iss.id)}
                    className="flex w-full items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-left text-xs hover:border-blue-200 hover:bg-blue-50/40"
                  >
                    <span className={iss.status === 'done' ? 'line-through text-slate-400' : 'font-medium text-slate-800'}>
                      {iss.title}
                    </span>
                    <span className="shrink-0 text-[11px] text-slate-500">
                      {iss.status === 'done' ? '已決議' : iss.latest_status_at || '待決議'}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </Modal>
  );
};
