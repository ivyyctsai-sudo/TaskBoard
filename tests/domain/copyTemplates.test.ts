import { describe, it, expect } from 'vitest';
import {
  formatCommConclusionCopy,
  formatPersonChaseListCopy,
  formatProjectBriefCopy,
  formatSystemLogCopy,
} from '../../src/domain/copyTemplates';
import type { Project, StatusLog, SystemLog, Task } from '../../src/types/models';

describe('copyTemplates', () => {
  it('formats Template 1 for comm issue linked to project or system log and omits empty optional fields', () => {
    const task: Task = {
      id: 't1',
      type: 'comm',
      title: '確認退貨 API 逾時重試規格',
      description: '',
      status: 'done',
      priority: 'high',
      due_date: '',
      project_id: 'prj_1',
      system_log_id: '',
      people: ['Alex', 'Cindy'],
      departments: ['RD', '財務'],
      systems: ['OMS', 'ERP'],
      decision_point: '重試上限次數與對帳時間差',
      conclusion: '採最多重試 2 次，每日凌晨批次補帳',
      residual_risk: '尖峰促銷時段可能延遲 5 分鐘入帳',
      residual_promoted_task_id: 'tsk_think_1',
      source_task_id: '',
      latest_status: '',
      latest_status_at: '2026-12-13',
      created_at: '2026-12-10T10:00:00+08:00',
      updated_at: '2026-12-13T18:00:00+08:00',
      completed_at: '2026-12-13T18:00:00+08:00',
    };

    const text = formatCommConclusionCopy(task, { projectName: '會員結帳改版專案' });
    expect(text).toContain('【溝通結論】確認退貨 API 逾時重試規格');
    expect(text).toContain('• 所屬專案：會員結帳改版專案');
    expect(text).toContain('• 涉及系統：OMS、ERP');
    expect(text).toContain('• 溝通對象：RD、財務（Alex、Cindy）');
    expect(text).toContain('• 優先級：高');
    expect(text).toContain('[決策點] 重試上限次數與對帳時間差');
    expect(text).toContain('[結論] 採最多重試 2 次，每日凌晨批次補帳');
    expect(text).toContain('[殘留問題] 尖峰促銷時段可能延遲 5 分鐘入帳（已轉入長期追蹤）');

    const sysIssueText = formatCommConclusionCopy(
      { ...task, project_id: '', system_log_id: 'sys_1', residual_risk: '', residual_promoted_task_id: '' },
      { systemLogName: 'OMS 訂單系統日誌' },
    );
    expect(sysIssueText).toContain('• 所屬系統日誌：OMS 訂單系統日誌');
    expect(sysIssueText).not.toContain('所屬專案');
    expect(sysIssueText).not.toContain('[殘留問題]');
  });

  it('formats Template 2 for single-person delegated chase list', () => {
    const tasks: Task[] = [
      {
        id: 'd1',
        type: 'delegated',
        title: '補齊退貨 API 規格',
        description: '',
        status: 'open',
        priority: 'high',
        due_date: '2026-12-15',
        project_id: '',
        system_log_id: '',
        people: ['Alex'],
        departments: [],
        systems: ['OMS'],
        decision_point: '',
        conclusion: '',
        residual_risk: '',
        residual_promoted_task_id: '',
        source_task_id: '',
        latest_status: '已口頭提醒，待補異常碼定義',
        latest_status_at: '2026-12-14',
        created_at: '',
        updated_at: '',
        completed_at: '',
      },
      {
        id: 'd2',
        type: 'delegated',
        title: '提供壓測環境帳號清單',
        description: '',
        status: 'open',
        priority: 'medium',
        due_date: '2026-12-16',
        project_id: '',
        system_log_id: '',
        people: ['Alex'],
        departments: [],
        systems: ['金流系統'],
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
      },
    ];

    const text = formatPersonChaseListCopy('Alex', tasks, '2026-12-16');
    expect(text).toContain('Hi Alex，麻煩協助確認以下交辦事項目前的最新進度，謝謝：');
    expect(text).toContain('原訂 Due：12/15，已逾期 1 天');
    expect(text).toContain('上次進度 (12/14)：已口頭提醒，待補異常碼定義');
    expect(text).toContain('Due：12/16 今日到期');
    expect(text).toContain('尚未有進度紀錄');
  });

  it('formats Template 3 with Background, Objective, Scope & Plan, Progress, and Open Issues while omitting blanks', () => {
    const project: Project = {
      id: 'p1',
      name: '會員結帳改版專案',
      status: 'active',
      priority: 'high',
      systems: ['OMS', '金流系統'],
      people: ['Alex', 'Bella'],
      departments: ['RD', 'QA'],
      background: '既有結帳頁轉換率下滑且異常對帳耗時',
      objective: '提升結帳成功率至 99.5% 並自動化對帳',
      scope_and_plan: 'Phase 1 結帳 API 重構 (12月)；Phase 2 財務自動補帳 (1月)',
      progress: '65% - Phase 1 完成 UAT，進入壓測階段',
      description: '',
      latest_status: '完成第一階段 UAT，剩餘異常單收斂中',
      latest_status_at: '2026-12-13',
      created_at: '',
      updated_at: '',
    };

    const issues: Task[] = [
      {
        id: 'i1',
        type: 'comm',
        title: '確認退貨 API 逾時重試規格',
        description: '',
        status: 'open',
        priority: 'high',
        due_date: '',
        project_id: 'p1',
        system_log_id: '',
        people: ['Alex'],
        departments: ['RD', '財務'],
        systems: [],
        decision_point: '',
        conclusion: '',
        residual_risk: '',
        residual_promoted_task_id: '',
        source_task_id: '',
        latest_status: '已與 Alex 對過初步規格',
        latest_status_at: '2026-12-13',
        created_at: '',
        updated_at: '',
        completed_at: '',
      },
    ];

    const fullText = formatProjectBriefCopy(project, issues);
    expect(fullText).toContain('【專案進度】會員結帳改版專案（系統：OMS、金流系統｜優先級：高）');
    expect(fullText).toContain('• 相關人員／部門：Alex、Bella（RD、QA）');
    expect(fullText).toContain('• Background：既有結帳頁轉換率下滑且異常對帳耗時');
    expect(fullText).toContain('• Objective：提升結帳成功率至 99.5% 並自動化對帳');
    expect(fullText).toContain('• Scope & Plan：Phase 1 結帳 API 重構 (12月)；Phase 2 財務自動補帳 (1月)');
    expect(fullText).toContain('• Progress：65% - Phase 1 完成 UAT，進入壓測階段');
    expect(fullText).toContain('• 最新狀態紀錄 (2026-12-13)：完成第一階段 UAT，剩餘異常單收斂中');
    expect(fullText).toContain('【待決議 Issues (1)】');

    const minimalText = formatProjectBriefCopy(
      { ...project, background: '', scope_and_plan: '' },
      [],
    );
    expect(minimalText).not.toContain('Background');
    expect(minimalText).not.toContain('Scope & Plan');
    expect(minimalText).toContain('目前無待決議 Issues');
  });

  it('formats Template 4 for SystemLog recent events and open issues', () => {
    const sysLog: SystemLog = {
      id: 's1',
      name: 'OMS 訂單系統日誌',
      status: 'active',
      priority: 'high',
      systems: ['OMS'],
      people: ['Alex'],
      departments: ['維運'],
      description: '',
      latest_status: '',
      latest_status_at: '',
      created_at: '',
      updated_at: '',
    };
    const logs: StatusLog[] = [
      {
        id: 'l1',
        target_type: 'system_log',
        target_id: 's1',
        log_date: '2026-12-13',
        note: 'v2.4.1 版更完成，監控交易量正常',
        tag: 'upgrade',
        created_at: '2026-12-13T18:00:00+08:00',
      },
      {
        id: 'l2',
        target_type: 'system_log',
        target_id: 's1',
        log_date: '2026-12-10',
        note: '結帳尖峰 DB 連線逾時，已重啟連線池',
        tag: 'incident',
        created_at: '2026-12-10T10:00:00+08:00',
      },
    ];
    const openIssues: Task[] = [
      {
        id: 'si1',
        type: 'comm',
        title: '追查尖峰 DB 連線池偶發佔滿根因',
        description: '',
        status: 'open',
        priority: 'high',
        due_date: '',
        project_id: '',
        system_log_id: 's1',
        people: [],
        departments: ['RD', '維運'],
        systems: ['OMS'],
        decision_point: '',
        conclusion: '',
        residual_risk: '',
        residual_promoted_task_id: '',
        source_task_id: '',
        latest_status: '已開啟慢查詢日誌',
        latest_status_at: '2026-12-12',
        created_at: '',
        updated_at: '',
        completed_at: '',
      },
    ];

    const text = formatSystemLogCopy(sysLog, logs, openIssues);
    expect(text).toContain('【系統日誌】OMS 訂單系統日誌（系統：OMS）');
    expect(text).toContain('2026-12-13 [升級作業] v2.4.1 版更完成，監控交易量正常');
    expect(text).toContain('2026-12-10 [異常處理] 結帳尖峰 DB 連線逾時，已重啟連線池');
    expect(text).toContain('【追蹤中 Issues (1)】');
    expect(text).toContain('追查尖峰 DB 連線池偶發佔滿根因（對象：RD、維運）');
  });
});
