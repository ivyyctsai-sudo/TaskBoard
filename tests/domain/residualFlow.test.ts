import { describe, it, expect } from 'vitest';
import { canPromoteResidual, promoteResidualToThinking } from '../../src/domain/residualFlow';
import type { Task } from '../../src/types/models';

const makeCommTask = (overrides: Partial<Task> = {}): Task => ({
  id: 'tsk_comm_1',
  type: 'comm',
  title: '退貨 API 逾時重試規格',
  description: '跨部門討論',
  status: 'done',
  priority: 'high',
  due_date: '2026-12-15',
  project_id: 'prj_1',
  system_log_id: 'sys_1',
  people: ['Alex', 'Cindy'],
  departments: ['RD', '財務'],
  systems: ['OMS', 'ERP'],
  decision_point: '重試次數上限',
  conclusion: '最多重試 2 次',
  residual_risk: '尖峰促銷時段可能延遲 5 分鐘入帳',
  residual_promoted_task_id: '',
  source_task_id: '',
  latest_status: '已定案',
  latest_status_at: '2026-12-13',
  created_at: '2026-12-10T10:00:00+08:00',
  updated_at: '2026-12-13T18:00:00+08:00',
  completed_at: '2026-12-13T18:00:00+08:00',
  ...overrides,
});

describe('residualFlow', () => {
  it('promotes comm residual_risk to a thinking task with bidirectional links and inherited metadata', () => {
    const src = makeCommTask();
    expect(canPromoteResidual(src)).toEqual({ ok: true });

    const { newThinking, updatedSource } = promoteResidualToThinking(
      src,
      '2026-12-13T20:00:00+08:00',
      'tsk_think_99',
    );

    expect(newThinking).toMatchObject({
      id: 'tsk_think_99',
      type: 'thinking',
      title: '[殘留風險] 退貨 API 逾時重試規格',
      description: '尖峰促銷時段可能延遲 5 分鐘入帳',
      status: 'open',
      priority: 'high',
      due_date: '',
      project_id: 'prj_1',
      system_log_id: 'sys_1',
      people: ['Alex', 'Cindy'],
      departments: ['RD', '財務'],
      systems: ['OMS', 'ERP'],
      source_task_id: 'tsk_comm_1',
    });

    expect(updatedSource.residual_promoted_task_id).toBe('tsk_think_99');
    expect(updatedSource.updated_at).toBe('2026-12-13T20:00:00+08:00');
  });

  it('rejects non-comm tasks, empty residual_risk, and already promoted tasks', () => {
    expect(canPromoteResidual(makeCommTask({ type: 'self' })).ok).toBe(false);
    expect(canPromoteResidual(makeCommTask({ residual_risk: '   ' })).ok).toBe(false);
    expect(
      canPromoteResidual(makeCommTask({ residual_promoted_task_id: 'tsk_think_1' })).ok,
    ).toBe(false);

    expect(() =>
      promoteResidualToThinking(
        makeCommTask({ residual_promoted_task_id: 'tsk_think_1' }),
        '2026-12-13T20:00:00+08:00',
        'tsk_think_2',
      ),
    ).toThrow();
  });
});
