import React, { useMemo, useState } from 'react';
import { Check, PlusCircle, Zap } from 'lucide-react';
import { getTodayTaipei } from '../../domain/dateUtils';
import { useTaskBoard } from '../../hooks/useTaskBoard';
import type { Priority, StatusLogTag, StatusLogTargetType, TaskType } from '../../types/models';
import { ChipSelector } from '../common/ChipSelector';
import { PrioritySelector } from '../common/PrioritySelector';
import { QuickDatePicker } from '../common/QuickDatePicker';
import { VoiceInput } from '../common/VoiceInput';

interface QuickActionViewProps {
  onDoneNavigate?: () => void;
}

type StatusTargetFilter = 'all' | 'delegated' | 'comm' | 'project' | 'system_log' | 'thinking';
type CreateEntityKind = TaskType | 'project' | 'system_log';

interface StatusCandidate {
  targetType: StatusLogTargetType;
  targetId: string;
  kindLabel: string;
  subType: Exclude<StatusTargetFilter, 'all'>;
  title: string;
  latestStatus: string;
  latestStatusAt: string;
  defaultTag: StatusLogTag;
}

export const QuickActionView: React.FC<QuickActionViewProps> = ({ onDoneNavigate }) => {
  const {
    data,
    getOptionsByCategory,
    addStatusLog,
    upsertTask,
    upsertProject,
    upsertSystemLog,
    showToast,
  } = useTaskBoard();

  const [tab, setTab] = useState<'update_status' | 'create_new'>('create_new');

  // --- Tab A: Quick Status Update state ---
  const [targetFilter, setTargetFilter] = useState<StatusTargetFilter>('all');
  const [searchPick, setSearchPick] = useState('');
  const [selectedKey, setSelectedKey] = useState('');
  const [logDate, setLogDate] = useState(() => getTodayTaipei());
  const [logTag, setLogTag] = useState<StatusLogTag>('update');
  const [logNote, setLogNote] = useState('');
  const [showSnapshotEdit, setShowSnapshotEdit] = useState(false);
  const [snapDecision, setSnapDecision] = useState('');
  const [snapConclusion, setSnapConclusion] = useState('');
  const [snapResidual, setSnapResidual] = useState('');

  // --- Tab B: Quick Create state ---
  const [createKind, setCreateKind] = useState<CreateEntityKind>('self');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<Priority>('medium');
  const [dueDate, setDueDate] = useState('');
  const [projectId, setProjectId] = useState('');
  const [systemLogId, setSystemLogId] = useState('');
  const [systems, setSystems] = useState<string[]>([]);
  const [people, setPeople] = useState<string[]>([]);
  const [departments, setDepartments] = useState<string[]>([]);
  const [prjBg, setPrjBg] = useState('');
  const [prjObj, setPrjObj] = useState('');
  const [prjPlan, setPrjPlan] = useState('');
  const [prjProg, setPrjProg] = useState('');
  const [keepCreating, setKeepCreating] = useState(false);

  const systemOptions = getOptionsByCategory('system').map((o) => o.label);
  const personOptions = getOptionsByCategory('person').map((o) => o.label);
  const deptOptions = getOptionsByCategory('department').map((o) => o.label);
  const quickNotes = getOptionsByCategory('quick_note');
  const activeProjects = data.projects.filter((p) => p.status === 'active');
  const activeSystemLogs = data.systemLogs.filter((s) => s.status === 'active');

  const candidates = useMemo<StatusCandidate[]>(() => {
    const list: StatusCandidate[] = [];
    for (const t of data.tasks) {
      if (t.status !== 'open' || t.type === 'self') continue;
      list.push({
        targetType: 'task',
        targetId: t.id,
        kindLabel:
          t.type === 'delegated'
            ? '交辦'
            : t.type === 'comm'
              ? '溝通/Issue'
              : '長期思考',
        subType: t.type,
        title: t.title,
        latestStatus: t.latest_status,
        latestStatusAt: t.latest_status_at,
        defaultTag: t.type === 'delegated' ? 'chased' : t.type === 'comm' ? 'meeting' : 'update',
      });
    }
    for (const p of data.projects) {
      if (p.status !== 'active') continue;
      list.push({
        targetType: 'project',
        targetId: p.id,
        kindLabel: '進行中專案',
        subType: 'project',
        title: p.name,
        latestStatus: p.latest_status,
        latestStatusAt: p.latest_status_at,
        defaultTag: 'update',
      });
    }
    for (const s of data.systemLogs) {
      if (s.status !== 'active') continue;
      list.push({
        targetType: 'system_log',
        targetId: s.id,
        kindLabel: '系統日誌',
        subType: 'system_log',
        title: s.name,
        latestStatus: s.latest_status,
        latestStatusAt: s.latest_status_at,
        defaultTag: 'incident',
      });
    }

    return list.filter((c) => {
      if (targetFilter !== 'all' && c.subType !== targetFilter) return false;
      if (searchPick.trim() && !c.title.toLowerCase().includes(searchPick.trim().toLowerCase())) {
        return false;
      }
      return true;
    });
  }, [data.tasks, data.projects, data.systemLogs, targetFilter, searchPick]);

  const selectedCandidate = useMemo(
    () => candidates.find((c) => `${c.targetType}:${c.targetId}` === selectedKey) || null,
    [candidates, selectedKey],
  );

  const selectedCommTask = useMemo(() => {
    if (!selectedCandidate || selectedCandidate.subType !== 'comm') return null;
    return data.tasks.find((t) => t.id === selectedCandidate.targetId) || null;
  }, [selectedCandidate, data.tasks]);

  const handleSelectCandidate = (c: StatusCandidate) => {
    setSelectedKey(`${c.targetType}:${c.targetId}`);
    setLogTag(c.defaultTag);
    setShowSnapshotEdit(false);
    if (c.subType === 'comm') {
      const task = data.tasks.find((t) => t.id === c.targetId);
      setSnapDecision(task?.decision_point || '');
      setSnapConclusion(task?.conclusion || '');
      setSnapResidual(task?.residual_risk || '');
    }
  };

  const handleSubmitStatus = (quickLabel?: string) => {
    if (!selectedCandidate) {
      showToast('請先選擇要更新的項目', 'error');
      return;
    }
    const text = (quickLabel ?? logNote).trim();
    if (!text && !showSnapshotEdit) {
      showToast('請輸入或點選進度說明', 'error');
      return;
    }
    if (text) {
      addStatusLog({
        target_type: selectedCandidate.targetType,
        target_id: selectedCandidate.targetId,
        log_date: logDate,
        note: text,
        tag: logTag,
      });
    }
    if (selectedCommTask && showSnapshotEdit) {
      upsertTask({
        id: selectedCommTask.id,
        decision_point: snapDecision,
        conclusion: snapConclusion,
        residual_risk: snapResidual,
      });
    }
    setLogNote('');
    showToast(`已更新「${selectedCandidate.title}」進度`, 'success');
  };

  const resetCreateForm = () => {
    setTitle('');
    setDescription('');
    setDueDate('');
    setPrjBg('');
    setPrjObj('');
    setPrjPlan('');
    setPrjProg('');
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      showToast('請輸入名稱或標題', 'error');
      return;
    }

    if (createKind === 'project') {
      upsertProject({
        name: cleanTitle,
        priority,
        systems,
        people,
        departments,
        background: prjBg,
        objective: prjObj,
        scope_and_plan: prjPlan,
        progress: prjProg,
        description,
      });
      showToast(`已建立專案：${cleanTitle}`, 'success');
    } else if (createKind === 'system_log') {
      upsertSystemLog({
        name: cleanTitle,
        priority,
        systems,
        people,
        departments,
        description,
      });
      showToast(`已建立系統日誌：${cleanTitle}`, 'success');
    } else {
      upsertTask({
        type: createKind,
        title: cleanTitle,
        description,
        priority,
        due_date: createKind === 'thinking' ? '' : dueDate,
        project_id: createKind === 'self' ? '' : projectId,
        system_log_id: createKind === 'comm' || createKind === 'thinking' ? systemLogId : '',
        systems,
        people: createKind === 'self' ? [] : people,
        departments: createKind === 'self' ? [] : departments,
      });
      showToast(`已記下項目：${cleanTitle}`, 'success');
    }

    resetCreateForm();
    if (!keepCreating && onDoneNavigate) {
      onDoneNavigate();
    }
  };

  return (
    <div className="space-y-4">
      {/* Mode switch tabs */}
      <div className="grid grid-cols-2 gap-2 rounded-2xl bg-slate-200/70 p-1">
        <button
          type="button"
          onClick={() => setTab('create_new')}
          className={`inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl text-sm font-bold transition ${
            tab === 'create_new'
              ? 'bg-white text-blue-700 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <PlusCircle className="h-4 w-4" />
          快記新事項
        </button>
        <button
          type="button"
          onClick={() => setTab('update_status')}
          className={`inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl text-sm font-bold transition ${
            tab === 'update_status'
              ? 'bg-white text-blue-700 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Zap className="h-4 w-4" />
          快更 Status
        </button>
      </div>

      {tab === 'create_new' ? (
        <form onSubmit={handleCreate} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="space-y-1.5">
            <div className="text-xs font-semibold text-slate-600">類型選擇</div>
            <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
              {(
                [
                  { value: 'self', label: '🔴 短期自辦' },
                  { value: 'comm', label: '💬 溝通/Issue' },
                  { value: 'delegated', label: '📣 交辦確認' },
                  { value: 'thinking', label: '🧠 長期思考' },
                  { value: 'project', label: '📁 專案' },
                  { value: 'system_log', label: '🛠️ 系統日誌' },
                ] as const
              ).map((item) => (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => setCreateKind(item.value)}
                  className={`min-h-[40px] rounded-xl border px-2 text-xs font-semibold transition ${
                    createKind === item.value
                      ? 'border-blue-600 bg-blue-600 text-white shadow-sm'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <VoiceInput
            id="quick-title-input"
            label={
              createKind === 'project'
                ? '專案名稱 *'
                : createKind === 'system_log'
                  ? '系統日誌名稱 *'
                  : '任務標題 *'
            }
            value={title}
            onChange={setTitle}
            placeholder="輸入或點擊右側 🎤 語音輸入..."
          />

          <PrioritySelector value={priority} onChange={setPriority} />

          {createKind !== 'thinking' && createKind !== 'project' && createKind !== 'system_log' && (
            <QuickDatePicker value={dueDate} onChange={setDueDate} />
          )}

          <ChipSelector
            label="系統名稱（可多選）"
            options={systemOptions}
            selected={systems}
            onChange={(v) => setSystems(v as string[])}
            multiple
          />

          {createKind !== 'self' && (
            <>
              <ChipSelector
                label="人員名單（可多選）"
                options={personOptions}
                selected={people}
                onChange={(v) => setPeople(v as string[])}
                multiple
              />
              <ChipSelector
                label="部門 / 溝通對象（可多選）"
                options={deptOptions}
                selected={departments}
                onChange={(v) => setDepartments(v as string[])}
                multiple
              />
            </>
          )}

          {(createKind === 'comm' || createKind === 'delegated' || createKind === 'thinking') && (
            <ChipSelector
              label="所屬專案（單選，選填）"
              options={activeProjects.map((p) => ({ value: p.id, label: p.name }))}
              selected={projectId}
              onChange={(v) => setProjectId(v as string)}
            />
          )}

          {(createKind === 'comm' || createKind === 'thinking') && (
            <ChipSelector
              label="所屬系統日誌（單選，系統異常轉 Issue 用）"
              options={activeSystemLogs.map((s) => ({ value: s.id, label: s.name }))}
              selected={systemLogId}
              onChange={(v) => setSystemLogId(v as string)}
            />
          )}

          {createKind === 'project' && (
            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
              <VoiceInput label="Background（專案背景）" value={prjBg} onChange={setPrjBg} multiline rows={2} />
              <VoiceInput label="Objective（專案目標）" value={prjObj} onChange={setPrjObj} multiline rows={2} />
              <VoiceInput label="Scope & Plan（範圍與計畫）" value={prjPlan} onChange={setPrjPlan} multiline rows={2} />
              <VoiceInput label="Progress（整體進度）" value={prjProg} onChange={setPrjProg} />
            </div>
          )}

          <VoiceInput
            label="補充說明（選填）"
            value={description}
            onChange={setDescription}
            multiline
            rows={2}
            placeholder="補充背景脈絡或細節..."
          />

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-600">
              <input
                type="checkbox"
                checked={keepCreating}
                onChange={(e) => setKeepCreating(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-blue-600"
              />
              儲存後留在此頁連記下一筆
            </label>
            <button
              type="submit"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-blue-600 px-6 py-2.5 text-sm font-bold text-white shadow hover:bg-blue-700"
            >
              <Check className="h-4 w-4" />
              立即儲存
            </button>
          </div>
        </form>
      ) : (
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { value: 'all', label: '全部可更新項' },
                { value: 'delegated', label: '📣 交辦' },
                { value: 'comm', label: '💬 溝通/Issue' },
                { value: 'project', label: '📁 專案' },
                { value: 'system_log', label: '🛠️ 系統日誌' },
                { value: 'thinking', label: '🧠 長期思考' },
              ] as const
            ).map((f) => (
              <button
                key={f.value}
                type="button"
                onClick={() => setTargetFilter(f.value)}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
                  targetFilter === f.value
                    ? 'bg-slate-900 text-white'
                    : 'border border-slate-200 bg-slate-50 text-slate-700'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <VoiceInput
            value={searchPick}
            onChange={setSearchPick}
            placeholder="快速篩選項目名稱（不含短期自辦）..."
          />

          <div className="max-h-52 space-y-1.5 overflow-y-auto rounded-xl border border-slate-100 bg-slate-50 p-2">
            {candidates.length === 0 ? (
              <p className="py-4 text-center text-xs text-slate-400">查無符合的可更新項目</p>
            ) : (
              candidates.map((c) => {
                const key = `${c.targetType}:${c.targetId}`;
                const active = selectedKey === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => handleSelectCandidate(c)}
                    className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs transition ${
                      active
                        ? 'border-blue-600 bg-blue-50 text-blue-900'
                        : 'border-white bg-white text-slate-800 hover:border-slate-200'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <span className="mr-1.5 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                        {c.kindLabel}
                      </span>
                      <span className="font-semibold">{c.title}</span>
                    </div>
                    {c.latestStatusAt && (
                      <span className="shrink-0 text-[11px] text-slate-400">
                        {c.latestStatusAt}
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>

          {selectedCandidate && (
            <div className="space-y-3 rounded-2xl border border-blue-200 bg-blue-50/40 p-3.5">
              <div className="text-xs font-bold text-blue-900">
                正在更新：{selectedCandidate.title}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="date"
                  aria-label="更新日期"
                  value={logDate}
                  onChange={(e) => setLogDate(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                />
                {(
                  [
                    { value: 'update', label: '📝 一般進度' },
                    { value: 'chased', label: '📣 已催辦' },
                    { value: 'meeting', label: '💬 會議討論' },
                    { value: 'incident', label: '🚨 異常處理' },
                    { value: 'upgrade', label: '🔧 升級作業' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.value}
                    type="button"
                    onClick={() => setLogTag(t.value)}
                    className={`rounded-full border px-2.5 py-1 text-xs font-medium ${
                      logTag === t.value
                        ? 'border-blue-600 bg-blue-600 text-white'
                        : 'border-slate-200 bg-white text-slate-700'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {quickNotes.map((qn) => (
                  <button
                    key={qn.id}
                    type="button"
                    onClick={() => handleSubmitStatus(qn.label)}
                    className="rounded-full border border-blue-300 bg-white px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-600 hover:text-white"
                  >
                    ⚡ 一鍵送出：{qn.label}
                  </button>
                ))}
              </div>

              <VoiceInput
                label="或自訂進度／Event 描述"
                value={logNote}
                onChange={setLogNote}
                multiline
                rows={2}
                placeholder="輸入或 🎤 語音補充進度..."
              />

              {selectedCommTask && (
                <div className="rounded-xl border border-slate-200 bg-white p-2.5">
                  <button
                    type="button"
                    onClick={() => setShowSnapshotEdit((p) => !p)}
                    className="text-xs font-semibold text-blue-700"
                  >
                    {showSnapshotEdit ? '▼ 收起最新結論快照' : '▶ 順便更新決策點／結論／殘留問題'}
                  </button>
                  {showSnapshotEdit && (
                    <div className="mt-2.5 space-y-2">
                      <VoiceInput label="決策點" value={snapDecision} onChange={setSnapDecision} />
                      <VoiceInput label="結論" value={snapConclusion} onChange={setSnapConclusion} multiline rows={2} />
                      <VoiceInput label="殘留問題" value={snapResidual} onChange={setSnapResidual} multiline rows={2} />
                    </div>
                  )}
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => handleSubmitStatus()}
                  className="min-h-[42px] rounded-xl bg-blue-600 px-5 text-xs font-bold text-white shadow hover:bg-blue-700"
                >
                  送出 Status 更新
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
