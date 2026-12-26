import {
  Bell,
  CalendarDays,
  ChartColumn,
  FolderKanban,
  LayoutDashboard,
  ListChecks,
  Settings,
  Sparkles,
  Users,
} from 'lucide-react';

export const navigation = [
  { path: '/', label: 'Dashboard', icon: LayoutDashboard },
  { path: '/projects', label: 'My Projects', icon: FolderKanban },
  { path: '/tasks', label: 'My Tasks', icon: ListChecks },
  { path: '/teams', label: 'Teams', icon: Users },
  {
    path: '/calendar',
    label: 'Calendar',
    icon: CalendarDays,
  },
  { path: '/assistant', label: 'AI Assistant', icon: Sparkles },
  {
    path: '/analytics',
    label: 'Analytics',
    icon: ChartColumn,
  },
  {
    path: '/notifications',
    label: 'Notifications',
    icon: Bell,
  },
  { path: '/settings', label: 'Settings', icon: Settings },
];
