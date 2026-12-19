import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { describe, it, expect, beforeEach } from 'vitest';

interface FetchCall {
  url: string;
  options: Record<string, unknown>;
}

function createGasContext() {
  const sheetsMap = new Map<string, ReturnType<typeof createMockSheet>>();
  const scriptProps: Record<string, string> = {
    API_TOKEN: 'test-secret-token',
    LINE_CHANNEL_ACCESS_TOKEN: 'line-channel-token',
    LINE_USER_ID: 'U_TEST_PM',
  };
  const fetchCalls: FetchCall[] = [];
  const lockStats = { acquired: 0, released: 0 };
  const triggers: Array<{ fnName: string }> = [];
  let uuidSeq = 1;

  function createMockSheet(name: string) {
    const rows: unknown[][] = [];

    const makeRange = (startRow: number, startCol: number, numRows: number, numCols: number) => ({
      getValues: () => {
        const out: unknown[][] = [];
        for (let r = 0; r < numRows; r++) {
          const rowArr = rows[startRow - 1 + r] || [];
          const slice: unknown[] = [];
          for (let c = 0; c < numCols; c++) {
            const val = rowArr[startCol - 1 + c];
            slice.push(val === undefined ? '' : val);
          }
          out.push(slice);
        }
        return out;
      },
      setValues: (values: unknown[][]) => {
        for (let r = 0; r < numRows; r++) {
          const rIdx = startRow - 1 + r;
          while (rows.length <= rIdx) rows.push([]);
          for (let c = 0; c < numCols; c++) {
            rows[rIdx][startCol - 1 + c] = values[r][c];
          }
        }
      },
      setFontWeight: () => makeRange(startRow, startCol, numRows, numCols),
      setBackground: () => makeRange(startRow, startCol, numRows, numCols),
      setFontColor: () => makeRange(startRow, startCol, numRows, numCols),
    });

    return {
      getName: () => name,
      getLastRow: () => rows.length,
      getLastColumn: () => (rows.length === 0 ? 0 : Math.max(...rows.map((r) => r.length))),
      getDataRange: () => {
        const lr = rows.length;
        const lc = lr === 0 ? 1 : Math.max(1, ...rows.map((r) => r.length));
        return makeRange(1, 1, Math.max(1, lr), lc);
      },
      getRange: (r: number, c: number, nr = 1, nc = 1) => makeRange(r, c, nr, nc),
      appendRow: (row: unknown[]) => {
        rows.push([...row]);
      },
      deleteRow: (rowIndex1Based: number) => {
        rows.splice(rowIndex1Based - 1, 1);
      },
      setFrozenRows: () => undefined,
      _rows: rows,
    };
  }

  const spreadsheet = {
    getSheetByName: (name: string) => sheetsMap.get(name) || null,
    insertSheet: (name: string) => {
      const sheet = createMockSheet(name);
      sheetsMap.set(name, sheet);
      return sheet;
    },
    getSheets: () => Array.from(sheetsMap.values()),
  };

  const context: Record<string, unknown> = {
    console,
    Date,
    JSON,
    Math,
    Object,
    Array,
    String,
    Number,
    Boolean,
    RegExp,
    Error,
    SpreadsheetApp: {
      getActiveSpreadsheet: () => spreadsheet,
    },
    LockService: {
      getScriptLock: () => ({
        waitLock: () => {
          lockStats.acquired += 1;
        },
        releaseLock: () => {
          lockStats.released += 1;
        },
      }),
    },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k: string) => (k in scriptProps ? scriptProps[k] : null),
        setProperty: (k: string, v: string) => {
          scriptProps[k] = v;
        },
      }),
    },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput: (text: string) => ({
        _text: text,
        setMimeType() {
          return this;
        },
        getContent() {
          return this._text;
        },
      }),
    },
    UrlFetchApp: {
      fetch: (url: string, options: Record<string, unknown>) => {
        fetchCalls.push({ url, options });
        return {
          getResponseCode: () => 200,
          getContentText: () => '{"sentMessages":[]}',
        };
      },
    },
    ScriptApp: {
      getProjectTriggers: () =>
        triggers.map((t) => ({
          getHandlerFunction: () => t.fnName,
        })),
      deleteTrigger: (trig: { getHandlerFunction: () => string }) => {
        const idx = triggers.findIndex((t) => t.fnName === trig.getHandlerFunction());
        if (idx >= 0) triggers.splice(idx, 1);
      },
      newTrigger: (fnName: string) => ({
        timeBased: () => ({
          everyDays: () => ({
            atHour: () => ({
              nearMinute: () => ({
                inTimezone: () => ({
                  create: () => {
                    triggers.push({ fnName });
                  },
                }),
              }),
            }),
          }),
        }),
      }),
    },
    Utilities: {
      getUuid: () => `uuid-${uuidSeq++}`,
      formatDate: (date: Date, _tz: string, fmt: string) => {
        const taipeiMs = date.getTime() + 8 * 60 * 60 * 1000;
        const d = new Date(taipeiMs);
        const yyyy = d.getUTCFullYear();
        const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
        const dd = String(d.getUTCDate()).padStart(2, '0');
        const hh = String(d.getUTCHours()).padStart(2, '0');
        const min = String(d.getUTCMinutes()).padStart(2, '0');
        const ss = String(d.getUTCSeconds()).padStart(2, '0');
        if (fmt === 'yyyy-MM-dd') return `${yyyy}-${mm}-${dd}`;
        if (fmt === "yyyy-MM-dd'T'HH:mm:ss+08:00") return `${yyyy}-${mm}-${dd}T${hh}:${min}:${ss}+08:00`;
        if (fmt === 'u') {
          const day = d.getUTCDay();
          return String(day === 0 ? 7 : day);
        }
        return `${yyyy}-${mm}-${dd}`;
      },
    },
  };

  const vmCtx = vm.createContext(context);
  const codePath = path.resolve(__dirname, '../../gas/Code.gs');
  const code = fs.readFileSync(codePath, 'utf-8');
  vm.runInContext(code, vmCtx);

  const callApi = (action: string, payload: Record<string, unknown> = {}, token = 'test-secret-token') => {
    const fn = vmCtx.doPost as (e: { postData: { contents: string } }) => { getContent: () => string };
    const res = fn({
      postData: {
        contents: JSON.stringify({ token, action, payload }),
      },
    });
    return JSON.parse(res.getContent()) as {
      ok: boolean;
      data: Record<string, unknown> | null;
      error: string | null;
      serverTime: string;
    };
  };

  return {
    vmCtx,
    sheetsMap,
    fetchCalls,
    lockStats,
    triggers,
    callApi,
  };
}

describe('gas/Code.gs VM integration', () => {
  let gas: ReturnType<typeof createGasContext>;

  beforeEach(() => {
    gas = createGasContext();
    (gas.vmCtx.initializeDatabase as () => void)();
  });

  it('initializeDatabase creates all 8 sheets with spec v1.2 headers and starter data', () => {
    expect(Array.from(gas.sheetsMap.keys())).toEqual([
      'Projects',
      'SystemLogs',
      'Tasks',
      'StatusLogs',
      'Options',
      'Settings',
      'Archive_Tasks',
      'Archive_StatusLogs',
    ]);

    const projectHeaders = gas.sheetsMap.get('Projects')!._rows[0];
    expect(projectHeaders).toContain('background');
    expect(projectHeaders).toContain('objective');
    expect(projectHeaders).toContain('scope_and_plan');
    expect(projectHeaders).toContain('progress');

    const taskHeaders = gas.sheetsMap.get('Tasks')!._rows[0];
    expect(taskHeaders).toContain('system_log_id');
  });

  it('rejects requests with invalid or missing token', () => {
    const res = gas.callApi('syncAll', {}, 'wrong-token');
    expect(res.ok).toBe(false);
    expect(res.error).toBeTruthy();
  });

  it('handles full CRUD, self status log block, parent latest_status cache recompute, and residual promotion', () => {
    // 1. Upsert project with 4 baseline fields
    const prjRes = gas.callApi('upsertProject', {
      project: {
        name: '結帳改版專案',
        priority: 'high',
        systems: ['OMS'],
        background: '舊系統偶發逾時',
        objective: '降低逾時率至 0.1% 以下',
        scope_and_plan: '12月完成 API 重構',
        progress: '40% 開發中',
      },
    });
    expect(prjRes.ok).toBe(true);
    const projectId = (prjRes.data!.project as { id: string }).id;
    expect(gas.lockStats.acquired).toBe(1);
    expect(gas.lockStats.released).toBe(1);

    // 2. Upsert SystemLog & add incident StatusLog
    const sysRes = gas.callApi('upsertSystemLog', {
      systemLog: {
        name: 'OMS 系統日誌',
        systems: ['OMS'],
      },
    });
    expect(sysRes.ok).toBe(true);
    const systemLogId = (sysRes.data!.systemLog as { id: string }).id;

    const sysLogEntry = gas.callApi('addStatusLog', {
      target_type: 'system_log',
      target_id: systemLogId,
      log_date: '2026-12-13',
      note: '尖峰 DB 逾時，已擴容',
      tag: 'incident',
    });
    expect(sysLogEntry.ok).toBe(true);

    // 3. Upsert self task & verify addStatusLog rejects self
    const selfRes = gas.callApi('upsertTask', {
      task: { type: 'self', title: '回覆資安表單', priority: 'high' },
    });
    const selfId = (selfRes.data!.task as { id: string }).id;
    const blockedLog = gas.callApi('addStatusLog', {
      target_type: 'task',
      target_id: selfId,
      log_date: '2026-12-13',
      note: '不應允許',
      tag: 'update',
    });
    expect(blockedLog.ok).toBe(false);

    // 4. Create comm issue linked to systemLog, add status log, delete status log, promote residual
    const commRes = gas.callApi('upsertTask', {
      task: {
        type: 'comm',
        title: '查無 DB 逾時根因 Issue',
        system_log_id: systemLogId,
        systems: ['OMS'],
        decision_point: '先維持自動擴容或立即重寫 SQL',
        conclusion: '暫維持擴容，排入下季優化',
        residual_risk: '大促流量若暴增 5 倍仍可能再發生',
      },
    });
    const commId = (commRes.data!.task as { id: string }).id;

    const logAdd = gas.callApi('addStatusLog', {
      target_type: 'task',
      target_id: commId,
      log_date: '2026-12-13',
      note: 'RD 已開啟慢查詢',
      tag: 'meeting',
    });
    expect(logAdd.ok).toBe(true);
    const logId = (logAdd.data!.log as { id: string }).id;

    const promoteRes = gas.callApi('promoteResidualToThinking', { source_task_id: commId });
    expect(promoteRes.ok).toBe(true);
    const thinkingTask = promoteRes.data!.thinkingTask as {
      id: string;
      source_task_id: string;
      system_log_id: string;
    };
    expect(thinkingTask.source_task_id).toBe(commId);
    expect(thinkingTask.system_log_id).toBe(systemLogId);

    // Duplicate promotion should fail
    const dupPromote = gas.callApi('promoteResidualToThinking', { source_task_id: commId });
    expect(dupPromote.ok).toBe(false);

    // Delete status log recalculates parent cache to empty
    const delLog = gas.callApi('deleteStatusLog', { id: logId });
    expect(delLog.ok).toBe(true);

    // 5. importProjects (append & upsert_by_id)
    const impRes = gas.callApi('importProjects', {
      mode: 'upsert_by_id',
      projects: [
        { id: projectId, name: '結帳改版專案', progress: '60% UAT' },
        { name: '新匯入專案', background: '新背景', objective: '新目標' },
      ],
    });
    expect(impRes.ok).toBe(true);
    expect(impRes.data!.updatedCount).toBe(1);
    expect(impRes.data!.addedCount).toBe(1);

    // 6. Delete SystemLog detaches system_log_id cleanly
    const delSys = gas.callApi('deleteSystemLog', { id: systemLogId });
    expect(delSys.ok).toBe(true);

    const syncRes = gas.callApi('syncAll');
    expect(syncRes.ok).toBe(true);
    const syncedTasks = syncRes.data!.tasks as Array<{ id: string; system_log_id: string; latest_status: string }>;
    const reloadedComm = syncedTasks.find((t) => t.id === commId)!;
    expect(reloadedComm.system_log_id).toBe('');
    expect(reloadedComm.latest_status).toBe('');
  });

  it('archives old completed tasks and their logs via archiveOldCompleted', () => {
    const oldDone = gas.callApi('upsertTask', {
      task: {
        type: 'comm',
        title: '半年前已完成議題',
        status: 'done',
        completed_at: '2026-01-01T10:00:00+08:00',
      },
    });
    const oldId = (oldDone.data!.task as { id: string }).id;
    gas.callApi('addStatusLog', {
      target_type: 'task',
      target_id: oldId,
      log_date: '2026-01-01',
      note: '歷史進度',
      tag: 'update',
    });

    const recentDone = gas.callApi('upsertTask', {
      task: {
        type: 'self',
        title: '昨天剛完成自辦',
        status: 'done',
        completed_at: '2026-12-12T10:00:00+08:00',
      },
    });
    const recentId = (recentDone.data!.task as { id: string }).id;

    const archRes = gas.callApi('archiveOldCompleted', { olderThanDays: 180 });
    expect(archRes.ok).toBe(true);
    expect(archRes.data!.archivedTasksCount).toBe(1);

    const syncRes = gas.callApi('syncAll');
    const activeIds = (syncRes.data!.tasks as Array<{ id: string }>).map((t) => t.id);
    expect(activeIds).not.toContain(oldId);
    expect(activeIds).toContain(recentId);
    expect(gas.sheetsMap.get('Archive_Tasks')!._rows.length).toBe(2);
    expect(gas.sheetsMap.get('Archive_StatusLogs')!._rows.length).toBe(2);
  });

  it('handles weekday LINE push, Friday thinking reminder, weekend skip, dedup lock, and test push', () => {
    gas.callApi('saveOptions', {
      options: [{ id: 'opt_1', category: 'person', label: 'Alex', sort_order: 1, active: true }],
    });
    gas.callApi('saveSettings', {
      settings: { app_url: 'https://pm.example.com/' },
    });
    gas.callApi('upsertTask', {
      task: { type: 'self', title: '無期限自辦也要推', status: 'open', due_date: '' },
    });
    gas.callApi('upsertTask', {
      task: { type: 'thinking', title: '週五長期思考題', status: 'open' },
    });

    // Test push does NOT set last_push_date
    const testPush = gas.callApi('triggerDailyPushTest', { simulateFriday: true });
    expect(testPush.ok).toBe(true);
    expect(gas.fetchCalls).toHaveLength(1);
    const syncAfterTest = gas.callApi('syncAll');
    expect((syncAfterTest.data!.settings as Record<string, string>).last_push_date).toBe('');

    // Saturday 2026-12-19 08:30 Taipei (00:30 UTC) should skip!
    const runDaily = gas.vmCtx.runDailyLinePush as (d?: Date) => { skipped?: string };
    const satRes = runDaily(new Date('2026-12-19T00:30:00.000Z'));
    expect(satRes.skipped).toBe('weekend');
    expect(gas.fetchCalls).toHaveLength(1);

    // Friday 2026-12-18 08:30 Taipei (00:30 UTC) should push with both open self and Friday thinking!
    const friRes = runDaily(new Date('2026-12-18T00:30:00.000Z'));
    expect(friRes.skipped).toBeUndefined();
    expect(gas.fetchCalls).toHaveLength(2);
    const sentPayload = JSON.stringify(gas.fetchCalls[1].options.payload);
    expect(sentPayload).toContain('無期限自辦也要推');
    expect(sentPayload).toContain('週五長期思考題');

    // Running again on the same Friday is blocked by last_push_date dedup lock
    const dupFriRes = runDaily(new Date('2026-12-18T01:00:00.000Z'));
    expect(dupFriRes.skipped).toBe('already_pushed_today');
    expect(gas.fetchCalls).toHaveLength(2);
  });
});
