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

/** `phase` marks a page that is not built yet. Remove it when the real page is routed. */
export const navigation = [
  { path: '/', label: 'Dashboard', icon: LayoutDashboard },
  {
    path: '/projects',
    label: 'My Projects',
    icon: FolderKanban,
    phase: 3,
    summary: 'Create projects, set deadlines and priorities, and follow progress on a board.',
  },
  {
    path: '/tasks',
    label: 'My Tasks',
    icon: ListChecks,
    phase: 3,
    summary: 'Everything assigned to you across projects, with search, filters and sorting.',
  },
  {
    path: '/teams',
    label: 'Teams',
    icon: Users,
    phase: 2,
    summary: 'Create teams, invite people with a secure link, and manage their roles.',
  },
  {
    path: '/calendar',
    label: 'Calendar',
    icon: CalendarDays,
    phase: 6,
    summary: 'A month view of task and project due dates.',
  },
  {
    path: '/assistant',
    label: 'AI Assistant',
    icon: Sparkles,
    phase: 4,
    summary: 'Describe an idea, review the suggested tasks, and add the ones you approve.',
  },
  {
    path: '/analytics',
    label: 'Analytics',
    icon: ChartColumn,
    phase: 6,
    summary: 'Completion, workload and weekly trends calculated from your real tasks.',
  },
  {
    path: '/notifications',
    label: 'Notifications',
    icon: Bell,
    phase: 5,
    summary: 'Assignments, comments and deadline reminders, updated live.',
  },
  {
    path: '/settings',
    label: 'Settings',
    icon: Settings,
    phase: 2,
    summary: 'Your profile and account details.',
  },
];
