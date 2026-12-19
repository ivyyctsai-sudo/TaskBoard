import React, { useEffect, useState } from 'react';
import { ArrowUpRight, Brain, CheckCircle2, RotateCcw, Save, Trash2 } from 'lucide-react';
import { formatCommConclusionCopy } from '../../domain/copyTemplates';
import { canPromoteResidual } from '../../domain/residualFlow';
import { canAttachStatusLog } from '../../domain/statusLogs';
import { useTaskBoard } from '../../hooks/useTaskBoard';
import type { Priority, Task, TaskStatus } from '../../types/models';
import { ChipSelector } from '../common/ChipSelector';
import { CopyButton } from '../common/CopyButton';
import { Modal } from '../common/Modal';
import { PrioritySelector } from '../common/PrioritySelector';
import { QuickDatePicker } from '../common/QuickDatePicker';
import { StatusTimeline } from '../common/StatusTimeline';
import { VoiceInput } from '../common/VoiceInput';

interface TaskDetailModalProps {
  taskId: string | null;
  onClose: () => void;
  onOpenTask: (id: string) => void;
  onOpenProject: (id: string) => void;
  onOpenSystemLog: (id: string) => void;
}

const TYPE_BADGE: Record<Task['type'], { label: string; cls: string }> = {
  self: { label: '短期自辦', cls: 'bg-red-100 text-red-700' },
  comm: { label: '溝通 / Issue', cls: 'bg-blue-100 text-blue-700' },
  delegated: { label: '交辦確認', cls: 'bg-amber-100 text-amber-800' },
  thinking: { label: '長期思考', cls: 'bg-purple-100 text-purple-800' },
};

export const TaskDetailModal: React.FC<TaskDetailModalProps> = ({
  taskId,
  onClose,
  onOpenTask,
  onOpenProject,
  onOpenSystemLog,
}) => {
  const {
    data,
    getOptionsByCategory,
    upsertTask,
    deleteTask,
    promoteResidual,
    showToast,
  } = useTaskBoard();

  const task = taskId ? data.tasks.find((t) => t.id === taskId) || null : null;

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<Priority>('medium');
  const [dueDate, setDueDate] = useState('');
  const [projectId, setProjectId] = useState('');
  const [systemLogId, setSystemLogId] = useState('');
  const [systems, setSystems] = useState<string[]>([]);
  const [people, setPeople] = useState<string[]>([]);
  const [departments, setDepartments] = useState<string[]>([]);
  const [decisionPoint, setDecisionPoint] = useState('');
  const [conclusion, setConclusion] = useState('');
  const [residualRisk, setResidualRisk] = useState('');

  useEffect(() => {
    if (!task) return;
    setTitle(task.title);
    setDescription(task.description);
    setPriority(task.priority);
    setDueDate(task.due_date);
    setProjectId(task.project_id);
    setSystemLogId(task.system_log_id);
    setSystems(task.systems);
    setPeople(task.people);
    setDepartments(task.departments);
    setDecisionPoint(task.decision_point);
    setConclusion(task.conclusion);
    setResidualRisk(task.residual_risk);
  }, [task]);

  if (!task) return null;

  const systemOptions = getOptionsByCategory('system').map((o) => o.label);
  const peopleOptions = getOptionsByCategory('person').map((o) => o.label);
  const deptOptions = getOptionsByCategory('department').map((o) => o.label);
  const activeProjects = data.projects.filter((p) => p.status === 'active' || p.id === projectId);
  const activeSystemLogs = data.systemLogs.filter((s) => s.status === 'active' || s.id === systemLogId);

  const projectName = data.projects.find((p) => p.id === projectId)?.name;
  const systemLogName = data.systemLogs.find((s) => s.id === systemLogId)?.name;
  const sourceComm = task.source_task_id
    ? data.tasks.find((t) => t.id === task.source_task_id)
    : undefined;
  const promotedThinking = task.residual_promoted_task_id
    ? data.tasks.find((t) => t.id === task.residual_promoted_task_id)
    : undefined;

  const draftTask: Task = {
    ...task,
    title: title.trim() || task.title,
    description,
    priority,
    due_date: dueDate,
    project_id: projectId,
    system_log_id: systemLogId,
    systems,
    people,
    departments,
    decision_point: decisionPoint,
    conclusion,
    residual_risk: residualRisk,
  };

  const persistDraft = (overrideStatus?: TaskStatus) => {
    upsertTask({
      id: task.id,
      title: title.trim() || task.title,
      description,
      priority,
      due_date: dueDate,
      project_id: projectId,
      system_log_id: systemLogId,
      systems,
      people,
      departments,
      decision_point: decisionPoint,
      conclusion,
      residual_risk: residualRisk,
      ...(overrideStatus ? { status: overrideStatus } : {}),
    });
  };

  const handleSave = () => {
    if (!title.trim()) {
      showToast('標題不可空白', 'error');
      return;
    }
    persistDraft();
    showToast('已儲存變更', 'success');
  };

  const handlePromote = () => {
    try {
      persistDraft();
      const created = promoteResidual(task.id);
      showToast('已將殘留問題轉入長期思考分區', 'success');
      onOpenTask(created.id);
    } catch (err) {
      showToast(err instanceof Error ? err.message : '轉入失敗', 'error');
    }
  };

  const canPromoteCheck = canPromoteResidual(draftTask);
  const typeMeta = TYPE_BADGE[task.type];

  return (
    <Modal
      open={Boolean(task)}
      title={task.title}
      onClose={onClose}
      headerExtra={
        task.type === 'comm' ? (
          <CopyButton
            text={formatCommConclusionCopy(draftTask, { projectName, systemLogName })}
            label="複製結論"
          />
        ) : null
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${typeMeta.cls}`}>
              {typeMeta.label}
            </span>
            <span
              className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                task.status === 'done'
                  ? 'bg-emerald-100 text-emerald-700'
                  : 'bg-slate-100 text-slate-700'
              }`}
            >
              {task.status === 'done' ? '已完成 / 已決議' : '進行中'}
            </span>
            {projectName && (
              <button
                type="button"
                onClick={() => onOpenProject(projectId)}
                className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700 hover:bg-indigo-100"
              >
                專案：{projectName}
                <ArrowUpRight className="h-3 w-3" />
              </button>
            )}
            {systemLogName && (
              <button
                type="button"
                onClick={() => onOpenSystemLog(systemLogId)}
                className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-2.5 py-1 text-xs font-medium text-teal-700 hover:bg-teal-100"
              >
                系統日誌：{systemLogName}
                <ArrowUpRight className="h-3 w-3" />
              </button>
            )}
            {sourceComm && (
              <button
                type="button"
                onClick={() => onOpenTask(sourceComm.id)}
                className="inline-flex items-center gap-1 rounded-full bg-purple-50 px-2.5 py-1 text-xs font-medium text-purple-700 hover:bg-purple-100"
              >
                源自 Issue：{sourceComm.title}
                <ArrowUpRight className="h-3 w-3" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                const nextStatus: TaskStatus = task.status === 'done' ? 'open' : 'done';
                persistDraft(nextStatus);
                showToast(nextStatus === 'done' ? '已標記為完成' : '已重新開啟為進行中', 'success');
              }}
              className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold ${
                task.status === 'done'
                  ? 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  : 'bg-emerald-600 text-white hover:bg-emerald-700'
              }`}
            >
              {task.status === 'done' ? (
                <>
                  <RotateCcw className="h-3.5 w-3.5" />
                  重開
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  結案完成
                </>
              )}
            </button>
            <button
              type="button"
              aria-label="刪除任務"
              onClick={() => {
                deleteTask(task.id, task.type === 'thinking');
                showToast('已刪除項目', 'info');
                onClose();
              }}
              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-100"
            >
              <Trash2 className="h-3.5 w-3.5" />
              刪除
            </button>
          </div>
        </div>

        <VoiceInput label="標題" value={title} onChange={setTitle} />
        <VoiceInput
          label="詳細說明 / 補充描述"
          value={description}
          onChange={setDescription}
          multiline
          rows={2}
        />

        <PrioritySelector value={priority} onChange={setPriority} />

        {task.type !== 'thinking' && (
          <QuickDatePicker value={dueDate} onChange={setDueDate} />
        )}

        <ChipSelector
          label="系統名稱（可多選）"
          options={systemOptions}
          selected={systems}
          onChange={(v) => setSystems(v as string[])}
          multiple
        />

        {task.type !== 'self' && (
          <>
            <ChipSelector
              label="相關人員 / 交辦對象（可多選）"
              options={peopleOptions}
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
            <ChipSelector
              label="所屬專案（單選）"
              options={activeProjects.map((p) => ({ value: p.id, label: p.name }))}
              selected={projectId}
              onChange={(v) => setProjectId(v as string)}
            />
          </>
        )}

        {(task.type === 'comm' || task.type === 'thinking') && (
          <ChipSelector
            label="所屬系統日誌（單選，系統異常 Issue 用）"
            options={activeSystemLogs.map((s) => ({ value: s.id, label: s.name }))}
            selected={systemLogId}
            onChange={(v) => setSystemLogId(v as string)}
          />
        )}

        {task.type === 'comm' && (
          <div className="space-y-3 rounded-2xl border border-blue-200 bg-blue-50/50 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-sm font-bold text-blue-900">唯一最新結論快照</h4>
              {promotedThinking && (
                <button
                  type="button"
                  onClick={() => onOpenTask(promotedThinking.id)}
                  className="inline-flex items-center gap-1 rounded-full bg-purple-100 px-2.5 py-1 text-xs font-semibold text-purple-800 hover:bg-purple-200"
                >
                  <Brain className="h-3.5 w-3.5" />
                  已轉入長期思考（點此檢視）
                </button>
              )}
            </div>
            <VoiceInput
              label="決策點 (Decision Point)"
              value={decisionPoint}
              onChange={setDecisionPoint}
              placeholder="本次需要決定的關鍵議題..."
            />
            <VoiceInput
              label="結論 (Conclusion)"
              value={conclusion}
              onChange={setConclusion}
              multiline
              rows={2}
              placeholder="最終拍板的作法或結論..."
            />
            <VoiceInput
              label="殘留問題 (Residual Risk — 同意暫不處理的已知風險)"
              value={residualRisk}
              onChange={setResidualRisk}
              multiline
              rows={2}
              placeholder="大家同意暫不處理的風險，可一鍵轉入長期思考..."
            />
            {canPromoteCheck.ok && (
              <button
                type="button"
                onClick={handlePromote}
                className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl bg-purple-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-purple-700"
              >
                <Brain className="h-4 w-4" />
                一鍵將殘留問題轉入「長期思考」
              </button>
            )}
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="button"
            onClick={handleSave}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-blue-600 px-5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-700"
          >
            <Save className="h-4 w-4" />
            儲存欄位變更
          </button>
        </div>

        {canAttachStatusLog('task', task.type) && (
          <StatusTimeline
            targetType="task"
            targetId={task.id}
            defaultTag={task.type === 'delegated' ? 'chased' : task.type === 'comm' ? 'meeting' : 'update'}
          />
        )}
      </div>
    </Modal>
  );
};
