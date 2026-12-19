export type TaskType = 'self' | 'comm' | 'delegated' | 'thinking';
export type TaskStatus = 'open' | 'done' | 'deleted';
export type Priority = 'high' | 'medium' | 'low';

export type ProjectStatus = 'active' | 'on_hold' | 'completed';
export type SystemLogStatus = 'active' | 'completed' | 'archived';

export type StatusLogTargetType = 'task' | 'project' | 'system_log';
export type StatusLogTag = 'update' | 'chased' | 'meeting' | 'incident' | 'upgrade';

export type OptionCategory = 'person' | 'department' | 'system' | 'quick_note';

export interface Project {
  id: string;
  name: string;
  status: ProjectStatus;
  priority: Priority;
  systems: string[];
  people: string[];
  departments: string[];
  background: string;
  objective: string;
  scope_and_plan: string;
  progress: string;
  description: string;
  latest_status: string;
  latest_status_at: string;
  created_at: string;
  updated_at: string;
}

export interface SystemLog {
  id: string;
  name: string;
  status: SystemLogStatus;
  priority: Priority;
  systems: string[];
  people: string[];
  departments: string[];
  description: string;
  latest_status: string;
  latest_status_at: string;
  created_at: string;
  updated_at: string;
}

export interface Task {
  id: string;
  type: TaskType;
  title: string;
  description: string;
  status: TaskStatus;
  priority: Priority;
  due_date: string;
  project_id: string;
  system_log_id: string;
  people: string[];
  departments: string[];
  systems: string[];
  decision_point: string;
  conclusion: string;
  residual_risk: string;
  residual_promoted_task_id: string;
  source_task_id: string;
  latest_status: string;
  latest_status_at: string;
  created_at: string;
  updated_at: string;
  completed_at: string;
}

export interface StatusLog {
  id: string;
  target_type: StatusLogTargetType;
  target_id: string;
  log_date: string;
  note: string;
  tag: StatusLogTag;
  created_at: string;
}

export interface PresetOption {
  id: string;
  category: OptionCategory;
  label: string;
  sort_order: number;
  active: boolean;
}

export interface AppSettings {
  push_enabled: string;
  push_weekdays_only: string;
  push_hour: string;
  push_minute: string;
  friday_thinking_reminder: string;
  app_url: string;
  last_push_date: string;
  [key: string]: string;
}

export interface SyncPayload {
  projects: Project[];
  systemLogs: SystemLog[];
  tasks: Task[];
  statusLogs: StatusLog[];
  options: PresetOption[];
  settings: AppSettings;
}

export type ApiActionName =
  | 'syncAll'
  | 'upsertTask'
  | 'deleteTask'
  | 'addStatusLog'
  | 'deleteStatusLog'
  | 'promoteResidualToThinking'
  | 'upsertProject'
  | 'importProjects'
  | 'deleteProject'
  | 'upsertSystemLog'
  | 'deleteSystemLog'
  | 'saveOptions'
  | 'saveSettings'
  | 'archiveOldCompleted'
  | 'triggerDailyPushTest';

export interface ApiResponse<T = unknown> {
  ok: boolean;
  data: T | null;
  error: string | null;
  serverTime: string;
}

export interface ConnectionConfig {
  mode: 'gas' | 'demo';
  gasUrl: string;
  token: string;
}

export interface OutboxItem {
  id: string;
  action: ApiActionName;
  payload: Record<string, unknown>;
  createdAt: string;
}

export type SyncStateStatus = 'synced' | 'syncing' | 'error' | 'demo';
