import { getNowIsoTaipei, getTodayTaipei } from '../domain/dateUtils';
import { mergeImportedProjects } from '../domain/projectImportExport';
import { promoteResidualToThinking } from '../domain/residualFlow';
import { createDemoSeedData, DEFAULT_OPTIONS, DEFAULT_SETTINGS } from '../domain/seedData';
import { canAttachStatusLog, recomputeLatestStatus } from '../domain/statusLogs';
import type {
  ApiActionName,
  AppSettings,
  ConnectionConfig,
  OutboxItem,
  PresetOption,
  Project,
  StatusLog,
  StatusLogTag,
  StatusLogTargetType,
  SyncPayload,
  SyncStateStatus,
  SystemLog,
  Task,
} from '../types/models';
import { createGasApiClient } from './gasApiClient';

export const CONFIG_STORAGE_KEY = 'pm_taskboard_config_v1';
export const CACHE_STORAGE_KEY = 'pm_taskboard_cache_v1';
export const OUTBOX_STORAGE_KEY = 'pm_taskboard_outbox_v1';

export function makeClientId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 12)
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  return `${prefix}_${rand}`;
}

export function loadConnectionConfig(storage: Storage = localStorage): ConnectionConfig {
  try {
    const raw = storage.getItem(CONFIG_STORAGE_KEY);
    if (!raw) return { mode: 'demo', gasUrl: '', token: '' };
    const parsed = JSON.parse(raw) as Partial<ConnectionConfig>;
    return {
      mode: parsed.mode === 'gas' ? 'gas' : 'demo',
      gasUrl: parsed.gasUrl || '',
      token: parsed.token || '',
    };
  } catch {
    return { mode: 'demo', gasUrl: '', token: '' };
  }
}

export function saveConnectionConfig(
  config: ConnectionConfig,
  storage: Storage = localStorage,
): void {
  storage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(config));
}

export function loadCachedData(storage: Storage = localStorage): SyncPayload | null {
  try {
    const raw = storage.getItem(CACHE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SyncPayload>;
    return {
      projects: parsed.projects || [],
      systemLogs: parsed.systemLogs || [],
      tasks: parsed.tasks || [],
      statusLogs: parsed.statusLogs || [],
      options: parsed.options && parsed.options.length > 0 ? parsed.options : DEFAULT_OPTIONS,
      settings: { ...DEFAULT_SETTINGS, ...(parsed.settings || {}) },
    };
  } catch {
    return null;
  }
}

export function saveCachedData(data: SyncPayload, storage: Storage = localStorage): void {
  storage.setItem(CACHE_STORAGE_KEY, JSON.stringify(data));
}

export function loadOutbox(storage: Storage = localStorage): OutboxItem[] {
  try {
    const raw = storage.getItem(OUTBOX_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as OutboxItem[]) : [];
  } catch {
    return [];
  }
}

export function saveOutbox(items: OutboxItem[], storage: Storage = localStorage): void {
  storage.setItem(OUTBOX_STORAGE_KEY, JSON.stringify(items));
}

export function applyParentStatusCache(
  data: SyncPayload,
  targetType: StatusLogTargetType,
  targetId: string,
  statusLogs: StatusLog[],
): SyncPayload {
  const cache = recomputeLatestStatus(statusLogs, targetType, targetId);
  if (targetType === 'project') {
    return {
      ...data,
      statusLogs,
      projects: data.projects.map((p) =>
        p.id === targetId ? { ...p, ...cache } : p,
      ),
    };
  }
  if (targetType === 'system_log') {
    return {
      ...data,
      statusLogs,
      systemLogs: data.systemLogs.map((s) =>
        s.id === targetId ? { ...s, ...cache } : s,
      ),
    };
  }
  return {
    ...data,
    statusLogs,
    tasks: data.tasks.map((t) =>
      t.id === targetId ? { ...t, ...cache } : t,
    ),
  };
}

export interface StoreSnapshot {
  data: SyncPayload;
  config: ConnectionConfig;
  syncStatus: SyncStateStatus;
  outboxCount: number;
  lastError: string | null;
}

/**
 * Stateful store managing localStorage instant-open cache, optimistic mutations,
 * and offline-resilient GAS outbox synchronization.
 */
export class TaskBoardStore {
  private snapshot: StoreSnapshot;
  private outbox: OutboxItem[];
  private storage: Storage;
  private fetchImpl: typeof fetch;
  private listeners = new Set<(snap: StoreSnapshot) => void>();
  private flushing = false;

  constructor(deps: { storage?: Storage; fetchImpl?: typeof fetch } = {}) {
    this.storage = deps.storage || localStorage;
    this.fetchImpl = deps.fetchImpl || fetch;

    const config = loadConnectionConfig(this.storage);
    const cached = loadCachedData(this.storage);
    this.outbox = config.mode === 'gas' ? loadOutbox(this.storage) : [];

    const initialData = cached || createDemoSeedData();
    if (!cached) {
      saveCachedData(initialData, this.storage);
    }

    const initialStatus: SyncStateStatus =
      config.mode === 'demo'
        ? 'demo'
        : this.outbox.length > 0
          ? 'error'
          : 'synced';

    this.snapshot = {
      data: initialData,
      config,
      syncStatus: initialStatus,
      outboxCount: this.outbox.length,
      lastError: null,
    };
  }

  getSnapshot(): StoreSnapshot {
    return this.snapshot;
  }

  subscribe(listener: (snap: StoreSnapshot) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(partial: Partial<StoreSnapshot>) {
    this.snapshot = { ...this.snapshot, ...partial };
    saveCachedData(this.snapshot.data, this.storage);
    this.listeners.forEach((l) => l(this.snapshot));
  }

  private async enqueueAndSync(action: ApiActionName, payload: Record<string, unknown>) {
    if (this.snapshot.config.mode !== 'gas') {
      this.emit({ syncStatus: 'demo', lastError: null });
      return;
    }

    const item: OutboxItem = {
      id: makeClientId('out'),
      action,
      payload,
      createdAt: getNowIsoTaipei(),
    };
    this.outbox = [...this.outbox, item];
    saveOutbox(this.outbox, this.storage);
    this.emit({ syncStatus: 'syncing', outboxCount: this.outbox.length, lastError: null });
    await this.flushOutbox();
  }

  async flushOutbox(): Promise<boolean> {
    if (this.snapshot.config.mode !== 'gas') return true;
    if (this.flushing) return true;
    if (this.outbox.length === 0) {
      this.emit({ syncStatus: 'synced', outboxCount: 0, lastError: null });
      return true;
    }

    this.flushing = true;
    this.emit({ syncStatus: 'syncing', lastError: null });
    const client = createGasApiClient(this.snapshot.config, this.fetchImpl);

    try {
      while (this.outbox.length > 0) {
        const next = this.outbox[0];
        await client.invoke(next.action, next.payload);
        this.outbox = this.outbox.slice(1);
        saveOutbox(this.outbox, this.storage);
      }
      this.emit({ syncStatus: 'synced', outboxCount: 0, lastError: null });
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.emit({
        syncStatus: 'error',
        outboxCount: this.outbox.length,
        lastError: msg,
      });
      return false;
    } finally {
      this.flushing = false;
    }
  }

  async syncAll(includeArchived = false): Promise<boolean> {
    if (this.snapshot.config.mode !== 'gas') return true;
    if (this.outbox.length > 0) {
      const flushed = await this.flushOutbox();
      if (!flushed) return false;
    }
    this.emit({ syncStatus: 'syncing', lastError: null });
    const client = createGasApiClient(this.snapshot.config, this.fetchImpl);
    try {
      const remote = await client.syncAll(includeArchived);
      this.emit({
        data: {
          projects: remote.projects || [],
          systemLogs: remote.systemLogs || [],
          tasks: remote.tasks || [],
          statusLogs: remote.statusLogs || [],
          options: remote.options && remote.options.length > 0 ? remote.options : DEFAULT_OPTIONS,
          settings: { ...DEFAULT_SETTINGS, ...(remote.settings || {}) },
        },
        syncStatus: 'synced',
        outboxCount: 0,
        lastError: null,
      });
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.emit({ syncStatus: 'error', lastError: msg });
      return false;
    }
  }

  async configureConnection(config: ConnectionConfig): Promise<boolean> {
    saveConnectionConfig(config, this.storage);
    if (config.mode === 'demo') {
      this.outbox = [];
      saveOutbox([], this.storage);
      const demo = loadCachedData(this.storage) || createDemoSeedData();
      this.emit({
        config,
        data: demo,
        syncStatus: 'demo',
        outboxCount: 0,
        lastError: null,
      });
      return true;
    }

    this.emit({ config, syncStatus: 'syncing', lastError: null });
    return this.syncAll(false);
  }

  resetDemoData() {
    const seed = createDemoSeedData();
    this.outbox = [];
    saveOutbox([], this.storage);
    this.emit({
      data: seed,
      syncStatus: this.snapshot.config.mode === 'demo' ? 'demo' : 'synced',
      outboxCount: 0,
      lastError: null,
    });
  }

  upsertTask(partial: Partial<Task>): Task {
    const nowIso = getNowIsoTaipei();
    const existing = partial.id
      ? this.snapshot.data.tasks.find((t) => t.id === partial.id)
      : undefined;

    const status = partial.status ?? existing?.status ?? 'open';
    let completedAt = existing?.completed_at ?? '';
    if (partial.completed_at !== undefined) {
      completedAt = partial.completed_at;
    } else if (status === 'done' && !completedAt) {
      completedAt = nowIso;
    } else if (status === 'open') {
      completedAt = '';
    }

    const task: Task = {
      id: existing?.id || partial.id || makeClientId('tsk'),
      type: partial.type ?? existing?.type ?? 'self',
      title: partial.title ?? existing?.title ?? '',
      description: partial.description ?? existing?.description ?? '',
      status,
      priority: partial.priority ?? existing?.priority ?? 'medium',
      due_date: partial.due_date ?? existing?.due_date ?? '',
      project_id: partial.project_id ?? existing?.project_id ?? '',
      system_log_id: partial.system_log_id ?? existing?.system_log_id ?? '',
      people: partial.people ?? existing?.people ?? [],
      departments: partial.departments ?? existing?.departments ?? [],
      systems: partial.systems ?? existing?.systems ?? [],
      decision_point: partial.decision_point ?? existing?.decision_point ?? '',
      conclusion: partial.conclusion ?? existing?.conclusion ?? '',
      residual_risk: partial.residual_risk ?? existing?.residual_risk ?? '',
      residual_promoted_task_id:
        partial.residual_promoted_task_id ?? existing?.residual_promoted_task_id ?? '',
      source_task_id: partial.source_task_id ?? existing?.source_task_id ?? '',
      latest_status: partial.latest_status ?? existing?.latest_status ?? '',
      latest_status_at: partial.latest_status_at ?? existing?.latest_status_at ?? '',
      created_at: existing?.created_at || partial.created_at || nowIso,
      updated_at: nowIso,
      completed_at: completedAt,
    };

    const nextTasks = existing
      ? this.snapshot.data.tasks.map((t) => (t.id === task.id ? task : t))
      : [task, ...this.snapshot.data.tasks];

    this.emit({ data: { ...this.snapshot.data, tasks: nextTasks } });
    void this.enqueueAndSync('upsertTask', { task });
    return task;
  }

  deleteTask(id: string, hardDelete = false) {
    const nextTasks = this.snapshot.data.tasks.filter((t) => t.id !== id);
    const nextLogs = hardDelete
      ? this.snapshot.data.statusLogs.filter(
          (l) => !(l.target_type === 'task' && l.target_id === id),
        )
      : this.snapshot.data.statusLogs;

    this.emit({
      data: {
        ...this.snapshot.data,
        tasks: nextTasks,
        statusLogs: nextLogs,
      },
    });
    void this.enqueueAndSync('deleteTask', { id, hardDelete });
  }

  addStatusLog(input: {
    target_type: StatusLogTargetType;
    target_id: string;
    log_date?: string;
    note: string;
    tag?: StatusLogTag;
  }): StatusLog {
    if (input.target_type === 'task') {
      const task = this.snapshot.data.tasks.find((t) => t.id === input.target_id);
      if (!canAttachStatusLog('task', task?.type)) {
        throw new Error('短期自辦項目不支援新增 Status 歷史紀錄');
      }
    }

    const log: StatusLog = {
      id: makeClientId('log'),
      target_type: input.target_type,
      target_id: input.target_id,
      log_date: input.log_date || getTodayTaipei(),
      note: input.note.trim(),
      tag: input.tag || 'update',
      created_at: getNowIsoTaipei(),
    };

    const nextLogs = [log, ...this.snapshot.data.statusLogs];
    const nextData = applyParentStatusCache(
      this.snapshot.data,
      input.target_type,
      input.target_id,
      nextLogs,
    );
    this.emit({ data: nextData });
    void this.enqueueAndSync('addStatusLog', { ...log });
    return log;
  }

  deleteStatusLog(id: string) {
    const target = this.snapshot.data.statusLogs.find((l) => l.id === id);
    if (!target) return;
    const nextLogs = this.snapshot.data.statusLogs.filter((l) => l.id !== id);
    const nextData = applyParentStatusCache(
      this.snapshot.data,
      target.target_type,
      target.target_id,
      nextLogs,
    );
    this.emit({ data: nextData });
    void this.enqueueAndSync('deleteStatusLog', { id });
  }

  promoteResidual(sourceTaskId: string): Task {
    const src = this.snapshot.data.tasks.find((t) => t.id === sourceTaskId);
    if (!src) throw new Error('找不到來源溝通項目');

    const newId = makeClientId('tsk');
    const { newThinking, updatedSource } = promoteResidualToThinking(
      src,
      getNowIsoTaipei(),
      newId,
    );

    const nextTasks = [
      newThinking,
      ...this.snapshot.data.tasks.map((t) => (t.id === updatedSource.id ? updatedSource : t)),
    ];
    this.emit({ data: { ...this.snapshot.data, tasks: nextTasks } });
    void this.enqueueAndSync('promoteResidualToThinking', {
      source_task_id: sourceTaskId,
      new_task_id: newId,
    });
    return newThinking;
  }

  upsertProject(partial: Partial<Project>): Project {
    const nowIso = getNowIsoTaipei();
    const existing = partial.id
      ? this.snapshot.data.projects.find((p) => p.id === partial.id)
      : undefined;

    const project: Project = {
      id: existing?.id || partial.id || makeClientId('prj'),
      name: partial.name ?? existing?.name ?? '',
      status: partial.status ?? existing?.status ?? 'active',
      priority: partial.priority ?? existing?.priority ?? 'medium',
      systems: partial.systems ?? existing?.systems ?? [],
      people: partial.people ?? existing?.people ?? [],
      departments: partial.departments ?? existing?.departments ?? [],
      background: partial.background ?? existing?.background ?? '',
      objective: partial.objective ?? existing?.objective ?? '',
      scope_and_plan: partial.scope_and_plan ?? existing?.scope_and_plan ?? '',
      progress: partial.progress ?? existing?.progress ?? '',
      description: partial.description ?? existing?.description ?? '',
      latest_status: partial.latest_status ?? existing?.latest_status ?? '',
      latest_status_at: partial.latest_status_at ?? existing?.latest_status_at ?? '',
      created_at: existing?.created_at || partial.created_at || nowIso,
      updated_at: nowIso,
    };

    const nextProjects = existing
      ? this.snapshot.data.projects.map((p) => (p.id === project.id ? project : p))
      : [project, ...this.snapshot.data.projects];

    this.emit({ data: { ...this.snapshot.data, projects: nextProjects } });
    void this.enqueueAndSync('upsertProject', { project });
    return project;
  }

  importProjects(
    incoming: Partial<Project>[],
    mode: 'append' | 'upsert_by_id',
  ): { addedCount: number; updatedCount: number } {
    const nowIso = getNowIsoTaipei();
    const { merged, addedCount, updatedCount } = mergeImportedProjects(
      this.snapshot.data.projects,
      incoming,
      mode,
      nowIso,
      () => makeClientId('prj'),
    );
    this.emit({ data: { ...this.snapshot.data, projects: merged } });
    void this.enqueueAndSync('importProjects', { projects: incoming, mode });
    return { addedCount, updatedCount };
  }

  deleteProject(id: string) {
    const nextProjects = this.snapshot.data.projects.filter((p) => p.id !== id);
    const nextTasks = this.snapshot.data.tasks.map((t) =>
      t.project_id === id ? { ...t, project_id: '' } : t,
    );
    const nextLogs = this.snapshot.data.statusLogs.filter(
      (l) => !(l.target_type === 'project' && l.target_id === id),
    );
    this.emit({
      data: {
        ...this.snapshot.data,
        projects: nextProjects,
        tasks: nextTasks,
        statusLogs: nextLogs,
      },
    });
    void this.enqueueAndSync('deleteProject', { id });
  }

  upsertSystemLog(partial: Partial<SystemLog>): SystemLog {
    const nowIso = getNowIsoTaipei();
    const existing = partial.id
      ? this.snapshot.data.systemLogs.find((s) => s.id === partial.id)
      : undefined;

    const systemLog: SystemLog = {
      id: existing?.id || partial.id || makeClientId('sys'),
      name: partial.name ?? existing?.name ?? '',
      status: partial.status ?? existing?.status ?? 'active',
      priority: partial.priority ?? existing?.priority ?? 'medium',
      systems: partial.systems ?? existing?.systems ?? [],
      people: partial.people ?? existing?.people ?? [],
      departments: partial.departments ?? existing?.departments ?? [],
      description: partial.description ?? existing?.description ?? '',
      latest_status: partial.latest_status ?? existing?.latest_status ?? '',
      latest_status_at: partial.latest_status_at ?? existing?.latest_status_at ?? '',
      created_at: existing?.created_at || partial.created_at || nowIso,
      updated_at: nowIso,
    };

    const nextSysLogs = existing
      ? this.snapshot.data.systemLogs.map((s) => (s.id === systemLog.id ? systemLog : s))
      : [systemLog, ...this.snapshot.data.systemLogs];

    this.emit({ data: { ...this.snapshot.data, systemLogs: nextSysLogs } });
    void this.enqueueAndSync('upsertSystemLog', { systemLog });
    return systemLog;
  }

  deleteSystemLog(id: string) {
    const nextSysLogs = this.snapshot.data.systemLogs.filter((s) => s.id !== id);
    const nextTasks = this.snapshot.data.tasks.map((t) =>
      t.system_log_id === id ? { ...t, system_log_id: '' } : t,
    );
    const nextLogs = this.snapshot.data.statusLogs.filter(
      (l) => !(l.target_type === 'system_log' && l.target_id === id),
    );
    this.emit({
      data: {
        ...this.snapshot.data,
        systemLogs: nextSysLogs,
        tasks: nextTasks,
        statusLogs: nextLogs,
      },
    });
    void this.enqueueAndSync('deleteSystemLog', { id });
  }

  saveOptions(options: PresetOption[]) {
    this.emit({ data: { ...this.snapshot.data, options } });
    void this.enqueueAndSync('saveOptions', { options });
  }

  saveSettings(partial: Partial<AppSettings>) {
    const nextSettings: AppSettings = { ...this.snapshot.data.settings };
    for (const [k, v] of Object.entries(partial)) {
      if (v !== undefined) nextSettings[k] = v;
    }
    this.emit({ data: { ...this.snapshot.data, settings: nextSettings } });
    void this.enqueueAndSync('saveSettings', { settings: partial });
  }

  async archiveOldCompleted(olderThanDays = 180): Promise<{
    archivedTasksCount: number;
    archivedLogsCount: number;
  }> {
    if (this.snapshot.config.mode === 'gas') {
      const client = createGasApiClient(this.snapshot.config, this.fetchImpl);
      const res = await client.archiveOldCompleted(olderThanDays);
      await this.syncAll(false);
      return res;
    }

    const cutoffMs = Date.now() - olderThanDays * 86400000;
    const archivedIds = new Set<string>();
    const keptTasks = this.snapshot.data.tasks.filter((t) => {
      if (t.status !== 'done' && t.status !== 'deleted') return true;
      const ref = t.completed_at || t.updated_at || t.created_at;
      const ms = ref ? new Date(ref).getTime() : 0;
      if (ms > 0 && ms < cutoffMs) {
        archivedIds.add(t.id);
        return false;
      }
      return true;
    });
    const keptLogs = this.snapshot.data.statusLogs.filter(
      (l) => !(l.target_type === 'task' && archivedIds.has(l.target_id)),
    );
    const archivedLogsCount = this.snapshot.data.statusLogs.length - keptLogs.length;
    this.emit({
      data: {
        ...this.snapshot.data,
        tasks: keptTasks,
        statusLogs: keptLogs,
      },
    });
    return { archivedTasksCount: archivedIds.size, archivedLogsCount };
  }

  async triggerDailyPushTest(simulateFriday = false): Promise<string> {
    if (this.snapshot.config.mode !== 'gas') {
      throw new Error('體驗模式下僅提供下方文字預覽；連線至 GAS 並設定 LINE Token 後即可實際推播到手機');
    }
    const client = createGasApiClient(this.snapshot.config, this.fetchImpl);
    const res = await client.triggerDailyPushTest(simulateFriday);
    return res.previewText;
  }
}
