import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { copyText } from '../services/clipboard';
import { TaskBoardStore, type StoreSnapshot } from '../services/syncStore';
import type {
  AppSettings,
  ConnectionConfig,
  OptionCategory,
  PresetOption,
  Project,
  StatusLog,
  StatusLogTag,
  StatusLogTargetType,
  SystemLog,
  Task,
} from '../types/models';

export interface ToastState {
  message: string;
  tone: 'info' | 'success' | 'error';
}

interface TaskBoardContextValue extends StoreSnapshot {
  toast: ToastState | null;
  showToast: (message: string, tone?: ToastState['tone']) => void;
  copyWithToast: (text: string, successMessage?: string) => Promise<void>;
  getOptionsByCategory: (category: OptionCategory, includeInactive?: boolean) => PresetOption[];
  upsertTask: (partial: Partial<Task>) => Task;
  deleteTask: (id: string, hardDelete?: boolean) => void;
  addStatusLog: (input: {
    target_type: StatusLogTargetType;
    target_id: string;
    log_date?: string;
    note: string;
    tag?: StatusLogTag;
  }) => StatusLog;
  deleteStatusLog: (id: string) => void;
  promoteResidual: (sourceTaskId: string) => Task;
  upsertProject: (partial: Partial<Project>) => Project;
  importProjects: (
    incoming: Partial<Project>[],
    mode: 'append' | 'upsert_by_id',
  ) => { addedCount: number; updatedCount: number };
  deleteProject: (id: string) => void;
  upsertSystemLog: (partial: Partial<SystemLog>) => SystemLog;
  deleteSystemLog: (id: string) => void;
  saveOptions: (options: PresetOption[]) => void;
  saveSettings: (partial: Partial<AppSettings>) => void;
  archiveOldCompleted: (olderThanDays?: number) => Promise<{
    archivedTasksCount: number;
    archivedLogsCount: number;
  }>;
  triggerDailyPushTest: (simulateFriday?: boolean) => Promise<string>;
  configureConnection: (config: ConnectionConfig) => Promise<boolean>;
  syncAll: () => Promise<boolean>;
  retryOutbox: () => Promise<boolean>;
  resetDemoData: () => void;
}

const TaskBoardContext = createContext<TaskBoardContextValue | null>(null);

export function TaskBoardProvider({
  children,
  store: externalStore,
}: {
  children: React.ReactNode;
  store?: TaskBoardStore;
}) {
  const storeRef = useRef<TaskBoardStore>(externalStore || new TaskBoardStore());
  const store = storeRef.current;

  const [snapshot, setSnapshot] = useState<StoreSnapshot>(() => store.getSnapshot());
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const unsub = store.subscribe(setSnapshot);
    if (store.getSnapshot().config.mode === 'gas') {
      void store.syncAll(false);
    }
    return () => {
      unsub();
    };
  }, [store]);

  const showToast = useCallback((message: string, tone: ToastState['tone'] = 'success') => {
    setToast({ message, tone });
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 2800);
  }, []);

  const copyWithToast = useCallback(
    async (text: string, successMessage = '已複製到剪貼簿') => {
      const ok = await copyText(text);
      if (ok) showToast(successMessage, 'success');
      else showToast('複製失敗，請手動選取複製', 'error');
    },
    [showToast],
  );

  const getOptionsByCategory = useCallback(
    (category: OptionCategory, includeInactive = false) =>
      snapshot.data.options
        .filter((o) => o.category === category && (includeInactive || o.active))
        .sort((a, b) => a.sort_order - b.sort_order),
    [snapshot.data.options],
  );

  const value = useMemo<TaskBoardContextValue>(
    () => ({
      ...snapshot,
      toast,
      showToast,
      copyWithToast,
      getOptionsByCategory,
      upsertTask: (p) => store.upsertTask(p),
      deleteTask: (id, hard) => store.deleteTask(id, hard),
      addStatusLog: (input) => store.addStatusLog(input),
      deleteStatusLog: (id) => store.deleteStatusLog(id),
      promoteResidual: (id) => store.promoteResidual(id),
      upsertProject: (p) => store.upsertProject(p),
      importProjects: (inc, mode) => store.importProjects(inc, mode),
      deleteProject: (id) => store.deleteProject(id),
      upsertSystemLog: (s) => store.upsertSystemLog(s),
      deleteSystemLog: (id) => store.deleteSystemLog(id),
      saveOptions: (opts) => store.saveOptions(opts),
      saveSettings: (s) => store.saveSettings(s),
      archiveOldCompleted: (days) => store.archiveOldCompleted(days),
      triggerDailyPushTest: (fri) => store.triggerDailyPushTest(fri),
      configureConnection: (cfg) => store.configureConnection(cfg),
      syncAll: () => store.syncAll(false),
      retryOutbox: () => store.flushOutbox(),
      resetDemoData: () => store.resetDemoData(),
    }),
    [snapshot, toast, showToast, copyWithToast, getOptionsByCategory, store],
  );

  return <TaskBoardContext.Provider value={value}>{children}</TaskBoardContext.Provider>;
}

export function useTaskBoard(): TaskBoardContextValue {
  const ctx = useContext(TaskBoardContext);
  if (!ctx) {
    throw new Error('useTaskBoard must be used inside TaskBoardProvider');
  }
  return ctx;
}
