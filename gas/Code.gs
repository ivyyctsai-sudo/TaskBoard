/**
 * PM TaskBoard - Google Apps Script 後端 (對應規格書 v1.2)
 * 包含：自動建表、15 項 REST-like JSON API (LockService 鎖定)、LINE Messaging API 平日 08:30 推播。
 *
 * 機敏設定請儲存於「專案設定 -> 指令碼屬性 (Script Properties)」：
 *   1. API_TOKEN                   (您自訂的個人存取密碼)
 *   2. LINE_CHANNEL_ACCESS_TOKEN   (LINE Messaging API Token)
 *   3. LINE_USER_ID                (您的 LINE User ID，通常 U 開頭)
 */

var TZ = 'Asia/Taipei';

var SHEETS = {
  PROJECTS: 'Projects',
  SYSTEM_LOGS: 'SystemLogs',
  TASKS: 'Tasks',
  STATUS_LOGS: 'StatusLogs',
  OPTIONS: 'Options',
  SETTINGS: 'Settings',
  ARCHIVE_TASKS: 'Archive_Tasks',
  ARCHIVE_STATUS_LOGS: 'Archive_StatusLogs',
};

var HEADERS = {
  Projects: [
    'id', 'name', 'status', 'priority', 'systems', 'people', 'departments',
    'background', 'objective', 'scope_and_plan', 'progress', 'description',
    'latest_status', 'latest_status_at', 'created_at', 'updated_at',
  ],
  SystemLogs: [
    'id', 'name', 'status', 'priority', 'systems', 'people', 'departments',
    'description', 'latest_status', 'latest_status_at', 'created_at', 'updated_at',
  ],
  Tasks: [
    'id', 'type', 'title', 'description', 'status', 'priority', 'due_date',
    'project_id', 'system_log_id', 'people', 'departments', 'systems',
    'decision_point', 'conclusion', 'residual_risk', 'residual_promoted_task_id',
    'source_task_id', 'latest_status', 'latest_status_at', 'created_at',
    'updated_at', 'completed_at',
  ],
  StatusLogs: [
    'id', 'target_type', 'target_id', 'log_date', 'note', 'tag', 'created_at',
  ],
  Options: [
    'id', 'category', 'label', 'sort_order', 'active',
  ],
  Settings: [
    'key', 'value', 'description',
  ],
  Archive_Tasks: [
    'id', 'type', 'title', 'description', 'status', 'priority', 'due_date',
    'project_id', 'system_log_id', 'people', 'departments', 'systems',
    'decision_point', 'conclusion', 'residual_risk', 'residual_promoted_task_id',
    'source_task_id', 'latest_status', 'latest_status_at', 'created_at',
    'updated_at', 'completed_at',
  ],
  Archive_StatusLogs: [
    'id', 'target_type', 'target_id', 'log_date', 'note', 'tag', 'created_at',
  ],
};

var DATE_ONLY_COLS = {
  due_date: true,
  log_date: true,
  latest_status_at: true,
};

var TIMESTAMP_COLS = {
  created_at: true,
  updated_at: true,
  completed_at: true,
};

var CSV_ARRAY_COLS = {
  systems: true,
  people: true,
  departments: true,
};

var PRIORITY_RANK = { high: 0, medium: 1, low: 2 };
var PRIORITY_ZH = { high: '高', medium: '中', low: '低' };
var TAG_LABELS = {
  update: '一般進度',
  chased: '已催辦',
  meeting: '會議討論',
  incident: '異常處理',
  upgrade: '升級作業',
};

var WRITE_ACTIONS = {
  upsertTask: true,
  deleteTask: true,
  addStatusLog: true,
  deleteStatusLog: true,
  promoteResidualToThinking: true,
  upsertProject: true,
  importProjects: true,
  deleteProject: true,
  upsertSystemLog: true,
  deleteSystemLog: true,
  saveOptions: true,
  saveSettings: true,
  archiveOldCompleted: true,
};

/**
 * 首次初始化試算表：建立 8 張工作表、欄位標題與預設設定／快捷選項。
 */
function initializeDatabase() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var order = [
    SHEETS.PROJECTS,
    SHEETS.SYSTEM_LOGS,
    SHEETS.TASKS,
    SHEETS.STATUS_LOGS,
    SHEETS.OPTIONS,
    SHEETS.SETTINGS,
    SHEETS.ARCHIVE_TASKS,
    SHEETS.ARCHIVE_STATUS_LOGS,
  ];

  for (var i = 0; i < order.length; i++) {
    var sheetName = order[i];
    var headers = HEADERS[sheetName];
    var sheet = ss.getSheetByName(sheetName);
    if (!sheet) {
      sheet = ss.insertSheet(sheetName);
    }
    if (sheet.getLastRow() === 0) {
      var headerRange = sheet.getRange(1, 1, 1, headers.length);
      headerRange.setValues([headers]);
      headerRange.setFontWeight('bold').setBackground('#1d4ed8').setFontColor('#ffffff');
      sheet.setFrozenRows(1);
    }
  }

  // 種子預設 Settings（若為空）
  var settingsSheet = ss.getSheetByName(SHEETS.SETTINGS);
  if (settingsSheet.getLastRow() <= 1) {
    var defaultSettings = [
      ['push_enabled', 'TRUE', '是否啟用 LINE 每日推播'],
      ['push_weekdays_only', 'TRUE', '是否僅於平日（週一～週五）推播'],
      ['push_hour', '8', '推播小時（24 小時制，Asia/Taipei）'],
      ['push_minute', '30', '推播分鐘'],
      ['friday_thinking_reminder', 'TRUE', '是否於每週五自動附帶長期思考清單提醒'],
      ['app_url', 'https://your-name.github.io/TaskBoard/', '前端網址（供 LINE 推播訊息放入直達按鈕）'],
      ['last_push_date', '', '系統自動寫入最近一次排程推播成功日期，防止同日重複推播'],
    ];
    settingsSheet.getRange(2, 1, defaultSettings.length, 3).setValues(defaultSettings);
  }

  // 種子預設快捷選項（若為空）
  var optionsSheet = ss.getSheetByName(SHEETS.OPTIONS);
  if (optionsSheet.getLastRow() <= 1) {
    var defaultOptions = [
      ['opt_p1', 'person', 'Alex', 1, true],
      ['opt_p2', 'person', 'Bella', 2, true],
      ['opt_p3', 'person', 'Cindy', 3, true],
      ['opt_d1', 'department', 'RD', 1, true],
      ['opt_d2', 'department', 'QA', 2, true],
      ['opt_d3', 'department', '維運', 3, true],
      ['opt_d4', 'department', '財務', 4, true],
      ['opt_d5', 'department', '主管', 5, true],
      ['opt_s1', 'system', 'OMS', 1, true],
      ['opt_s2', 'system', 'ERP', 2, true],
      ['opt_s3', 'system', '金流系統', 3, true],
      ['opt_q1', 'quick_note', '已催辦，待回覆', 1, true],
      ['opt_q2', 'quick_note', '進度正常', 2, true],
      ['opt_q3', 'quick_note', '待對方補資料', 3, true],
      ['opt_q4', 'quick_note', '版本升級完成，持續觀察', 4, true],
      ['opt_q5', 'quick_note', '異常已復原，待查根因', 5, true],
    ];
    optionsSheet.getRange(2, 1, defaultOptions.length, 5).setValues(defaultOptions);
  }
}

/**
 * 設定平日早上 08:30 (Asia/Taipei) 自動推播觸發器（不重複建立）。
 */
function setupWeekdayMorningTrigger() {
  var existing = ScriptApp.getProjectTriggers();
  for (var i = 0; i < existing.length; i++) {
    if (existing[i].getHandlerFunction() === 'runDailyLinePush') {
      ScriptApp.deleteTrigger(existing[i]);
    }
  }
  ScriptApp.newTrigger('runDailyLinePush')
    .timeBased()
    .everyDays(1)
    .atHour(8)
    .nearMinute(30)
    .inTimezone(TZ)
    .create();
}

function doGet() {
  return jsonResponse_(true, { service: 'PM TaskBoard GAS API', version: '1.2' }, null);
}

function doPost(e) {
  var lock = null;
  var lockAcquired = false;
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return jsonResponse_(false, null, '請求內容為空');
    }
    var req = JSON.parse(e.postData.contents);
    var expectedToken = PropertiesService.getScriptProperties().getProperty('API_TOKEN');
    if (!expectedToken || !req || req.token !== expectedToken) {
      return jsonResponse_(false, null, '授權驗證失敗：Token 無效');
    }

    var action = req.action;
    var payload = req.payload || {};

    if (WRITE_ACTIONS[action]) {
      lock = LockService.getScriptLock();
      lock.waitLock(10000);
      lockAcquired = true;
    }

    var data = dispatchAction_(action, payload);
    return jsonResponse_(true, data, null);
  } catch (err) {
    return jsonResponse_(false, null, err && err.message ? err.message : String(err));
  } finally {
    if (lock && lockAcquired) {
      lock.releaseLock();
    }
  }
}

function jsonResponse_(ok, data, error) {
  var body = JSON.stringify({
    ok: ok,
    data: data,
    error: error,
    serverTime: formatIso_(new Date()),
  });
  return ContentService.createTextOutput(body).setMimeType(ContentService.MimeType.JSON);
}

function dispatchAction_(action, payload) {
  switch (action) {
    case 'syncAll':
      return handleSyncAll_(payload);
    case 'upsertTask':
      return handleUpsertTask_(payload);
    case 'deleteTask':
      return handleDeleteTask_(payload);
    case 'addStatusLog':
      return handleAddStatusLog_(payload);
    case 'deleteStatusLog':
      return handleDeleteStatusLog_(payload);
    case 'promoteResidualToThinking':
      return handlePromoteResidual_(payload);
    case 'upsertProject':
      return handleUpsertProject_(payload);
    case 'importProjects':
      return handleImportProjects_(payload);
    case 'deleteProject':
      return handleDeleteProject_(payload);
    case 'upsertSystemLog':
      return handleUpsertSystemLog_(payload);
    case 'deleteSystemLog':
      return handleDeleteSystemLog_(payload);
    case 'saveOptions':
      return handleSaveOptions_(payload);
    case 'saveSettings':
      return handleSaveSettings_(payload);
    case 'archiveOldCompleted':
      return handleArchiveOldCompleted_(payload);
    case 'triggerDailyPushTest':
      return handleTriggerDailyPushTest_(payload);
    default:
      throw new Error('未知的 Action：' + action);
  }
}

/* ===========================
 * Sheet 通用讀寫 Helper
 * =========================== */

function getSheet_(name) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(name);
  if (!sheet) {
    throw new Error('找不到工作表：' + name + '（請先執行 initializeDatabase）');
  }
  return sheet;
}

function formatCellValue_(val, colName) {
  if (val === null || val === undefined) return '';
  if (val instanceof Date) {
    if (DATE_ONLY_COLS[colName]) return Utilities.formatDate(val, TZ, 'yyyy-MM-dd');
    if (TIMESTAMP_COLS[colName]) return Utilities.formatDate(val, TZ, "yyyy-MM-dd'T'HH:mm:ss+08:00");
    return Utilities.formatDate(val, TZ, 'yyyy-MM-dd');
  }
  return String(val);
}

function splitCsv_(val) {
  if (Array.isArray(val)) {
    var clean = [];
    for (var i = 0; i < val.length; i++) {
      var s = String(val[i]).trim();
      if (s) clean.push(s);
    }
    return clean;
  }
  var str = String(val || '').trim();
  if (!str) return [];
  var parts = str.split(',');
  var out = [];
  for (var j = 0; j < parts.length; j++) {
    var item = parts[j].trim();
    if (item) out.push(item);
  }
  return out;
}

function joinCsv_(val) {
  return splitCsv_(val).join(',');
}

function readRecords_(sheetName) {
  var sheet = getSheet_(sheetName);
  var lastRow = sheet.getLastRow();
  var headers = HEADERS[sheetName];
  if (lastRow <= 1) return [];
  var values = sheet.getRange(2, 1, lastRow - 1, headers.length).getValues();
  var records = [];
  for (var r = 0; r < values.length; r++) {
    var row = values[r];
    if (!row[0] && row[0] !== 0) continue;
    var obj = {};
    for (var c = 0; c < headers.length; c++) {
      var col = headers[c];
      if (CSV_ARRAY_COLS[col]) {
        obj[col] = splitCsv_(row[c]);
      } else if (col === 'sort_order') {
        obj[col] = Number(row[c] || 0);
      } else if (col === 'active') {
        obj[col] = row[c] === true || String(row[c]).toUpperCase() === 'TRUE';
      } else {
        obj[col] = formatCellValue_(row[c], col);
      }
    }
    obj._rowIndex = r + 2;
    records.push(obj);
  }
  return records;
}

function stripMeta_(rec) {
  var copy = {};
  for (var k in rec) {
    if (Object.prototype.hasOwnProperty.call(rec, k) && k !== '_rowIndex') {
      copy[k] = rec[k];
    }
  }
  return copy;
}

function toSheetRow_(sheetName, obj) {
  var headers = HEADERS[sheetName];
  var row = [];
  for (var c = 0; c < headers.length; c++) {
    var col = headers[c];
    var v = obj[col];
    if (CSV_ARRAY_COLS[col]) {
      row.push(joinCsv_(v));
    } else if (col === 'active') {
      row.push(Boolean(v));
    } else if (col === 'sort_order') {
      row.push(Number(v || 0));
    } else {
      row.push(v === undefined || v === null ? '' : String(v));
    }
  }
  return row;
}

function upsertRecord_(sheetName, record) {
  var sheet = getSheet_(sheetName);
  var headers = HEADERS[sheetName];
  var rowValues = toSheetRow_(sheetName, record);
  var existing = readRecords_(sheetName);
  for (var i = 0; i < existing.length; i++) {
    if (existing[i].id === record.id) {
      sheet.getRange(existing[i]._rowIndex, 1, 1, headers.length).setValues([rowValues]);
      return stripMeta_(record);
    }
  }
  sheet.appendRow(rowValues);
  return stripMeta_(record);
}

function readSettingsMap_() {
  var sheet = getSheet_(SHEETS.SETTINGS);
  var lastRow = sheet.getLastRow();
  var map = {};
  if (lastRow <= 1) return map;
  var values = sheet.getRange(2, 1, lastRow - 1, 3).getValues();
  for (var i = 0; i < values.length; i++) {
    var k = String(values[i][0] || '').trim();
    if (!k) continue;
    var val = values[i][1];
    if (val instanceof Date) {
      map[k] = Utilities.formatDate(val, TZ, 'yyyy-MM-dd');
    } else if (typeof val === 'boolean') {
      map[k] = val ? 'TRUE' : 'FALSE';
    } else {
      map[k] = val === undefined || val === null ? '' : String(val);
    }
  }
  return map;
}

function setSettingKey_(key, value) {
  var sheet = getSheet_(SHEETS.SETTINGS);
  var lastRow = sheet.getLastRow();
  if (lastRow > 1) {
    var values = sheet.getRange(2, 1, lastRow - 1, 3).getValues();
    for (var i = 0; i < values.length; i++) {
      if (String(values[i][0]).trim() === key) {
        sheet.getRange(i + 2, 2, 1, 1).setValues([[String(value)]]);
        return;
      }
    }
  }
  sheet.appendRow([key, String(value), '']);
}

function formatToday_(now) {
  return Utilities.formatDate(now || new Date(), TZ, 'yyyy-MM-dd');
}

function formatIso_(now) {
  return Utilities.formatDate(now || new Date(), TZ, "yyyy-MM-dd'T'HH:mm:ss+08:00");
}

function newId_(prefix) {
  return prefix + '_' + Utilities.getUuid().replace(/-/g, '').slice(0, 12);
}

/* ===========================
 * API Action Handlers
 * =========================== */

function handleSyncAll_(payload) {
  var includeArchived = Boolean(payload && payload.includeArchived);
  var projects = readRecords_(SHEETS.PROJECTS).map(stripMeta_);
  var systemLogs = readRecords_(SHEETS.SYSTEM_LOGS).map(stripMeta_);
  var allTasks = readRecords_(SHEETS.TASKS).map(stripMeta_);
  var tasks = [];
  for (var i = 0; i < allTasks.length; i++) {
    if (allTasks[i].status !== 'deleted') tasks.push(allTasks[i]);
  }
  var statusLogs = readRecords_(SHEETS.STATUS_LOGS).map(stripMeta_);

  if (includeArchived) {
    var archTasks = readRecords_(SHEETS.ARCHIVE_TASKS).map(stripMeta_);
    var archLogs = readRecords_(SHEETS.ARCHIVE_STATUS_LOGS).map(stripMeta_);
    tasks = tasks.concat(archTasks);
    statusLogs = statusLogs.concat(archLogs);
  }

  var options = readRecords_(SHEETS.OPTIONS).map(stripMeta_);
  var settings = readSettingsMap_();

  return {
    projects: projects,
    systemLogs: systemLogs,
    tasks: tasks,
    statusLogs: statusLogs,
    options: options,
    settings: settings,
  };
}

function handleUpsertTask_(payload) {
  var input = (payload && payload.task) || {};
  var nowIso = formatIso_(new Date());
  var all = readRecords_(SHEETS.TASKS);
  var existing = null;
  for (var i = 0; i < all.length; i++) {
    if (input.id && all[i].id === input.id) {
      existing = stripMeta_(all[i]);
      break;
    }
  }

  var statusVal = input.status !== undefined ? input.status : (existing ? existing.status : 'open');
  var completedAt = existing ? existing.completed_at : '';
  if (input.completed_at !== undefined) {
    completedAt = input.completed_at;
  } else if (statusVal === 'done' && !completedAt) {
    completedAt = nowIso;
  } else if (statusVal === 'open') {
    completedAt = '';
  }

  var record = {
    id: (existing && existing.id) || input.id || newId_('tsk'),
    type: input.type !== undefined ? input.type : (existing ? existing.type : 'self'),
    title: input.title !== undefined ? input.title : (existing ? existing.title : ''),
    description: input.description !== undefined ? input.description : (existing ? existing.description : ''),
    status: statusVal,
    priority: input.priority !== undefined ? input.priority : (existing ? existing.priority : 'medium'),
    due_date: input.due_date !== undefined ? input.due_date : (existing ? existing.due_date : ''),
    project_id: input.project_id !== undefined ? input.project_id : (existing ? existing.project_id : ''),
    system_log_id: input.system_log_id !== undefined ? input.system_log_id : (existing ? existing.system_log_id : ''),
    people: input.people !== undefined ? splitCsv_(input.people) : (existing ? existing.people : []),
    departments: input.departments !== undefined ? splitCsv_(input.departments) : (existing ? existing.departments : []),
    systems: input.systems !== undefined ? splitCsv_(input.systems) : (existing ? existing.systems : []),
    decision_point: input.decision_point !== undefined ? input.decision_point : (existing ? existing.decision_point : ''),
    conclusion: input.conclusion !== undefined ? input.conclusion : (existing ? existing.conclusion : ''),
    residual_risk: input.residual_risk !== undefined ? input.residual_risk : (existing ? existing.residual_risk : ''),
    residual_promoted_task_id:
      input.residual_promoted_task_id !== undefined
        ? input.residual_promoted_task_id
        : (existing ? existing.residual_promoted_task_id : ''),
    source_task_id: input.source_task_id !== undefined ? input.source_task_id : (existing ? existing.source_task_id : ''),
    latest_status: input.latest_status !== undefined ? input.latest_status : (existing ? existing.latest_status : ''),
    latest_status_at: input.latest_status_at !== undefined ? input.latest_status_at : (existing ? existing.latest_status_at : ''),
    created_at: (existing && existing.created_at) || input.created_at || nowIso,
    updated_at: nowIso,
    completed_at: completedAt,
  };

  return { task: upsertRecord_(SHEETS.TASKS, record) };
}

function handleDeleteTask_(payload) {
  var id = payload && payload.id;
  var hardDelete = Boolean(payload && payload.hardDelete);
  if (!id) throw new Error('缺少任務 id');

  var tasks = readRecords_(SHEETS.TASKS);
  var target = null;
  for (var i = 0; i < tasks.length; i++) {
    if (tasks[i].id === id) {
      target = tasks[i];
      break;
    }
  }
  if (!target) return { id: id, hardDelete: hardDelete };

  if (hardDelete) {
    getSheet_(SHEETS.TASKS).deleteRow(target._rowIndex);
    var logs = readRecords_(SHEETS.STATUS_LOGS);
    var logSheet = getSheet_(SHEETS.STATUS_LOGS);
    for (var j = logs.length - 1; j >= 0; j--) {
      if (logs[j].target_type === 'task' && logs[j].target_id === id) {
        logSheet.deleteRow(logs[j]._rowIndex);
      }
    }
  } else {
    var updated = stripMeta_(target);
    updated.status = 'deleted';
    updated.updated_at = formatIso_(new Date());
    upsertRecord_(SHEETS.TASKS, updated);
  }
  return { id: id, hardDelete: hardDelete };
}

function recomputeAndPersistParentCache_(targetType, targetId) {
  var logs = readRecords_(SHEETS.STATUS_LOGS);
  var matching = [];
  for (var i = 0; i < logs.length; i++) {
    if (logs[i].target_type === targetType && logs[i].target_id === targetId) {
      matching.push(logs[i]);
    }
  }
  matching.sort(function (a, b) {
    if (b.log_date !== a.log_date) return b.log_date > a.log_date ? 1 : -1;
    if (b.created_at !== a.created_at) return b.created_at > a.created_at ? 1 : -1;
    return 0;
  });

  var latestStatus = '';
  var latestStatusAt = '';
  if (matching.length > 0) {
    var newest = matching[0];
    var tag = newest.tag || 'update';
    var prefix = tag !== 'update' && TAG_LABELS[tag] ? '[' + TAG_LABELS[tag] + '] ' : '';
    latestStatus = prefix + String(newest.note || '').trim();
    latestStatusAt = newest.log_date;
  }

  var sheetName =
    targetType === 'project'
      ? SHEETS.PROJECTS
      : targetType === 'system_log'
        ? SHEETS.SYSTEM_LOGS
        : SHEETS.TASKS;

  var records = readRecords_(sheetName);
  for (var j = 0; j < records.length; j++) {
    if (records[j].id === targetId) {
      var updated = stripMeta_(records[j]);
      updated.latest_status = latestStatus;
      updated.latest_status_at = latestStatusAt;
      updated.updated_at = formatIso_(new Date());
      upsertRecord_(sheetName, updated);
      break;
    }
  }

  return { latest_status: latestStatus, latest_status_at: latestStatusAt };
}

function handleAddStatusLog_(payload) {
  var targetType = payload && payload.target_type;
  var targetId = payload && payload.target_id;
  var note = String((payload && payload.note) || '').trim();
  if (!targetType || !targetId || !note) {
    throw new Error('addStatusLog 缺少必要欄位');
  }

  if (targetType === 'task') {
    var tasks = readRecords_(SHEETS.TASKS);
    for (var i = 0; i < tasks.length; i++) {
      if (tasks[i].id === targetId) {
        if (tasks[i].type === 'self') {
          throw new Error('短期自辦項目不支援新增 Status 歷史紀錄');
        }
        break;
      }
    }
  }

  var now = new Date();
  var logRecord = {
    id: (payload && payload.id) || newId_('log'),
    target_type: targetType,
    target_id: targetId,
    log_date: (payload && payload.log_date) || formatToday_(now),
    note: note,
    tag: (payload && payload.tag) || 'update',
    created_at: formatIso_(now),
  };

  var savedLog = upsertRecord_(SHEETS.STATUS_LOGS, logRecord);
  var parentCache = recomputeAndPersistParentCache_(targetType, targetId);
  return { log: savedLog, parentCache: parentCache };
}

function handleDeleteStatusLog_(payload) {
  var id = payload && payload.id;
  if (!id) throw new Error('缺少 StatusLog id');

  var logs = readRecords_(SHEETS.STATUS_LOGS);
  var target = null;
  for (var i = 0; i < logs.length; i++) {
    if (logs[i].id === id) {
      target = logs[i];
      break;
    }
  }
  if (!target) return { id: id, parentCache: { latest_status: '', latest_status_at: '' } };

  getSheet_(SHEETS.STATUS_LOGS).deleteRow(target._rowIndex);
  var parentCache = recomputeAndPersistParentCache_(target.target_type, target.target_id);
  return { id: id, parentCache: parentCache };
}

function handlePromoteResidual_(payload) {
  var sourceId = payload && payload.source_task_id;
  if (!sourceId) throw new Error('缺少 source_task_id');

  var tasks = readRecords_(SHEETS.TASKS);
  var source = null;
  for (var i = 0; i < tasks.length; i++) {
    if (tasks[i].id === sourceId) {
      source = stripMeta_(tasks[i]);
      break;
    }
  }
  if (!source) throw new Error('找不到來源任務');
  if (source.type !== 'comm') throw new Error('僅溝通/Issue 項目支援轉入長期思考');
  if (!String(source.residual_risk || '').trim()) throw new Error('殘留問題內容為空');
  if (String(source.residual_promoted_task_id || '').trim()) {
    throw new Error('此殘留問題已轉入長期思考');
  }

  var nowIso = formatIso_(new Date());
  var newId = (payload && payload.new_task_id) || newId_('tsk');
  var thinkingTask = {
    id: newId,
    type: 'thinking',
    title: '[殘留風險] ' + source.title,
    description: String(source.residual_risk).trim(),
    status: 'open',
    priority: source.priority || 'medium',
    due_date: '',
    project_id: source.project_id || '',
    system_log_id: source.system_log_id || '',
    people: source.people || [],
    departments: source.departments || [],
    systems: source.systems || [],
    decision_point: '',
    conclusion: '',
    residual_risk: '',
    residual_promoted_task_id: '',
    source_task_id: source.id,
    latest_status: '',
    latest_status_at: '',
    created_at: nowIso,
    updated_at: nowIso,
    completed_at: '',
  };

  source.residual_promoted_task_id = newId;
  source.updated_at = nowIso;

  var savedThinking = upsertRecord_(SHEETS.TASKS, thinkingTask);
  var savedSource = upsertRecord_(SHEETS.TASKS, source);
  return { thinkingTask: savedThinking, sourceTask: savedSource };
}

function buildProjectRecord_(input, existing, nowIso) {
  return {
    id: (existing && existing.id) || input.id || newId_('prj'),
    name: input.name !== undefined ? input.name : (existing ? existing.name : ''),
    status: input.status !== undefined ? input.status : (existing ? existing.status : 'active'),
    priority: input.priority !== undefined ? input.priority : (existing ? existing.priority : 'medium'),
    systems: input.systems !== undefined ? splitCsv_(input.systems) : (existing ? existing.systems : []),
    people: input.people !== undefined ? splitCsv_(input.people) : (existing ? existing.people : []),
    departments: input.departments !== undefined ? splitCsv_(input.departments) : (existing ? existing.departments : []),
    background: input.background !== undefined ? input.background : (existing ? existing.background : ''),
    objective: input.objective !== undefined ? input.objective : (existing ? existing.objective : ''),
    scope_and_plan: input.scope_and_plan !== undefined ? input.scope_and_plan : (existing ? existing.scope_and_plan : ''),
    progress: input.progress !== undefined ? input.progress : (existing ? existing.progress : ''),
    description: input.description !== undefined ? input.description : (existing ? existing.description : ''),
    latest_status: input.latest_status !== undefined ? input.latest_status : (existing ? existing.latest_status : ''),
    latest_status_at: input.latest_status_at !== undefined ? input.latest_status_at : (existing ? existing.latest_status_at : ''),
    created_at: (existing && existing.created_at) || input.created_at || nowIso,
    updated_at: nowIso,
  };
}

function handleUpsertProject_(payload) {
  var input = (payload && payload.project) || {};
  var nowIso = formatIso_(new Date());
  var all = readRecords_(SHEETS.PROJECTS);
  var existing = null;
  for (var i = 0; i < all.length; i++) {
    if (input.id && all[i].id === input.id) {
      existing = stripMeta_(all[i]);
      break;
    }
  }
  var record = buildProjectRecord_(input, existing, nowIso);
  return { project: upsertRecord_(SHEETS.PROJECTS, record) };
}

function handleImportProjects_(payload) {
  var incoming = (payload && payload.projects) || [];
  var mode = (payload && payload.mode) || 'upsert_by_id';
  var nowIso = formatIso_(new Date());
  var existingList = readRecords_(SHEETS.PROJECTS);
  var existingById = {};
  for (var i = 0; i < existingList.length; i++) {
    existingById[existingList[i].id] = stripMeta_(existingList[i]);
  }

  var saved = [];
  var addedCount = 0;
  var updatedCount = 0;

  for (var j = 0; j < incoming.length; j++) {
    var item = incoming[j];
    if (!item || !String(item.name || '').trim()) continue;
    var itemId = String(item.id || '').trim();
    if (mode === 'upsert_by_id' && itemId && existingById[itemId]) {
      var updated = buildProjectRecord_(item, existingById[itemId], nowIso);
      saved.push(upsertRecord_(SHEETS.PROJECTS, updated));
      existingById[itemId] = updated;
      updatedCount += 1;
    } else {
      var clone = {};
      for (var k in item) {
        if (Object.prototype.hasOwnProperty.call(item, k)) clone[k] = item[k];
      }
      if (mode === 'append') clone.id = '';
      var created = buildProjectRecord_(clone, null, nowIso);
      saved.push(upsertRecord_(SHEETS.PROJECTS, created));
      existingById[created.id] = created;
      addedCount += 1;
    }
  }

  return { projects: saved, addedCount: addedCount, updatedCount: updatedCount };
}

function handleDeleteProject_(payload) {
  var id = payload && payload.id;
  if (!id) throw new Error('缺少專案 id');

  var projects = readRecords_(SHEETS.PROJECTS);
  for (var i = 0; i < projects.length; i++) {
    if (projects[i].id === id) {
      getSheet_(SHEETS.PROJECTS).deleteRow(projects[i]._rowIndex);
      break;
    }
  }

  // 安全解除底下任務的 project_id 關聯
  var tasks = readRecords_(SHEETS.TASKS);
  var nowIso = formatIso_(new Date());
  for (var j = 0; j < tasks.length; j++) {
    if (tasks[j].project_id === id) {
      var t = stripMeta_(tasks[j]);
      t.project_id = '';
      t.updated_at = nowIso;
      upsertRecord_(SHEETS.TASKS, t);
    }
  }

  // 移除對應專案 StatusLogs
  var logs = readRecords_(SHEETS.STATUS_LOGS);
  var logSheet = getSheet_(SHEETS.STATUS_LOGS);
  for (var k = logs.length - 1; k >= 0; k--) {
    if (logs[k].target_type === 'project' && logs[k].target_id === id) {
      logSheet.deleteRow(logs[k]._rowIndex);
    }
  }

  return { id: id };
}

function handleUpsertSystemLog_(payload) {
  var input = (payload && payload.systemLog) || {};
  var nowIso = formatIso_(new Date());
  var all = readRecords_(SHEETS.SYSTEM_LOGS);
  var existing = null;
  for (var i = 0; i < all.length; i++) {
    if (input.id && all[i].id === input.id) {
      existing = stripMeta_(all[i]);
      break;
    }
  }

  var record = {
    id: (existing && existing.id) || input.id || newId_('sys'),
    name: input.name !== undefined ? input.name : (existing ? existing.name : ''),
    status: input.status !== undefined ? input.status : (existing ? existing.status : 'active'),
    priority: input.priority !== undefined ? input.priority : (existing ? existing.priority : 'medium'),
    systems: input.systems !== undefined ? splitCsv_(input.systems) : (existing ? existing.systems : []),
    people: input.people !== undefined ? splitCsv_(input.people) : (existing ? existing.people : []),
    departments: input.departments !== undefined ? splitCsv_(input.departments) : (existing ? existing.departments : []),
    description: input.description !== undefined ? input.description : (existing ? existing.description : ''),
    latest_status: input.latest_status !== undefined ? input.latest_status : (existing ? existing.latest_status : ''),
    latest_status_at: input.latest_status_at !== undefined ? input.latest_status_at : (existing ? existing.latest_status_at : ''),
    created_at: (existing && existing.created_at) || input.created_at || nowIso,
    updated_at: nowIso,
  };

  return { systemLog: upsertRecord_(SHEETS.SYSTEM_LOGS, record) };
}

function handleDeleteSystemLog_(payload) {
  var id = payload && payload.id;
  if (!id) throw new Error('缺少系統日誌 id');

  var sysLogs = readRecords_(SHEETS.SYSTEM_LOGS);
  for (var i = 0; i < sysLogs.length; i++) {
    if (sysLogs[i].id === id) {
      getSheet_(SHEETS.SYSTEM_LOGS).deleteRow(sysLogs[i]._rowIndex);
      break;
    }
  }

  // 安全解除底下任務的 system_log_id 關聯
  var tasks = readRecords_(SHEETS.TASKS);
  var nowIso = formatIso_(new Date());
  for (var j = 0; j < tasks.length; j++) {
    if (tasks[j].system_log_id === id) {
      var t = stripMeta_(tasks[j]);
      t.system_log_id = '';
      t.updated_at = nowIso;
      upsertRecord_(SHEETS.TASKS, t);
    }
  }

  // 移除對應系統日誌 StatusLogs
  var logs = readRecords_(SHEETS.STATUS_LOGS);
  var logSheet = getSheet_(SHEETS.STATUS_LOGS);
  for (var k = logs.length - 1; k >= 0; k--) {
    if (logs[k].target_type === 'system_log' && logs[k].target_id === id) {
      logSheet.deleteRow(logs[k]._rowIndex);
    }
  }

  return { id: id };
}

function handleSaveOptions_(payload) {
  var options = (payload && payload.options) || [];
  var sheet = getSheet_(SHEETS.OPTIONS);
  var lastRow = sheet.getLastRow();
  if (lastRow > 1) {
    for (var r = lastRow; r >= 2; r--) {
      sheet.deleteRow(r);
    }
  }
  var saved = [];
  for (var i = 0; i < options.length; i++) {
    var opt = options[i];
    var rec = {
      id: opt.id || newId_('opt'),
      category: opt.category,
      label: opt.label,
      sort_order: opt.sort_order !== undefined ? opt.sort_order : i + 1,
      active: opt.active !== undefined ? Boolean(opt.active) : true,
    };
    sheet.appendRow(toSheetRow_(SHEETS.OPTIONS, rec));
    saved.push(rec);
  }
  return { options: saved };
}

function handleSaveSettings_(payload) {
  var settings = (payload && payload.settings) || {};
  for (var k in settings) {
    if (Object.prototype.hasOwnProperty.call(settings, k)) {
      setSettingKey_(k, settings[k]);
    }
  }
  return { settings: readSettingsMap_() };
}

function handleArchiveOldCompleted_(payload) {
  var days = Number((payload && payload.olderThanDays) || 180);
  var cutoffMs = Date.now() - days * 24 * 60 * 60 * 1000;

  var tasks = readRecords_(SHEETS.TASKS);
  var archivedTaskIds = {};
  var tasksToArchive = [];
  for (var i = 0; i < tasks.length; i++) {
    var t = tasks[i];
    if (t.status !== 'done' && t.status !== 'deleted') continue;
    var refDateStr = t.completed_at || t.updated_at || t.created_at;
    var refMs = refDateStr ? new Date(refDateStr).getTime() : 0;
    if (refMs > 0 && refMs < cutoffMs) {
      archivedTaskIds[t.id] = true;
      tasksToArchive.push(t);
    }
  }

  var archTaskSheet = getSheet_(SHEETS.ARCHIVE_TASKS);
  var taskSheet = getSheet_(SHEETS.TASKS);
  for (var a = 0; a < tasksToArchive.length; a++) {
    archTaskSheet.appendRow(toSheetRow_(SHEETS.ARCHIVE_TASKS, stripMeta_(tasksToArchive[a])));
  }
  for (var d = tasksToArchive.length - 1; d >= 0; d--) {
    taskSheet.deleteRow(tasksToArchive[d]._rowIndex);
  }

  var logs = readRecords_(SHEETS.STATUS_LOGS);
  var logsToArchive = [];
  for (var j = 0; j < logs.length; j++) {
    if (logs[j].target_type === 'task' && archivedTaskIds[logs[j].target_id]) {
      logsToArchive.push(logs[j]);
    }
  }

  var archLogSheet = getSheet_(SHEETS.ARCHIVE_STATUS_LOGS);
  var logSheet = getSheet_(SHEETS.STATUS_LOGS);
  for (var la = 0; la < logsToArchive.length; la++) {
    archLogSheet.appendRow(toSheetRow_(SHEETS.ARCHIVE_STATUS_LOGS, stripMeta_(logsToArchive[la])));
  }
  for (var ld = logsToArchive.length - 1; ld >= 0; ld--) {
    logSheet.deleteRow(logsToArchive[ld]._rowIndex);
  }

  return {
    archivedTasksCount: tasksToArchive.length,
    archivedLogsCount: logsToArchive.length,
  };
}

/* ===========================
 * LINE 每日推播排程與訊息建構
 * =========================== */

function handleTriggerDailyPushTest_(payload) {
  var simulateFriday = Boolean(payload && payload.simulateFriday);
  var now = new Date();
  var todayStr = formatToday_(now);
  var dow = Number(Utilities.formatDate(now, TZ, 'u')); // 1=Mon..7=Sun
  var isFriday = simulateFriday || dow === 5;
  var dayLabel = simulateFriday ? '週五(模擬)' : weekdayZh_(dow);
  var result = sendDigestToLine_(todayStr, dayLabel, isFriday);
  return { sent: true, previewText: result.plainText };
}

/**
 * 平日早上 08:30 時間驅動排程入口。
 * 可於 GAS 編輯器傳入 Date 物件進行測試；排程自動執行時無參數。
 */
function runDailyLinePush(nowOverride) {
  var now = nowOverride instanceof Date ? nowOverride : new Date();
  var settings = readSettingsMap_();

  if (String(settings.push_enabled).toUpperCase() === 'FALSE') {
    return { skipped: 'disabled' };
  }

  var dow = Number(Utilities.formatDate(now, TZ, 'u')); // 1=Mon..5=Fri, 6=Sat, 7=Sun
  if (String(settings.push_weekdays_only).toUpperCase() !== 'FALSE' && (dow === 6 || dow === 7)) {
    return { skipped: 'weekend' };
  }

  var todayStr = formatToday_(now);
  if (settings.last_push_date === todayStr) {
    return { skipped: 'already_pushed_today' };
  }

  var isFriday = dow === 5;
  var result = sendDigestToLine_(todayStr, weekdayZh_(dow), isFriday);
  setSettingKey_('last_push_date', todayStr);
  return { sent: true, today: todayStr, previewText: result.plainText };
}

function weekdayZh_(dow) {
  var labels = { 1: '週一', 2: '週二', 3: '週三', 4: '週四', 5: '週五', 6: '週六', 7: '週日' };
  return labels[dow] || '';
}

function shortDate_(dateStr) {
  if (!dateStr) return '';
  var parts = dateStr.split('-');
  return parts.length === 3 ? parts[1] + '/' + parts[2] : dateStr;
}

function overdueDays_(dueDate, todayStr) {
  if (!dueDate) return null;
  var dp = dueDate.split('-');
  var tp = todayStr.split('-');
  var dMs = Date.UTC(Number(dp[0]), Number(dp[1]) - 1, Number(dp[2]));
  var tMs = Date.UTC(Number(tp[0]), Number(tp[1]) - 1, Number(tp[2]));
  return Math.round((tMs - dMs) / 86400000);
}

function dueBadge_(dueDate, todayStr) {
  var od = overdueDays_(dueDate, todayStr);
  if (od === null) return '無期限';
  if (od > 0) return '逾期' + od + '天';
  if (od === 0) return '今日';
  return shortDate_(dueDate) + ' 到期';
}

function sendDigestToLine_(todayStr, dayLabel, isFriday) {
  var props = PropertiesService.getScriptProperties();
  var channelToken = props.getProperty('LINE_CHANNEL_ACCESS_TOKEN');
  var userId = props.getProperty('LINE_USER_ID');
  if (!channelToken || !userId) {
    throw new Error('請先於指令碼屬性設定 LINE_CHANNEL_ACCESS_TOKEN 與 LINE_USER_ID');
  }

  var settings = readSettingsMap_();
  var tasks = readRecords_(SHEETS.TASKS).map(stripMeta_);
  var projects = readRecords_(SHEETS.PROJECTS).map(stripMeta_);
  var systemLogs = readRecords_(SHEETS.SYSTEM_LOGS).map(stripMeta_);

  var projectNames = {};
  for (var p = 0; p < projects.length; p++) projectNames[projects[p].id] = projects[p].name;
  var sysLogNames = {};
  for (var s = 0; s < systemLogs.length; s++) sysLogNames[systemLogs[s].id] = systemLogs[s].name;

  var openSelf = [];
  var dueDelegated = [];
  var openComm = [];
  var dueComm = [];
  var openThinking = [];

  for (var i = 0; i < tasks.length; i++) {
    var t = tasks[i];
    if (t.status !== 'open') continue;
    if (t.type === 'self') {
      openSelf.push(t);
    } else if (t.type === 'delegated') {
      if (t.due_date && t.due_date <= todayStr) dueDelegated.push(t);
    } else if (t.type === 'comm') {
      openComm.push(t);
      if (t.due_date && t.due_date <= todayStr) dueComm.push(t);
    } else if (t.type === 'thinking') {
      openThinking.push(t);
    }
  }

  // 所有未完成 self 依：已逾期 -> 今日 -> 未來 -> 無期限 及優先級排序
  openSelf.sort(function (a, b) {
    var ra = !a.due_date ? 3 : a.due_date < todayStr ? 0 : a.due_date === todayStr ? 1 : 2;
    var rb = !b.due_date ? 3 : b.due_date < todayStr ? 0 : b.due_date === todayStr ? 1 : 2;
    if (ra !== rb) return ra - rb;
    if (a.due_date && b.due_date && a.due_date !== b.due_date) {
      return a.due_date < b.due_date ? -1 : 1;
    }
    var pa = PRIORITY_RANK[a.priority] !== undefined ? PRIORITY_RANK[a.priority] : 1;
    var pb = PRIORITY_RANK[b.priority] !== undefined ? PRIORITY_RANK[b.priority] : 1;
    if (pa !== pb) return pa - pb;
    return b.updated_at > a.updated_at ? 1 : -1;
  });

  dueDelegated.sort(function (a, b) {
    if (a.due_date !== b.due_date) return a.due_date < b.due_date ? -1 : 1;
    return (PRIORITY_RANK[a.priority] || 1) - (PRIORITY_RANK[b.priority] || 1);
  });

  var includeThinking = isFriday && String(settings.friday_thinking_reminder).toUpperCase() !== 'FALSE';
  var isAllClear =
    openSelf.length === 0 &&
    dueDelegated.length === 0 &&
    (!includeThinking || openThinking.length === 0);

  var shortToday = shortDate_(todayStr);
  var lines = [];
  if (isAllClear) {
    lines.push('☀️ 早安！' + shortToday + ' (' + dayLabel + ') 目前無未完成自辦或今日待催交辦，尚有 ' + openComm.length + ' 件待決議溝通進行中。');
  } else {
    lines.push('📋 PM TaskBoard 早報｜' + shortToday + ' (' + dayLabel + ')');
    lines.push('');
    lines.push('🔴 短期自辦未完成 (' + openSelf.length + ')');
    if (openSelf.length === 0) {
      lines.push('• 目前無未完成項目');
    } else {
      for (var sIdx = 0; sIdx < openSelf.length; sIdx++) {
        var st = openSelf[sIdx];
        var sysSuffix = st.systems.length > 0 ? ' (系統: ' + st.systems.join('、') + ')' : '';
        lines.push((sIdx + 1) + '. [' + (PRIORITY_ZH[st.priority] || '中') + '][' + dueBadge_(st.due_date, todayStr) + '] ' + st.title + sysSuffix);
      }
    }

    lines.push('');
    lines.push('📣 今日該催辦交辦 (' + dueDelegated.length + ')');
    if (dueDelegated.length === 0) {
      lines.push('• 今日無到期或逾期交辦');
    } else {
      for (var dIdx = 0; dIdx < dueDelegated.length; dIdx++) {
        var dt = dueDelegated[dIdx];
        var who = dt.people.length > 0 ? '@' + dt.people.join(', ') : '@未指定';
        var lastInfo = dt.latest_status
          ? '上次紀錄: ' + shortDate_(dt.latest_status_at) + ' ' + dt.latest_status
          : '尚未有催辦紀錄';
        lines.push((dIdx + 1) + '. [' + dueBadge_(dt.due_date, todayStr) + '] ' + who + ' — ' + dt.title + ' (' + lastInfo + ')');
      }
    }

    lines.push('');
    lines.push('💬 待決議溝通 / Issue：共 ' + openComm.length + ' 件進行中');
    for (var cIdx = 0; cIdx < dueComm.length; cIdx++) {
      var ct = dueComm[cIdx];
      var parentName = ct.project_id
        ? '專案: ' + (projectNames[ct.project_id] || '')
        : ct.system_log_id
          ? '系統日誌: ' + (sysLogNames[ct.system_log_id] || '')
          : '';
      var pSuffix = parentName ? ' (' + parentName + ')' : '';
      lines.push('• [' + dueBadge_(ct.due_date, todayStr) + '] ' + ct.title + pSuffix);
    }

    if (includeThinking) {
      lines.push('');
      lines.push('🧠 週五固定提醒｜長期思考清單 (' + openThinking.length + ')');
      if (openThinking.length === 0) {
        lines.push('• 目前無長期思考項目');
      } else {
        for (var thIdx = 0; thIdx < openThinking.length; thIdx++) {
          var th = openThinking[thIdx];
          var prefix = th.source_task_id ? '[源自殘留風險] ' : '';
          lines.push('• ' + prefix + String(th.title).replace(/^\[殘留風險\]\s*/, ''));
        }
      }
    }
  }

  var plainText = lines.join('\n');
  var cleanUrl = String(settings.app_url || 'https://example.github.io/TaskBoard/').replace(/#.*$/, '');

  var flexMessage = {
    type: 'flex',
    altText: 'PM TaskBoard 早報｜' + shortToday + ' (' + dayLabel + ')',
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
            text: 'PM TaskBoard 早報｜' + shortToday + ' (' + dayLabel + ')',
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
        contents: [
          {
            type: 'text',
            text: plainText,
            wrap: true,
            size: 'sm',
            color: '#1e293b',
          },
        ],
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
            action: { type: 'uri', label: '今日焦點', uri: cleanUrl + '#today' },
          },
          {
            type: 'button',
            style: 'secondary',
            height: 'sm',
            action: { type: 'uri', label: '快速更新', uri: cleanUrl + '#quick' },
          },
        ],
      },
    },
  };

  var res = UrlFetchApp.fetch('https://api.line.me/v2/bot/message/push', {
    method: 'post',
    contentType: 'application/json',
    headers: {
      Authorization: 'Bearer ' + channelToken,
    },
    payload: JSON.stringify({
      to: userId,
      messages: [flexMessage],
    }),
    muteHttpExceptions: true,
  });

  if (res.getResponseCode() >= 400) {
    throw new Error('LINE 推播失敗 (' + res.getResponseCode() + ')：' + res.getContentText());
  }

  return { plainText: plainText };
}
