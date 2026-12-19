import React, { useEffect, useState } from 'react';
import {
  Home,
  Layers,
  Search,
  Settings,
  Zap,
} from 'lucide-react';
import { useTaskBoard } from './hooks/useTaskBoard';
import { SyncBadge } from './components/common/SyncBadge';
import { ProjectDetailModal } from './components/panels/ProjectDetailModal';
import { ProjectImportModal } from './components/panels/ProjectImportModal';
import { SystemLogDetailModal } from './components/panels/SystemLogDetailModal';
import { TaskDetailModal } from './components/panels/TaskDetailModal';
import { CategoryHubView, type CategorySubTab } from './components/views/CategoryHubView';
import { GlobalSearchView } from './components/views/GlobalSearchView';
import { QuickActionView } from './components/views/QuickActionView';
import { SettingsView } from './components/views/SettingsView';
import { TodayFocusView } from './components/views/TodayFocusView';

type MainRoute = 'today' | 'quick' | 'categories' | 'search' | 'settings';

function parseHashRoute(): MainRoute {
  if (typeof window === 'undefined') return 'today';
  const raw = window.location.hash.replace(/^#/, '');
  if (raw === 'quick' || raw === 'categories' || raw === 'search' || raw === 'settings') {
    return raw;
  }
  return 'today';
}

const NAV_ITEMS: Array<{ key: MainRoute; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { key: 'today', label: '今日', icon: Home },
  { key: 'quick', label: '⚡快點', icon: Zap },
  { key: 'categories', label: '專區', icon: Layers },
  { key: 'search', label: '搜尋', icon: Search },
  { key: 'settings', label: '設定', icon: Settings },
];

const CATEGORY_SHORTCUTS: Array<{ key: CategorySubTab; label: string }> = [
  { key: 'self', label: '🔴 短期自辦' },
  { key: 'comm', label: '💬 溝通 / Issue' },
  { key: 'delegated', label: '📣 交辦確認' },
  { key: 'project', label: '📁 進行中專案' },
  { key: 'system_log', label: '🛠️ 系統日誌' },
  { key: 'thinking', label: '🧠 長期思考' },
];

export const AppShell: React.FC = () => {
  const { toast } = useTaskBoard();
  const [route, setRoute] = useState<MainRoute>(() => parseHashRoute());
  const [categoryTab, setCategoryTab] = useState<CategorySubTab>('comm');

  const [openTaskId, setOpenTaskId] = useState<string | null>(null);
  const [openProjectId, setOpenProjectId] = useState<string | null>(null);
  const [openSystemLogId, setOpenSystemLogId] = useState<string | null>(null);
  const [importModalOpen, setImportModalOpen] = useState(false);

  const navigate = (nextRoute: MainRoute) => {
    setRoute(nextRoute);
    if (typeof window !== 'undefined') {
      window.location.hash = `#${nextRoute}`;
    }
  };

  useEffect(() => {
    const onHash = () => setRoute(parseHashRoute());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const openTaskClean = (id: string) => {
    setOpenProjectId(null);
    setOpenSystemLogId(null);
    setOpenTaskId(id);
  };

  const openProjectClean = (id: string) => {
    setOpenTaskId(null);
    setOpenSystemLogId(null);
    setOpenProjectId(id);
  };

  const openSystemLogClean = (id: string) => {
    setOpenTaskId(null);
    setOpenProjectId(null);
    setOpenSystemLogId(id);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 md:flex">
      {/* Desktop Left Sidebar */}
      <aside className="hidden md:flex md:w-64 md:shrink-0 md:flex-col md:border-r md:border-slate-200 md:bg-white md:p-4">
        <div className="mb-6 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-lg font-extrabold tracking-tight text-blue-700">
              PM TaskBoard
            </span>
          </div>
          <SyncBadge />
        </div>

        <nav aria-label="桌面主導覽" className="space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = route === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => navigate(item.key)}
                className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${
                  active
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="mt-6 border-t border-slate-100 pt-4">
          <div className="mb-2 px-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
            六大專區捷徑
          </div>
          <div className="space-y-1">
            {CATEGORY_SHORTCUTS.map((sc) => (
              <button
                key={sc.key}
                type="button"
                onClick={() => {
                  setCategoryTab(sc.key);
                  navigate('categories');
                }}
                className={`flex w-full items-center rounded-lg px-2.5 py-1.5 text-left text-xs font-medium transition ${
                  route === 'categories' && categoryTab === sc.key
                    ? 'bg-blue-50 font-bold text-blue-700'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                {sc.label}
              </button>
            ))}
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile Top Header */}
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white/95 px-4 py-2.5 pt-safe backdrop-blur md:hidden">
          <span className="text-base font-extrabold text-blue-700">PM TaskBoard</span>
          <SyncBadge />
        </header>

        <main className="mx-auto w-full max-w-4xl flex-1 px-3.5 py-4 pb-24 md:px-6 md:py-6 md:pb-8">
          {route === 'today' && (
            <TodayFocusView
              onOpenTask={openTaskClean}
              onGoQuickAdd={() => navigate('quick')}
            />
          )}
          {route === 'quick' && (
            <QuickActionView onDoneNavigate={() => navigate('today')} />
          )}
          {route === 'categories' && (
            <CategoryHubView
              activeSubTab={categoryTab}
              onChangeSubTab={setCategoryTab}
              onOpenTask={openTaskClean}
              onOpenProject={openProjectClean}
              onOpenSystemLog={openSystemLogClean}
              onOpenProjectImport={() => setImportModalOpen(true)}
            />
          )}
          {route === 'search' && (
            <GlobalSearchView
              onOpenTask={openTaskClean}
              onOpenProject={openProjectClean}
              onOpenSystemLog={openSystemLogClean}
            />
          )}
          {route === 'settings' && (
            <SettingsView onOpenProjectImport={() => setImportModalOpen(true)} />
          )}
        </main>
      </div>

      {/* Mobile Bottom 5-Tab Bar */}
      <nav
        aria-label="手機底部導覽"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-slate-200 bg-white/95 pb-safe backdrop-blur md:hidden"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = route === item.key;
          const isQuick = item.key === 'quick';
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => navigate(item.key)}
              className={`flex flex-col items-center justify-center py-2 text-[11px] font-semibold transition ${
                isQuick
                  ? active
                    ? 'text-blue-700'
                    : 'text-blue-600'
                  : active
                    ? 'text-blue-700'
                    : 'text-slate-500'
              }`}
            >
              <div
                className={`flex h-7 w-10 items-center justify-center rounded-full ${
                  isQuick
                    ? 'bg-blue-600 text-white shadow'
                    : active
                      ? 'bg-blue-50 text-blue-700'
                      : ''
                }`}
              >
                <Icon className="h-4 w-4" />
              </div>
              <span className="mt-0.5">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Detail Modals */}
      <TaskDetailModal
        taskId={openTaskId}
        onClose={() => setOpenTaskId(null)}
        onOpenTask={openTaskClean}
        onOpenProject={openProjectClean}
        onOpenSystemLog={openSystemLogClean}
      />
      <ProjectDetailModal
        projectId={openProjectId}
        onClose={() => setOpenProjectId(null)}
        onOpenTask={openTaskClean}
      />
      <SystemLogDetailModal
        systemLogId={openSystemLogId}
        onClose={() => setOpenSystemLogId(null)}
        onOpenTask={openTaskClean}
      />
      <ProjectImportModal
        open={importModalOpen}
        onClose={() => setImportModalOpen(false)}
      />

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className={`fixed left-1/2 top-4 z-[60] -translate-x-1/2 rounded-full px-4 py-2 text-xs font-bold text-white shadow-lg ${
            toast.tone === 'error'
              ? 'bg-red-600'
              : toast.tone === 'info'
                ? 'bg-slate-800'
                : 'bg-emerald-600'
          }`}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
};
