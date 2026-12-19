import { describe, it, expect } from 'vitest';
import {
  canAttachStatusLog,
  formatStatusNoteWithTag,
  recomputeLatestStatus,
} from '../../src/domain/statusLogs';
import type { StatusLog } from '../../src/types/models';

describe('statusLogs', () => {
  it('blocks attaching status logs to self tasks and allows all other 5 categories', () => {
    expect(canAttachStatusLog('task', 'self')).toBe(false);
    expect(canAttachStatusLog('task', 'comm')).toBe(true);
    expect(canAttachStatusLog('task', 'delegated')).toBe(true);
    expect(canAttachStatusLog('task', 'thinking')).toBe(true);
    expect(canAttachStatusLog('project')).toBe(true);
    expect(canAttachStatusLog('system_log')).toBe(true);
  });

  it('formats status notes with tag prefix when tag is not update', () => {
    expect(formatStatusNoteWithTag('一般討論', 'update')).toBe('一般討論');
    expect(formatStatusNoteWithTag('已口頭催辦', 'chased')).toBe('[已催辦] 已口頭催辦');
    expect(formatStatusNoteWithTag('DB連線逾時', 'incident')).toBe('[異常處理] DB連線逾時');
    expect(formatStatusNoteWithTag('v2.4版更', 'upgrade')).toBe('[升級作業] v2.4版更');
    expect(formatStatusNoteWithTag('架構對齊', 'meeting')).toBe('[會議討論] 架構對齊');
  });

  it('recomputes latest_status and latest_status_at ordered by log_date DESC then created_at DESC', () => {
    const logs: StatusLog[] = [
      {
        id: 'l1',
        target_type: 'system_log',
        target_id: 'sys_1',
        log_date: '2026-12-10',
        note: 'DB 異常復原',
        tag: 'incident',
        created_at: '2026-12-10T10:00:00+08:00',
      },
      {
        id: 'l2',
        target_type: 'system_log',
        target_id: 'sys_1',
        log_date: '2026-12-13',
        note: '早上先備份',
        tag: 'update',
        created_at: '2026-12-13T09:00:00+08:00',
      },
      {
        id: 'l3',
        target_type: 'system_log',
        target_id: 'sys_1',
        log_date: '2026-12-13',
        note: 'v2.4.1 升級完成',
        tag: 'upgrade',
        created_at: '2026-12-13T18:00:00+08:00',
      },
      {
        id: 'l4',
        target_type: 'project',
        target_id: 'prj_1',
        log_date: '2026-12-14',
        note: '其他專案資料',
        tag: 'update',
        created_at: '2026-12-14T10:00:00+08:00',
      },
    ];

    expect(recomputeLatestStatus(logs, 'system_log', 'sys_1')).toEqual({
      latest_status: '[升級作業] v2.4.1 升級完成',
      latest_status_at: '2026-12-13',
    });

    expect(recomputeLatestStatus(logs, 'task', 'nonexistent')).toEqual({
      latest_status: '',
      latest_status_at: '',
    });
  });
});
