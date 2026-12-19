import React, { useMemo, useState } from 'react';
import {
  Bell,
  Brain,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Megaphone,
  MessageSquare,
  Trash2,
} from 'lucide-react';
import { formatPersonChaseListCopy } from '../../domain/copyTemplates';
import {
  addDays,
  formatShortDate,
  getDayOfWeekTaipei,
  getOverdueDays,
  getQuickDatePreset,
  getTodayTaipei,
} from '../../domain/dateUtils';
import { sortOpenSelfTasks } from '../../domain/linePushBuilder';
import { useTaskBoard } from '../../hooks/useTaskBoard';
import type { Priority, Task } from '../../types/models';
import { CopyButton } from '../common/CopyButton';

interface TodayFocusViewProps {
  onOpenTask: (id: string) => void;
  onGoQuickAdd: () => void;
}

const PRI_BADGE: Record<Priority, { label: string; cls: string }> = {
  high: { label: '高', cls: 'bg-red-100 text-red-700' },
  medium: { label: '中', cls: 'bg-amber-100 text-amber-800' },
  low: { label: '低', cls: 'bg-emerald-100 text-emerald-700' },
};

function renderDueLabel(dueDate: string, todayStr: string): { text: string; cls: string } {
  const diff = getOverdueDays(dueDate, todayStr);
  if (diff === null) return { text: '無期限', cls: 'bg-slate-100 text-slate-600' };
  if (diff > 0) return { text: `逾期 ${diff} 天`, cls: 'bg-red-100 text-red-700 font-bold' };
  if (diff === 0) return { text: '今日到期', cls: 'bg-orange-100 text-orange-700 font-bold' };
  return { text: `${formatShortDate(dueDate)} 到期`, cls: 'bg-blue-50 text-blue-700' };
}

export const TodayFocusView: React.FC<TodayFocusViewProps> = ({ onOpenTask, onGoQuickAdd }) => {
  const { data, upsertTask, deleteTask, addStatusLog, showToast } = useTaskBoard();
  const todayStr = getTodayTaipei();
  const isFriday = getDayOfWeekTaipei(todayStr) === 5;
  const [thinkingExpanded, setThinkingExpanded] = useState(isFriday);

  const openSelfTasks = useMemo(
    () =>
      sortOpenSelfTasks(
        data.tasks.filter((t) => t.type === 'self' && t.status === 'open'),
        todayStr,
      ),
    [data.tasks, todayStr],
  );

  const dueDelegatedTasks = useMemo(
    () =>
      data.tasks
        .filter(
          (t) => t.type === 'delegated' && t.status === 'open' && Boolean(t.due_date) && t.due_date <= todayStr,
        )
        .sort((a, b) => a.due_date.localeCompare(b.due_date)),
    [data.tasks, todayStr],
  );

  const openCommTasks = useMemo(
    () =>
      data.tasks
        .filter((t) => t.type === 'comm' && t.status === 'open')
        .sort((a, b) => {
          if (a.due_date && b.due_date) return a.due_date.localeCompare(b.due_date);
          if (a.due_date) return -1;
          if (b.due_date) return 1;
          return b.updated_at.localeCompare(a.updated_at);
        }),
    [data.tasks],
  );

  const openThinkingTasks = useMemo(
    () => data.tasks.filter((t) => t.type === 'thinking' && t.status === 'open'),
    [data.tasks],
  );

  const overdueCount = useMemo(() => {
    const allOpen = [...openSelfTasks, ...dueDelegatedTasks];
    return allOpen.filter((t) => t.due_date && t.due_date < todayStr).length;
  }, [openSelfTasks, dueDelegatedTasks, todayStr]);

  const dueTodayCount = useMemo(() => {
    const allOpen = [...openSelfTasks, ...dueDelegatedTasks];
    return allOpen.filter((t) => t.due_date === todayStr).length;
  }, [openSelfTasks, dueDelegatedTasks, todayStr]);

  const projectNames = useMemo(
    () => Object.fromEntries(data.projects.map((p) => [p.id, p.name])),
    [data.projects],
  );
  const sysLogNames = useMemo(
    () => Object.fromEntries(data.systemLogs.map((s) => [s.id, s.name])),
    [data.systemLogs],
  );

  const quickComplete = (task: Task) => {
    upsertTask({ id: task.id, status: 'done' });
    showToast(`已完成：${task.title}`, 'success');
  };

  const quickDefer = (task: Task, daysOrNextMon: 'tomorrow' | 'next_monday') => {
    const nextDate =
      daysOrNextMon === 'tomorrow'
        ? addDays(todayStr, 1)
        : getQuickDatePreset('next_monday', todayStr);
    upsertTask({ id: task.id, due_date: nextDate });
    showToast(`已順延至 ${formatShortDate(nextDate)}`, 'info');
  };

  const quickMarkChased = (task: Task) => {
    addStatusLog({
      target_type: 'task',
      target_id: task.id,
      log_date: todayStr,
      note: '已催辦，待回覆',
      tag: 'chased',
    });
    showToast(`已記錄今日催辦：${task.title}`, 'success');
  };

  return (
    <div className="space-y-5">
      {/* KPI summary */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <div className="rounded-2xl border border-red-100 bg-white p-3 shadow-sm">
          <div className="text-[11px] font-medium text-slate-500">短期自辦未完成</div>
          <div className="mt-1 text-2xl font-bold text-red-600">{openSelfTasks.length}</div>
        </div>
        <div className="rounded-2xl border border-orange-100 bg-white p-3 shadow-sm">
          <div className="text-[11px] font-medium text-slate-500">已逾期 (自辦+交辦)</div>
          <div className="mt-1 text-2xl font-bold text-orange-600">{overdueCount}</div>
        </div>
        <div className="rounded-2xl border border-amber-100 bg-white p-3 shadow-sm">
          <div className="text-[11px] font-medium text-slate-500">今日到期</div>
          <div className="mt-1 text-2xl font-bold text-amber-600">{dueTodayCount}</div>
        </div>
        <div className="rounded-2xl border border-blue-100 bg-white p-3 shadow-sm">
          <div className="text-[11px] font-medium text-slate-500">待決議溝通/Issue</div>
          <div className="mt-1 text-2xl font-bold text-blue-600">{openCommTasks.length}</div>
        </div>
      </div>

      {isFriday && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-purple-200 bg-purple-50 px-4 py-3 text-xs text-purple-900">
          <div className="flex items-center gap-2 font-semibold">
            <Bell className="h-4 w-4 text-purple-600" />
            <span>週五例行提醒：請抽空回顧下方「長期思考清單」（共 {openThinkingTasks.length} 項）</span>
          </div>
          <button
            type="button"
            onClick={() => setThinkingExpanded(true)}
            className="shrink-0 rounded-lg bg-purple-600 px-3 py-1 font-semibold text-white"
          >
            展開檢視
          </button>
        </div>
      )}

      {/* Section 1: ALL open self tasks */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <span className="h-2.5 w-2.5 rounded-full bg-red-500" />
            短期自辦（全部未完成・每日推播清單）
          </h2>
          <button
            type="button"
            onClick={onGoQuickAdd}
            className="rounded-lg bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100"
          >
            + 快記一筆
          </button>
        </div>

        {openSelfTasks.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-5 text-center text-xs text-slate-400">
            🎉 目前沒有未完成的短期自辦事項！
          </div>
        ) : (
          <div className="space-y-2">
            {openSelfTasks.map((task) => {
              const dueMeta = renderDueLabel(task.due_date, todayStr);
              const priMeta = PRI_BADGE[task.priority];
              return (
                <div
                  key={task.id}
                  onClick={() => onOpenTask(task.id)}
                  className="cursor-pointer rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm transition hover:border-blue-300"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${priMeta.cls}`}>
                          {priMeta.label}
                        </span>
                        <span className={`rounded-full px-2 py-0.5 text-[11px] ${dueMeta.cls}`}>
                          {dueMeta.text}
                        </span>
                        {task.systems.map((s) => (
                          <span key={s} className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600">
                            {s}
                          </span>
                        ))}
                      </div>
                      <div className="text-sm font-semibold text-slate-900">{task.title}</div>
                    </div>

                    <div
                      className="flex shrink-0 flex-wrap items-center gap-1.5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => quickDefer(task, 'tomorrow')}
                        className="min-h-[34px] rounded-lg border border-slate-200 px-2.5 text-xs text-slate-600 hover:bg-slate-50"
                      >
                        +1天
                      </button>
                      <button
                        type="button"
                        onClick={() => quickDefer(task, 'next_monday')}
                        className="hidden min-h-[34px] rounded-lg border border-slate-200 px-2.5 text-xs text-slate-600 hover:bg-slate-50 sm:inline-flex sm:items-center"
                      >
                        下週一
                      </button>
                      <button
                        type="button"
                        onClick={() => quickComplete(task)}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-700"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        完成
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Section 2: Due / Overdue Delegated */}
      <section className="space-y-2.5">
        <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
          <Megaphone className="h-4 w-4 text-amber-600" />
          今日該催辦交辦 ({dueDelegatedTasks.length})
        </h2>

        {dueDelegatedTasks.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-5 text-center text-xs text-slate-400">
            今日無逾期或到期的交辦確認項目
          </div>
        ) : (
          <div className="space-y-2">
            {dueDelegatedTasks.map((task) => {
              const dueMeta = renderDueLabel(task.due_date, todayStr);
              const chasePerson = task.people.join('、') || '夥伴';
              return (
                <div
                  key={task.id}
                  onClick={() => onOpenTask(task.id)}
                  className="cursor-pointer rounded-2xl border border-amber-200/80 bg-white p-3.5 shadow-sm transition hover:border-amber-400"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className={`rounded-full px-2 py-0.5 text-[11px] ${dueMeta.cls}`}>
                          {dueMeta.text}
                        </span>
                        {task.people.map((p) => (
                          <span key={p} className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900">
                            @{p}
                          </span>
                        ))}
                        {task.systems.map((s) => (
                          <span key={s} className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600">
                            {s}
                          </span>
                        ))}
                      </div>
                      <div className="text-sm font-semibold text-slate-900">{task.title}</div>
                      <div className="flex items-center gap-1 text-xs text-slate-500">
                        <Clock className="h-3.5 w-3.5" />
                        {task.latest_status
                          ? `最近紀錄 (${formatShortDate(task.latest_status_at)})：${task.latest_status}`
                          : '尚未有催辦紀錄'}
                      </div>
                    </div>

                    <div
                      className="flex shrink-0 flex-wrap items-center gap-1.5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => quickMarkChased(task)}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-amber-500 px-3 text-xs font-semibold text-white hover:bg-amber-600"
                      >
                        <Megaphone className="h-3.5 w-3.5" />
                        記已催辦
                      </button>
                      <CopyButton
                        text={formatPersonChaseListCopy(chasePerson, [task], todayStr)}
                        label="複製催辦"
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Section 3: Open Comm / Issues */}
      <section className="space-y-2.5">
        <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
          <MessageSquare className="h-4 w-4 text-blue-600" />
          待決議溝通 / Issue ({openCommTasks.length})
        </h2>

        {openCommTasks.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-5 text-center text-xs text-slate-400">
            目前無待決議溝通項目
          </div>
        ) : (
          <div className="grid gap-2 md:grid-cols-2">
            {openCommTasks.slice(0, 6).map((task) => {
              const parentLabel = task.project_id
                ? `專案：${projectNames[task.project_id] || ''}`
                : task.system_log_id
                  ? `系統日誌：${sysLogNames[task.system_log_id] || ''}`
                  : '';
              return (
                <div
                  key={task.id}
                  onClick={() => onOpenTask(task.id)}
                  className="cursor-pointer rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm transition hover:border-blue-300"
                >
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${PRI_BADGE[task.priority].cls}`}>
                      {PRI_BADGE[task.priority].label}
                    </span>
                    {parentLabel && (
                      <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700">
                        {parentLabel}
                      </span>
                    )}
                    {task.departments.map((d) => (
                      <span key={d} className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600">
                        {d}
                      </span>
                    ))}
                  </div>
                  <div className="mt-1.5 text-sm font-semibold text-slate-900">{task.title}</div>
                  {task.latest_status && (
                    <p className="mt-1 line-clamp-1 text-xs text-slate-500">
                      {formatShortDate(task.latest_status_at)}：{task.latest_status}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Section 4: Long-Term Thinking (highlighted on Friday, collapsible otherwise) */}
      <section className="rounded-2xl border border-purple-200 bg-white p-3.5 shadow-sm">
        <button
          type="button"
          onClick={() => setThinkingExpanded((prev) => !prev)}
          className="flex w-full items-center justify-between text-left"
        >
          <span className="flex items-center gap-2 text-sm font-bold text-purple-900">
            <Brain className="h-4 w-4 text-purple-600" />
            長期思考清單回顧 ({openThinkingTasks.length})
            {isFriday && (
              <span className="rounded-full bg-purple-600 px-2 py-0.5 text-[10px] text-white">
                週五必看
              </span>
            )}
          </span>
          {thinkingExpanded ? (
            <ChevronUp className="h-4 w-4 text-slate-500" />
          ) : (
            <ChevronDown className="h-4 w-4 text-slate-500" />
          )}
        </button>

        {thinkingExpanded && (
          <div className="mt-3 space-y-2">
            {openThinkingTasks.length === 0 ? (
              <p className="text-xs text-slate-400">目前無進行中的長期思考題</p>
            ) : (
              openThinkingTasks.map((th) => (
                <div
                  key={th.id}
                  onClick={() => onOpenTask(th.id)}
                  className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-purple-100 bg-purple-50/40 px-3 py-2.5"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {th.source_task_id && (
                        <span className="rounded-full bg-purple-200 px-2 py-0.5 text-[10px] font-bold text-purple-900">
                          源自殘留問題
                        </span>
                      )}
                      <span className="truncate text-xs font-semibold text-slate-900">
                        {th.title}
                      </span>
                    </div>
                  </div>
                  <div className="flex shrink-0 gap-1" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      onClick={() => {
                        upsertTask({ id: th.id, status: 'done' });
                        showToast('已結案思考題', 'success');
                      }}
                      className="rounded-lg bg-emerald-600 px-2 py-1 text-[11px] font-semibold text-white"
                    >
                      結案
                    </button>
                    <button
                      type="button"
                      aria-label="刪除思考題"
                      onClick={() => {
                        deleteTask(th.id, true);
                        showToast('已刪除思考題', 'info');
                      }}
                      className="rounded-lg border border-red-200 bg-white p-1 text-red-600 hover:bg-red-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </section>
    </div>
  );
};
