import React, { useMemo, useState } from 'react';
import {
  Brain,
  CheckCircle2,
  Download,
  FolderKanban,
  Megaphone,
  Plus,
  ServerCrash,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import {
  formatCommConclusionCopy,
  formatPersonChaseListCopy,
  formatProjectBriefCopy,
  formatSystemLogCopy,
} from '../../domain/copyTemplates';
import { formatShortDate, getOverdueDays, getTodayTaipei } from '../../domain/dateUtils';
import { sortOpenSelfTasks } from '../../domain/linePushBuilder';
import { exportProjectsToCsv, exportProjectsToJson } from '../../domain/projectImportExport';
import { groupDelegatedByPerson } from '../../domain/searchEngine';
import { useTaskBoard } from '../../hooks/useTaskBoard';
import { CopyButton } from '../common/CopyButton';
import { VoiceInput } from '../common/VoiceInput';

export type CategorySubTab =
  | 'self'
  | 'comm'
  | 'delegated'
  | 'project'
  | 'system_log'
  | 'thinking';

interface CategoryHubViewProps {
  activeSubTab: CategorySubTab;
  onChangeSubTab: (tab: CategorySubTab) => void;
  onOpenTask: (id: string) => void;
  onOpenProject: (id: string) => void;
  onOpenSystemLog: (id: string) => void;
  onOpenProjectImport: () => void;
}

const SUB_TABS: Array<{ key: CategorySubTab; label: string }> = [
  { key: 'self', label: '短期自辦' },
  { key: 'comm', label: '溝通 / Issue' },
  { key: 'delegated', label: '交辦確認' },
  { key: 'project', label: '進行中專案' },
  { key: 'system_log', label: '系統日誌' },
  { key: 'thinking', label: '長期思考' },
];

function downloadBlob(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export const CategoryHubView: React.FC<CategoryHubViewProps> = ({
  activeSubTab,
  onChangeSubTab,
  onOpenTask,
  onOpenProject,
  onOpenSystemLog,
  onOpenProjectImport,
}) => {
  const {
    data,
    upsertTask,
    deleteTask,
    upsertProject,
    upsertSystemLog,
    addStatusLog,
    showToast,
  } = useTaskBoard();

  const todayStr = getTodayTaipei();
  const [commTab, setCommTab] = useState<'open' | 'done'>('open');
  const [delegatedMode, setDelegatedMode] = useState<'by_date' | 'by_person'>('by_person');
  const [newProjectName, setNewProjectName] = useState('');
  const [newSysLogName, setNewSysLogName] = useState('');

  const projectNames = useMemo(
    () => Object.fromEntries(data.projects.map((p) => [p.id, p.name])),
    [data.projects],
  );
  const sysLogNames = useMemo(
    () => Object.fromEntries(data.systemLogs.map((s) => [s.id, s.name])),
    [data.systemLogs],
  );

  // 1. Self tasks
  const selfOpen = useMemo(
    () =>
      sortOpenSelfTasks(
        data.tasks.filter((t) => t.type === 'self' && t.status === 'open'),
        todayStr,
      ),
    [data.tasks, todayStr],
  );
  const selfDone = useMemo(
    () =>
      data.tasks
        .filter((t) => t.type === 'self' && t.status === 'done')
        .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
        .slice(0, 15),
    [data.tasks],
  );

  // 2. Comm tasks
  const commTasks = useMemo(
    () =>
      data.tasks
        .filter((t) => t.type === 'comm' && t.status === commTab)
        .sort((a, b) => b.updated_at.localeCompare(a.updated_at)),
    [data.tasks, commTab],
  );

  // 3. Delegated tasks
  const delegatedByDate = useMemo(
    () =>
      data.tasks
        .filter((t) => t.type === 'delegated' && t.status === 'open')
        .sort((a, b) => {
          if (a.due_date && b.due_date) return a.due_date.localeCompare(b.due_date);
          if (a.due_date) return -1;
          if (b.due_date) return 1;
          return b.updated_at.localeCompare(a.updated_at);
        }),
    [data.tasks],
  );
  const delegatedByPerson = useMemo(
    () => groupDelegatedByPerson(data.tasks, 'open'),
    [data.tasks],
  );

  // 6. Thinking tasks
  const thinkingTasks = useMemo(
    () =>
      data.tasks
        .filter((t) => t.type === 'thinking' && t.status === 'open')
        .sort((a, b) => b.updated_at.localeCompare(a.updated_at)),
    [data.tasks],
  );

  return (
    <div className="space-y-4">
      {/* Sub-tab bar */}
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {SUB_TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => onChangeSubTab(t.key)}
            className={`shrink-0 rounded-full px-3.5 py-2 text-xs font-bold transition ${
              activeSubTab === t.key
                ? 'bg-blue-600 text-white shadow-sm'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* 1. Self */}
      {activeSubTab === 'self' && (
        <div className="space-y-4">
          <div className="space-y-2">
            <h3 className="text-sm font-bold text-slate-800">進行中短期自辦 ({selfOpen.length})</h3>
            {selfOpen.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-slate-200 bg-white p-6 text-center text-xs text-slate-400">
                目前無進行中自辦項目
              </p>
            ) : (
              selfOpen.map((task) => {
                const od = getOverdueDays(task.due_date, todayStr);
                const badge =
                  od === null
                    ? '無期限'
                    : od > 0
                      ? `逾期 ${od} 天`
                      : od === 0
                        ? '今日到期'
                        : `${formatShortDate(task.due_date)} 到期`;
                return (
                  <div
                    key={task.id}
                    onClick={() => onOpenTask(task.id)}
                    className="flex cursor-pointer items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm hover:border-blue-300"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap gap-1.5">
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                          {badge}
                        </span>
                        {task.systems.map((s) => (
                          <span key={s} className="rounded-full bg-blue-50 px-2 py-0.5 text-[11px] text-blue-700">
                            {s}
                          </span>
                        ))}
                      </div>
                      <div className="text-sm font-semibold text-slate-900">{task.title}</div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        upsertTask({ id: task.id, status: 'done' });
                        showToast('已完成自辦項目', 'success');
                      }}
                      className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      完成
                    </button>
                  </div>
                );
              })
            )}
          </div>

          {selfDone.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-bold text-slate-500">最近已完成 ({selfDone.length})</h3>
              {selfDone.map((t) => (
                <div
                  key={t.id}
                  onClick={() => onOpenTask(t.id)}
                  className="cursor-pointer rounded-xl border border-slate-100 bg-white/70 px-3.5 py-2.5 text-xs text-slate-400 line-through"
                >
                  {t.title}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 2. Comm / Issue */}
      {activeSubTab === 'comm' && (
        <div className="space-y-3">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setCommTab('open')}
              className={`rounded-xl px-4 py-2 text-xs font-bold ${
                commTab === 'open'
                  ? 'bg-blue-600 text-white'
                  : 'border border-slate-200 bg-white text-slate-600'
              }`}
            >
              待決議
            </button>
            <button
              type="button"
              onClick={() => setCommTab('done')}
              className={`rounded-xl px-4 py-2 text-xs font-bold ${
                commTab === 'done'
                  ? 'bg-emerald-600 text-white'
                  : 'border border-slate-200 bg-white text-slate-600'
              }`}
            >
              已決議結論庫
            </button>
          </div>

          {commTasks.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-slate-200 bg-white p-6 text-center text-xs text-slate-400">
              此分區暫無項目
            </p>
          ) : (
            commTasks.map((task) => {
              const pName = projectNames[task.project_id];
              const sName = sysLogNames[task.system_log_id];
              return (
                <div
                  key={task.id}
                  onClick={() => onOpenTask(task.id)}
                  className="cursor-pointer space-y-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm hover:border-blue-300"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap gap-1.5">
                        {pName && (
                          <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">
                            專案：{pName}
                          </span>
                        )}
                        {sName && (
                          <span className="rounded-full bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-teal-700">
                            系統日誌：{sName}
                          </span>
                        )}
                        {task.systems.map((s) => (
                          <span key={s} className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600">
                            {s}
                          </span>
                        ))}
                      </div>
                      <div className="text-sm font-bold text-slate-900">{task.title}</div>
                    </div>
                    <CopyButton
                      text={formatCommConclusionCopy(task, {
                        projectName: pName,
                        systemLogName: sName,
                      })}
                      label="複製結論"
                    />
                  </div>
                  {(task.decision_point || task.conclusion || task.residual_risk) && (
                    <div className="space-y-1 rounded-xl bg-blue-50/60 p-2.5 text-xs text-slate-700">
                      {task.decision_point && (
                        <div>
                          <span className="font-semibold text-blue-900">決策點：</span>
                          {task.decision_point}
                        </div>
                      )}
                      {task.conclusion && (
                        <div>
                          <span className="font-semibold text-blue-900">結論：</span>
                          {task.conclusion}
                        </div>
                      )}
                      {task.residual_risk && (
                        <div>
                          <span className="font-semibold text-purple-800">殘留問題：</span>
                          {task.residual_risk}
                        </div>
                      )}
                    </div>
                  )}
                  {task.latest_status && (
                    <div className="text-xs text-slate-500">
                      最新進度 ({formatShortDate(task.latest_status_at)})：{task.latest_status}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* 3. Delegated */}
      {activeSubTab === 'delegated' && (
        <div className="space-y-3">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setDelegatedMode('by_person')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold ${
                delegatedMode === 'by_person'
                  ? 'bg-amber-500 text-white'
                  : 'border border-slate-200 bg-white text-slate-600'
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              按人分組檢視
            </button>
            <button
              type="button"
              onClick={() => setDelegatedMode('by_date')}
              className={`rounded-xl px-4 py-2 text-xs font-bold ${
                delegatedMode === 'by_date'
                  ? 'bg-amber-500 text-white'
                  : 'border border-slate-200 bg-white text-slate-600'
              }`}
            >
              依到期日排序
            </button>
          </div>

          {delegatedMode === 'by_person' ? (
            delegatedByPerson.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-slate-200 bg-white p-6 text-center text-xs text-slate-400">
                目前無進行中的交辦確認項目
              </p>
            ) : (
              delegatedByPerson.map((group) => (
                <div
                  key={group.person}
                  className="space-y-2.5 rounded-2xl border border-amber-200 bg-white p-4 shadow-sm"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-900">
                        @{group.person}
                      </span>
                      <span className="text-xs font-semibold text-slate-500">
                        共 {group.tasks.length} 件待確認
                      </span>
                    </div>
                    <CopyButton
                      text={formatPersonChaseListCopy(group.person, group.tasks, todayStr)}
                      label="複製該員待催清單"
                    />
                  </div>
                  <div className="space-y-1.5">
                    {group.tasks.map((task) => (
                      <div
                        key={`${group.person}:${task.id}`}
                        onClick={() => onOpenTask(task.id)}
                        className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-xs hover:border-amber-300"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="font-semibold text-slate-900">{task.title}</div>
                          <div className="text-[11px] text-slate-500">
                            {task.due_date ? `Due: ${formatShortDate(task.due_date)}` : '無押日期'}
                            {task.latest_status ? `｜${task.latest_status}` : '｜尚未催辦'}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            addStatusLog({
                              target_type: 'task',
                              target_id: task.id,
                              log_date: todayStr,
                              note: '已催辦，待回覆',
                              tag: 'chased',
                            });
                            showToast(`已記錄催辦 @${group.person}`, 'success');
                          }}
                          className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-amber-500 px-2.5 py-1 text-[11px] font-semibold text-white"
                        >
                          <Megaphone className="h-3 w-3" />
                          記已催辦
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              ))
            )
          ) : (
            <div className="space-y-2">
              {delegatedByDate.map((task) => (
                <div
                  key={task.id}
                  onClick={() => onOpenTask(task.id)}
                  className="cursor-pointer rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm"
                >
                  <div className="flex flex-wrap gap-1.5">
                    {task.due_date && (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900">
                        Due {formatShortDate(task.due_date)}
                      </span>
                    )}
                    {task.people.map((p) => (
                      <span key={p} className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-700">
                        @{p}
                      </span>
                    ))}
                  </div>
                  <div className="mt-1 text-sm font-bold text-slate-900">{task.title}</div>
                  {task.latest_status && (
                    <div className="mt-1 text-xs text-slate-500">{task.latest_status}</div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 4. Projects */}
      {activeSubTab === 'project' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-3">
            <div className="flex flex-1 gap-2 min-w-[220px]">
              <div className="flex-1">
                <VoiceInput
                  value={newProjectName}
                  onChange={setNewProjectName}
                  placeholder="輸入新專案名稱快速建立..."
                />
              </div>
              <button
                type="button"
                disabled={!newProjectName.trim()}
                onClick={() => {
                  const created = upsertProject({ name: newProjectName.trim() });
                  setNewProjectName('');
                  showToast('已建立專案，可補充 Background/Objective', 'success');
                  onOpenProject(created.id);
                }}
                className="inline-flex min-h-[42px] items-center gap-1 rounded-xl bg-indigo-600 px-3.5 text-xs font-bold text-white disabled:bg-slate-300"
              >
                <Plus className="h-4 w-4" />
                新增專案
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={onOpenProjectImport}
                className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-blue-200 bg-blue-50 px-3 text-xs font-semibold text-blue-700 hover:bg-blue-100"
              >
                <Upload className="h-3.5 w-3.5" />
                匯入專案
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadBlob(
                    `projects-${todayStr}.csv`,
                    exportProjectsToCsv(data.projects),
                    'text/csv;charset=utf-8',
                  )
                }
                className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5" />
                匯出 CSV
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadBlob(
                    `projects-${todayStr}.json`,
                    exportProjectsToJson(data.projects),
                    'application/json;charset=utf-8',
                  )
                }
                className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5" />
                匯出 JSON
              </button>
            </div>
          </div>

          {data.projects.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-slate-200 bg-white p-6 text-center text-xs text-slate-400">
              尚未建立任何進行中專案
            </p>
          ) : (
            data.projects.map((prj) => {
              const openIssues = data.tasks.filter(
                (t) => t.project_id === prj.id && t.status === 'open',
              );
              return (
                <div
                  key={prj.id}
                  onClick={() => onOpenProject(prj.id)}
                  className="cursor-pointer space-y-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm hover:border-indigo-300"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <FolderKanban className="h-4 w-4 text-indigo-600" />
                        <span className="text-sm font-bold text-slate-900">{prj.name}</span>
                        <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">
                          {openIssues.length} Open Issues
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {prj.systems.map((s) => (
                          <span key={s} className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600">
                            {s}
                          </span>
                        ))}
                      </div>
                    </div>
                    <CopyButton
                      text={formatProjectBriefCopy(prj, openIssues)}
                      label="複製專案摘要"
                    />
                  </div>
                  {prj.progress && (
                    <div className="rounded-xl bg-indigo-50/50 px-3 py-1.5 text-xs text-indigo-950">
                      <span className="font-semibold">Progress：</span>
                      {prj.progress}
                    </div>
                  )}
                  {prj.latest_status && (
                    <div className="text-xs text-slate-500">
                      最新狀態 ({formatShortDate(prj.latest_status_at)})：{prj.latest_status}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* 5. System Logs */}
      {activeSubTab === 'system_log' && (
        <div className="space-y-3">
          <div className="flex gap-2 rounded-2xl border border-slate-200 bg-white p-3">
            <div className="flex-1">
              <VoiceInput
                value={newSysLogName}
                onChange={setNewSysLogName}
                placeholder="輸入新系統日誌名稱（例如：ERP 系統異常與升級日誌）..."
              />
            </div>
            <button
              type="button"
              disabled={!newSysLogName.trim()}
              onClick={() => {
                const created = upsertSystemLog({ name: newSysLogName.trim() });
                setNewSysLogName('');
                showToast('已建立系統日誌', 'success');
                onOpenSystemLog(created.id);
              }}
              className="inline-flex min-h-[42px] items-center gap-1 rounded-xl bg-teal-600 px-3.5 text-xs font-bold text-white disabled:bg-slate-300"
            >
              <Plus className="h-4 w-4" />
              新增系統日誌
            </button>
          </div>

          {data.systemLogs.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-slate-200 bg-white p-6 text-center text-xs text-slate-400">
              尚未建立任何系統日誌
            </p>
          ) : (
            data.systemLogs.map((sys) => {
              const logs = data.statusLogs.filter(
                (l) => l.target_type === 'system_log' && l.target_id === sys.id,
              );
              const openIssues = data.tasks.filter(
                (t) => t.system_log_id === sys.id && t.status === 'open',
              );
              return (
                <div
                  key={sys.id}
                  onClick={() => onOpenSystemLog(sys.id)}
                  className="cursor-pointer space-y-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm hover:border-teal-300"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <ServerCrash className="h-4 w-4 text-teal-600" />
                        <span className="text-sm font-bold text-slate-900">{sys.name}</span>
                        <span className="rounded-full bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-teal-700">
                          {openIssues.length} Issues
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {sys.systems.map((s) => (
                          <span key={s} className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600">
                            {s}
                          </span>
                        ))}
                      </div>
                    </div>
                    <CopyButton
                      text={formatSystemLogCopy(sys, logs, openIssues)}
                      label="複製日誌摘要"
                    />
                  </div>
                  <div className="text-xs text-slate-600">
                    {sys.latest_status
                      ? `最新 Event (${formatShortDate(sys.latest_status_at)})：${sys.latest_status}`
                      : '尚無異常處理或升級作業 Event'}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* 6. Long-Term Thinking */}
      {activeSubTab === 'thinking' && (
        <div className="space-y-2.5">
          <div className="rounded-2xl border border-purple-200 bg-purple-50/70 px-4 py-2.5 text-xs text-purple-900">
            獨立分區：收納自行構思的長期題目與由溝通／Issue 轉入的殘留問題，每週五 08:30 LINE 自動提醒檢視。
          </div>

          {thinkingTasks.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-slate-200 bg-white p-6 text-center text-xs text-slate-400">
              目前無進行中的長期思考題
            </p>
          ) : (
            thinkingTasks.map((th) => (
              <div
                key={th.id}
                onClick={() => onOpenTask(th.id)}
                className="cursor-pointer rounded-2xl border border-purple-200/80 bg-white p-4 shadow-sm hover:border-purple-400"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Brain className="h-4 w-4 text-purple-600" />
                      {th.source_task_id && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenTask(th.source_task_id);
                          }}
                          className="rounded-full bg-purple-100 px-2 py-0.5 text-[11px] font-semibold text-purple-800 hover:bg-purple-200"
                        >
                          源自殘留問題（檢視原 Issue）
                        </button>
                      )}
                      {th.systems.map((s) => (
                        <span key={s} className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600">
                          {s}
                        </span>
                      ))}
                    </div>
                    <div className="text-sm font-bold text-slate-900">{th.title}</div>
                    {th.description && (
                      <p className="text-xs text-slate-600">{th.description}</p>
                    )}
                    {th.latest_status && (
                      <p className="text-xs text-purple-700">
                        最新思考 ({formatShortDate(th.latest_status_at)})：{th.latest_status}
                      </p>
                    )}
                  </div>

                  <div className="flex shrink-0 gap-1.5" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      onClick={() => {
                        upsertTask({ id: th.id, status: 'done' });
                        showToast('已結案思考項目', 'success');
                      }}
                      className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      結案
                    </button>
                    <button
                      type="button"
                      aria-label="直接刪除長期思考"
                      onClick={() => {
                        deleteTask(th.id, true);
                        showToast('已永久刪除思考項目', 'info');
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-semibold text-red-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      刪除
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
