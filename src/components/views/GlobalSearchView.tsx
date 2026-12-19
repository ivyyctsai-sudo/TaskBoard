import React, { useMemo, useState } from 'react';
import { RotateCcw, Search } from 'lucide-react';
import { formatCommConclusionCopy, formatProjectBriefCopy } from '../../domain/copyTemplates';
import { searchWorkspace, type SearchHit, type SearchSourceFilter } from '../../domain/searchEngine';
import { useTaskBoard } from '../../hooks/useTaskBoard';
import type { Priority, TaskType } from '../../types/models';
import { ChipSelector } from '../common/ChipSelector';
import { CopyButton } from '../common/CopyButton';
import { VoiceInput } from '../common/VoiceInput';

interface GlobalSearchViewProps {
  onOpenTask: (id: string) => void;
  onOpenProject: (id: string) => void;
  onOpenSystemLog: (id: string) => void;
}

const SUBTYPE_LABEL: Record<SearchHit['subType'], { label: string; cls: string }> = {
  self: { label: '短期自辦', cls: 'bg-red-100 text-red-700' },
  comm: { label: '溝通/Issue', cls: 'bg-blue-100 text-blue-700' },
  delegated: { label: '交辦確認', cls: 'bg-amber-100 text-amber-800' },
  thinking: { label: '長期思考', cls: 'bg-purple-100 text-purple-800' },
  project: { label: '進行中專案', cls: 'bg-indigo-100 text-indigo-800' },
  system_log: { label: '系統日誌', cls: 'bg-teal-100 text-teal-800' },
};

export const GlobalSearchView: React.FC<GlobalSearchViewProps> = ({
  onOpenTask,
  onOpenProject,
  onOpenSystemLog,
}) => {
  const { data, getOptionsByCategory } = useTaskBoard();

  const [keyword, setKeyword] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | TaskType | 'project' | 'system_log'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'open' | 'done'>('all');
  const [priorityFilter, setPriorityFilter] = useState<'all' | Priority>('all');
  const [sourceKey, setSourceKey] = useState<string>('all');
  const [systems, setSystems] = useState<string[]>([]);
  const [people, setPeople] = useState<string[]>([]);
  const [departments, setDepartments] = useState<string[]>([]);
  const [multiMode, setMultiMode] = useState<'OR' | 'AND'>('OR');

  const sourceFilter: SearchSourceFilter = useMemo(() => {
    if (sourceKey === 'all') return { kind: 'all' };
    if (sourceKey === 'unlinked') return { kind: 'unlinked' };
    if (sourceKey.startsWith('prj:')) return { kind: 'project', id: sourceKey.slice(4) };
    if (sourceKey.startsWith('sys:')) return { kind: 'system_log', id: sourceKey.slice(4) };
    return { kind: 'all' };
  }, [sourceKey]);

  const hits = useMemo(
    () =>
      searchWorkspace(
        {
          keyword,
          type: typeFilter,
          status: statusFilter,
          priority: priorityFilter,
          sourceFilter,
          systems,
          people,
          departments,
          multiMatchMode: multiMode,
        },
        data,
      ),
    [
      keyword,
      typeFilter,
      statusFilter,
      priorityFilter,
      sourceFilter,
      systems,
      people,
      departments,
      multiMode,
      data,
    ],
  );

  const projectNames = useMemo(
    () => Object.fromEntries(data.projects.map((p) => [p.id, p.name])),
    [data.projects],
  );
  const sysLogNames = useMemo(
    () => Object.fromEntries(data.systemLogs.map((s) => [s.id, s.name])),
    [data.systemLogs],
  );

  const resetAll = () => {
    setKeyword('');
    setTypeFilter('all');
    setStatusFilter('all');
    setPriorityFilter('all');
    setSourceKey('all');
    setSystems([]);
    setPeople([]);
    setDepartments([]);
  };

  const openHit = (hit: SearchHit) => {
    if (hit.entityType === 'task') onOpenTask(hit.id);
    else if (hit.entityType === 'project') onOpenProject(hit.id);
    else onOpenSystemLog(hit.id);
  };

  return (
    <div className="space-y-4">
      <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <Search className="h-4 w-4 text-blue-600" />
            查詢與歷史結論檢索中心
          </h2>
          <button
            type="button"
            onClick={resetAll}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            清除篩選
          </button>
        </div>

        <VoiceInput
          id="global-search-input"
          value={keyword}
          onChange={setKeyword}
          placeholder="搜尋標題、專案背景/目標/計畫、決策點、結論、殘留問題或歷史 Status..."
        />

        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { value: 'all', label: '全部類型' },
              { value: 'comm', label: '溝通/Issue' },
              { value: 'delegated', label: '交辦' },
              { value: 'self', label: '自辦' },
              { value: 'project', label: '專案' },
              { value: 'system_log', label: '系統日誌' },
              { value: 'thinking', label: '長期思考' },
            ] as const
          ).map((t) => (
            <button
              key={t.value}
              type="button"
              onClick={() => setTypeFilter(t.value)}
              className={`rounded-full px-3 py-1 text-xs font-semibold ${
                typeFilter === t.value
                  ? 'bg-blue-600 text-white'
                  : 'border border-slate-200 bg-slate-50 text-slate-700'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            aria-label="狀態篩選"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | 'open' | 'done')}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 font-medium text-slate-700"
          >
            <option value="all">狀態：全部</option>
            <option value="open">僅進行中</option>
            <option value="done">僅已結案 / 結論庫</option>
          </select>

          <select
            aria-label="優先級篩選"
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value as 'all' | Priority)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 font-medium text-slate-700"
          >
            <option value="all">優先級：全部</option>
            <option value="high">🔴 高</option>
            <option value="medium">🟡 中</option>
            <option value="low">🟢 低</option>
          </select>

          <select
            aria-label="歸屬專案或系統日誌篩選"
            value={sourceKey}
            onChange={(e) => setSourceKey(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 font-medium text-slate-700"
          >
            <option value="all">歸屬：全部</option>
            <option value="unlinked">未歸屬專案/日誌</option>
            {data.projects.map((p) => (
              <option key={p.id} value={`prj:${p.id}`}>
                專案：{p.name}
              </option>
            ))}
            {data.systemLogs.map((s) => (
              <option key={s.id} value={`sys:${s.id}`}>
                系統日誌：{s.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setMultiMode((m) => (m === 'OR' ? 'AND' : 'OR'))}
            className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50"
          >
            多選比對：{multiMode === 'OR' ? '聯集 (符合任一)' : '交集 (同時符合)'}
          </button>
        </div>

        <ChipSelector
          label="系統名稱（多選）"
          options={getOptionsByCategory('system', true).map((o) => o.label)}
          selected={systems}
          onChange={(v) => setSystems(v as string[])}
          multiple
        />
        <ChipSelector
          label="人員（多選）"
          options={getOptionsByCategory('person', true).map((o) => o.label)}
          selected={people}
          onChange={(v) => setPeople(v as string[])}
          multiple
        />
        <ChipSelector
          label="部門 / 溝通對象（多選）"
          options={getOptionsByCategory('department', true).map((o) => o.label)}
          selected={departments}
          onChange={(v) => setDepartments(v as string[])}
          multiple
        />
      </div>

      {/* Results */}
      <div className="space-y-2">
        <div className="text-xs font-semibold text-slate-500">共找到 {hits.length} 筆符合結果</div>
        {hits.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-8 text-center text-xs text-slate-400">
            沒有符合目前搜尋條件的紀錄
          </div>
        ) : (
          hits.map((hit) => {
            const meta = SUBTYPE_LABEL[hit.subType];
            const copyText =
              hit.task && hit.task.type === 'comm'
                ? formatCommConclusionCopy(hit.task, {
                    projectName: projectNames[hit.task.project_id],
                    systemLogName: sysLogNames[hit.task.system_log_id],
                  })
                : hit.project
                  ? formatProjectBriefCopy(
                      hit.project,
                      data.tasks.filter(
                        (t) => t.project_id === hit.project!.id && t.status === 'open',
                      ),
                    )
                  : '';

            return (
              <div
                key={`${hit.entityType}:${hit.id}`}
                onClick={() => openHit(hit)}
                className="cursor-pointer rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm transition hover:border-blue-300"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${meta.cls}`}>
                        {meta.label}
                      </span>
                      {hit.systems.map((s) => (
                        <span key={s} className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600">
                          {s}
                        </span>
                      ))}
                      {hit.matchedFields.map((mf) => (
                        <span
                          key={mf}
                          className="rounded-full bg-yellow-100 px-2 py-0.5 text-[11px] font-semibold text-yellow-900"
                        >
                          命中：{mf}
                        </span>
                      ))}
                    </div>
                    <div className="text-sm font-bold text-slate-900">{hit.title}</div>
                    {hit.task?.conclusion && (
                      <p className="line-clamp-2 text-xs text-slate-700">
                        <span className="font-semibold text-blue-700">結論：</span>
                        {hit.task.conclusion}
                      </p>
                    )}
                    {hit.project?.progress && (
                      <p className="line-clamp-1 text-xs text-slate-700">
                        <span className="font-semibold text-indigo-700">Progress：</span>
                        {hit.project.progress}
                      </p>
                    )}
                    {hit.systemLog?.latest_status && (
                      <p className="line-clamp-1 text-xs text-slate-700">
                        <span className="font-semibold text-teal-700">最新事件：</span>
                        {hit.systemLog.latest_status}
                      </p>
                    )}
                  </div>
                  {copyText && <CopyButton text={copyText} label="複製" />}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
