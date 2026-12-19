import type { Priority, Project, StatusLog, SystemLog, Task } from '../types/models';
import { formatShortDate, getOverdueDays } from './dateUtils';
import { formatStatusNoteWithTag, sortStatusLogsDesc } from './statusLogs';

const PRIORITY_ZH: Record<Priority, string> = {
  high: '高',
  medium: '中',
  low: '低',
};

function joinList(items: string[]): string {
  return items.filter(Boolean).join('、');
}

/** Template 1: Communication / Issue conclusion snapshot copy text. */
export function formatCommConclusionCopy(
  task: Task,
  opts: { projectName?: string; systemLogName?: string } = {},
): string {
  const lines: string[] = [`【溝通結論】${task.title}`];

  if (opts.projectName) {
    lines.push(`• 所屬專案：${opts.projectName}`);
  } else if (opts.systemLogName) {
    lines.push(`• 所屬系統日誌：${opts.systemLogName}`);
  }

  if (task.systems.length > 0) {
    lines.push(`• 涉及系統：${joinList(task.systems)}`);
  }

  const deptText = joinList(task.departments);
  const peopleText = joinList(task.people);
  if (deptText || peopleText) {
    const targetDisplay = deptText && peopleText ? `${deptText}（${peopleText}）` : deptText || peopleText;
    lines.push(`• 溝通對象：${targetDisplay}`);
  }

  lines.push(`• 優先級：${PRIORITY_ZH[task.priority]}`);
  const recentDate = task.latest_status_at || (task.updated_at ? task.updated_at.slice(0, 10) : '');
  if (recentDate) {
    lines.push(`• 最近更新：${recentDate}`);
  }

  lines.push('--------------------------------');
  lines.push(`[決策點] ${task.decision_point?.trim() || '尚無'}`);
  lines.push(`[結論] ${task.conclusion?.trim() || '尚待決議'}`);

  if (task.residual_risk?.trim()) {
    const promotedSuffix = task.residual_promoted_task_id ? '（已轉入長期追蹤）' : '';
    lines.push(`[殘留問題] ${task.residual_risk.trim()}${promotedSuffix}`);
  }

  return lines.join('\n');
}

/** Template 2: Single-person delegated follow-up checklist copy text. */
export function formatPersonChaseListCopy(
  person: string,
  tasks: Task[],
  todayStr: string,
): string {
  const lines: string[] = [`Hi ${person}，麻煩協助確認以下交辦事項目前的最新進度，謝謝：`, ''];

  if (tasks.length === 0) {
    lines.push('（目前無待確認的交辦項目）');
    return lines.join('\n');
  }

  tasks.forEach((task, idx) => {
    const metaParts: string[] = [];
    if (task.systems.length > 0) {
      metaParts.push(`系統：${joinList(task.systems)}`);
    }
    const overdue = getOverdueDays(task.due_date, todayStr);
    if (overdue !== null && task.due_date) {
      const shortDue = formatShortDate(task.due_date);
      if (overdue > 0) {
        metaParts.push(`原訂 Due：${shortDue}，已逾期 ${overdue} 天`);
      } else if (overdue === 0) {
        metaParts.push(`Due：${shortDue} 今日到期`);
      } else {
        metaParts.push(`Due：${shortDue}`);
      }
    }

    const metaSuffix = metaParts.length > 0 ? `（${metaParts.join('｜')}）` : '';
    lines.push(`${idx + 1}. ${task.title}${metaSuffix}`);

    if (task.latest_status?.trim()) {
      const dateLabel = task.latest_status_at ? ` (${formatShortDate(task.latest_status_at)})` : '';
      lines.push(`   - 上次進度${dateLabel}：${task.latest_status.trim()}`);
    } else {
      lines.push('   - 尚未有進度紀錄');
    }
  });

  return lines.join('\n');
}

/** Template 3: Active project baseline (Background/Objective/Scope&Plan/Progress) + Open Issues summary. */
export function formatProjectBriefCopy(project: Project, openIssues: Task[]): string {
  const headerMeta: string[] = [];
  if (project.systems.length > 0) headerMeta.push(`系統：${joinList(project.systems)}`);
  headerMeta.push(`優先級：${PRIORITY_ZH[project.priority]}`);

  const lines: string[] = [`【專案進度】${project.name}（${headerMeta.join('｜')}）`];

  const peopleText = joinList(project.people);
  const deptText = joinList(project.departments);
  if (peopleText || deptText) {
    const ownerStr = peopleText && deptText ? `${peopleText}（${deptText}）` : peopleText || deptText;
    lines.push(`• 相關人員／部門：${ownerStr}`);
  }

  if (project.background?.trim()) lines.push(`• Background：${project.background.trim()}`);
  if (project.objective?.trim()) lines.push(`• Objective：${project.objective.trim()}`);
  if (project.scope_and_plan?.trim()) lines.push(`• Scope & Plan：${project.scope_and_plan.trim()}`);
  if (project.progress?.trim()) lines.push(`• Progress：${project.progress.trim()}`);

  if (project.latest_status?.trim()) {
    const datePart = project.latest_status_at ? ` (${project.latest_status_at})` : '';
    lines.push(`• 最新狀態紀錄${datePart}：${project.latest_status.trim()}`);
  }

  lines.push('');
  if (openIssues.length === 0) {
    lines.push('【待決議 Issues (0)】目前無待決議 Issues');
  } else {
    lines.push(`【待決議 Issues (${openIssues.length})】`);
    openIssues.forEach((issue, idx) => {
      const targetStr = joinList(issue.departments) || joinList(issue.people);
      const targetSuffix = targetStr ? `（對象：${targetStr}）` : '';
      lines.push(`${idx + 1}. [${PRIORITY_ZH[issue.priority]}] ${issue.title}${targetSuffix}`);
      if (issue.latest_status?.trim()) {
        const d = issue.latest_status_at ? ` (${formatShortDate(issue.latest_status_at)})` : '';
        lines.push(`   - 最新進度${d}：${issue.latest_status.trim()}`);
      } else {
        lines.push('   - 尚未有進度紀錄');
      }
    });
  }

  return lines.join('\n');
}

/** Template 4: SystemLog incident/upgrade events and linked open issues summary. */
export function formatSystemLogCopy(
  systemLog: SystemLog,
  logs: StatusLog[],
  openIssues: Task[],
): string {
  const sysSuffix = systemLog.systems.length > 0 ? `（系統：${joinList(systemLog.systems)}）` : '';
  const lines: string[] = [`【系統日誌】${systemLog.name}${sysSuffix}`];

  const sortedLogs = sortStatusLogsDesc(logs).slice(0, 8);
  lines.push('• 近期 Event 紀錄：');
  if (sortedLogs.length === 0) {
    lines.push('  - 尚無 Event 紀錄');
  } else {
    for (const log of sortedLogs) {
      lines.push(`  - ${log.log_date} ${formatStatusNoteWithTag(log.note, log.tag)}`);
    }
  }

  lines.push('');
  if (openIssues.length === 0) {
    lines.push('【追蹤中 Issues (0)】目前無追蹤中 Issues');
  } else {
    lines.push(`【追蹤中 Issues (${openIssues.length})】`);
    openIssues.forEach((issue, idx) => {
      const targetStr = joinList(issue.departments) || joinList(issue.people);
      const targetSuffix = targetStr ? `（對象：${targetStr}）` : '';
      lines.push(`${idx + 1}. [${PRIORITY_ZH[issue.priority]}] ${issue.title}${targetSuffix}`);
      if (issue.latest_status?.trim()) {
        const d = issue.latest_status_at ? ` (${formatShortDate(issue.latest_status_at)})` : '';
        lines.push(`   - 最新進度${d}：${issue.latest_status.trim()}`);
      } else {
        lines.push('   - 尚未有進度紀錄');
      }
    });
  }

  return lines.join('\n');
}
