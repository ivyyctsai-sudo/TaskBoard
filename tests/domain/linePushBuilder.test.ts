import { describe, it, expect } from 'vitest';
import {
  buildDailyDigest,
  buildLineFlexMessage,
  formatDailyDigestPlainText,
} from '../../src/domain/linePushBuilder';
import type { AppSettings, Project, SystemLog, Task } from '../../src/types/models';

const baseSettings: AppSettings = {
  push_enabled: 'TRUE',
  push_weekdays_only: 'TRUE',
  push_hour: '8',
  push_minute: '30',
  friday_thinking_reminder: 'TRUE',
  app_url: 'https://example.github.io/TaskBoard/',
  last_push_date: '',
};

const makeTask = (overrides: Partial<Task>): Task => ({
  id: 'id',
  type: 'self',
  title: 'title',
  description: '',
  status: 'open',
  priority: 'medium',
  due_date: '',
  project_id: '',
  system_log_id: '',
  people: [],
  departments: [],
  systems: [],
  decision_point: '',
  conclusion: '',
  residual_risk: '',
  residual_promoted_task_id: '',
  source_task_id: '',
  latest_status: '',
  latest_status_at: '',
  created_at: '',
  updated_at: '',
  completed_at: '',
  ...overrides,
});

describe('linePushBuilder', () => {
  const projects: Project[] = [
    {
      id: 'prj_1',
      name: '會員結帳改版',
      status: 'active',
      priority: 'high',
      systems: [],
      people: [],
      departments: [],
      background: '',
      objective: '',
      scope_and_plan: '',
      progress: '',
      description: '',
      latest_status: '',
      latest_status_at: '',
      created_at: '',
      updated_at: '',
    },
  ];
  const systemLogs: SystemLog[] = [];

  it('includes ALL open self tasks (overdue, today, future, and undated) sorted properly', () => {
    const tasks: Task[] = [
      makeTask({ id: 's_undated_low', type: 'self', title: '無期限低', priority: 'low', due_date: '' }),
      makeTask({ id: 's_future', type: 'self', title: '未來到期', priority: 'high', due_date: '2026-12-22' }),
      makeTask({ id: 's_today', type: 'self', title: '今日到期', priority: 'medium', due_date: '2026-12-18' }),
      makeTask({ id: 's_overdue1', type: 'self', title: '逾期1天', priority: 'high', due_date: '2026-12-17' }),
      makeTask({ id: 's_overdue3', type: 'self', title: '逾期3天', priority: 'low', due_date: '2026-12-15' }),
      makeTask({ id: 's_done', type: 'self', title: '已完成不推', status: 'done', due_date: '2026-12-18' }),
      makeTask({ id: 'd_future', type: 'delegated', title: '未來交辦不推', due_date: '2026-12-22', people: ['Alex'] }),
      makeTask({ id: 'd_due', type: 'delegated', title: '今日要催', due_date: '2026-12-18', people: ['Bella'] }),
      makeTask({ id: 'c_open', type: 'comm', title: '待決議溝通', project_id: 'prj_1', due_date: '2026-12-18' }),
      makeTask({ id: 'th_1', type: 'thinking', title: '殘留風險思考', source_task_id: 'c_old' }),
    ];

    // Weekday (Mon-Thu): thinking NOT included
    const thuDigest = buildDailyDigest({
      tasks,
      projects,
      systemLogs,
      settings: baseSettings,
      todayStr: '2026-12-18',
      isFriday: false,
    });
    expect(thuDigest.openSelf.map((t) => t.id)).toEqual([
      's_overdue3',
      's_overdue1',
      's_today',
      's_future',
      's_undated_low',
    ]);
    expect(thuDigest.dueDelegated.map((t) => t.id)).toEqual(['d_due']);
    expect(thuDigest.openCommCount).toBe(1);
    expect(thuDigest.includeThinking).toBe(false);
    expect(thuDigest.openThinking).toEqual([]);
    expect(thuDigest.isAllClear).toBe(false);

    // Friday: thinking IS included
    const friDigest = buildDailyDigest({
      tasks,
      projects,
      systemLogs,
      settings: baseSettings,
      todayStr: '2026-12-18',
      isFriday: true,
    });
    expect(friDigest.includeThinking).toBe(true);
    expect(friDigest.openThinking.map((t) => t.id)).toEqual(['th_1']);

    const plain = formatDailyDigestPlainText(friDigest, '2026-12-18', '週五');
    expect(plain).toContain('🔴 短期自辦未完成 (5)');
    expect(plain).toContain('[源自殘留風險] 殘留風險思考');

    const flex = buildLineFlexMessage(friDigest, '2026-12-18', '週五', baseSettings.app_url);
    expect(flex.type).toBe('flex');
    expect(JSON.stringify(flex)).toContain('https://example.github.io/TaskBoard/#today');
    expect(JSON.stringify(flex)).toContain('https://example.github.io/TaskBoard/#quick');
  });

  it('marks isAllClear true only when openSelf=0, dueDelegated=0, and no Friday thinking items', () => {
    const clearMon = buildDailyDigest({
      tasks: [makeTask({ id: 'c1', type: 'comm', title: '一般溝通' })],
      projects,
      systemLogs,
      settings: baseSettings,
      todayStr: '2026-12-14',
      isFriday: false,
    });
    expect(clearMon.isAllClear).toBe(true);

    const notClearBecauseSelf = buildDailyDigest({
      tasks: [makeTask({ id: 's1', type: 'self', title: '無期限自辦', due_date: '' })],
      projects,
      systemLogs,
      settings: baseSettings,
      todayStr: '2026-12-14',
      isFriday: false,
    });
    expect(notClearBecauseSelf.isAllClear).toBe(false);
  });
});
