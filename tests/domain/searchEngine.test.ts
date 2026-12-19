import { describe, it, expect } from 'vitest';
import { groupDelegatedByPerson, searchWorkspace } from '../../src/domain/searchEngine';
import type { Project, StatusLog, SystemLog, Task } from '../../src/types/models';

const sampleProjects: Project[] = [
  {
    id: 'prj_1',
    name: '會員結帳改版專案',
    status: 'active',
    priority: 'high',
    systems: ['OMS', '金流系統'],
    people: ['Alex', 'Bella'],
    departments: ['RD', 'QA'],
    background: '既有結帳頁轉換率下滑',
    objective: '提升結帳成功率至 99.5%',
    scope_and_plan: 'Phase 1 API 重構',
    progress: '65% UAT 中',
    description: '',
    latest_status: '完成第一階段 UAT',
    latest_status_at: '2026-12-13',
    created_at: '2026-12-01T09:00:00+08:00',
    updated_at: '2026-12-13T14:00:00+08:00',
  },
];

const sampleSystemLogs: SystemLog[] = [
  {
    id: 'sys_1',
    name: 'OMS 訂單系統日誌',
    status: 'active',
    priority: 'high',
    systems: ['OMS'],
    people: ['Alex'],
    departments: ['維運', 'RD'],
    description: '日常異常與升級作業',
    latest_status: '[升級作業] v2.4.1 完成',
    latest_status_at: '2026-12-13',
    created_at: '2026-12-01T09:00:00+08:00',
    updated_at: '2026-12-13T17:00:00+08:00',
  },
];

const sampleTasks: Task[] = [
  {
    id: 't_comm',
    type: 'comm',
    title: '退貨 API 逾時重試',
    description: '需跨部門協調',
    status: 'done',
    priority: 'high',
    due_date: '',
    project_id: 'prj_1',
    system_log_id: '',
    people: ['Alex', 'Cindy'],
    departments: ['RD', '財務'],
    systems: ['OMS', 'ERP'],
    decision_point: '重試上限',
    conclusion: '最多重試兩次並批次補帳',
    residual_risk: '促銷尖峰可能延遲入帳',
    residual_promoted_task_id: '',
    source_task_id: '',
    latest_status: '已定案',
    latest_status_at: '2026-12-13',
    created_at: '2026-12-10T10:00:00+08:00',
    updated_at: '2026-12-13T18:00:00+08:00',
    completed_at: '2026-12-13T18:00:00+08:00',
  },
  {
    id: 't_del',
    type: 'delegated',
    title: '提供壓測帳號清單',
    description: '',
    status: 'open',
    priority: 'medium',
    due_date: '2026-12-15',
    project_id: '',
    system_log_id: 'sys_1',
    people: ['Alex', 'Cindy'],
    departments: ['維運'],
    systems: ['OMS'],
    decision_point: '',
    conclusion: '',
    residual_risk: '',
    residual_promoted_task_id: '',
    source_task_id: '',
    latest_status: '[已催辦] 等環境開通',
    latest_status_at: '2026-12-12',
    created_at: '2026-12-10T10:00:00+08:00',
    updated_at: '2026-12-12T10:00:00+08:00',
    completed_at: '',
  },
  {
    id: 't_deleted',
    type: 'self',
    title: '已被刪除的任務',
    description: '不應被搜尋到',
    status: 'deleted',
    priority: 'low',
    due_date: '',
    project_id: '',
    system_log_id: '',
    people: [],
    departments: [],
    systems: ['OMS'],
    decision_point: '',
    conclusion: '',
    residual_risk: '',
    residual_promoted_task_id: '',
    source_task_id: '',
    latest_status: '',
    latest_status_at: '',
    created_at: '2026-12-01T10:00:00+08:00',
    updated_at: '2026-12-01T10:00:00+08:00',
    completed_at: '',
  },
];

const sampleLogs: StatusLog[] = [
  {
    id: 'l1',
    target_type: 'task',
    target_id: 't_comm',
    log_date: '2026-12-11',
    note: '財務要求對齊凌晨日切點',
    tag: 'meeting',
    created_at: '2026-12-11T15:00:00+08:00',
  },
];

describe('searchEngine', () => {
  it('matches keywords across project objective/background/plan and statusLogs history and reports matchedFields', () => {
    const resObj = searchWorkspace(
      { keyword: '99.5%' },
      { tasks: sampleTasks, projects: sampleProjects, systemLogs: sampleSystemLogs, statusLogs: sampleLogs },
    );
    expect(resObj).toHaveLength(1);
    expect(resObj[0].entityType).toBe('project');
    expect(resObj[0].matchedFields).toContain('專案目標');

    const resLog = searchWorkspace(
      { keyword: '日切點' },
      { tasks: sampleTasks, projects: sampleProjects, systemLogs: sampleSystemLogs, statusLogs: sampleLogs },
    );
    expect(resLog).toHaveLength(1);
    expect(resLog[0].id).toBe('t_comm');
    expect(resLog[0].matchedFields).toContain('12/11 Status 紀錄');
  });

  it('supports OR vs AND matching for multi-selected systems and excludes deleted tasks', () => {
    const orHits = searchWorkspace(
      { systems: ['OMS', 'ERP'], multiMatchMode: 'OR' },
      { tasks: sampleTasks, projects: sampleProjects, systemLogs: sampleSystemLogs, statusLogs: sampleLogs },
    );
    expect(orHits.map((h) => h.id)).not.toContain('t_deleted');
    expect(orHits.length).toBe(4);

    const andHits = searchWorkspace(
      { systems: ['OMS', 'ERP'], multiMatchMode: 'AND' },
      { tasks: sampleTasks, projects: sampleProjects, systemLogs: sampleSystemLogs, statusLogs: sampleLogs },
    );
    expect(andHits.map((h) => h.id)).toEqual(['t_comm']);
  });

  it('filters by system_log type and sourceFilter', () => {
    const sysHits = searchWorkspace(
      { type: 'system_log' },
      { tasks: sampleTasks, projects: sampleProjects, systemLogs: sampleSystemLogs, statusLogs: sampleLogs },
    );
    expect(sysHits.map((h) => h.id)).toEqual(['sys_1']);

    const linkedHits = searchWorkspace(
      { sourceFilter: { kind: 'project', id: 'prj_1' } },
      { tasks: sampleTasks, projects: sampleProjects, systemLogs: sampleSystemLogs, statusLogs: sampleLogs },
    );
    expect(linkedHits.map((h) => h.id)).toEqual(['t_comm']);
  });

  it('groups multi-assigned delegated tasks under every assigned person', () => {
    const grouped = groupDelegatedByPerson(sampleTasks, 'open');
    const alex = grouped.find((g) => g.person === 'Alex');
    const cindy = grouped.find((g) => g.person === 'Cindy');
    expect(alex?.tasks.map((t) => t.id)).toEqual(['t_del']);
    expect(cindy?.tasks.map((t) => t.id)).toEqual(['t_del']);
  });
});
