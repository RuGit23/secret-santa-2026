import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { ToastProvider } from './components/Toast';
import { AdminLogin } from './admin/AdminLogin';
import { AdminLayout } from './admin/AdminLayout';
import { AdminDashboard } from './admin/AdminDashboard';
import { AdminParticipants } from './admin/AdminParticipants';
import { AdminAssignments } from './admin/AdminAssignments';
import { AdminGifts } from './admin/AdminGifts';
import { AdminSettings } from './admin/AdminSettings';
import { PublicEventPage } from './public/PublicEventPage';

export function App() {
  return (
    <ToastProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Navigate to="/secret-santa/christmas2026" replace />} />
          <Route path="/secret-santa/:slug" element={<PublicEventPage />} />

          <Route path="/admin/login" element={<AdminLogin />} />
          <Route path="/admin" element={<AdminLayout />}>
            <Route index element={<Navigate to="/admin/dashboard" replace />} />
            <Route path="dashboard" element={<AdminDashboard />} />
            <Route path="participants" element={<AdminParticipants />} />
            <Route path="assignments" element={<AdminAssignments />} />
            <Route path="gifts" element={<AdminGifts />} />
            <Route path="settings" element={<AdminSettings />} />
          </Route>

          <Route path="*" element={<Navigate to="/secret-santa/christmas2026" replace />} />
        </Routes>
      </BrowserRouter>
    </ToastProvider>
  );
}

export default App;
