import { lazy } from 'react';
import { Route, Routes } from 'react-router';
import AppLayout from './components/layout/AppLayout.jsx';
import AuthLayout from './components/layout/AuthLayout.jsx';
import { GuestOnly, RequireAuth } from './components/layout/RouteGuards.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Invite from './pages/Invite.jsx';
import Login from './pages/Login.jsx';
import NotFound from './pages/NotFound.jsx';
import Register from './pages/Register.jsx';

// Downloaded when first opened, so signing in stays fast.
const Analytics = lazy(() => import('./pages/Analytics.jsx'));
const Assistant = lazy(() => import('./pages/Assistant.jsx'));
const Calendar = lazy(() => import('./pages/Calendar.jsx'));
const MyTasks = lazy(() => import('./pages/MyTasks.jsx'));
const Notifications = lazy(() => import('./pages/Notifications.jsx'));
const ProjectDetail = lazy(() => import('./pages/ProjectDetail.jsx'));
const Projects = lazy(() => import('./pages/Projects.jsx'));
const Search = lazy(() => import('./pages/Search.jsx'));
const Settings = lazy(() => import('./pages/Settings.jsx'));
const TeamDetail = lazy(() => import('./pages/TeamDetail.jsx'));
const Teams = lazy(() => import('./pages/Teams.jsx'));

export default function App() {
  return (
    <Routes>
      <Route element={<AuthLayout />}>
        <Route path="/invite" element={<Invite />} />
        <Route element={<GuestOnly />}>
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
        </Route>
      </Route>
      <Route element={<RequireAuth />}>
        <Route element={<AppLayout />}>
          <Route index element={<Dashboard />} />
          <Route path="/projects" element={<Projects />} />
          <Route path="/projects/:projectId" element={<ProjectDetail />} />
          <Route path="/tasks" element={<MyTasks />} />
          <Route path="/calendar" element={<Calendar />} />
          <Route path="/analytics" element={<Analytics />} />
          <Route path="/assistant" element={<Assistant />} />
          <Route path="/notifications" element={<Notifications />} />
          <Route path="/search" element={<Search />} />
          <Route path="/teams" element={<Teams />} />
          <Route path="/teams/:teamId" element={<TeamDetail />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Route>
    </Routes>
  );
}
