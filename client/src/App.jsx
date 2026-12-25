import { Route, Routes } from 'react-router';
import AppLayout from './components/layout/AppLayout.jsx';
import { navigation } from './navigation.js';
import Dashboard from './pages/Dashboard.jsx';
import NotFound from './pages/NotFound.jsx';
import Planned from './pages/Planned.jsx';

export default function App() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route index element={<Dashboard />} />
        {navigation
          .filter((item) => item.phase)
          .map((item) => (
            <Route key={item.path} path={item.path} element={<Planned item={item} />} />
          ))}
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
