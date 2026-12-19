import React, { useEffect, useState } from 'react';
import { Download, Plus, Save, Trash2 } from 'lucide-react';
import { formatProjectBriefCopy } from '../../domain/copyTemplates';
import { exportProjectToMarkdown, exportProjectsToJson } from '../../domain/projectImportExport';
import { useTaskBoard } from '../../hooks/useTaskBoard';
import type { Priority, ProjectStatus } from '../../types/models';
import { ChipSelector } from '../common/ChipSelector';
import { CopyButton } from '../common/CopyButton';
import { Modal } from '../common/Modal';
import { PrioritySelector } from '../common/PrioritySelector';
import { StatusTimeline } from '../common/StatusTimeline';
import { VoiceInput } from '../common/VoiceInput';

interface ProjectDetailModalProps {
  projectId: string | null;
  onClose: () => void;
  onOpenTask: (taskId: string) => void;
}

function triggerDownload(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export const ProjectDetailModal: React.FC<ProjectDetailModalProps> = ({
  projectId,
  onClose,
  onOpenTask,
}) => {
  const { data, getOptionsByCategory, upsertProject, deleteProject, upsertTask, showToast } =
    useTaskBoard();

  const project = projectId ? data.projects.find((p) => p.id === projectId) || null : null;

  const [name, setName] = useState('');
  const [status, setStatus] = useState<ProjectStatus>('active');
  const [priority, setPriority] = useState<Priority>('medium');
  const [systems, setSystems] = useState<string[]>([]);
  const [people, setPeople] = useState<string[]>([]);
  const [departments, setDepartments] = useState<string[]>([]);
  const [background, setBackground] = useState('');
  const [objective, setObjective] = useState('');
  const [scopeAndPlan, setScopeAndPlan] = useState('');
  const [progress, setProgress] = useState('');
  const [description, setDescription] = useState('');
  const [newIssueTitle, setNewIssueTitle] = useState('');

  useEffect(() => {
    if (!project) return;
    setName(project.name);
    setStatus(project.status);
    setPriority(project.priority);
    setSystems(project.systems);
    setPeople(project.people);
    setDepartments(project.departments);
    setBackground(project.background);
    setObjective(project.objective);
    setScopeAndPlan(project.scope_and_plan);
    setProgress(project.progress);
    setDescription(project.description);
  }, [project]);

  if (!project) return null;

  const childIssues = data.tasks.filter(
    (t) => t.project_id === project.id && t.status !== 'deleted',
  );
  const openIssues = childIssues.filter((t) => t.status === 'open');
  const projectLogs = data.statusLogs.filter(
    (l) => l.target_type === 'project' && l.target_id === project.id,
  );

  const draftProject = {
    ...project,
    name: name.trim() || project.name,
    status,
    priority,
    systems,
    people,
    departments,
    background,
    objective,
    scope_and_plan: scopeAndPlan,
    progress,
    description,
  };

  const handleSave = () => {
    if (!name.trim()) {
      showToast('專案名稱不可空白', 'error');
      return;
    }
    upsertProject(draftProject);
    showToast('已儲存專案基本資料', 'success');
  };

  const handleAddIssue = () => {
    const title = newIssueTitle.trim();
    if (!title) return;
    const created = upsertTask({
      type: 'comm',
      title,
      project_id: project.id,
      systems: [...systems],
      priority: 'medium',
    });
    setNewIssueTitle('');
    showToast('已於專案下登記 Issue', 'success');
    onOpenTask(created.id);
  };

  return (
    <Modal
      open={Boolean(project)}
      title={project.name}
      onClose={onClose}
      headerExtra={
        <CopyButton
          text={formatProjectBriefCopy(draftProject, openIssues)}
          label="複製摘要"
        />
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { value: 'active', label: '進行中' },
                { value: 'on_hold', label: '暫緩' },
                { value: 'completed', label: '已結案' },
              ] as const
            ).map((s) => (
              <button
                key={s.value}
                type="button"
                onClick={() => setStatus(s.value)}
                className={`rounded-full px-3 py-1 text-xs font-semibold ${
                  status === s.value
                    ? 'bg-blue-600 text-white'
                    : 'border border-slate-200 bg-white text-slate-600'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                triggerDownload(
                  `${draftProject.name}.md`,
                  exportProjectToMarkdown(draftProject, openIssues, projectLogs),
                  'text/markdown;charset=utf-8',
                )
              }
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" />
              Markdown
            </button>
            <button
              type="button"
              onClick={() =>
                triggerDownload(
                  `${draftProject.name}.json`,
                  exportProjectsToJson([draftProject]),
                  'application/json;charset=utf-8',
                )
              }
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" />
              JSON
            </button>
            <button
              type="button"
              onClick={() => {
                deleteProject(project.id);
                showToast('已刪除專案', 'info');
                onClose();
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-100"
            >
              <Trash2 className="h-3.5 w-3.5" />
              刪除
            </button>
          </div>
        </div>

        <VoiceInput label="專案名稱" value={name} onChange={setName} />
        <PrioritySelector value={priority} onChange={setPriority} />

        <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
          <h4 className="text-sm font-bold text-slate-800">專案基本資料（匯出／簡報核心欄位）</h4>
          <VoiceInput
            label="Background（專案背景與現況痛點）"
            value={background}
            onChange={setBackground}
            multiline
            rows={2}
            placeholder="為何啟動本專案..."
          />
          <VoiceInput
            label="Objective（專案目標與驗收指標）"
            value={objective}
            onChange={setObjective}
            multiline
            rows={2}
            placeholder="預期達成的具體目標..."
          />
          <VoiceInput
            label="Scope & Plan（範圍與階段計畫）"
            value={scopeAndPlan}
            onChange={setScopeAndPlan}
            multiline
            rows={2}
            placeholder="各階段範圍、里程碑..."
          />
          <VoiceInput
            label="Progress（整體進度摘要）"
            value={progress}
            onChange={setProgress}
            placeholder="例如：65% - Phase 1 完成 UAT..."
          />
          <VoiceInput
            label="其他補充備註（選填）"
            value={description}
            onChange={setDescription}
            placeholder="其他備註..."
          />
        </div>

        <ChipSelector
          label="關聯系統（多選）"
          options={getOptionsByCategory('system').map((o) => o.label)}
          selected={systems}
          onChange={(v) => setSystems(v as string[])}
          multiple
        />
        <ChipSelector
          label="相關人員（多選）"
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
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700"
          >
            <Save className="h-4 w-4" />
            儲存專案資料
          </button>
        </div>

        <StatusTimeline targetType="project" targetId={project.id} />

        {/* Linked Project Issues */}
        <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-white p-3.5">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-bold text-slate-800">
              專案底下 Issues ({openIssues.length} 待決議 / 共 {childIssues.length})
            </h4>
          </div>
          <div className="flex gap-2">
            <div className="flex-1">
              <VoiceInput
                value={newIssueTitle}
                onChange={setNewIssueTitle}
                placeholder="快速在此專案下登記新 Issue..."
              />
            </div>
            <button
              type="button"
              onClick={handleAddIssue}
              disabled={!newIssueTitle.trim()}
              className="inline-flex min-h-[42px] items-center gap-1 rounded-xl bg-indigo-600 px-3.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:bg-slate-300"
            >
              <Plus className="h-4 w-4" />
              登記 Issue
            </button>
          </div>
          {childIssues.length === 0 ? (
            <p className="text-xs text-slate-400">尚未登記專案 Issue</p>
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
