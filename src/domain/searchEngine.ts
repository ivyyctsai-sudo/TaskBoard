import type {
  Priority,
  Project,
  StatusLog,
  StatusLogTargetType,
  SystemLog,
  Task,
  TaskType,
} from '../types/models';
import { formatShortDate } from './dateUtils';

export type SearchSourceFilter =
  | { kind: 'all' }
  | { kind: 'unlinked' }
  | { kind: 'project'; id: string }
  | { kind: 'system_log'; id: string };

export interface SearchCriteria {
  keyword?: string;
  type?: 'all' | TaskType | 'project' | 'system_log';
  status?: 'all' | 'open' | 'done';
  priority?: 'all' | Priority;
  sourceFilter?: SearchSourceFilter;
  systems?: string[];
  people?: string[];
  departments?: string[];
  multiMatchMode?: 'OR' | 'AND';
}

export interface SearchHit {
  entityType: StatusLogTargetType;
  id: string;
  subType: TaskType | 'project' | 'system_log';
  title: string;
  status: string;
  priority: Priority;
  systems: string[];
  people: string[];
  departments: string[];
  updated_at: string;
  matchedFields: string[];
  task?: Task;
  project?: Project;
  systemLog?: SystemLog;
}

function matchesTagGroup(
  entityTags: string[],
  selected: string[] | undefined,
  mode: 'OR' | 'AND',
): boolean {
  if (!selected || selected.length === 0) return true;
  if (mode === 'AND') {
    return selected.every((tag) => entityTags.includes(tag));
  }
  return selected.some((tag) => entityTags.includes(tag));
}

function normalizeStatusBucket(status: string): 'open' | 'done' {
  return status === 'completed' || status === 'archived' || status === 'done' ? 'done' : 'open';
}

function collectKeywordMatches(
  keyword: string,
  fields: Array<[string, string]>,
  entityLogs: StatusLog[],
): string[] {
  const q = keyword.trim().toLowerCase();
  if (!q) return [];
  const matched: string[] = [];
  for (const [label, value] of fields) {
    if (value && value.toLowerCase().includes(q)) {
      matched.push(label);
    }
  }
  for (const log of entityLogs) {
    if (log.note && log.note.toLowerCase().includes(q)) {
      const label = `${formatShortDate(log.log_date)} Status 紀錄`;
      if (!matched.includes(label)) {
        matched.push(label);
      }
    }
  }
  return matched;
}

/**
 * Multi-dimensional cross-filter & full-text search across Tasks, Projects, SystemLogs, and StatusLogs.
 */
export function searchWorkspace(
  criteria: SearchCriteria,
  data: {
    tasks: Task[];
    projects: Project[];
    systemLogs: SystemLog[];
    statusLogs: StatusLog[];
  },
): SearchHit[] {
  const mode = criteria.multiMatchMode || 'OR';
  const typeFilter = criteria.type || 'all';
  const statusFilter = criteria.status || 'all';
  const priorityFilter = criteria.priority || 'all';
  const sourceFilter = criteria.sourceFilter || { kind: 'all' };
  const keyword = (criteria.keyword || '').trim();

  const logsByTarget = new Map<string, StatusLog[]>();
  for (const log of data.statusLogs) {
    const key = `${log.target_type}:${log.target_id}`;
    const arr = logsByTarget.get(key) || [];
    arr.push(log);
    logsByTarget.set(key, arr);
  }

  const hits: SearchHit[] = [];

  const evaluateCommon = (
    entityType: StatusLogTargetType,
    subType: TaskType | 'project' | 'system_log',
    id: string,
    title: string,
    status: string,
    priority: Priority,
    systems: string[],
    people: string[],
    departments: string[],
    updatedAt: string,
    textFields: Array<[string, string]>,
    payload: Pick<SearchHit, 'task' | 'project' | 'systemLog'>,
  ) => {
    if (typeFilter !== 'all' && subType !== typeFilter) return;
    if (statusFilter !== 'all' && normalizeStatusBucket(status) !== statusFilter) return;
    if (priorityFilter !== 'all' && priority !== priorityFilter) return;
    if (!matchesTagGroup(systems, criteria.systems, mode)) return;
    if (!matchesTagGroup(people, criteria.people, mode)) return;
    if (!matchesTagGroup(departments, criteria.departments, mode)) return;

    const entityLogs = logsByTarget.get(`${entityType}:${id}`) || [];
    const matchedFields = collectKeywordMatches(keyword, textFields, entityLogs);
    if (keyword && matchedFields.length === 0) return;

    hits.push({
      entityType,
      id,
      subType,
      title,
      status,
      priority,
      systems,
      people,
      departments,
      updated_at: updatedAt,
      matchedFields,
      ...payload,
    });
  };

  for (const task of data.tasks) {
    if (task.status === 'deleted') continue;

    if (sourceFilter.kind === 'project' && task.project_id !== sourceFilter.id) continue;
    if (sourceFilter.kind === 'system_log' && task.system_log_id !== sourceFilter.id) continue;
    if (sourceFilter.kind === 'unlinked' && (task.project_id || task.system_log_id)) continue;

    evaluateCommon(
      'task',
      task.type,
      task.id,
      task.title,
      task.status,
      task.priority,
      task.systems,
      task.people,
      task.departments,
      task.updated_at,
      [
        ['標題', task.title],
        ['描述', task.description],
        ['決策點', task.decision_point],
        ['結論', task.conclusion],
        ['殘留問題', task.residual_risk],
        ['最新進度', task.latest_status],
      ],
      { task },
    );
  }

  for (const project of data.projects) {
    if (sourceFilter.kind !== 'all') continue;

    evaluateCommon(
      'project',
      'project',
      project.id,
      project.name,
      project.status,
      project.priority,
      project.systems,
      project.people,
      project.departments,
      project.updated_at,
      [
        ['專案名稱', project.name],
        ['專案背景', project.background],
        ['專案目標', project.objective],
        ['範圍與計畫', project.scope_and_plan],
        ['整體進度', project.progress],
        ['備註', project.description],
        ['最新狀態', project.latest_status],
      ],
      { project },
    );
  }

  for (const sysLog of data.systemLogs) {
    if (sourceFilter.kind !== 'all') continue;

    evaluateCommon(
      'system_log',
      'system_log',
      sysLog.id,
      sysLog.name,
      sysLog.status,
      sysLog.priority,
      sysLog.systems,
      sysLog.people,
      sysLog.departments,
      sysLog.updated_at,
      [
        ['系統日誌名稱', sysLog.name],
        ['日誌說明', sysLog.description],
        ['最新事件', sysLog.latest_status],
      ],
      { systemLog: sysLog },
    );
  }

  return hits.sort((a, b) => b.updated_at.localeCompare(a.updated_at));
}

/** Group delegated tasks by each assigned person (multi-assigned tasks appear under every assignee). */
export function groupDelegatedByPerson(
  tasks: Task[],
  statusFilter: 'open' | 'all' = 'open',
): Array<{ person: string; tasks: Task[] }> {
  const map = new Map<string, Task[]>();

  for (const task of tasks) {
    if (task.type !== 'delegated' || task.status === 'deleted') continue;
    if (statusFilter === 'open' && task.status !== 'open') continue;

    const assignees = task.people.length > 0 ? task.people : ['未指定對象'];
    for (const person of assignees) {
      const list = map.get(person) || [];
      list.push(task);
      map.set(person, list);
    }
  }

  return Array.from(map.entries())
    .map(([person, personTasks]) => ({
      person,
      tasks: [...personTasks].sort((a, b) => {
        if (a.due_date && b.due_date) return a.due_date.localeCompare(b.due_date);
        if (a.due_date) return -1;
        if (b.due_date) return 1;
        return a.title.localeCompare(b.title);
      }),
    }))
    .sort((a, b) => {
      if (a.person === '未指定對象') return 1;
      if (b.person === '未指定對象') return -1;
      return b.tasks.length - a.tasks.length || a.person.localeCompare(b.person);
    });
}
