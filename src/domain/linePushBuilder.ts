import type { AppSettings, Priority, Project, SystemLog, Task } from '../types/models';
import { formatShortDate, getOverdueDays } from './dateUtils';

const PRIORITY_RANK: Record<Priority, number> = { high: 0, medium: 1, low: 2 };
const PRIORITY_ZH: Record<Priority, string> = { high: '高', medium: '中', low: '低' };

function getSelfBucketRank(dueDate: string, todayStr: string): number {
  if (!dueDate) return 3;
  if (dueDate < todayStr) return 0;
  if (dueDate === todayStr) return 1;
  return 2;
}

/**
 * Sort ALL open self tasks for daily reminder:
 * overdue (most days first) -> today -> future (nearest first) -> undated,
 * tie-broken by priority (high > medium > low).
 */
export function sortOpenSelfTasks(tasks: Task[], todayStr: string): Task[] {
  return [...tasks].sort((a, b) => {
    const bucketDiff = getSelfBucketRank(a.due_date, todayStr) - getSelfBucketRank(b.due_date, todayStr);
    if (bucketDiff !== 0) return bucketDiff;

    if (a.due_date && b.due_date) {
      const dateDiff = a.due_date.localeCompare(b.due_date);
      if (dateDiff !== 0) return dateDiff;
    }

    const priDiff = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
    if (priDiff !== 0) return priDiff;

    return b.updated_at.localeCompare(a.updated_at);
  });
}

export interface DailyDigest {
  openSelf: Task[];
  dueDelegated: Task[];
  openCommCount: number;
  dueComm: Task[];
  includeThinking: boolean;
  openThinking: Task[];
  isAllClear: boolean;
  projectNames: Record<string, string>;
  systemLogNames: Record<string, string>;
}

/** Build structured daily digest payload matching system_spec.md v1.2 rules. */
export function buildDailyDigest(params: {
  tasks: Task[];
  projects: Project[];
  systemLogs: SystemLog[];
  settings: AppSettings;
  todayStr: string;
  isFriday: boolean;
}): DailyDigest {
  const { tasks, projects, systemLogs, settings, todayStr, isFriday } = params;

  const projectNames: Record<string, string> = {};
  for (const p of projects) projectNames[p.id] = p.name;
  const systemLogNames: Record<string, string> = {};
  for (const s of systemLogs) systemLogNames[s.id] = s.name;

  const openSelf = sortOpenSelfTasks(
    tasks.filter((t) => t.type === 'self' && t.status === 'open'),
    todayStr,
  );

  const dueDelegated = tasks
    .filter((t) => t.type === 'delegated' && t.status === 'open' && Boolean(t.due_date) && t.due_date <= todayStr)
    .sort((a, b) => a.due_date.localeCompare(b.due_date) || PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority]);

  const openComm = tasks.filter((t) => t.type === 'comm' && t.status === 'open');
  const dueComm = openComm
    .filter((t) => Boolean(t.due_date) && t.due_date <= todayStr)
    .sort((a, b) => a.due_date.localeCompare(b.due_date));

  const includeThinking = isFriday && settings.friday_thinking_reminder !== 'FALSE';
  const openThinking = includeThinking
    ? tasks.filter((t) => t.type === 'thinking' && t.status === 'open')
    : [];

  const isAllClear =
    openSelf.length === 0 &&
    dueDelegated.length === 0 &&
    (!includeThinking || openThinking.length === 0);

  return {
    openSelf,
    dueDelegated,
    openCommCount: openComm.length,
    dueComm,
    includeThinking,
    openThinking,
    isAllClear,
    projectNames,
    systemLogNames,
  };
}

function formatDueBadge(dueDate: string, todayStr: string): string {
  const overdue = getOverdueDays(dueDate, todayStr);
  if (overdue === null) return '無期限';
  if (overdue > 0) return `逾期${overdue}天`;
  if (overdue === 0) return '今日';
  return `${formatShortDate(dueDate)} 到期`;
}

/** Format daily digest into clean plain text (shared by LINE fallback and in-app preview). */
export function formatDailyDigestPlainText(
  digest: DailyDigest,
  todayStr: string,
  dayLabel: string,
): string {
  const shortToday = formatShortDate(todayStr);

  if (digest.isAllClear) {
    return `☀️ 早安！${shortToday} (${dayLabel}) 目前無未完成自辦或今日待催交辦，尚有 ${digest.openCommCount} 件待決議溝通進行中。`;
  }

  const lines: string[] = [`📋 PM TaskBoard 早報｜${shortToday} (${dayLabel})`, ''];

  lines.push(`🔴 短期自辦未完成 (${digest.openSelf.length})`);
  if (digest.openSelf.length === 0) {
    lines.push('• 目前無未完成項目');
  } else {
    digest.openSelf.forEach((t, i) => {
      const sys = t.systems.length > 0 ? ` (系統: ${t.systems.join('、')})` : '';
      lines.push(`${i + 1}. [${PRIORITY_ZH[t.priority]}][${formatDueBadge(t.due_date, todayStr)}] ${t.title}${sys}`);
    });
  }

  lines.push('');
  lines.push(`📣 今日該催辦交辦 (${digest.dueDelegated.length})`);
  if (digest.dueDelegated.length === 0) {
    lines.push('• 今日無到期或逾期交辦');
  } else {
    digest.dueDelegated.forEach((t, i) => {
      const who = t.people.length > 0 ? `@${t.people.join(', ')}` : '@未指定';
      const last = t.latest_status
        ? `上次紀錄: ${formatShortDate(t.latest_status_at)} ${t.latest_status}`
        : '尚未有催辦紀錄';
      lines.push(`${i + 1}. [${formatDueBadge(t.due_date, todayStr)}] ${who} — ${t.title} (${last})`);
    });
  }

  lines.push('');
  lines.push(`💬 待決議溝通 / Issue：共 ${digest.openCommCount} 件進行中`);
  for (const c of digest.dueComm) {
    const parentName = c.project_id
      ? `專案: ${digest.projectNames[c.project_id] || ''}`
      : c.system_log_id
        ? `系統日誌: ${digest.systemLogNames[c.system_log_id] || ''}`
        : '';
    const suffix = parentName ? ` (${parentName})` : '';
    lines.push(`• [${formatDueBadge(c.due_date, todayStr)}] ${c.title}${suffix}`);
  }

  if (digest.includeThinking) {
    lines.push('');
    lines.push(`🧠 週五固定提醒｜長期思考清單 (${digest.openThinking.length})`);
    if (digest.openThinking.length === 0) {
      lines.push('• 目前無長期思考項目');
    } else {
      for (const th of digest.openThinking) {
        const prefix = th.source_task_id ? '[源自殘留風險] ' : '';
        lines.push(`• ${prefix}${th.title.replace(/^\[殘留風險\]\s*/, '')}`);
      }
    }
  }

  return lines.join('\n');
}

/** Build LINE Messaging API Flex Message object with direct navigation buttons. */
export function buildLineFlexMessage(
  digest: DailyDigest,
  todayStr: string,
  dayLabel: string,
  appUrl: string,
): Record<string, unknown> {
  const cleanUrl = (appUrl || 'https://example.github.io/TaskBoard/').replace(/#.*$/, '');
  const todayUrl = `${cleanUrl}#today`;
  const quickUrl = `${cleanUrl}#quick`;
  const plainText = formatDailyDigestPlainText(digest, todayStr, dayLabel);

  const bodyContents: Array<Record<string, unknown>> = [
    {
      type: 'text',
      text: plainText,
      wrap: true,
      size: 'sm',
      color: '#1e293b',
    },
  ];

  return {
    type: 'flex',
    altText: `PM TaskBoard 早報｜${formatShortDate(todayStr)} (${dayLabel})`,
    contents: {
      type: 'bubble',
      size: 'mega',
      header: {
        type: 'box',
        layout: 'vertical',
        backgroundColor: '#1d4ed8',
        contents: [
          {
            type: 'text',
            text: `PM TaskBoard 早報｜${formatShortDate(todayStr)} (${dayLabel})`,
            color: '#ffffff',
            weight: 'bold',
            size: 'md',
          },
        ],
      },
      body: {
        type: 'box',
        layout: 'vertical',
        spacing: 'sm',
        contents: bodyContents,
      },
      footer: {
        type: 'box',
        layout: 'horizontal',
        spacing: 'sm',
        contents: [
          {
            type: 'button',
            style: 'primary',
            color: '#1d4ed8',
            height: 'sm',
            action: {
              type: 'uri',
              label: '今日焦點',
              uri: todayUrl,
            },
          },
          {
            type: 'button',
            style: 'secondary',
            height: 'sm',
            action: {
              type: 'uri',
              label: '快速更新',
              uri: quickUrl,
            },
          },
        ],
      },
    },
  };
}
