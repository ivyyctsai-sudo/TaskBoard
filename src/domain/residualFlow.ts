import type { Task } from '../types/models';

/** Check whether a communication/Issue task's residual_risk can be promoted to Long-Term Thinking. */
export function canPromoteResidual(task: Task): { ok: boolean; reason?: string } {
  if (task.type !== 'comm') {
    return { ok: false, reason: '僅溝通 / Issue 項目支援殘留問題轉入長期思考' };
  }
  if (!task.residual_risk || !task.residual_risk.trim()) {
    return { ok: false, reason: '尚未填寫殘留問題內容' };
  }
  if (task.residual_promoted_task_id && task.residual_promoted_task_id.trim()) {
    return { ok: false, reason: '此殘留問題已轉入長期思考清單' };
  }
  return { ok: true };
}

/**
 * Atomically derive a new Long-Term Thinking task from a comm task's residual_risk
 * and record bidirectional traceability IDs.
 */
export function promoteResidualToThinking(
  sourceTask: Task,
  nowIso: string,
  newId: string,
): { newThinking: Task; updatedSource: Task } {
  const check = canPromoteResidual(sourceTask);
  if (!check.ok) {
    throw new Error(check.reason || '無法轉入長期思考');
  }

  const newThinking: Task = {
    id: newId,
    type: 'thinking',
    title: `[殘留風險] ${sourceTask.title}`,
    description: sourceTask.residual_risk.trim(),
    status: 'open',
    priority: sourceTask.priority,
    due_date: '',
    project_id: sourceTask.project_id,
    system_log_id: sourceTask.system_log_id,
    people: [...sourceTask.people],
    departments: [...sourceTask.departments],
    systems: [...sourceTask.systems],
    decision_point: '',
    conclusion: '',
    residual_risk: '',
    residual_promoted_task_id: '',
    source_task_id: sourceTask.id,
    latest_status: '',
    latest_status_at: '',
    created_at: nowIso,
    updated_at: nowIso,
    completed_at: '',
  };

  const updatedSource: Task = {
    ...sourceTask,
    residual_promoted_task_id: newId,
    updated_at: nowIso,
  };

  return { newThinking, updatedSource };
}
