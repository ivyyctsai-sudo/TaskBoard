import type { StatusLog, StatusLogTag, StatusLogTargetType, TaskType } from '../types/models';

export const STATUS_TAG_LABELS: Record<StatusLogTag, string> = {
  update: '一般進度',
  chased: '已催辦',
  meeting: '會議討論',
  incident: '異常處理',
  upgrade: '升級作業',
};

/**
 * Determine whether a target supports attaching StatusLogs.
 * Per domain rules, short-term self tasks do NOT use status timelines.
 */
export function canAttachStatusLog(targetType: StatusLogTargetType, taskType?: TaskType): boolean {
  if (targetType === 'task' && taskType === 'self') {
    return false;
  }
  return true;
}

/** Prefix a status note with its tag label unless it is a plain general update. */
export function formatStatusNoteWithTag(note: string, tag?: StatusLogTag): string {
  const trimmed = note.trim();
  if (!tag || tag === 'update') return trimmed;
  const label = STATUS_TAG_LABELS[tag];
  return label ? `[${label}] ${trimmed}` : trimmed;
}

/** Sort status logs newest first by log_date DESC, then created_at DESC. */
export function sortStatusLogsDesc(logs: StatusLog[]): StatusLog[] {
  return [...logs].sort((a, b) => {
    const dateCmp = b.log_date.localeCompare(a.log_date);
    if (dateCmp !== 0) return dateCmp;
    return b.created_at.localeCompare(a.created_at);
  });
}

/** Recompute parent entity cached latest_status and latest_status_at from StatusLogs. */
export function recomputeLatestStatus(
  logs: StatusLog[],
  targetType: StatusLogTargetType,
  targetId: string,
): { latest_status: string; latest_status_at: string } {
  const matching = sortStatusLogsDesc(
    logs.filter((l) => l.target_type === targetType && l.target_id === targetId),
  );
  if (matching.length === 0) {
    return { latest_status: '', latest_status_at: '' };
  }
  const newest = matching[0];
  return {
    latest_status: formatStatusNoteWithTag(newest.note, newest.tag),
    latest_status_at: newest.log_date,
  };
}
