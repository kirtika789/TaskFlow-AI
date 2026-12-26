import { Route, Routes } from 'react-router';
import AppLayout from './components/layout/AppLayout.jsx';
import AuthLayout from './components/layout/AuthLayout.jsx';
import { GuestOnly, RequireAuth } from './components/layout/RouteGuards.jsx';
import { navigation } from './navigation.js';
import Assistant from './pages/Assistant.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Invite from './pages/Invite.jsx';
import Login from './pages/Login.jsx';
import MyTasks from './pages/MyTasks.jsx';
import NotFound from './pages/NotFound.jsx';
import Notifications from './pages/Notifications.jsx';
import Planned from './pages/Planned.jsx';
import ProjectDetail from './pages/ProjectDetail.jsx';
import Projects from './pages/Projects.jsx';
import Register from './pages/Register.jsx';
import Settings from './pages/Settings.jsx';
import TeamDetail from './pages/TeamDetail.jsx';
import Teams from './pages/Teams.jsx';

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
          <Route path="/assistant" element={<Assistant />} />
          <Route path="/notifications" element={<Notifications />} />
          <Route path="/teams" element={<Teams />} />
          <Route path="/teams/:teamId" element={<TeamDetail />} />
          <Route path="/settings" element={<Settings />} />
          {navigation
            .filter((item) => item.phase)
            .map((item) => (
              <Route key={item.path} path={item.path} element={<Planned item={item} />} />
            ))}
          <Route path="*" element={<NotFound />} />
        </Route>
      </Route>
    </Routes>
  );
}
