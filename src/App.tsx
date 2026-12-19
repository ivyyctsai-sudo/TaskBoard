import React from 'react';
import { AppShell } from './AppShell';
import { TaskBoardProvider } from './hooks/useTaskBoard';
import type { TaskBoardStore } from './services/syncStore';

export const App: React.FC<{ store?: TaskBoardStore }> = ({ store }) => {
  return (
    <TaskBoardProvider store={store}>
      <AppShell />
    </TaskBoardProvider>
  );
};

export default App;
