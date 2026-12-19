import type {
  ApiActionName,
  ApiResponse,
  OptionCategory,
  PresetOption,
  Project,
  StatusLog,
  StatusLogTag,
  StatusLogTargetType,
  SyncPayload,
  SystemLog,
  Task,
} from '../types/models';

export interface GasClientConfig {
  gasUrl: string;
  token: string;
}

export class GasApiError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GasApiError';
  }
}

export function createGasApiClient(
  config: GasClientConfig,
  fetchImpl: typeof fetch = fetch,
) {
  async function invoke<T = Record<string, unknown>>(
    action: ApiActionName,
    payload: Record<string, unknown> = {},
  ): Promise<T> {
    if (!config.gasUrl.trim()) {
      throw new GasApiError('尚未設定 GAS Web App 網址');
    }
    const response = await fetchImpl(config.gasUrl.trim(), {
      method: 'POST',
      // Use text/plain to prevent CORS OPTIONS preflight against Google Apps Script Web App.
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify({
        token: config.token,
        action,
        payload,
      }),
    });

    if (!response.ok) {
      throw new GasApiError(`GAS 連線失敗 (HTTP ${response.status})`);
    }

    const json = (await response.json()) as ApiResponse<T>;
    if (!json.ok || json.data === null) {
      throw new GasApiError(json.error || 'GAS 回傳未知錯誤');
    }
    return json.data;
  }

  return {
    invoke,
    syncAll: (includeArchived = false) =>
      invoke<SyncPayload>('syncAll', { includeArchived }),
    upsertTask: (task: Partial<Task>) =>
      invoke<{ task: Task }>('upsertTask', { task }),
    deleteTask: (id: string, hardDelete = false) =>
      invoke<{ id: string; hardDelete: boolean }>('deleteTask', { id, hardDelete }),
    addStatusLog: (input: {
      id?: string;
      target_type: StatusLogTargetType;
      target_id: string;
      log_date: string;
      note: string;
      tag: StatusLogTag;
    }) =>
      invoke<{
        log: StatusLog;
        parentCache: { latest_status: string; latest_status_at: string };
      }>('addStatusLog', input),
    deleteStatusLog: (id: string) =>
      invoke<{
        id: string;
        parentCache: { latest_status: string; latest_status_at: string };
      }>('deleteStatusLog', { id }),
    promoteResidualToThinking: (source_task_id: string, new_task_id?: string) =>
      invoke<{ thinkingTask: Task; sourceTask: Task }>('promoteResidualToThinking', {
        source_task_id,
        new_task_id,
      }),
    upsertProject: (project: Partial<Project>) =>
      invoke<{ project: Project }>('upsertProject', { project }),
    importProjects: (projects: Partial<Project>[], mode: 'append' | 'upsert_by_id') =>
      invoke<{ projects: Project[]; addedCount: number; updatedCount: number }>('importProjects', {
        projects,
        mode,
      }),
    deleteProject: (id: string) => invoke<{ id: string }>('deleteProject', { id }),
    upsertSystemLog: (systemLog: Partial<SystemLog>) =>
      invoke<{ systemLog: SystemLog }>('upsertSystemLog', { systemLog }),
    deleteSystemLog: (id: string) => invoke<{ id: string }>('deleteSystemLog', { id }),
    saveOptions: (options: Array<Partial<PresetOption> & { category: OptionCategory; label: string }>) =>
      invoke<{ options: PresetOption[] }>('saveOptions', { options }),
    saveSettings: (settings: Record<string, string>) =>
      invoke<{ settings: Record<string, string> }>('saveSettings', { settings }),
    archiveOldCompleted: (olderThanDays = 180) =>
      invoke<{ archivedTasksCount: number; archivedLogsCount: number }>('archiveOldCompleted', {
        olderThanDays,
      }),
    triggerDailyPushTest: (simulateFriday = false) =>
      invoke<{ sent: boolean; previewText: string }>('triggerDailyPushTest', { simulateFriday }),
  };
}
